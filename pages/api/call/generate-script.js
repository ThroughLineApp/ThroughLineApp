// pages/api/call/generate-script.js
// POST — generates a call or email script via Claude, logs to call_actions

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const SYSTEM_PROMPT = `You are helping a constituent contact their representative.
Write a clear, respectful, and persuasive script.
Be specific about the bill. Reference the rep's actual vote if relevant.
Keep it concise — under 90 seconds to read aloud for calls,
under 200 words for emails. No filler. No generic platitudes.
Sound like a real person, not a form letter.`;

const MAX_PROMPT_CHARS = 4000;
const MAX_TOKENS = 800;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS_PER_WINDOW = 6;
const recentCalls = new Map();

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "16kb",
    },
  },
};

async function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

function bounded(value, max) {
  if (value == null) return "";
  const text = String(value);
  if (text.length > max) return null;
  return text;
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
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const user = await userFromRequest(req);
  if (!user) {
    return res.status(401).json({ error: "Sign in required" });
  }

  const body = req.body || {};
  const rep_name = bounded(body.rep_name, 120);
  const rep_party = bounded(body.rep_party, 40);
  const rep_chamber = bounded(body.rep_chamber, 40);
  const rep_phone = bounded(body.rep_phone, 40);
  const rep_contact_form = bounded(body.rep_contact_form, 300);
  const bill_title = bounded(body.bill_title, 300);
  const bill_summary = bounded(body.bill_summary, 1500);
  const how_rep_voted = bounded(body.how_rep_voted, 40);
  const user_position = bounded(body.user_position, 40);
  const user_reason = bounded(body.user_reason, 800);
  const user_name = bounded(body.user_name, 80);
  const action_type = bounded(body.action_type, 20);
  const bioguide_id = bounded(body.bioguide_id, 20);
  const bill_id = bounded(body.bill_id, 40);

  if ([
    rep_name, rep_party, rep_chamber, rep_phone, rep_contact_form,
    bill_title, bill_summary, how_rep_voted, user_position, user_reason,
    user_name, action_type, bioguide_id, bill_id,
  ].some((v) => v == null)) {
    return res.status(400).json({ error: "Prompt is missing or too long" });
  }

  // ── Validate required fields ──────────────────────────────────────────────
  if (!rep_name || !bill_title || !user_position || !action_type) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "ANTHROPIC_API_KEY not configured" });
  }

  // ── Build user prompt ─────────────────────────────────────────────────────
  const actionLabel  = action_type === "email" ? "email" : "call script";
  const contactInfo  = action_type === "call"
    ? (rep_phone ? `Phone: ${rep_phone}` : "")
    : (rep_contact_form ? `Contact form: ${rep_contact_form}` : "");

  const lines = [
    `Write a ${actionLabel} for a constituent contacting ${rep_name} (${rep_party || "?"}, ${rep_chamber || "?"}).`,
    "",
    `Bill: ${bill_title}`,
  ];
  if (bill_summary) lines.push(bill_summary);
  if (how_rep_voted) lines.push(`Rep voted: ${how_rep_voted}`);
  lines.push(`Constituent position: ${user_position} this bill`);
  if (user_reason) lines.push(`Their reason: ${user_reason}`);
  if (user_name)   lines.push(`Constituent name: ${user_name}`);
  lines.push("");

  if (action_type === "call") {
    lines.push("For a call script: format as Introduction, Issue, Ask, Close. Label each section clearly.");
  } else {
    lines.push("For an email: format as Subject line, then body with greeting, issue paragraph, ask paragraph, closing.");
  }

  if (contactInfo) lines.push(`Include ${rep_name}'s ${contactInfo} at the end.`);

  const userPrompt = lines.join("\n");
  if (userPrompt.length > MAX_PROMPT_CHARS) {
    return res.status(400).json({ error: "Prompt is missing or too long" });
  }

  if (!withinRateLimit(user.id)) {
    return res.status(429).json({ error: "Too many scripts. Try again in a few minutes." });
  }

  // ── Call Claude ───────────────────────────────────────────────────────────
  try {
    const anthropic = new Anthropic({ apiKey });
    const message = await anthropic.messages.create({
      model:      "claude-opus-4-5",
      max_tokens: MAX_TOKENS,
      system:     SYSTEM_PROMPT,
      messages:   [{ role: "user", content: userPrompt }],
    });

    const script = message.content?.[0]?.text || "";

    // Log with the signed-in user. A user id in the body is ignored.
    if (bioguide_id) {
      try {
        // Look up politician_id by bioguide_id
        const { data: pol } = await supabaseAdmin
          .from("politicians")
          .select("id")
          .eq("bioguide_id", bioguide_id)
          .single();

        if (pol?.id) {
          await supabaseAdmin.from("call_actions").insert({
            user_id: user.id,
            politician_id: pol.id,
            bill_id:       bill_id || null,
            action_type,
            created_at:    new Date().toISOString(),
          });
        }
      } catch (dbErr) {
        // Non-fatal — log but don't fail the response
        console.error("[generate-script] DB log error:", dbErr.message);
      }
    }

    return res.status(200).json({
      script,
      action_type,
      rep_phone:        rep_phone        || null,
      rep_contact_form: rep_contact_form || null,
    });
  } catch (err) {
    console.error("[generate-script] Claude error:", err.message);
    return res.status(500).json({ error: "Could not generate script" });
  }
}
