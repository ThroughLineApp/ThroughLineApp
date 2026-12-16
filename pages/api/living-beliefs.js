// Living Beliefs: prompts tied to a topic or issue, answered in the feed.
// News-to-prompt generation is not implemented. Do not add an AI call here.
// TODO: when a breaking-news item should become a prompt, insert a
// position_prompts row from a separate job. This route only reads and saves.

import { createClient } from "@supabase/supabase-js";
import beliefSave from "../../lib/beliefSave";
import beliefScoring from "../../lib/beliefScoring";

const { recomputeUserScores } = beliefSave;
const { RESPONSE_VALUES } = beliefScoring;

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const WINDOW_MS = 10 * 60 * 1000;
const MAX_SAVES = 20;
const recentSaves = new Map();

function withinRateLimit(userId) {
  const now = Date.now();
  const recent = (recentSaves.get(userId) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_SAVES) {
    recentSaves.set(userId, recent);
    return false;
  }
  recent.push(now);
  recentSaves.set(userId, recent);
  return true;
}

async function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

function missingTable(error) {
  const message = error?.message || "";
  return error?.code === "42P01" || error?.code === "PGRST205" || /does not exist|schema cache/i.test(message);
}

function isActive(row) {
  if (!row) return false;
  if (row.active === false || row.is_active === false) return false;
  if (typeof row.status === "string" && row.status.toLowerCase() !== "active") return false;
  return true;
}

function promptView(row) {
  const text = row.prompt_text || row.question_text || row.question || row.text || row.body || null;
  const dimension = row.dimension || row.issue || null;
  const topic = row.topic || row.news_topic || null;
  const id = row.id || row.prompt_id || null;
  if (!id || !text) return null;
  return { id, prompt_text: text, dimension, topic };
}

export default async function handler(req, res) {
  const user = await userFromRequest(req);
  if (!user) return res.status(401).json({ error: "Sign in required" });

  if (req.method === "GET") {
    const prompts = await supabase.from("position_prompts").select("*").limit(40);
    if (prompts.error) {
      if (missingTable(prompts.error)) return res.status(200).json({ prompt: null });
      console.error("living-beliefs GET error:", prompts.error.message);
      return res.status(500).json({ error: "Could not load prompts." });
    }
    const answered = await supabase
      .from("user_positions")
      .select("*")
      .eq("user_id", user.id);
    const seen = new Set();
    if (!answered.error) {
      for (const row of answered.data || []) {
        if (row.prompt_id) seen.add(String(row.prompt_id));
        if (row.position_prompt_id) seen.add(String(row.position_prompt_id));
      }
    }
    const wantDimension = typeof req.query.dimension === "string" ? req.query.dimension : "";
    const wantTopic = typeof req.query.topic === "string" ? req.query.topic : "";
    const match = (prompts.data || [])
      .filter(isActive)
      .map(promptView)
      .filter(Boolean)
      .find((prompt) => {
        if (seen.has(String(prompt.id))) return false;
        if (wantDimension && prompt.dimension && prompt.dimension !== wantDimension) return false;
        if (wantTopic && prompt.topic && prompt.topic !== wantTopic) return false;
        return true;
      }) || null;
    return res.status(200).json({ prompt: match });
  }

  if (req.method === "POST") {
    if (!withinRateLimit(user.id)) {
      return res.status(429).json({ error: "Too many answers. Try again in a few minutes." });
    }
    const { prompt_id, response, dimension } = req.body || {};
    if (!prompt_id || !response) {
      return res.status(400).json({ error: "Missing prompt_id or response" });
    }
    if (!RESPONSE_VALUES.includes(response)) {
      return res.status(400).json({ error: "Invalid response value" });
    }
    const { error } = await supabase
      .from("user_positions")
      .upsert(
        {
          user_id: user.id,
          prompt_id,
          response,
          dimension: dimension || null,
          answered_at: new Date().toISOString(),
        },
        { onConflict: "user_id,prompt_id" }
      );
    if (error) {
      console.error("living-beliefs POST error:", error.message);
      return res.status(500).json({ error: "Could not save this answer." });
    }
    const scored = await recomputeUserScores(supabase, user.id);
    if (scored.error) {
      console.error("living-beliefs recompute error:", scored.error);
    }
    return res.status(200).json({ success: true });
  }

  return res.status(405).end();
}
