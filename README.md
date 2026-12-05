# Chatter — Online Chat System

A no-framework chat application built with HTML, CSS, vanilla JavaScript and Supabase.

## Included
- Email/password registration and login
- Username or email login (username login uses a Supabase Edge Function)
- User profiles, status text and profile picture upload
- Search registered users
- Private one-to-one conversations
- Realtime message delivery
- Online presence
- Delete your own messages
- Row Level Security policies for profiles, conversations, messages and avatar storage
- Responsive desktop/mobile UI

## 1. Create and configure Supabase
1. Create a project at https://supabase.com.
2. Open **SQL Editor**, create a new query, paste all of `supabase/schema.sql`, and run it.
3. Open **Project Settings → API**. Copy the Project URL and the publishable key (or legacy anon key).
4. Paste both into `js/config.js`. Do not use the `service_role` key in browser code.
5. In **Authentication → URL Configuration**, set your Site URL to your local URL while testing (for example `http://127.0.0.1:5500`) and add your deployed Vercel URL to Redirect URLs. Email confirmation can remain enabled; users will need to confirm their email before logging in if enabled.

## 2. Deploy username login function
Username/password login needs a server-side lookup so the browser never receives another user's email address.
1. Install the Supabase CLI and sign in: `supabase login`.
2. Link the project from this folder: `supabase link --project-ref YOUR_PROJECT_REF`.
3. Set the function secrets:
   - `supabase secrets set SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co`
   - `supabase secrets set SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_OR_PUBLISHABLE_KEY`
   - `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY`
4. Deploy: `supabase functions deploy username-login`.
The service-role key is only a server-side function secret. Never commit it or paste it into `js/config.js`.

## 3. Run locally
Open this folder in VS Code. Use the **Live Server** extension and open `index.html` (commonly `http://127.0.0.1:5500`). Do not open the HTML file directly with `file://`.

## 4. Deploy to Vercel
1. Push this folder to a GitHub repository.
2. Import that repository in Vercel.
3. Framework Preset: **Other**. Build Command: leave blank. Output Directory: `.`.
4. Deploy. Add the deployed domain to Supabase Authentication URL Configuration.
5. If you change code and push to the connected GitHub branch, Vercel redeploys automatically.

## Database/security notes
- RLS is enabled on all application tables.
- Users can read profile information while authenticated, but only update their own profile.
- Only conversation participants can read messages.
- A message can only be inserted by its authenticated sender into a conversation they participate in.
- Only the sender can delete a message.
- Conversation creation is through a `SECURITY DEFINER` RPC that verifies the signed-in user and creates canonical participant ordering.
- The avatar bucket is public for image display; writes are restricted to the authenticated user's own folder.
- Presence is ephemeral Supabase Realtime Presence, not a permanent online flag. Last-seen is updated when a session connects.

## Troubleshooting
- `Invalid API key`: recheck the Project URL and publishable/anon key in `js/config.js`.
- `function not found` on username login: deploy `username-login` and verify its secrets.
- Registration fails with a username conflict: choose another username.
- Messages fail: confirm `schema.sql` ran successfully and that the logged-in users have profiles.
- Realtime doesn't update: confirm `messages` is in the `supabase_realtime` publication in Database → Replication.
- If email confirmation is enabled, confirm the email before login.

## Suggested final checks
Register two different users in separate browsers/incognito sessions, sign in, search for each other, send a message, test delete, edit profile and upload an image, then test mobile layout.
