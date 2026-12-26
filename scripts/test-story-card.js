// node scripts/test-story-card.js
// Donation marks, committee lines, vote titles, and confident issue chips.

const assert = require("assert");
const { circleSize, donorMonogram, donorSubtitle, committeeTypeLabel } = require("../lib/committeeLabel");
const { splitVoteTitle } = require("../lib/voteTitle");
const { confidentIssueTags } = require("../lib/issueConfidence");
const { mapBillMetadata } = require("../lib/billTags");

const small = circleSize(10000);
const large = circleSize(40000000);
assert.ok(large - small >= 20, `expected $10k and $40M circles to differ, got ${small} and ${large}`);
assert.ok(small >= 44 && large <= 92);

assert.strictEqual(donorMonogram("DEFEND AMERICAN JOBS"), "DAJ");
assert.strictEqual(donorMonogram("AMERICAN PETROLEUM INSTITUTE POLITICAL ACTION COMMITTEE (API PAC)"), "API");

assert.strictEqual(committeeTypeLabel({ donationKind: "super_pac", committeeType: "O" }), "Super PAC");
assert.strictEqual(committeeTypeLabel({ designation: "D", committeeType: "Q" }), "Leadership PAC");
assert.strictEqual(committeeTypeLabel({ committeeType: "Y", name: "DSCC" }), "Party committee");
assert.strictEqual(committeeTypeLabel({ designation: "B", committeeType: "Q", connectedOrganization: "L3HARRIS TECHNOLOGIES, INC." }), "Corporate PAC");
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

console.log("story card tests passed");
