// Split a member's recorded committee money into small-dollar, PAC,
// outside, and undisclosed buckets. Individual FEC contributions are
// not stored, so small-dollar means committee gifts averaging under $200.

"use strict";

const SMALL_DOLLAR_AVERAGE = 200;

function averageGift(row) {
  const amount = Number(row.total_amount) || 0;
  const count = Number(row.contribution_count) || 0;
  if (count <= 0) return amount;
  return amount / count;
}

function bucketFor(row, kind) {
  if (kind === "super_pac" || kind === "independent_expenditure") return "outside";
  if (kind === "party") return "party";
  if (kind === "undisclosed") return "undisclosed";
  if (!kind) return "unclassified";
  if (averageGift(row) < SMALL_DOLLAR_AVERAGE) return "smallDollar";
  return "pac";
}

function splitMemberMoney(rows, kinds = new Map()) {
  const split = { smallDollar: 0, pac: 0, party: 0, outside: 0, undisclosed: 0, unclassified: 0, total: 0 };
  for (const row of rows || []) {
    const outside = Number(row.outside_amount) || 0;
    const party = Number(row.party_amount) || 0;
    const direct = Number(row.direct_amount) || 0;
    if (outside > 0 || party > 0 || direct > 0) {
      if (outside > 0) split.outside += outside;
      if (party > 0) split.party += party;
      if (direct > 0) {
        const bucket = averageGift({ total_amount: direct, contribution_count: row.contribution_count }) < SMALL_DOLLAR_AVERAGE
          ? "smallDollar"
          : "pac";
        split[bucket] += direct;
      }
      split.total += outside + party + direct;
      continue;
    }
    const amount = Number(row.total_amount) || 0;
    if (amount <= 0) continue;
    const pacId = String(row.pac_id || "").toUpperCase();
    const kind = kinds.get(pacId) || null;
    const bucket = bucketFor(row, kind);
    split[bucket] += amount;
    split.total += amount;
  }
  return split;
}

module.exports = { SMALL_DOLLAR_AVERAGE, splitMemberMoney, averageGift, bucketFor };
