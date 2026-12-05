-- CHATTER: run this entire script in Supabase Dashboard > SQL Editor.
-- Uses Supabase Auth. Never expose the service_role key in browser code.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  full_name text not null default '',
  status text not null default 'Hey there! I am using Chatter.',
  avatar_url text,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_username_lower_unique on public.profiles (lower(username));
alter table public.profiles enable row level security;

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_one uuid not null references public.profiles(id) on delete cascade,
  user_two uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint different_users check (user_one <> user_two),
  constraint ordered_users check (user_one < user_two),
  unique(user_one,user_two)
);
alter table public.conversations enable row level security;

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (length(trim(content)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at);
alter table public.messages enable row level security;

-- Create a profile automatically after a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
declare wanted text;
begin
  wanted := lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)));
  if wanted !~ '^[a-z0-9_]{3,24}$' then
    wanted := 'user_' || substr(replace(new.id::text,'-',''),1,12);
  end if;
  insert into public.profiles(id,username,full_name)
  values(new.id,wanted,coalesce(new.raw_user_meta_data->>'full_name',wanted))
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Public-to-authenticated username availability check; reveals only whether a name is taken.
create or replace function public.is_username_available(wanted_username text)
returns boolean language sql stable security definer set search_path=public
as $$
  select not exists(select 1 from public.profiles where lower(username)=lower(wanted_username));
$$;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- Authenticated users may read basic profiles to find people and display chat participants.
drop policy if exists "Authenticated users can view profiles" on public.profiles;
create policy "Authenticated users can view profiles" on public.profiles
for select to authenticated using (true);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);

-- Conversation rows are visible only to their two participants.
drop policy if exists "Participants read conversations" on public.conversations;
create policy "Participants read conversations" on public.conversations
for select to authenticated using (auth.uid()=user_one or auth.uid()=user_two);

-- Clients cannot insert conversations directly. This function validates the caller and canonicalizes IDs.
create or replace function public.get_or_create_conversation(other_user_id uuid)
returns uuid language plpgsql security definer set search_path=public
as $$
declare current_id uuid := auth.uid(); a uuid; b uuid; result_id uuid;
begin
  if current_id is null then raise exception 'Authentication required'; end if;
  if other_user_id is null or other_user_id=current_id then raise exception 'Choose another user'; end if;
  if not exists(select 1 from public.profiles where id=other_user_id) then raise exception 'User not found'; end if;
  a := least(current_id,other_user_id); b := greatest(current_id,other_user_id);
  insert into public.conversations(user_one,user_two) values(a,b)
  on conflict(user_one,user_two) do update set user_one=excluded.user_one
  returning id into result_id;
  return result_id;
end; $$;
revoke all on function public.get_or_create_conversation(uuid) from public, anon;
grant execute on function public.get_or_create_conversation(uuid) to authenticated;

drop policy if exists "Participants read messages" on public.messages;
create policy "Participants read messages" on public.messages
for select to authenticated using (
  exists(select 1 from public.conversations c where c.id=conversation_id and auth.uid() in (c.user_one,c.user_two))
);
drop policy if exists "Participants send as self" on public.messages;
create policy "Participants send as self" on public.messages
for insert to authenticated with check (
  sender_id=auth.uid() and exists(
    select 1 from public.conversations c where c.id=conversation_id and auth.uid() in (c.user_one,c.user_two)
  )
);
drop policy if exists "Sender deletes own messages" on public.messages;
create policy "Sender deletes own messages" on public.messages
for delete to authenticated using (sender_id=auth.uid());

-- Profile photo storage bucket. Public read is intentional so avatars can be displayed by other signed-in users.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,3145728,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set public=true,file_size_limit=3145728,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable" on storage.objects for select
using (bucket_id='avatars');
drop policy if exists "Users upload own avatar" on storage.objects;
create policy "Users upload own avatar" on storage.objects for insert to authenticated
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users update own avatar" on storage.objects;
create policy "Users update own avatar" on storage.objects for update to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "Users delete own avatar" on storage.objects;
create policy "Users delete own avatar" on storage.objects for delete to authenticated
using (bucket_id='avatars' and (storage.foldername(name))[1]=auth.uid()::text);

-- Realtime publication (ignore duplicate membership errors if already enabled).
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; when undefined_object then null; end $$;

grant usage on schema public to authenticated;
grant select on public.profiles,public.conversations,public.messages to authenticated;
grant update on public.profiles to authenticated;
grant insert,delete on public.messages to authenticated;
