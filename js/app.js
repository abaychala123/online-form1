document.addEventListener("DOMContentLoaded", async () => {
  const db = window.supabaseClient;
  const $ = id => document.getElementById(id);
  const state = {user:null, profile:null, peer:null, conversationId:null, messageChannel:null, presenceChannel:null, searchTimer:null, profiles:[], presence:new Set()};
  const toast = text => { $("toast").textContent=text; $("toast").classList.add("show"); setTimeout(()=>$("toast").classList.remove("show"),2600); };
  const avatar = p => p?.avatar_url || "assets/avatar.svg";
  const escapeHTML = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const time = value => new Date(value).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
  const requireConfig = () => { if (!window.isSupabaseConfigured()) { alert("Configure js/config.js with your Supabase URL and key."); return false; } return true; };
  if (!requireConfig()) return;
  const {data:{session}} = await db.auth.getSession();
  if (!session) { location.replace("index.html"); return; }
  state.user=session.user;
  const {data:profile,error:profileError}=await db.from("profiles").select("*").eq("id",state.user.id).single();
  if (profileError) { toast("Could not load your profile. Check that you ran supabase/schema.sql."); console.error(profileError); return; }
  state.profile=profile; renderMe(); await loadPeople(); await setupPresence(); setupEvents();

  function renderMe(){ $("my-name").textContent=state.profile.full_name || state.profile.username; $("my-handle").textContent="@"+state.profile.username; $("my-avatar").src=avatar(state.profile); }
  async function loadPeople(query=""){
    let request=db.from("profiles").select("id,username,full_name,avatar_url,status,last_seen").neq("id",state.user.id).order("username").limit(60);
    if(query) request=request.or(`username.ilike.%${query}%,full_name.ilike.%${query}%`);
    const {data,error}=await request;
    if(error){console.error(error);return;}
    state.profiles=data||[]; renderPeople(state.profiles);
  }
  function renderPeople(people){
    $("people-count").textContent=people.length;
    $("conversation-list").innerHTML=people.length?people.map(p=>`<div class="person-row ${state.peer?.id===p.id?"active":""}" data-user="${p.id}">
      <img class="avatar" src="${escapeHTML(avatar(p))}" alt=""><div class="person-copy"><strong>${escapeHTML(p.full_name||p.username)}</strong><span>@${escapeHTML(p.username)} · ${escapeHTML(p.status||"Available to chat")}</span></div><i class="presence-dot ${state.presence.has(p.id)?"online":""}"></i></div>`).join(""):`<div class="empty-small">${queryText()}</div>`;
    $("conversation-list").querySelectorAll("[data-user]").forEach(el=>el.addEventListener("click",()=>openChat(el.dataset.user)));
  }
  function queryText(){return $("user-search").value.trim()?"No matching users found.":"No other users yet. Search for people after they register.";}
  async function setupPresence(){
    state.presenceChannel=db.channel("online-users",{config:{presence:{key:state.user.id}}});
    state.presenceChannel.on("presence",{event:"sync"},()=>{const all=state.presenceChannel.presenceState();state.presence=new Set(Object.keys(all));renderPeople(state.profiles);updatePeerStatus();});
    state.presenceChannel.subscribe(async status=>{if(status==="SUBSCRIBED"){await state.presenceChannel.track({user_id:state.user.id,online_at:new Date().toISOString()});await db.from("profiles").update({last_seen:new Date().toISOString()}).eq("id",state.user.id);}});
    window.addEventListener("beforeunload",()=>{state.presenceChannel?.untrack();});
  }
  function updatePeerStatus(){if(state.peer)$("peer-status").textContent=state.presence.has(state.peer.id)?"Online":"Offline · last seen "+time(state.peer.last_seen);}
  async function openChat(peerId){
    const peer=state.profiles.find(p=>p.id===peerId); if(!peer)return;
    state.peer=peer; $("peer-name").textContent=peer.full_name||peer.username; $("peer-avatar").src=avatar(peer); updatePeerStatus();
    $("welcome-state").classList.add("hidden"); $("chat-view").classList.remove("hidden"); document.querySelector(".app-shell").classList.add("chat-open"); renderPeople(state.profiles);
    if(state.messageChannel){await db.removeChannel(state.messageChannel);state.messageChannel=null;}
    const {data:conversationId,error}=await db.rpc("get_or_create_conversation",{other_user_id:peerId});
    if(error){console.error(error);toast("Could not open conversation: "+error.message);return;}
    state.conversationId=conversationId; await loadMessages();
    state.messageChannel=db.channel("messages:"+conversationId).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`conversation_id=eq.${conversationId}`},payload=>{appendMessage(payload.new);}).on("postgres_changes",{event:"DELETE",schema:"public",table:"messages",filter:`conversation_id=eq.${conversationId}`},()=>loadMessages()).subscribe();
  }
  async function loadMessages(){
    $("messages").innerHTML='<div class="empty-small">Loading messages…</div>';
    const {data,error}=await db.from("messages").select("*").eq("conversation_id",state.conversationId).order("created_at",{ascending:true}).limit(300);
    if(error){console.error(error);$("messages").innerHTML='<div class="empty-small">Could not load messages.</div>';return;}
    $("messages").innerHTML=""; if(!data.length)$("messages").innerHTML='<div class="empty-small">This is the beginning of your conversation. Say hello! 👋</div>';
    data.forEach(appendMessage); scrollBottom();
  }
  function appendMessage(m){
    if(document.querySelector(`[data-message="${m.id}"]`))return;
    const empty=$("messages").querySelector(".empty-small");if(empty)empty.remove();
    const mine=m.sender_id===state.user.id, row=document.createElement("div");row.className="message-row"+(mine?" mine":"");row.dataset.message=m.id;
    const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=m.content;
    const meta=document.createElement("div");meta.className="message-meta";const stamp=document.createElement("span");stamp.textContent=time(m.created_at);meta.append(stamp);
    if(mine){const del=document.createElement("button");del.className="delete-msg";del.textContent="Delete";del.title="Delete this message";del.addEventListener("click",()=>deleteMessage(m.id));meta.append(del);}
    row.append(bubble,meta);$("messages").append(row);scrollBottom();
  }
  function scrollBottom(){$("messages").scrollTop=$("messages").scrollHeight;}
  async function deleteMessage(id){if(!confirm("Delete this message for everyone in this conversation?"))return;const {error}=await db.from("messages").delete().eq("id",id);if(error)toast("Could not delete message: "+error.message);else document.querySelector(`[data-message="${id}"]`)?.remove();}
  function setupEvents(){
    $("logout-btn").addEventListener("click",async()=>{await db.auth.signOut();location.replace("index.html");});
    $("user-search").addEventListener("input",e=>{clearTimeout(state.searchTimer);state.searchTimer=setTimeout(()=>loadPeople(e.target.value.trim().toLowerCase()),250);});
    $("message-form").addEventListener("submit",async e=>{e.preventDefault();const content=$("message-input").value.trim();if(!content||!state.conversationId)return;const input=$("message-input");input.value="";const {error}=await db.from("messages").insert({conversation_id:state.conversationId,sender_id:state.user.id,content});if(error){input.value=content;toast("Message not sent: "+error.message);}});
    $("profile-open").addEventListener("click",()=>{ $("profile-name").value=state.profile.full_name||"";$("profile-status").value=state.profile.status||"";$("profile-preview").src=avatar(state.profile);$("profile-modal").classList.remove("hidden");});
    document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).classList.add("hidden")));
    $("profile-modal").addEventListener("click",e=>{if(e.target.id==="profile-modal")e.currentTarget.classList.add("hidden");});
    $("profile-photo").addEventListener("change",e=>{const f=e.target.files[0];if(f)$("profile-preview").src=URL.createObjectURL(f);});
    $("profile-form").addEventListener("submit",saveProfile);
    $("chat-back").addEventListener("click",()=>document.querySelector(".app-shell").classList.remove("chat-open"));
  }
  async function saveProfile(e){
    e.preventDefault();const button=e.currentTarget.querySelector("button[type=submit]"),message=$("profile-message");button.disabled=true;message.textContent="Saving…";
    try{
      let avatarUrl=state.profile.avatar_url;const file=$("profile-photo").files[0];
      if(file){if(file.size>3*1024*1024)throw new Error("Image must be smaller than 3 MB.");const ext=file.name.split(".").pop().toLowerCase();const path=`${state.user.id}/${Date.now()}.${ext}`;
        const {error:uploadError}=await db.storage.from("avatars").upload(path,file,{upsert:true,contentType:file.type});if(uploadError)throw uploadError;
        const {data}=db.storage.from("avatars").getPublicUrl(path);avatarUrl=data.publicUrl;}
      const changes={full_name:$("profile-name").value.trim(),status:$("profile-status").value.trim(),avatar_url:avatarUrl};
      const {data,error}=await db.from("profiles").update(changes).eq("id",state.user.id).select().single();if(error)throw error;
      state.profile=data;renderMe();message.textContent="Profile saved.";toast("Profile updated.");$("profile-modal").classList.add("hidden");
    }catch(err){message.textContent=err.message;message.style.color="#d64b5b";}
    finally{button.disabled=false;}
  }
});