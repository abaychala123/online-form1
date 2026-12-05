document.addEventListener("DOMContentLoaded", () => {
  const client = window.supabaseClient;
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const msg = (id, text) => document.getElementById(id).textContent = text;
  if (!window.isSupabaseConfigured()) {
    msg("login-error", "First configure your Supabase URL and anon/publishable key in js/config.js.");
  }
  client.auth.getSession().then(({data}) => { if (data.session) location.replace("app.html"); });
  loginForm.addEventListener("submit", async e => {
    e.preventDefault(); msg("login-error", "");
    if (!window.isSupabaseConfigured()) return msg("login-error", "Configure Supabase in js/config.js first.");
    const identity = document.getElementById("login-identity").value.trim();
    const password = document.getElementById("login-password").value;
    const button = loginForm.querySelector("button[type=submit]"); button.disabled = true; button.textContent = "Logging in…";
    try {
      let result;
      if (identity.includes("@")) {
        result = await client.auth.signInWithPassword({email: identity, password});
      } else {
        const {data, error} = await client.functions.invoke("username-login", {body: {username: identity, password}});
        if (error) throw error;
        if (!data?.access_token || !data?.refresh_token) throw new Error(data?.error || "Invalid username or password.");
        result = await client.auth.setSession({access_token: data.access_token, refresh_token: data.refresh_token});
      }
      if (result.error) throw result.error;
      location.href = "app.html";
    } catch (error) { msg("login-error", error.message || "Unable to log in. Check your details and try again."); }
    finally { button.disabled = false; button.textContent = "Log in"; }
  });
  registerForm.addEventListener("submit", async e => {
    e.preventDefault(); msg("register-error", "");
    if (!window.isSupabaseConfigured()) return msg("register-error", "Configure Supabase in js/config.js first.");
    const username = document.getElementById("register-username").value.trim().toLowerCase();
    const email = document.getElementById("register-email").value.trim().toLowerCase();
    const password = document.getElementById("register-password").value;
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return msg("register-error", "Username must be 3–24 letters, numbers or underscores.");
    const button = registerForm.querySelector("button[type=submit]"); button.disabled = true; button.textContent = "Creating account…";
    try {
      const {data: available, error: checkError} = await client.rpc("is_username_available", {wanted_username: username});
      if (checkError) throw checkError;
      if (!available) throw new Error("That username is already taken.");
      const {data, error} = await client.auth.signUp({email, password, options: {data: {username, full_name: username}}});
      if (error) throw error;
      if (data.session) location.href = "app.html";
      else msg("register-error", "Account created. Check your email to confirm your address, then log in.");
    } catch (error) { msg("register-error", error.message || "Registration failed."); }
    finally { button.disabled = false; button.textContent = "Create account"; }
  });
});