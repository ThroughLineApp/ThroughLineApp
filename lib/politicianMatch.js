// One match percentage for quiz results, Explore, and politician pages.
//
// Compare every shared scored pillar among the 12 issue dimensions.
// Distance is Euclidean on the 0–100 scale. The percentage is
// 100 minus that distance as a share of the maximum possible distance
// for the pillars that were actually compared. Missing pillars are
// skipped, so a partial record still produces a score.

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

function scoreNumber(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n;
}

function readScore(bag, dimension) {
  if (!bag || !dimension) return null;
  if (Object.prototype.hasOwnProperty.call(bag, dimension)) {
    const direct = scoreNumber(bag[dimension]);
    if (direct != null) return direct;
  }
  return scoreNumber(bag[`score_${dimension}`]);
}

function sharedPillars(userScores, politicianScores) {
  const shared = [];
  for (const dimension of DIMENSIONS) {
    const user = readScore(userScores, dimension);
    const politician = readScore(politicianScores, dimension);
    if (user == null || politician == null) continue;
    shared.push({ dimension, user, politician });
  }
  return shared;
}

function politicianMatchPercent(userScores, politicianScores) {
  const shared = sharedPillars(userScores, politicianScores);
  if (!shared.length) return null;
  let sumSq = 0;
  for (const row of shared) {
    const diff = row.user - row.politician;
    sumSq += diff * diff;
  }
  const distance = Math.sqrt(sumSq);
  const maxDist = Math.sqrt(shared.length * 100 * 100);
  if (!maxDist) return null;
  return Math.round(100 - (distance / maxDist) * 100);
}

function politicianScoresFromRow(row) {
  if (!row) return null;
  const scores = {};
  let any = false;
  for (const dimension of DIMENSIONS) {
    const value = readScore(row, dimension);
    if (value == null) continue;
    scores[dimension] = value;
    any = true;
  }
  return any ? scores : null;
}

module.exports = {
  DIMENSIONS,
  readScore,
  sharedPillars,
  politicianMatchPercent,
  politicianScoresFromRow,
};
