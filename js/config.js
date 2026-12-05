// 1. Create a Supabase project, then paste your Project URL and publishable/anon key below.
// Never put your service_role key in browser JavaScript.
window.SUPABASE_URL = "https://YOUR_PROJECT_ID.supabase.co";
window.SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY";
window.supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});
window.isSupabaseConfigured = () =>
  !window.SUPABASE_URL.includes("YOUR_PROJECT_ID") &&
  !window.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE");
