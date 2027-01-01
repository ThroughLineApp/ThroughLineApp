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
const cfpb = splitVoteTitle({
  billTitle: "A joint resolution providing for congressional disapproval under chapter 8 of title 5, United States Code, of the rule submitted by the Bureau of Consumer Financial Protection relating to the withdrawal of the rule relating to \"Examinations for Risks to Active-Duty Servicemembers and Their Covered Dependents\".",
  billId: "SJRES 132",
});
assert.strictEqual(cfpb.shortTitle, "Disapproval of CFPB rule on servicemember exams");
const warPowers = splitVoteTitle({
  rawName: "HCONRES 86: Directing the President, pursuant to section 5(c) of the War Powers Resolution, to remove United States Armed Forces from hostilities with Iran.",
  billTitle: "Directing the President, pursuant to section 5(c) of the War Powers Resolution, to remove United States Armed Forces from hostilities with Iran.",
  billId: "HCONRES 86",
});
assert.strictEqual(warPowers.shortTitle, "Remove U.S. forces from hostilities with Iran");
assert.ok(!warPowers.shortTitle.includes("…"));
const ethanol = splitVoteTitle({
  rawName: "On Motion to Recommit: HR 1346 — To amend the Clean Air Act with respect to the ethanol waiver for Reid Vapor Pressure under that Act, and for other purposes.",
  billTitle: "To amend the Clean Air Act with respect to the ethanol waiver for Reid Vapor Pressure under that Act, and for other purposes.",
  billId: "HR 1346",
});
assert.strictEqual(ethanol.shortTitle, "Clean Air Act ethanol waiver for gasoline vapor pressure");
assert.strictEqual(ethanol.proceduralStep, "Motion to recommit");
assert.strictEqual(
  splitVoteTitle({ shortTitle: "Stored short title", billTitle: "A very long official title that should not be the heading" }).shortTitle,
  "Stored short title"
);
assert.strictEqual(
  splitVoteTitle({ shortTitle: "", billTitle: "Stop Insider Trading Act", billId: "HR 11235" }).shortTitle,
  "Stop Insider Trading Act"
);
assert.ok(cfpb.officialTitle.startsWith("A joint resolution"));
assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "EMPLOYEES OF RTX CORPORATION POLITICAL ACTION COMMITTEE" },
  {
    bill_id: "SJRES 132",
    policy_area: "Finance and Financial Sector",
    bill_title: "A joint resolution providing for congressional disapproval under chapter 8 of title 5, United States Code, of the rule submitted by the Bureau of Consumer Financial Protection relating to the withdrawal of the rule relating to \"Examinations for Risks to Active-Duty Servicemembers and Their Covered Dependents\".",
    subjects: ["Consumer Financial Protection Bureau", "Military personnel and dependents"],
  }
), false);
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
assert.strictEqual(donorMatchesBill(
  { pacId: "C00236489", name: "KOCH, INC. POLITICAL ACTION COMMITTEE (KOCHPAC)", industry: "oil_gas" },
  {
    bill_title: "Northwest Straits Marine Conservation Initiative Reauthorization Act of 2025",
    policy_area: "Environmental Protection",
    subjects: ["Marine and coastal resources, fisheries", "Wildlife conservation and habitat protection"],
  }
), false);
assert.strictEqual(donorMatchesBill(
  { pacId: "C00236489", name: "KOCH, INC. POLITICAL ACTION COMMITTEE (KOCHPAC)", industry: "oil_gas" },
  {
    bill_title: "To amend the Clean Air Act with respect to the ethanol waiver for Reid Vapor Pressure under that Act, and for other purposes.",
    policy_area: "Environmental Protection",
    subjects: ["Air quality", "Gasoline", "Petroleum"],
  }
), true);
assert.strictEqual(donorMatchesBill(
  { pacId: "C00236489", name: "KOCH, INC. POLITICAL ACTION COMMITTEE (KOCHPAC)", industry: "oil_gas" },
  {
    bill_title: "Continuing Appropriations and Extensions Act, 2027",
    subjects: ["Air quality", "Oil and gas", "Petroleum"],
  }
), false);
assert.strictEqual(donorMatchesBill(
  { pacId: "C00236489", name: "KOCH, INC. POLITICAL ACTION COMMITTEE (KOCHPAC)", industry: "oil_gas" },
  {
    bill_title: "Ukraine Support Act",
    subjects: ["Oil and gas", "Sanctions", "Ukraine", ...Array.from({ length: 30 }, (_, i) => `Subject ${i}`)],
  }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  {
    bill_id: "S CON RES 33",
    bill_title: "A concurrent resolution setting forth the congressional budget for the United States Government for fiscal year 2026 and setting forth the appropriate budgetary levels for fiscal years 2027 through 2035.",
    issue_tags: ["economic"],
    subjects: ["Budget deficits and national debt", "Budget process"],
  }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  { policy_area: "Finance and Financial Sector", bill_title: "American Access to Banking Act", subjects: ["Banks and banking"] }
), true);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  { policy_area: "Taxation", bill_title: "Tax Relief for Fraud Victims Act", subjects: ["Income tax credits"] }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "THE BOEING COMPANY PAC" },
  { policy_area: "International Affairs", bill_title: "Directing the President, pursuant to section 5(c) of the War Powers Resolution, to remove United States Armed Forces from hostilities with Iran." }
), true);
assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "THE BOEING COMPANY PAC" },
  { policy_area: "Economics and Public Finance", bill_title: "Further Continuing Appropriations, Legislative Branch, Military Construction and Veterans Affairs, and Extensions Act, 2027" }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  { policy_area: "Armed Forces and National Security", bill_title: "Sharri Briley and Eric Edmundson Veterans Benefits Expansion Act of 2026", subjects: ["Housing finance and home ownership", "Veterans' loans, housing, homeless programs"] }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "oil_gas" },
  { bill_title: "Making appropriations for military construction, the Department of Veterans Affairs, and related agencies for the fiscal year ending September 30, 2027, and for other purposes." }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "defense", name: "THE BOEING COMPANY PAC" },
  { bill_title: "Department of Defense Appropriations Act, 2027" }
), true);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  {
    bill_id: "HR 6500",
    bill_title: "Continuing Appropriations and Extensions Act, 2027",
    subjects: ["Federal Deposit Insurance Corporation (FDIC)", "Foreign and international banking", "Defense spending"],
  }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  { policy_area: "Agriculture and Food", bill_title: "Emergency Conservation Program Improvement Act of 2025", subjects: ["Agricultural prices, subsidies, credit"] }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  { policy_area: "Finance and Financial Sector", bill_title: "25th Anniversary of 9/11 Commemorative Coin Act", subjects: ["Currency"] }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "labor", name: "SEIU COPE" },
  { bill_title: "Providing for consideration of the bill (H.R. 5408) to accelerate workplace time-to-contract under the National Labor Relations Act." }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "labor", name: "SEIU COPE" },
  { policy_area: "Sports and Recreation", bill_title: "Protect College Sports Act of 2026", subjects: ["Athletes", "Wages and earnings"] }
), false);
assert.strictEqual(donorMatchesBill(
  { industry: "finance", name: "AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)" },
  { policy_area: "Education", bill_title: "No Aid for Ghost Students Act of 2026", subjects: ["Government lending and loan guarantees", "Student aid and college costs"] }
), false);
assert.deepStrictEqual(matchedReceipts([
  { industry: "defense", policy_area: "Sports and Recreation", bill_title: "Protect College Sports Act of 2026", donor_name: "BOEING" },
  { industry: "defense", policy_area: "Armed Forces and National Security", bill_title: "NDAA", donor_name: "BOEING" },
]).map((row) => row.bill_title), ["NDAA"]);

