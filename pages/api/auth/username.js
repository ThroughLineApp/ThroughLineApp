import { createClient } from "@supabase/supabase-js";

const USERNAME_RE = /^[a-zA-Z0-9_]+$/;

function serviceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

function anonClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

function validUsername(username) {
  return (
    typeof username === "string" &&
    username.length >= 3 &&
    username.length <= 20 &&
    USERNAME_RE.test(username)
  );
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { action, username, password } = req.body ?? {};

    if (!validUsername(username)) {
      return res.status(400).json({ error: "invalid_username" });
    }

    const supabase = serviceClient();

    // Sign in with a username. The email lookup stays on the server.
    // The response is only session tokens, never the email address.
    if (action === "signin") {
      if (typeof password !== "string" || password.length < 6 || password.length > 200) {
        return res.status(400).json({ error: "invalid_credentials" });
      }

      const { data: profile, error: lookupError } = await supabase
        .from("profiles")
        .select("email")
        .ilike("username", username)
        .maybeSingle();

      if (lookupError) throw lookupError;
      if (!profile?.email) {
        return res.status(401).json({ error: "invalid_credentials" });
      }

      const { data, error: signInError } = await anonClient().auth.signInWithPassword({
        email: profile.email,
        password,
      });

      if (signInError || !data?.session) {
        return res.status(401).json({ error: "invalid_credentials" });
      }

      const session = data.session;
      return res.status(200).json({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in,
        expires_at: session.expires_at,
        token_type: session.token_type || "bearer",
      });
    }

    if (action === "check") {
      const { data, error } = await supabase
        .from("profiles")
        .select("id")
        .ilike("username", username)
        .maybeSingle();

      if (error) throw error;
      return res.status(200).json({ available: !data });
    }

    return res.status(400).json({ error: "invalid_action" });

  } catch (err) {
    console.error("[api/auth/username]", err.message);
    return res.status(500).json({ error: "Internal server error" });
  }
}
