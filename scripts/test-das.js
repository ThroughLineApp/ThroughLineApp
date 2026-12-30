// node scripts/test-das.js

const assert = require("assert");
const { classifyDonation, mapOrgType, mapCatcode } = require("../lib/donorIndustries");
const { scoreAllMembers, scoreMember, dasDisplay, DAS_NOTE, MIN_SCORED_VOTES } = require("../lib/das");
const { buildMembers } = require("./recalculate-das");

function tenVotes(side) {
  return Array.from({ length: 10 }, (_, i) => ({
    voteId: `v${i}`,
    position: side,
    dimension: "healthcare",
  }));
}

function checks() {
  assert.strictEqual(mapCatcode("H4300"), "healthcare");
  assert.strictEqual(mapCatcode("H01"), "healthcare");
  assert.strictEqual(mapCatcode("NOPE"), null);
  assert.strictEqual(mapOrgType("L"), "economic");
  assert.strictEqual(mapOrgType("C"), null);
  assert.strictEqual(mapOrgType("T"), null);
  assert.strictEqual(classifyDonation({ catcode: "Q12" }), "guns");
  assert.strictEqual(classifyDonation({ dimension: "climate" }), "climate");
  assert.strictEqual(classifyDonation({ org_type: "L" }), "economic");
  assert.strictEqual(classifyDonation({ org_type: "M", dimension: "not-an-issue" }), null);

  const thinVotes = scoreMember({
    donations: [{ amount: 100, dimension: "healthcare" }],
    votes: tenVotes("yea").slice(0, 9).map((vote) => ({ ...vote, direction: "yea" })),
  });
  assert.strictEqual(thinVotes.donor_alignment_score, null);
  assert.strictEqual(thinVotes.das_scored_votes, 9);

  const thinMoney = scoreMember({
    donations: [
      { amount: 10, dimension: "healthcare" },
      { amount: 90, dimension: null },
    ],
    votes: tenVotes("yea").map((vote) => ({ ...vote, direction: "yea" })),
  });
  assert.strictEqual(thinMoney.donor_alignment_score, 100);
  assert.ok(thinMoney.das_classified_pct < 25);

  const members = [
    {
      id: "a",
      donations: [{ amount: 100, catcode: "H4300" }],
      ballots: tenVotes("yea"),
    },
    {
      id: "b",
      donations: [{ amount: 10, catcode: "H4300" }],
      ballots: tenVotes("nay"),
    },
  ];
  const scores = scoreAllMembers(members);
  assert.strictEqual(scores.get("a").donor_alignment_score, 100);
  assert.strictEqual(scores.get("b").donor_alignment_score, 0);
  assert.strictEqual(scores.get("a").das_scored_votes, MIN_SCORED_VOTES);

  const tied = scoreAllMembers([
    { id: "a", donations: [{ amount: 50, dimension: "guns" }], ballots: tenVotes("yea").map((v) => ({ ...v, dimension: "guns" })) },
    { id: "b", donations: [{ amount: 50, dimension: "guns" }], ballots: tenVotes("nay").map((v) => ({ ...v, dimension: "guns" })) },
  ]);
  assert.strictEqual(tied.get("a").das_scored_votes, 0);
  assert.strictEqual(tied.get("a").donor_alignment_score, null);

  assert.strictEqual(dasDisplay({ donor_alignment_score: 80 }).text, "Not enough data yet");
  assert.strictEqual(
    dasDisplay({ donor_alignment_score: 80, das_scored_votes: 12 }).text,
    "Votes lined up with top donors' interests 80% of the time (12 votes)."
  );
  assert.ok(DAS_NOTE.includes("not proof"));

  const unclassified = buildMembers(
    [{ id: "ernst" }],
    [{ politician_id: "ernst", total_amount: 5000, dimension: "healthcare", catcode: "", org_type: null }],
    [{ politician_id: "ernst", govtrack_vote_id: "senate-1", bill_title: "S. 1", vote_position: "Yea", voted_at: "2026-06-01" }],
    [],
  );
  assert.strictEqual(unclassified.members[0].ballots.length, 0);
  const classified = buildMembers(
    [{ id: "ernst" }],
    [{ politician_id: "ernst", total_amount: 5000, dimension: "economic", catcode: "", org_type: null }],
    [{ politician_id: "ernst", govtrack_vote_id: "senate-2", bill_title: "S. 2: Medicare drug price negotiation", vote_position: "Yea", voted_at: "2026-06-01" }],
    [{ bill_key: "119:s:2", bill_title: "Medicare drug price negotiation", policy_area: "Health", subjects: ["Medicare"], issue_tags: ["healthcare"] }],
  );
  assert.strictEqual(classified.members[0].ballots.length, 1);
  assert.strictEqual(classified.members[0].ballots[0].dimension, "healthcare");
  const otherCongress = buildMembers(
    [{ id: "ernst" }],
    [{ politician_id: "ernst", total_amount: 5000, dimension: "healthcare", catcode: "", org_type: null }],
    [{ politician_id: "ernst", govtrack_vote_id: "senate-3", bill_title: "S. 2", vote_position: "Yea", voted_at: "2024-06-01" }],
    [{ bill_key: "119:s:2", bill_title: "Medicare drug price negotiation", policy_area: "Health", subjects: ["Medicare"], issue_tags: ["healthcare"] }],
  );
  assert.strictEqual(otherCongress.members[0].ballots.length, 0);
  console.log("das tests passed");
}

checks();