assert.strictEqual(shareCaption("super_pac"), "Share of outside money spent for this member");
assert.strictEqual(shareCaption("pac"), "Share of this member's PAC money");
assert.ok(sentences("<p>One sentence. Two sentence. Three sentence. Four sentence.</p>").includes("Three sentence."));
assert.ok(!sentences("<p>One sentence. Two sentence. Three sentence. Four sentence.</p>").includes("Four sentence."));
assert.strictEqual(
  fallbackBrief({
    officialTitle: "A joint resolution providing for congressional disapproval under chapter 8 of title 5, United States Code, of the rule submitted by the Environmental Protection Agency relating to \"National Emission Standards for Hazardous Air Pollutants: Coal- and Oil-Fired Electric Utility Steam Generating Units: Final Repeal\".",
  }),
  "No Congress.gov summary yet. From the official title: Disapproval of EPA power plant emissions repeal."
);

assert.strictEqual(MAX_DONATION_VOTE_GAP_DAYS, 730);
assert.deepStrictEqual(matchedIssueChips({ industry: "defense" }), ["foreign"]);
assert.strictEqual(donationPrecedesVoteWithinGap("2024-09-23", "2026-09-15"), true);
assert.strictEqual(donationPrecedesVoteWithinGap("2024-03-26", "2026-07-22"), false);
assert.strictEqual(donationPrecedesVoteWithinGap("2026-09-16", "2026-09-15"), false);
for (const story of landingThroughlines.filter((item) => item.kind === "throughline")) {
  const donor = story.donors[0];
  assert.ok(
    donationPrecedesVoteWithinGap(donor.date, story.voteDate),
    `${story.id} donation ${donor.date} is not within ${MAX_DONATION_VOTE_GAP_DAYS} days before ${story.voteDate}`
  );
  const industry = story.id.includes("ndaa") ? "defense" : story.issues?.includes("climate") ? "oil_gas" : "crypto";
  assert.ok(donorMatchesBill(
    { name: donor.name, industry },
    { bill_title: story.billTitle, bill_id: story.billUrl }
  ), `${story.id} does not match its donor industry`);
}

console.log("story card tests passed");
