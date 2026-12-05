
 // Supabase Configuration

window.SUPABASE_URL = "https://zhffxmjirswydezlrxsq.supabase.co";

window.SUPABASE_ANON_KEY = "sb_publishable_KWxwWAx69QFcGxBEOwTb8A_bqDUVYOy";

// Initialize Supabase
window.supabaseClient = window.supabase.createClient(
    window.SUPABASE_URL,
    window.SUPABASE_ANON_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);

// Check configuration
window.isSupabaseConfigured = () =>
    Boolean(
        window.SUPABASE_URL &&
        window.SUPABASE_URL.startsWith("https://") &&
        window.SUPABASE_ANON_KEY &&
        (window.SUPABASE_ANON_KEY.startsWith("sb_publishable_") ||
         window.SUPABASE_ANON_KEY.startsWith("eyJ"))
    );

console.log("Supabase configuration loaded!");
