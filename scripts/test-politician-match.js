// node scripts/test-politician-match.js

const assert = require("assert");
const {
  politicianMatchPercent,
  sharedPillars,
  politicianScoresFromRow,
} = require("../lib/politicianMatch");
const {
  resolvePillarRecord,
  matchingVoteScores,
  MIN_VOTE_COUNT,
  LIMITED_RECORD,
} = require("../lib/pillarScores");
const {
  scorePoliticianVotes,
  classifyVote,
  billPole,
  isPassageVote,
} = require("../lib/pillarVoteScore");

function matchChecks() {
  const user = {
    economic: 80, healthcare: 70, climate: 90, criminal: 60,
    immigration: 55, foreign: 40, education: 75, freedom: 65,
    guns: 85, housing: 70, tech: 60, voting: 80,
  };
  const same = { ...user };
  assert.strictEqual(politicianMatchPercent(user, same), 100);

  const zeros = Object.fromEntries(Object.keys(user).map((k) => [k, 0]));
  const hundreds = Object.fromEntries(Object.keys(user).map((k) => [k, 100]));
  assert.strictEqual(politicianMatchPercent(zeros, hundreds), 0);

  const fourOnly = { climate: 90, economic: 80, education: 75, guns: 85 };
  const fourMatch = politicianMatchPercent(user, fourOnly);
  assert.strictEqual(fourMatch, 100);
  assert.strictEqual(sharedPillars(user, fourOnly).length, 4);

  const row = { score_climate: 10, score_economic: 20 };
  assert.deepStrictEqual(politicianScoresFromRow(row), { economic: 20, climate: 10 });
  assert.strictEqual(politicianMatchPercent(user, row) != null, true);
  assert.strictEqual(politicianMatchPercent(null, user), null);
  assert.strictEqual(politicianMatchPercent(user, {}), null);
}

function fallbackChecks() {
  const politician = { score_climate: 88, score_guns: 12 };
  const legacy = resolvePillarRecord(politician, []);
  assert.strictEqual(legacy.source, "legacy");
  assert.strictEqual(legacy.voteScores.climate, 88);
  assert.strictEqual(legacy.pillars.healthcare.voteDisplay, LIMITED_RECORD);

  const live = resolvePillarRecord(politician, [
    { pillar: "climate", vote_score: 40, vote_count: 8, rhetoric_score: 90, rhetoric_count: 2 },
    { pillar: "guns", vote_score: 70, vote_count: 1, rhetoric_score: null, rhetoric_count: 0 },
  ]);
  assert.strictEqual(live.source, "pillar_scores");
  assert.strictEqual(live.voteScores.climate, 40);
  assert.strictEqual(live.pillars.guns.voteLimited, true);
  assert.ok(live.pillars.guns.vote_count < MIN_VOTE_COUNT);
  assert.strictEqual(live.pillars.climate.gap_score, 50);

  const matchBag = matchingVoteScores(politician, [
    { pillar: "climate", vote_score: 40, vote_count: 8, rhetoric_score: 90, rhetoric_count: 2 },
  ]);
  assert.strictEqual(matchBag.climate, 40);
}

function voteScoreChecks() {
  assert.strictEqual(isPassageVote("On Motion to Recommit"), false);
  assert.strictEqual(isPassageVote("On Passage"), true);
  assert.strictEqual(billPole("climate", "Clean energy tax credit expansion"), "high");
  assert.strictEqual(
    billPole("climate", "Providing for congressional disapproval of the rule relating to greenhouse emissions standards"),
    "low"
  );

  const classified = classifyVote({
    question: "On Passage",
    billTitle: "Background Check Expansion Act",
    pillars: ["guns"],
  });
  assert.strictEqual(classified[0].pole, "high");

  const votes = [
    { politician_id: "a", bill_id: "HR 1", vote_date: "2026-01-01", how_voted: "Yea", bill_name: "On Passage", official_title: "Background Check Expansion Act", issue_tags: ["guns"] },
    { politician_id: "a", bill_id: "HR 1", vote_date: "2026-01-01", how_voted: "Yea", bill_name: "On Passage", official_title: "Background Check Expansion Act", issue_tags: ["guns"] },
    { politician_id: "a", bill_id: "HR 2", vote_date: "2026-02-01", how_voted: "Yea", bill_name: "On Passage", official_title: "Safe Storage and Gun Safety Act", issue_tags: ["guns"] },
    { politician_id: "a", bill_id: "HR 3", vote_date: "2026-03-01", how_voted: "Nay", bill_name: "On Passage", official_title: "Concealed Carry Reciprocity Act", issue_tags: ["guns"] },
    { politician_id: "a", bill_id: "HR 4", vote_date: "2026-04-01", how_voted: "Yea", bill_name: "On Motion to Recommit", official_title: "Background Check Expansion Act", issue_tags: ["guns"] },
  ];
  const scored = scorePoliticianVotes(votes);
  assert.strictEqual(scored.guns.vote_count, 3);
  assert.strictEqual(scored.guns.vote_score, 100);
  assert.strictEqual(scored.climate.limited, true);
  assert.strictEqual(scored.climate.vote_score, null);
}

matchChecks();
fallbackChecks();
voteScoreChecks();
console.log("politician match tests passed");
