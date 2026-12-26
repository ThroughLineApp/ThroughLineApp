// node scripts/test-story-card.js
// Donation marks, committee lines, vote titles, and confident issue chips.

const assert = require("assert");
const { circleSize, donorMonogram, donorSubtitle, committeeTypeLabel } = require("../lib/committeeLabel");
const { splitVoteTitle } = require("../lib/voteTitle");
const { confidentIssueTags } = require("../lib/issueConfidence");
const { mapBillMetadata } = require("../lib/billTags");
const { donorMatchesBill, matchedReceipts, matchedIssueChips, donationPrecedesVoteWithinGap, MAX_DONATION_VOTE_GAP_DAYS } = require("../lib/donorBillMatch");
const { landingThroughlines } = require("../data/landingThroughlines");
const { shareCaption } = require("../lib/committeeLabel");
const { sentences, fallbackBrief } = require("../lib/billBrief");

const small = circleSize(10000);
const large = circleSize(40000000);
assert.ok(large - small >= 20, `expected $10k and $40M circles to differ, got ${small} and ${large}`);
assert.ok(small >= 44 && large <= 92);

assert.strictEqual(donorMonogram("DEFEND AMERICAN JOBS"), "DAJ");
assert.strictEqual(donorMonogram("AMERICAN PETROLEUM INSTITUTE POLITICAL ACTION COMMITTEE (API PAC)"), "API");

assert.strictEqual(committeeTypeLabel({ donationKind: "super_pac", committeeType: "O" }), "Super PAC");
assert.strictEqual(committeeTypeLabel({ designation: "D", committeeType: "Q" }), "Leadership PAC");
assert.strictEqual(committeeTypeLabel({ committeeType: "Y", name: "DSCC" }), "Party committee");
assert.strictEqual(committeeTypeLabel({ designation: "B", committeeType: "Q", organizationType: "C", connectedOrganization: "L3HARRIS TECHNOLOGIES, INC." }), "Corporate PAC");
assert.strictEqual(committeeTypeLabel({ designation: "B", committeeType: "Q", organizationType: "T", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)", connectedOrganization: "AMERICAN BANKERS ASSOCIATION (ABA)" }), "Trade association PAC");
assert.strictEqual(committeeTypeLabel({ organizationType: "L" }), "Labor union PAC");
assert.strictEqual(committeeTypeLabel({ organizationType: "M" }), "Membership PAC");
assert.strictEqual(committeeTypeLabel({ organizationType: "V" }), "Cooperative PAC");
assert.strictEqual(committeeTypeLabel({ organizationType: "W" }), "Corporation without capital stock PAC");
assert.strictEqual(
  donorSubtitle({ donationKind: "super_pac", committeeType: "O", causeLabel: "crypto industry" }),
  "Super PAC · crypto industry"
);
assert.ok(!donorSubtitle({ donationKind: "pac" }).includes("No connected organization"));

const cloture = splitVoteTitle({
  rawName: "Motion to Invoke Cloture: Motion to Concur in the House Amendments to S. 4668",
  billTitle: "Protect College Sports Act of 2026",
  billId: "S 4668",
});
assert.strictEqual(cloture.shortTitle, "Protect College Sports Act of 2026");
assert.strictEqual(cloture.proceduralStep, "Cloture on motion to concur");

const farm = splitVoteTitle({
  rawName: "Motion to Invoke Cloture: H.R. 11270",
  enriched: "Farm, Food, and National Security Act of 2026",
});
assert.strictEqual(farm.shortTitle, "Farm, Food, and National Security Act of 2026");
assert.strictEqual(farm.proceduralStep, "Cloture");

const unnamed = splitVoteTitle({
  rawName: "Motion to Invoke Cloture: Motion to Concur in the House Amendments to S. 4668",
});
assert.strictEqual(unnamed.shortTitle, "S. 4668");
assert.notStrictEqual(unnamed.shortTitle, unnamed.proceduralStep);

const sports = mapBillMetadata({
  title: "Protect College Sports Act of 2026",
  policyArea: "Sports and Recreation",
  subjects: ["Athletes", "Digital media", "Higher education", "Television and film"],
  summary: "The bill also provides grants for broadband and information technology.",
  committees: ["Senate Commerce, Science, and Transportation"],
});
assert.deepStrictEqual(sports.issue_tags, []);
assert.strictEqual(sports.deferToLlm, false);

assert.deepStrictEqual(confidentIssueTags({
  tags: ["education", "tech"],
  title: "Protect College Sports Act of 2026",
  policyArea: "Sports and Recreation",
}), []);
assert.deepStrictEqual(confidentIssueTags({
  tags: ["economic"],
  title: "Digital Asset Market Clarity Act",
}), ["economic"]);

assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "THE BOEING COMPANY PAC" },
  { policy_area: "Sports and Recreation", bill_title: "Protect College Sports Act of 2026", dimension: "foreign" }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "THE BOEING COMPANY PAC" },
  { policy_area: "Armed Forces and National Security", bill_title: "National Defense Authorization Act for Fiscal Year 2027" }
), true);
assert.strictEqual(donorMatchesBill(
  { industry: "crypto", cause_label: "crypto industry" },
  { policy_area: "Finance and Financial Sector", bill_title: "Digital Asset Market Clarity Act" }
), true);
assert.strictEqual(donorMatchesBill(
  { industry: "crypto", name: "FAIRSHAKE" },
  { policy_area: "Commerce", bill_title: "KIDS Act" }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "LOCKHEED MARTIN CORPORATION EMPLOYEES' POLITICAL ACTION COMMITTEE" },
  { policy_area: "Armed Forces and National Security", bill_title: "Fiscal Year 2025 Veterans Affairs Major Medical Facility Authorization Act" }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "oil_gas" },
  { policy_area: "Environmental Protection", bill_title: "EPA emission standards" }
), true);
assert.deepStrictEqual(matchedReceipts([
  { industry: "defense", policy_area: "Sports and Recreation", bill_title: "Protect College Sports Act of 2026", donor_name: "BOEING" },
  { industry: "defense", policy_area: "Armed Forces and National Security", bill_title: "NDAA", donor_name: "BOEING" },
]).map((row) => row.bill_title), ["NDAA"]);

