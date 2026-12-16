// Server-side save and rescore for daily questions.
// The session user id is the only user id this accepts.

"use strict";

const {
  DIMENSIONS,
  RESPONSE_VALUES,
  columnFor,
  scoreProfile,
  quizScoresFromRow,
  deltasFromResponses,
  scoreColumns,
} = require("./beliefScoring");

const QUIZ_COLUMNS = ["quiz_level", ...DIMENSIONS.map(columnFor)].join(",");

async function loadDailyAnswers(supabase, userId) {
  const { data, error } = await supabase
    .from("user_question_responses")
    .select("response, questions(dimension)")
    .eq("user_id", userId);
  if (error) return { error: error.message, rows: [] };
  return {
    rows: (data || []).map((row) => ({
      response: row.response,
      dimension: row.questions?.dimension,
    })),
  };
}

async function loadLivingAnswers(supabase, userId) {
  const { data, error } = await supabase
    .from("user_positions")
    .select("response, dimension")
    .eq("user_id", userId);
  if (error || !data) return [];
  return data;
}

async function loadQuizSeed(supabase, userId) {
  const { data, error } = await supabase
    .from("quiz_results")
    .select(QUIZ_COLUMNS)
    .eq("user_id", userId)
    .order("quiz_level", { ascending: false })
    .limit(1);
  if (error) return null;
  return quizScoresFromRow(data?.[0] || null);
}

async function recomputeUserScores(supabase, userId, extraRows = []) {
  const daily = await loadDailyAnswers(supabase, userId);
  if (daily.error) return { error: daily.error };
  const living = await loadLivingAnswers(supabase, userId);
  const quizScores = await loadQuizSeed(supabase, userId);
  const scores = scoreProfile({
    quizScores,
    answersByDimension: deltasFromResponses(daily.rows.concat(living, extraRows)),
  });
  const updates = scoreColumns(scores);
  if (Object.keys(updates).length === 0) return { scores };

  const updated = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", userId)
    .select("id");
  if (updated.error) return { error: updated.error.message, scores };
  if (!updated.data || updated.data.length === 0) {
    const inserted = await supabase.from("profiles").insert({
      id: userId,
      quiz_level: 0,
      ...updates,
    });
    if (inserted.error) return { error: inserted.error.message, scores };
  }
  return { scores };
}

async function saveBeliefAnswer(supabase, { userId, questionId, response, now } = {}) {
  if (!userId) return { status: 401, body: { error: "Sign in required" } };
  if (!questionId || !response) {
    return { status: 400, body: { error: "Missing question_id or response" } };
  }
  if (!RESPONSE_VALUES.includes(response)) {
    return { status: 400, body: { error: "Invalid response value" } };
  }

  const { error } = await supabase
    .from("user_question_responses")
    .upsert(
      {
        user_id: userId,
        question_id: questionId,
        response,
        answered_at: typeof now === "function" ? now() : new Date().toISOString(),
      },
      { onConflict: "user_id,question_id" }
    );
  if (error) return { status: 500, body: { error: error.message } };

  const scored = await recomputeUserScores(supabase, userId);
  if (scored.error) {
    return { status: 500, body: { error: scored.error, saved: true } };
  }
  return { status: 200, body: { success: true } };
}

module.exports = {
  loadDailyAnswers,
  loadQuizSeed,
  recomputeUserScores,
  saveBeliefAnswer,
};
