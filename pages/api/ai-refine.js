import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Same session check as /api/belief-question and /api/call/save-zip.
// The service role is only used to verify the caller's access token.
async function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

// The quiz sends one short prompt and max_tokens: 400. Anything larger is refused
// before Anthropic is called. This lives in the function instance only, so a
// limit is per warm server, not a global counter.
const MAX_PROMPT_CHARS = 8000;
const MAX_MESSAGES = 4;
const MAX_TOKENS = 400;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS_PER_WINDOW = 8;
const recentCalls = new Map();

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "32kb",
    },
  },
};

function promptChars(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return null;
  }
  let total = 0;
  for (const message of messages) {
    if (!message || typeof message.content !== "string") return null;
    total += message.content.length;
  }
  return total;
}

function withinRateLimit(userId) {
  const now = Date.now();
  const recent = (recentCalls.get(userId) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_CALLS_PER_WINDOW) {
    recentCalls.set(userId, recent);
    return false;
  }
  recent.push(now);
  recentCalls.set(userId, recent);
  if (recentCalls.size > 500) {
    for (const [id, times] of recentCalls) {
      const fresh = times.filter((t) => now - t < WINDOW_MS);
      if (fresh.length === 0) recentCalls.delete(id);
      else recentCalls.set(id, fresh);
    }
  }
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const user = await userFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Sign in required" });
  }

  const body = req.body || {};
  const chars = promptChars(body.messages);
  if (chars == null || chars > MAX_PROMPT_CHARS) {
    return res.status(400).json({ error: "Prompt is missing or too long" });
  }
  if (typeof body.model !== "string" || body.model.length === 0 || body.model.length > 80) {
    return res.status(400).json({ error: "Invalid model" });
  }

  if (!withinRateLimit(user.id)) {
    return res.status(429).json({ error: "Too many refinements. Try again in a few minutes." });
  }

  const maxTokens = Number(body.max_tokens);
  const cappedTokens = Number.isFinite(maxTokens) && maxTokens > 0
    ? Math.min(Math.floor(maxTokens), MAX_TOKENS)
    : MAX_TOKENS;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: body.model,
        max_tokens: cappedTokens,
        messages: body.messages,
      }),
    });
    const data = await response.json();
    res.status(200).json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
