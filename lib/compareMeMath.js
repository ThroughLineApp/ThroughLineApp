// Compare Me scoring helpers. Alignment uses numeric distance only —
// no identity labels.

"use strict";

const DIMENSION_ORDER = [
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

function finiteScore(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

function scoreDiff(a, b) {
  const left = finiteScore(a);
  const right = finiteScore(b);
  if (left == null || right == null) return null;
  return Math.round(Math.abs(left - right));
}

function youPoliticianAlignment(userScore, politicianScore) {
  const diff = scoreDiff(userScore, politicianScore);
  if (diff == null) {
    return {
      tone: "neutral",
      label: userScore == null ? "Not answered yet" : "Not enough data",
      diff: null,
    };
  }
  if (diff <= 15) return { tone: "green", label: "Close match", diff };
  if (diff <= 30) return { tone: "amber", label: "Some difference", diff };
  return { tone: "red", label: "Wide difference", diff };
}

function wordsVotesMatch(gapScore) {
  const gap = finiteScore(gapScore);
  if (gap == null) return null;
  return Math.round(100 - gap);
}

function wordsVotesTone(matchScore) {
  if (matchScore == null) {
    return { tone: "gray", label: "Not enough data" };
  }
  if (matchScore >= 85) return { tone: "green", label: "Words and votes match" };
  if (matchScore >= 70) return { tone: "amber", label: "Mixed" };
  return { tone: "red", label: "Words contradict votes" };
}

function missingRecordReason(row) {
  if (!row) return "Not enough data";
  const votesMissing = Boolean(row.voteLimited) || row.vote_score == null;
  const statementsMissing = Boolean(row.rhetoricLimited) || row.rhetoric_score == null;
  if (votesMissing && statementsMissing) return "Votes and public statements are missing";
  if (votesMissing) return "Votes are missing";
  if (statementsMissing) return "Public statements are missing";
  return "Not enough data";
}

function overallWordsVotesScore(pillars) {
  const matches = [];
  for (const pillar of DIMENSION_ORDER) {
    const row = pillars?.[pillar];
    if (!row || row.gap_score == null) continue;
    const match = wordsVotesMatch(row.gap_score);
    if (match != null) matches.push(match);
  }
  if (!matches.length) return null;
  const avg = matches.reduce((sum, value) => sum + value, 0) / matches.length;
  return Math.round(avg);
}

function sortWordsVotesRows(rows, mode) {
  const list = [...(rows || [])];
  if (mode === "all") {
    return DIMENSION_ORDER.map((pillar) => list.find((row) => row.pillar === pillar)).filter(Boolean);
  }
  return list.sort((a, b) => {
    const aGap = a.gap_score;
    const bGap = b.gap_score;
    const aMissing = aGap == null;
    const bMissing = bGap == null;
    if (aMissing && bMissing) {
      return DIMENSION_ORDER.indexOf(a.pillar) - DIMENSION_ORDER.indexOf(b.pillar);
    }
    if (aMissing) return 1;
    if (bMissing) return -1;
    if (bGap !== aGap) return bGap - aGap;
    return DIMENSION_ORDER.indexOf(a.pillar) - DIMENSION_ORDER.indexOf(b.pillar);
  });
}

function answeredCount(scores) {
  if (!scores) return 0;
  return DIMENSION_ORDER.filter((dim) => finiteScore(scores[dim]) != null).length;
}

module.exports = {
  finiteScore,
  scoreDiff,
  youPoliticianAlignment,
  wordsVotesMatch,
  wordsVotesTone,
  missingRecordReason,
  overallWordsVotesScore,
  sortWordsVotesRows,
  answeredCount,
};
