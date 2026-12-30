const assert = require("assert");
const { donorInterestVote, donorInterestAlignment, donorInterestRecord } = require("../lib/donorBillMatch");
const { disambiguateShortTitles } = require("../lib/billTitleView");

const examples = [
  {
    name: "Moreno CLARITY cloture",
    input: { industry: "crypto", bill_id: "HR 3633", bill_title: "Digital Asset Market Clarity Act", vote_question: "Motion to Invoke Cloture: Motion to Proceed to H.R. 3633" },
    vote: "Yea",
    interest: "Yea",
  },
  {
    name: "Cuellar NDAA",
    input: { industry: "defense", bill_id: "HR 8800", bill_title: "National Defense Authorization Act for Fiscal Year 2027", vote_question: "On Passage of H.R. 8800" },
    vote: "Yea",
    interest: "Yea",
  },
  {
    name: "Barrasso SJRES 188",
    input: { industry: "oil_gas", bill_id: "SJRES 188", bill_title: "Disapproval of EPA repeal of coal and oil power plant emission standards", vote_question: "Motion to Proceed to S.J.Res. 188" },
    vote: "Nay",
    interest: "Nay",
  },
  {
    name: "Gallego SJRES 3",
    input: { industry: "crypto", bill_id: "SJRES 3", bill_title: "Disapproval of the IRS rule on digital asset broker reporting", vote_question: "On Passage of S.J.Res. 3" },
    vote: "Yea",
    interest: "Yea",
  },
  {
    name: "Graham Iran discharge",
    input: { industry: "defense", bill_id: "SJRES 163", bill_title: "Remove U.S. forces from hostilities with Iran", vote_question: "Motion to Discharge S. J. Res. 163" },
    vote: "Nay",
    interest: "Nay",
  },
];

for (const example of examples) {
  const interest = donorInterestVote(example.input);
  assert.strictEqual(interest, example.interest, example.name);
  const aligned = donorInterestAlignment(example.vote, interest);
  assert.strictEqual(aligned.label, "Voted with donor's interest", example.name);
  const record = donorInterestRecord({ ...example.input, how_voted: example.vote });
  assert.strictEqual(record.donor_interest_vote, "with", example.name);
  assert.ok(record.donor_interest_rule && record.donor_interest_rule !== "unknown", example.name);
}

assert.strictEqual(donorInterestRecord({
  industry: "crypto",
  bill_id: "HR 3633",
  bill_title: "Digital Asset Market Clarity Act",
  vote_question: "On Passage of H.R. 3633",
  how_voted: "Yea",
}).donor_interest_rule, "override:HR 3633:crypto");
assert.strictEqual(donorInterestRecord({
  industry: "defense",
  bill_id: "SJRES 163",
  bill_title: "Remove U.S. forces from hostilities with Iran",
  vote_question: "Motion to Discharge S. J. Res. 163",
  how_voted: "Yea",
}).donor_interest_vote, "against");

const shared = disambiguateShortTitles([
  { shortTitle: "Remove U.S. forces from hostilities with Iran", bill_id: "SJRES 163" },
  { shortTitle: "Remove U.S. forces from hostilities with Iran", bill_id: "SJRES 188" },
  { shortTitle: "Bank supervision technology act", bill_id: "HR 1" },
]);
assert.strictEqual(shared[0].displayTitle, "Remove U.S. forces from hostilities with Iran (S.J.Res. 163)");
assert.strictEqual(shared[1].displayTitle, "Remove U.S. forces from hostilities with Iran (S.J.Res. 188)");
assert.strictEqual(shared[2].displayTitle, "Bank supervision technology act");

assert.strictEqual(donorInterestVote({
  industry: "defense",
  bill_id: "HR 1346",
  bill_title: "Clean Air Act ethanol waiver",
  vote_question: "On Motion to Recommit: HR 1346",
}), "unknown");
assert.strictEqual(donorInterestAlignment("Yea", "Nay").label, "Voted against donor's interest");
assert.strictEqual(donorInterestAlignment("Yea", "unknown").tone, "neutral");
assert.strictEqual(donorInterestAlignment("Yea", "unknown").label, "Donor interest unclear");
assert.ok(!/red|yellow|green/i.test(donorInterestAlignment("Yea", "Yea").label));

const fs = require("fs");
const path = require("path");
const finishSql = fs.readFileSync(path.join(__dirname, "..", "supabase/migrations/20261230130000_preserve_donor_interest.sql"), "utf8");
assert.ok(finishSql.includes("matched_feed_interest_keep"));
assert.ok(finishSql.includes("donor_interest_vote"));
assert.ok(finishSql.includes("refresh_matched_feed_finish"));
assert.ok(!finishSql.includes("donor_interest_vote = NULL"));

console.log("donor interest tests passed");
