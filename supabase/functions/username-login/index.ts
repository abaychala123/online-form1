// Deploy with: supabase functions deploy username-login
// Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY as function secrets.
// The service-role key stays server-side and must NEVER be copied into js/config.js.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return new Response(JSON.stringify({error:"Method not allowed"}), {status:405,headers:{...cors,"Content-Type":"application/json"}});
  try {
    const { username, password } = await req.json();
    if (typeof username !== "string" || typeof password !== "string" ||
        !/^[a-zA-Z0-9_]{3,24}$/.test(username) || password.length < 1 || password.length > 256) {
      return new Response(JSON.stringify({error:"Invalid username or password."}), {status:400,headers:{...cors,"Content-Type":"application/json"}});
    }
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(url, service, {auth:{persistSession:false,autoRefreshToken:false}});
    const {data:profile,error:lookupError} = await admin.from("profiles").select("id").ilike("username",username).maybeSingle();
    if (lookupError || !profile) throw new Error("Invalid username or password.");
    const {data:userData,error:userError} = await admin.auth.admin.getUserById(profile.id);
    if (userError || !userData.user?.email) throw new Error("Invalid username or password.");
    const publicClient = createClient(url, anon, {auth:{persistSession:false,autoRefreshToken:false}});
    const {data,error} = await publicClient.auth.signInWithPassword({email:userData.user.email,password});
    if (error || !data.session) throw new Error("Invalid username or password.");
    return new Response(JSON.stringify({access_token:data.session.access_token,refresh_token:data.session.refresh_token}), {status:200,headers:{...cors,"Content-Type":"application/json"}});
  } catch (_error) {
    return new Response(JSON.stringify({error:"Invalid username or password."}), {status:401,headers:{...cors,"Content-Type":"application/json"}});
  }
});