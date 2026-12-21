// Resolve 12-pillar vote and rhetoric scores for display and matching.
//
// politician_pillar_scores is the live record when rows exist.
// Until that table is backfilled, fall back to politicians.score_* so
// production pages keep working. A numeric vote score is shown only
// when vote_count meets the threshold; otherwise the pillar is a
// limited record.

"use strict";

const { DIMENSIONS, readScore } = require("./politicianMatch");

const MIN_VOTE_COUNT = 3;
const MIN_RHETORIC_COUNT = 1;
const LIMITED_RECORD = "Limited record";

function clampScore(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

function emptyPillar(pillar) {
  return {
    pillar,
    rhetoric_score: null,
    rhetoric_count: 0,
    vote_score: null,
    vote_count: 0,
    gap_score: null,
    voteLimited: true,
    rhetoricLimited: true,
    voteDisplay: LIMITED_RECORD,
    rhetoricDisplay: LIMITED_RECORD,
  };
}

function gapBetween(rhetoric, vote) {
  if (rhetoric == null || vote == null) return null;
  return Math.round(Math.abs(rhetoric - vote) * 10) / 10;
}

function fromLegacyPolitician(politician) {
  const pillars = {};
  for (const pillar of DIMENSIONS) {
    const vote = clampScore(readScore(politician, pillar));
    pillars[pillar] = {
      ...emptyPillar(pillar),
      vote_score: vote,
      vote_count: vote == null ? 0 : MIN_VOTE_COUNT,
      voteLimited: vote == null,
      voteDisplay: vote == null ? LIMITED_RECORD : String(Math.round(vote)),
    };
  }
  return {
    source: "legacy",
    pillars,
    voteScores: voteScoreMap(pillars),
    rhetoricScores: {},
  };
}

function voteScoreMap(pillars) {
  const scores = {};
  for (const pillar of DIMENSIONS) {
    const row = pillars[pillar];
    if (!row || row.voteLimited || row.vote_score == null) continue;
    scores[pillar] = row.vote_score;
  }
  return scores;
}

function rhetoricScoreMap(pillars) {
  const scores = {};
  for (const pillar of DIMENSIONS) {
    const row = pillars[pillar];
    if (!row || row.rhetoricLimited || row.rhetoric_score == null) continue;
    scores[pillar] = row.rhetoric_score;
  }
  return scores;
}

function fromPillarRows(rows) {
  const byPillar = new Map();
  for (const row of rows || []) {
    const pillar = String(row.pillar || "").trim().toLowerCase();
    if (!DIMENSIONS.includes(pillar)) continue;
    byPillar.set(pillar, row);
  }

  const pillars = {};
  for (const pillar of DIMENSIONS) {
    const row = byPillar.get(pillar);
    if (!row) {
      pillars[pillar] = emptyPillar(pillar);
      continue;
    }
    const voteCount = Number(row.vote_count) || 0;
    const rhetoricCount = Number(row.rhetoric_count) || 0;
    const voteScore = clampScore(row.vote_score);
    const rhetoricScore = clampScore(row.rhetoric_score);
    const voteLimited = voteCount < MIN_VOTE_COUNT || voteScore == null;
    const rhetoricLimited = rhetoricCount < MIN_RHETORIC_COUNT || rhetoricScore == null;
    const vote = voteLimited ? null : voteScore;
    const rhetoric = rhetoricLimited ? null : rhetoricScore;
    pillars[pillar] = {
      pillar,
      rhetoric_score: rhetoric,
      rhetoric_count: rhetoricCount,
      vote_score: vote,
      vote_count: voteCount,
      gap_score: gapBetween(rhetoric, vote),
      voteLimited,
      rhetoricLimited,
      voteDisplay: voteLimited ? LIMITED_RECORD : String(Math.round(vote)),
      rhetoricDisplay: rhetoricLimited ? LIMITED_RECORD : String(Math.round(rhetoric)),
    };
  }

  return {
    source: "pillar_scores",
    pillars,
    voteScores: voteScoreMap(pillars),
    rhetoricScores: rhetoricScoreMap(pillars),
  };
}

function resolvePillarRecord(politician, pillarRows) {
  if (Array.isArray(pillarRows) && pillarRows.length) {
    return fromPillarRows(pillarRows);
  }
  return fromLegacyPolitician(politician);
}

function matchingVoteScores(politician, pillarRows) {
  const resolved = resolvePillarRecord(politician, pillarRows);
  if (resolved.source === "pillar_scores") {
    const live = resolved.voteScores;
    if (Object.keys(live).length) return live;
    return require("./politicianMatch").politicianScoresFromRow(politician);
  }
  return resolved.voteScores;
}

module.exports = {
  DIMENSIONS,
  MIN_VOTE_COUNT,
  MIN_RHETORIC_COUNT,
  LIMITED_RECORD,
  gapBetween,
  fromLegacyPolitician,
  fromPillarRows,
  resolvePillarRecord,
  matchingVoteScores,
};
