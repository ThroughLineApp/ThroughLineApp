// node scripts/test-alignment-scores.js

const assert = require("assert");
const {
  isBigMoneyDonor,
  scoreMemberAlignment,
  alignmentView,
} = require("../lib/alignmentScores");

assert.strictEqual(isBigMoneyDonor({ organization_type: "L", total_amount: 10000, contribution_count: 2 }), false);
assert.strictEqual(isBigMoneyDonor({ organization_type: "C", total_amount: 10000, contribution_count: 2 }), true);
assert.strictEqual(isBigMoneyDonor({ donation_kind: "super_pac", total_amount: 5000, contribution_count: 1 }), true);

const sanders = scoreMemberAlignment({
  donations: [
    { pac_name: "NEA FUND", organization_type: "L", industry: "labor", total_amount: 90000, contribution_count: 10 },
    { pac_name: "AKSM UROLOGY PAC", organization_type: "C", industry: "healthcare", total_amount: 10000, contribution_count: 1 },
  ],
  votes: [],
  fec: { receipts: 1000, individual_unitemized_contributions: 660 },
});
assert.ok(sanders.big_money_alignment == null || sanders.big_money_alignment <= 20);
assert.ok(sanders.small_donor_alignment >= 60);
assert.strictEqual(sanders.small_donor_basis, "small_dollar_only");

const defenseVotes = Array.from({ length: 10 }, (_, i) => ({
  govtrack_vote_id: `ndaa-${i}`,
  bill_title: "National Defense Authorization Act for Fiscal Year 2027",
  vote_question: "On Passage",
  vote_position: "Yea",
}));
const strong = scoreMemberAlignment({
  donations: [
    { pac_name: "THE BOEING COMPANY PAC", organization_type: "C", industry: "defense", total_amount: 80000, contribution_count: 4 },
    { pac_name: "LOCAL UNION PAC", organization_type: "L", industry: "labor", total_amount: 5000, contribution_count: 2 },
  ],
  votes: defenseVotes,
  fec: { receipts: 1000, individual_unitemized_contributions: 100 },
});
assert.ok(strong.big_money_alignment >= 70, `defense member scored ${strong.big_money_alignment}`);
assert.ok(strong.big_money_scored_votes >= 10);

const view = alignmentView({
  big_money_alignment: 12,
  big_money_share: 13,
  big_money_amount: 15000,
  recorded_money_total: 117612,
  small_donor_alignment: 66,
  small_donor_basis: "small_dollar_only",
});
assert.ok(view.smallText.includes("Constituent preference data is not on file"));
assert.ok(!/red|yellow|green/i.test(`${view.bigText} ${view.smallText} ${view.bigShareText}`));

const fs = require("fs");
const path = require("path");
const ui = [
  "components/AlignmentScores.jsx",
  "components/ThroughlineStoryCard.jsx",
  "pages/explore.jsx",
  "pages/politician/[slug].jsx",
].map((file) => fs.readFileSync(path.join(__dirname, "..", file), "utf8")).join("\n");
assert.ok(ui.includes("How this is calculated"));
assert.ok(ui.includes("Big-money alignment"));
assert.ok(ui.includes("Small-donor & constituent alignment"));
assert.ok(ui.includes("Voted with donor's interest"));
assert.ok(ui.includes("Lines up with your answers"));
assert.ok(!/\b(Red|Yellow|Green)\b/.test(ui));

console.log("alignment score tests passed");
