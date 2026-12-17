// One place that turns quiz seeds and feed answers into the 12 issue scores.
// 0 is the most conservative, 100 is the most progressive.
//
// The response weights and the 10-answer cutoff already lived in
// pages/api/belief-question.js (seed weight = max(0, 10 - answer count)).
// At 10 answers the quiz weight is 0, so the feed answers outweigh the quiz.
// Below 10 they are blended. With no answers, the quiz score is kept.
// With answers and no quiz, the answers stand on their own.

"use strict";

const DIMENSIONS = [
  "economic",
  "healthcare",
  "climate",
  "criminal",
  "immigration",
  "foreign",
  "education",
  "freedom",
  "guns",
  "housing",
  "tech",
  "voting",
];

const RESPONSE_SCORES = {
  strongly_agree: 15,
  agree: 8,
  neutral: 0,
  disagree: -8,
  strongly_disagree: -15,
};

const QUIZ_OUTWEIGHED_AT = 10;
const RESPONSE_VALUES = Object.keys(RESPONSE_SCORES);

function columnFor(dimension) {
  return `score_${dimension}`;
}

function clampScore(value) {
  const n = Math.round(Number(value));
  if (Number.isNaN(n)) return null;
  return Math.max(0, Math.min(100, n));
}

function responseDelta(response) {
  if (!Object.prototype.hasOwnProperty.call(RESPONSE_SCORES, response)) return null;
  return RESPONSE_SCORES[response];
}

function blendDimension({ quizScore = null, deltas = [] } = {}) {
  const answers = (Array.isArray(deltas) ? deltas : []).filter(
    (value) => typeof value === "number" && !Number.isNaN(value)
  );
  const count = answers.length;
  const quiz = quizScore == null || quizScore === "" ? null : clampScore(quizScore);
  if (count === 0) return quiz;

  const beliefAvg = answers.reduce((sum, value) => sum + value, 0) / count;
  const hasQuiz = quiz != null;
  const seedNormalized = hasQuiz ? ((quiz - 50) / 50) * 20 : 0;
  const seedWeight = hasQuiz ? Math.max(0, QUIZ_OUTWEIGHED_AT - count) : 0;
  const beliefWeight = count;
  const blended = (seedNormalized * seedWeight + beliefAvg * beliefWeight) / (seedWeight + beliefWeight);
  return clampScore((blended / 20) * 50 + 50);
}

function scoreProfile({ quizScores = null, answersByDimension = null } = {}) {
  const scores = {};
  for (const dimension of DIMENSIONS) {
    const score = blendDimension({
      quizScore: quizScores ? quizScores[dimension] : null,
      deltas: answersByDimension ? answersByDimension[dimension] : [],
    });
    if (score != null) scores[dimension] = score;
  }
  return scores;
}

function quizScoresFromRow(row) {
  if (!row) return null;
  const scores = {};
  for (const dimension of DIMENSIONS) {
    const value = row[columnFor(dimension)];
    if (value == null || value === "") continue;
    const score = clampScore(value);
    if (score == null) continue;
    scores[dimension] = score;
  }
  return Object.keys(scores).length ? scores : null;
}

// Profile columns are the stored output of scoreProfile. Readers use this
// instead of reading the quiz row or treating a missing score as 50.
function userDimensionScores(profile) {
  return quizScoresFromRow(profile);
}

function hasDimensionScores(profile) {
  return userDimensionScores(profile) != null;
}

function deltasFromResponses(rows) {
  const byDimension = {};
  for (const row of rows || []) {
    const dimension = row.dimension || row.questions?.dimension;
    const delta = responseDelta(row.response);
    if (!dimension || delta == null || !DIMENSIONS.includes(dimension)) continue;
    if (!byDimension[dimension]) byDimension[dimension] = [];
    byDimension[dimension].push(delta);
  }
  return byDimension;
}

function scoreColumns(scores) {
  const updates = {};
  for (const [dimension, score] of Object.entries(scores || {})) {
    if (!DIMENSIONS.includes(dimension) || score == null) continue;
    updates[columnFor(dimension)] = score;
  }
  return updates;
}

module.exports = {
  DIMENSIONS,
  RESPONSE_SCORES,
  RESPONSE_VALUES,
  QUIZ_OUTWEIGHED_AT,
  columnFor,
  clampScore,
  responseDelta,
  blendDimension,
  scoreProfile,
  quizScoresFromRow,
  userDimensionScores,
  hasDimensionScores,
  deltasFromResponses,
  scoreColumns,
};
