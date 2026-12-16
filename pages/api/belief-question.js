// pages/api/belief-question.js
import { createClient } from "@supabase/supabase-js";
import beliefSave from "../../lib/beliefSave";

const { saveBeliefAnswer, recomputeUserScores } = beliefSave;

// This route did not have a rate limit. Answers are capped the same way as
// the other session routes: one server process, not a shared counter.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_SAVES = 30;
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

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// The service role bypasses row level security, so the caller has to be the
// signed-in user. A user id in the query or body is not proof of identity.
async function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export default async function handler(req, res) {
  if (req.method === "GET") {
    const user = await userFromRequest(req);
    const requestedId = typeof req.query.user_id === "string" ? req.query.user_id : "";
    // Ignore a user id that does not match the session so one person cannot
    // read someone else's answered questions.
    const user_id = user && (!requestedId || requestedId === user.id) ? user.id : null;

    let answeredIds = [];
    let lastAnsweredQuestionId = null;

    if (user_id) {
      const { data: answered, error: answeredError } = await supabase
        .from("user_question_responses")
        .select("question_id, answered_at")
        .eq("user_id", user_id)
        .order("answered_at", { ascending: false, nullsFirst: false });

      if (answeredError) {
        console.error("belief-question GET error (answered):", answeredError.message);
        return res.status(500).json({ error: answeredError.message });
      }

      answeredIds = (answered || []).map((r) => r.question_id);
      lastAnsweredQuestionId = answered?.[0]?.question_id ?? null;
    }

    if (lastAnsweredQuestionId) {
      const { data: lastQ } = await supabase
        .from("questions")
        .select("id, difficulty")
        .eq("id", lastAnsweredQuestionId)
        .single();

      if (lastQ?.difficulty === "basic") {
        const { data: followUps } = await supabase
          .from("questions")
          .select("id, question_text, category, sub_issue, dimension, difficulty")
          .eq("follow_up_to", lastAnsweredQuestionId)
          .limit(1);

        const followUp = followUps?.[0] ?? null;
        if (followUp && !answeredIds.includes(followUp.id)) {
          return res.status(200).json({ question: followUp });
        }
      }
    }

    const { prefer_dimension } = req.query;

    const tryFetch = async (dimFilter) => {
      let q = supabase
        .from("questions")
        .select("id, question_text, category, sub_issue, dimension, difficulty")
        .eq("difficulty", "basic")
        .order("dimension", { ascending: true })
        .limit(1);
      if (dimFilter) q = q.eq("dimension", dimFilter);
      if (answeredIds.length > 0) q = q.not("id", "in", `(${answeredIds.join(",")})`);
      const { data, error } = await q;
      if (error) throw error;
      return data?.[0] || null;
    };

    try {
      let question = null;
      if (prefer_dimension) {
        question = await tryFetch(prefer_dimension);
      }
      if (!question) {
        question = await tryFetch(null);
      }
      return res.status(200).json({ question });
    } catch (qError) {
      console.error("belief-question GET error (questions):", qError.message);
      return res.status(500).json({ error: qError.message });
    }
  }

  if (req.method === "POST") {
    const user = await userFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: "Sign in required" });
    }

    if (!withinRateLimit(user.id)) {
      return res.status(429).json({ error: "Too many answers. Try again in a few minutes." });
    }

    // user_id in the body is ignored. user.id is the session user.
    const { question_id, response, recompute } = req.body || {};
    if (recompute === true) {
      const scored = await recomputeUserScores(supabase, user.id);
      if (scored.error) {
        console.error("belief-question recompute error:", scored.error);
        return res.status(500).json({ error: scored.error });
      }
      return res.status(200).json({ success: true });
    }

    const result = await saveBeliefAnswer(supabase, {
      userId: user.id,
      questionId: question_id,
      response,
    });
    if (result.status >= 500) {
      console.error("belief-question POST error:", result.body.error);
      return res.status(500).json({ error: "Could not save this answer." });
    }
    return res.status(result.status).json(result.body);
  }

  return res.status(405).end();
}