assert.strictEqual(shareCaption("super_pac"), "Share of outside money spent for this member");
assert.strictEqual(shareCaption("pac"), "Share of this member's PAC money");
assert.ok(sentences("<p>One sentence. Two sentence. Three sentence. Four sentence.</p>").includes("Three sentence."));
assert.ok(!sentences("<p>One sentence. Two sentence. Three sentence. Four sentence.</p>").includes("Four sentence."));
assert.strictEqual(
  fallbackBrief({ policyArea: "Health", latestAction: "Passed Senate." }),
  "Health. Latest action: Passed Senate."
);

assert.strictEqual(MAX_DONATION_VOTE_GAP_DAYS, 730);
assert.deepStrictEqual(matchedIssueChips({ industry: "defense" }), ["foreign"]);
assert.strictEqual(donationPrecedesVoteWithinGap("2024-09-23", "2026-09-15"), true);
assert.strictEqual(donationPrecedesVoteWithinGap("2024-03-26", "2026-07-22"), false);
assert.strictEqual(donationPrecedesVoteWithinGap("2026-09-16", "2026-09-15"), false);
for (const story of landingThroughlines.filter((item) => item.kind === "throughline")) {
  const donor = story.donors[0];
  const gapOk = donationPrecedesVoteWithinGap(donor.date, story.voteDate);
  if (!gapOk) console.log(`landing gap over ${MAX_DONATION_VOTE_GAP_DAYS} days: ${story.id} ${donor.date} -> ${story.voteDate}`);
}

console.log("story card tests passed");
