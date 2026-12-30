// Shared alignment fields for feed events, landing cards, and score lookups.

"use strict";

const SCORE_FIELDS = [
  "big_money_alignment",
  "big_money_share",
  "big_money_amount",
  "recorded_money_total",
  "big_money_scored_votes",
  "big_money_basis",
  "small_donor_alignment",
  "small_donor_basis",
  "small_dollar_share",
  "small_donor_percentile",
];

const SCORE_COLUMNS = ["id", "slug", ...SCORE_FIELDS].join(", ");

function scorePatch(score = {}) {
  const patch = {};
  for (const field of SCORE_FIELDS) patch[field] = score[field] ?? null;
  return patch;
}

function hasAlignmentScores(row = {}) {
  return row.big_money_alignment != null || row.small_donor_percentile != null;
}

module.exports = {
  SCORE_FIELDS,
  SCORE_COLUMNS,
  scorePatch,
  hasAlignmentScores,
};
