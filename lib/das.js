// Donor Alignment Score.
// The share of a member's scored votes that matched the side where
// classified donor money on that issue sat. It is not a measure of
// donation size, and it is not proof that donations caused the votes.
//
// A vote is scored only when it has a yea or nay, an issue tag, and a
// money direction (one side of that vote has more classified dollars
// than the other). Below 10 scored votes, the score is null.
// The classified-money share is stored, and it does not blank the score.

"use strict";

const { classifyDonation } = require("./donorIndustries");

const MIN_SCORED_VOTES = 10;
const MIN_CLASSIFIED_SHARE = 0.25;
const DAS_NOTE = "This shows a match between votes and donors' interests, not proof donations caused the votes.";

function normalizePosition(position) {
  const value = String(position || "").trim().toLowerCase();
  if (value === "yea" || value === "aye" || value === "yes" || value === "y") return "yea";
  if (value === "nay" || value === "no" || value === "n") return "nay";
  return null;
}

function voteDirection(ballots) {
  let yea = 0;
  let nay = 0;
  for (const ballot of ballots || []) {
    const side = normalizePosition(ballot.position);
    const money = Number(ballot.dimensionMoney) || 0;
    if (!side || money <= 0) continue;
    if (side === "yea") yea += money;
    else nay += money;
  }
  if (yea === nay) return null;
  return yea > nay ? "yea" : "nay";
}

function classifiedShare(donations) {
  let total = 0;
  let classified = 0;
  for (const row of donations || []) {
    const amount = Number(row.amount) || 0;
    if (amount <= 0) continue;
    total += amount;
    if (row.dimension) classified += amount;
  }
  return { total, classified, share: total > 0 ? classified / total : 0 };
}

function scoreMember({ donations = [], votes = [] } = {}) {
  const money = classifiedShare(donations);
  const seen = new Set();
  let scored = 0;
  let aligned = 0;
  for (const vote of votes) {
    if (!vote || !vote.voteId || seen.has(vote.voteId)) continue;
    const side = normalizePosition(vote.position);
    if (!side || !vote.dimension || !vote.direction) continue;
    seen.add(vote.voteId);
    scored += 1;
    if (side === vote.direction) aligned += 1;
  }
  const classifiedPct = Math.round(money.share * 1000) / 10;
  // Publish the legacy score whenever the member has at least 10 scored votes.
  // The classified-money share is still stored, but it no longer blanks the score.
  const enough = scored >= MIN_SCORED_VOTES;
  return {
    donor_alignment_score: enough ? Math.round((aligned / scored) * 100) : null,
    das_scored_votes: scored,
    das_aligned_votes: aligned,
    das_classified_pct: classifiedPct,
    enough,
  };
}

function moneyByMemberDimension(members) {
  const money = new Map();
  for (const member of members) {
    for (const row of member.donations || []) {
      const dimension = classifyDonation(row);
      const amount = Number(row.amount) || 0;
      if (!dimension || amount <= 0) continue;
      const key = `${member.id}|${dimension}`;
      money.set(key, (money.get(key) || 0) + amount);
    }
  }
  return money;
}

function scoreAllMembers(members) {
  const money = moneyByMemberDimension(members);
  const groups = new Map();
  const ballots = [];
  for (const member of members) {
    for (const ballot of member.ballots || []) {
      if (!ballot.voteId || !ballot.dimension) continue;
      const row = {
        politicianId: member.id,
        voteId: String(ballot.voteId),
        position: ballot.position,
        dimension: ballot.dimension,
        dimensionMoney: money.get(`${member.id}|${ballot.dimension}`) || 0,
      };
      ballots.push(row);
      const key = `${row.voteId}|${row.dimension}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
  }
  const directions = new Map();
  for (const [key, group] of groups) directions.set(key, voteDirection(group));

  const byMember = new Map();
  for (const ballot of ballots) {
    const directed = {
      ...ballot,
      direction: directions.get(`${ballot.voteId}|${ballot.dimension}`) || null,
    };
    if (!byMember.has(ballot.politicianId)) byMember.set(ballot.politicianId, []);
    byMember.get(ballot.politicianId).push(directed);
  }

  const results = new Map();
  for (const member of members) {
    const donations = (member.donations || []).map((row) => ({
      amount: row.amount,
      dimension: classifyDonation(row),
    }));
    results.set(member.id, scoreMember({
      donations,
      votes: byMember.get(member.id) || [],
    }));
  }
  return results;
}

function dasDisplay(row) {
  const score = row?.donor_alignment_score;
  const n = row?.das_scored_votes;
  if (score == null || n == null || n < MIN_SCORED_VOTES) {
    return { ready: false, score: null, n: null, text: "Not enough data yet" };
  }
  return {
    ready: true,
    score,
    n,
    text: `Votes lined up with top donors' interests ${score}% of the time (${n} votes).`,
  };
}

function fecCommitteeUrl(pacId) {
  if (!pacId || !/^C\d{8}$/i.test(String(pacId))) return null;
  return `https://www.fec.gov/data/committee/${String(pacId).toUpperCase()}/`;
}

module.exports = {
  MIN_SCORED_VOTES,
  MIN_CLASSIFIED_SHARE,
  DAS_NOTE,
  normalizePosition,
  voteDirection,
  scoreMember,
  scoreAllMembers,
  dasDisplay,
  fecCommitteeUrl,
  classifyDonation,
};
