// node scripts/test-tldr.js
// Plain-English TL;DR. No database.

const assert = require("assert");
const { buildPlainEnglishTldr, isComplexVote, FORBIDDEN } = require("../lib/plainEnglishTldr");

function sentences(text) {
  return String(text).split(/(?<=[.!?])\s+(?=[A-Z“"])/).filter(Boolean);
}

function assertNeutral(tldr) {
  const blob = `${tldr.whatItDoes} ${tldr.throughline}`;
  assert.strictEqual(FORBIDDEN.test(blob), false, blob);
  assert.strictEqual(tldr.whatItDoesSentences, 1, tldr.whatItDoes);
  assert.ok(tldr.throughlineSentences >= 1 && tldr.throughlineSentences <= 2, tldr.throughline);
}

function checks() {
  const cloture = buildPlainEnglishTldr({
    bill_name: "On the Cloture Motion on H.R. 2670, National Defense Authorization Act",
    how_voted: "Yea",
    politician_name: "Alex Smith",
    politician_party: "D",
    donor_pac_name: "Acme Health PAC",
    donor_industry: "health care",
    donor_goal: "renew a research program",
    donation_amount: 25000,
    days_between: 12,
  });
  assert.strictEqual(cloture.complex, true);
  assert.ok(cloture.reasons.includes("cloture"));
  assert.match(cloture.whatItDoes, /limit debate/i);
  assert.match(cloture.whatItDoes, /National Defense Authorization Act/);
  assert.match(cloture.throughline, /Acme Health PAC/);
  assert.match(cloture.throughline, /\$25,000/);
  assert.match(cloture.throughline, /health care/);
  assert.match(cloture.throughline, /renew a research program/);
  assert.match(cloture.throughline, /12 days before/);
  assert.match(cloture.throughline, /Alex Smith voted YEA/);
  assert.doesNotMatch(cloture.throughline, /Democrat|Republican|\(D\)/);
  assertNeutral(cloture);

  const tabled = buildPlainEnglishTldr({
    bill_name: "On the Motion to Table S. 12",
    how_voted: "Nay",
    donation_amount: 500,
    donor_name: "Widget PAC",
  });
  assert.strictEqual(tabled.complex, true);
  assert.ok(tabled.reasons.includes("motion_to_table"));
  assert.match(tabled.whatItDoes, /set the measure aside|set S\. 12 aside/i);
  assert.match(tabled.throughline, /voted NAY/);
  assertNeutral(tabled);

  const previous = buildPlainEnglishTldr({
    vote_type: "previous question",
    bill_name: "On Ordering the Previous Question",
    how_voted: "yes",
    donor_name: "Northwind PAC",
    donation_amount: "1000",
    days_between: 1,
  });
  assert.strictEqual(previous.complex, true);
  assert.ok(previous.reasons.includes("previous_question"));
  assert.match(previous.whatItDoes, /end debate/i);
  assert.match(previous.throughline, /1 day before/);
  assert.match(previous.throughline, /voted YEA/);
  assertNeutral(previous);

  const rule = buildPlainEnglishTldr({
    bill_name: "On the Rule providing for consideration of the bill H.R. 88",
    how_voted: "No",
    donor_name: "Rules Watch PAC",
    donation_amount: 10,
  });
  assert.strictEqual(rule.complex, true);
  assert.ok(rule.reasons.includes("rule"));
  assert.match(rule.whatItDoes, /debate rules/i);
  assert.doesNotMatch(rule.whatItDoes, /limit debate so the chamber/i);
  assertNeutral(rule);

  const notARule = isComplexVote({
    bill_name: "A bill to set rules of the road for commercial drones",
  });
  assert.strictEqual(notARule.complex, false);

  const amendment = buildPlainEnglishTldr({
    bill_name: "On Agreeing to the Amendment to H.R. 4",
    how_voted: "Yea",
    donor_name: "Civic PAC",
    donation_amount: 2000,
    days_between: 0,
  });
  assert.strictEqual(amendment.complex, true);
  assert.ok(amendment.reasons.includes("amendment"));
  assert.match(amendment.whatItDoes, /proposed change/i);
  assert.match(amendment.throughline, /same day/);
  assertNeutral(amendment);

  const notAnAmendmentVote = isComplexVote({
    bill_name: "A bill to amend the Social Security Act",
  });
  assert.strictEqual(notAnAmendmentVote.complex, false);
  assert.strictEqual(notAnAmendmentVote.reasons.includes("amendment"), false);

  const omnibus = buildPlainEnglishTldr({
    bill_name: "Consolidated Appropriations Act, an omnibus spending package for fiscal year 2026",
    how_voted: "Yea",
    donor_name: "Builders United PAC",
    donor_industry: "construction",
    donation_amount: 75000,
    days_between: -3,
  });
  assert.strictEqual(omnibus.complex, true);
  assert.ok(omnibus.reasons.includes("omnibus"));
  assert.match(omnibus.whatItDoes, /packages many separate measures/i);
  assert.match(omnibus.throughline, /3 days after/);
  assertNeutral(omnibus);

  const spending = buildPlainEnglishTldr({
    bill_name_enriched: "Making appropriations for the Department of Veterans Affairs",
    how_voted: "Nay",
    donor_name: "Care PAC",
    donation_amount: 800,
  });
  assert.strictEqual(spending.complex, true);
  assert.ok(spending.reasons.includes("appropriations"));
  assert.match(spending.whatItDoes, /spending bill/i);
  assertNeutral(spending);

  const renew = buildPlainEnglishTldr({
    bill_name: "FAA Reauthorization Act of 2024",
    how_voted: "Yea",
    donor_name: "Sky PAC",
    donation_amount: 1500,
    vote_impact: "This bill renews the federal aviation programs for five years.",
  });
  assert.strictEqual(renew.complex, true);
  assert.ok(renew.reasons.includes("reauthorization"));
  assert.match(renew.whatItDoes, /renews the federal aviation programs/i);
  assert.doesNotMatch(renew.whatItDoes, /\$1,500/);
  assertNeutral(renew);

  const dense = buildPlainEnglishTldr({
    bill_name: "To authorize activities of the Department of Example, to prescribe personnel levels, to amend scattered provisions of title 10, and for other purposes related to administration, oversight, reporting, construction, and procurement across multiple agencies",
    how_voted: "Yea",
    donor_name: "Example PAC",
    donation_amount: 100,
  });
  assert.strictEqual(dense.complex, true);
  assert.ok(dense.reasons.includes("dense_title"));
  assert.match(dense.whatItDoes, /long, technical measure/i);
  assert.doesNotMatch(dense.whatItDoes, /scattered provisions/i);
  assertNeutral(dense);

  const technical = buildPlainEnglishTldr({
    bill_name: "H.R. 9",
    vote_impact: "Notwithstanding section 402 of title 5, United States Code, the Secretary shall, pursuant to the authorization herein, and notwithstanding any other provision, coordinate with conferees on the enrolled measure and the hereinafter described obligations of the agency.",
    how_voted: "Nay",
    donor_name: "Code PAC",
    donation_amount: 50,
  });
  assert.strictEqual(technical.complex, true);
  assert.ok(technical.reasons.includes("technical_summary"));
  assert.match(technical.whatItDoes, /long, technical measure/i);
  assert.doesNotMatch(technical.whatItDoes, /Notwithstanding/);
  assertNeutral(technical);

  const plain = buildPlainEnglishTldr({
    bill_name: "Postal Service Reform Act",
    vote_impact: "This bill caps the monthly price of a first-class stamp for people who buy postage in person.",
    how_voted: "Yes",
    politician_name: "Alex Smith (D-CA)",
    donor_name: "Mail PAC",
    donation_amount: 500,
    donation_date: "2026-01-01",
    vote_date: "2026-01-05",
  });
  assert.strictEqual(plain.complex, false);
  assert.match(plain.whatItDoes, /caps the monthly price/i);
  assert.match(plain.throughline, /Alex Smith voted YEA/);
  assert.doesNotMatch(plain.throughline, /Democrat|\(D-CA\)|\bD-CA\b/);
  assert.match(plain.throughline, /4 days before/);
  assertNeutral(plain);

  const empty = buildPlainEnglishTldr({});
  assert.strictEqual(empty.complex, false);
  assert.match(empty.whatItDoes, /does not say what this vote would do/i);
  assert.match(empty.throughline, /does not list a donor, an amount, or a recorded vote/i);
  assert.doesNotMatch(empty.throughline, /\$\d/);
  assert.doesNotMatch(empty.throughline, /\b(YEA|NAY|day|days)\b/);
  assertNeutral(empty);

  const partial = buildPlainEnglishTldr({
    donor_name: "C00123456",
    donor_industry: "energy",
    bill_name: "Grid Reliability Act",
    how_voted: "no",
  });
  assert.doesNotMatch(partial.throughline, /C00123456/);
  assert.doesNotMatch(partial.throughline, /\$\d/);
  assert.match(partial.throughline, /energy/);
  assert.match(partial.throughline, /voted NAY/);
  assert.match(partial.whatItDoes, /Grid Reliability Act/);
  assertNeutral(partial);

  const loaded = buildPlainEnglishTldr({
    bill_name: "Infrastructure Investment and Jobs Act",
    throughline_summary: "This corrupt shill sold out for the grift.",
    vote_impact: "A corrupt vote that bought the outcome.",
    donor_goal: "a crooked partisan payoff",
    how_voted: "Yea",
    donor_name: "Builders PAC",
    donation_amount: 1000,
    days_between: 2,
  });
  const loadedBlob = `${loaded.whatItDoes} ${loaded.throughline}`;
  assert.doesNotMatch(loadedBlob, FORBIDDEN);
  assert.doesNotMatch(loadedBlob, /sold out|ZZZUNIQUE/);
  assert.match(loaded.throughline, /Builders PAC/);
  assert.match(loaded.throughline, /\$1,000/);
  assert.match(loaded.throughline, /voted YEA/);
  assert.doesNotMatch(loaded.throughline, /crooked|partisan payoff/);
  assertNeutral(loaded);

  const fallbackImpact = buildPlainEnglishTldr({
    bill_name: "Cloture Vote — Healthcare",
    vote_impact: "This politician voted in favor on Cloture Vote, 4 days after receiving $10,000 from this donor.",
    how_voted: "Yea",
  });
  assert.strictEqual(fallbackImpact.complex, true);
  assert.match(fallbackImpact.whatItDoes, /limit debate/i);
  assert.doesNotMatch(fallbackImpact.whatItDoes, /\$10,000|receiving/);
  assert.doesNotMatch(fallbackImpact.throughline, /\$10,000/);
  assert.match(fallbackImpact.throughline, /does not list a donor or an amount/i);
  assertNeutral(fallbackImpact);

  const resolution = buildPlainEnglishTldr({
    bill_name: "On Agreeing to the Resolution",
    how_voted: "Yea",
    donor_name: "CLF",
    donation_amount: 1000,
  });
  assert.strictEqual(resolution.complex, true);
  assert.ok(resolution.reasons.includes("resolution"));
  assert.match(resolution.whatItDoes, /adopt (a|the) resolution/i);
  assertNeutral(resolution);

  const confirmation = buildPlainEnglishTldr({
    bill_name: "Confirmation: Anthony W. Mattivi, of Kansas, to be U.S. District Judge",
    how_voted: "Nay",
    donor_name: "Example PAC",
    donation_amount: 500,
  });
  assert.strictEqual(confirmation.complex, true);
  assert.ok(confirmation.reasons.includes("nomination"));
  assert.match(confirmation.whatItDoes, /federal post/i);
  assertNeutral(confirmation);

  const after = buildPlainEnglishTldr({
    bill_name: "H.R. 2",
    how_voted: "Present",
    donor_name: "Later PAC",
    donation_amount: 20,
    days_between: -8,
  });
  assert.match(after.throughline, /8 days after/);
  assert.match(after.throughline, /voted PRESENT/);
  assertNeutral(after);
}

checks();
console.log("test-tldr: ok");
