// node scripts/test-compare-me.js

const assert = require("assert");
const {
  youPoliticianAlignment,
  wordsVotesMatch,
  wordsVotesTone,
  missingRecordReason,
  overallWordsVotesScore,
  sortWordsVotesRows,
} = require("../lib/compareMeMath");
const fs = require("fs");
const path = require("path");

function mathChecks() {
  assert.strictEqual(wordsVotesMatch(8), 92);
  assert.strictEqual(wordsVotesMatch(16), 84);
  assert.strictEqual(wordsVotesMatch(31), 69);
  assert.strictEqual(wordsVotesTone(92).label, "Words and votes match");
  assert.strictEqual(wordsVotesTone(84).label, "Mixed");
  assert.strictEqual(wordsVotesTone(69).label, "Words contradict votes");
  assert.strictEqual(wordsVotesTone(null).tone, "gray");

  const close = youPoliticianAlignment(85, 80);
  assert.strictEqual(close.diff, 5);
  assert.strictEqual(close.tone, "green");
  const wide = youPoliticianAlignment(85, 20);
  assert.strictEqual(wide.diff, 65);
  assert.strictEqual(wide.tone, "red");
  assert.strictEqual(youPoliticianAlignment(null, 20).tone, "neutral");

  assert.strictEqual(
    missingRecordReason({ voteLimited: true, rhetoricLimited: false, vote_score: null, rhetoric_score: 70 }),
    "Votes are missing"
  );
  assert.strictEqual(
    missingRecordReason({ voteLimited: false, rhetoricLimited: true, vote_score: 70, rhetoric_score: null }),
    "Public statements are missing"
  );

  const overall = overallWordsVotesScore({
    climate: { gap_score: 48 },
    housing: { gap_score: 25 },
    tech: { gap_score: null },
  });
  assert.strictEqual(overall, 64);

  const sorted = sortWordsVotesRows([
    { pillar: "economic", gap_score: 8 },
    { pillar: "tech", gap_score: null },
    { pillar: "climate", gap_score: 48 },
    { pillar: "housing", gap_score: 25 },
  ], "gap");
  assert.deepStrictEqual(sorted.map((row) => row.pillar), ["climate", "housing", "economic", "tech"]);
}

function questionChecks() {
  const quiz = fs.readFileSync(path.join(__dirname, "..", "pages", "quiz.jsx"), "utf8");
  const copy = fs.readFileSync(path.join(__dirname, "..", "lib", "l1Questions.js"), "utf8");
  assert.match(quiz, /Your neighbor was just diagnosed with cancer/);
  assert.match(copy, /Your neighbor was just diagnosed with cancer/);
  assert.match(copy, /"score": 82/);
  assert.doesNotMatch(copy, /\b(progressive|conservative|liberal|Democrat|Republican|corrupt)\b/i);
}

mathChecks();
questionChecks();
console.log("compare me tests passed");
