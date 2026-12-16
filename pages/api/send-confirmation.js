import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 3;
const recentSends = new Map();

async function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

function withinRateLimit(userId) {
  const now = Date.now();
  const recent = (recentSends.get(userId) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    recentSends.set(userId, recent);
    return false;
  }
  recent.push(now);
  recentSends.set(userId, recent);
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const user = await userFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Sign in required" });
  }

  // Only the signed-in user's own confirmed address. The request body
  // cannot choose a recipient.
  if (!user.email || !user.email_confirmed_at) {
    return res.status(403).json({ error: "A verified email on this account is required" });
  }

  if (!withinRateLimit(user.id)) {
    return res.status(429).json({ error: "Too many confirmation emails. Try again later." });
  }

  if (!process.env.RESEND_API_KEY) {
    return res.status(500).json({ error: "Email is not configured" });
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Throughline <noreply@throughlinenews.org>",
        to: user.email,
        subject: "Confirm your Throughline account",
        html: "<p>Welcome to Throughline.</p>",
      }),
    });

    const data = await response.json();
    console.log("send-confirmation status:", response.status);

    if (!response.ok) throw new Error(data.message || "Email send failed");
    res.status(200).json({ success: true });
  } catch (e) {
    console.error("send-confirmation error:", e.message);
    res.status(500).json({ error: "Could not send email" });
  }
}
