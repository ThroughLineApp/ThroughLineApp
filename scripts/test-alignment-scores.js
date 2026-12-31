// node scripts/test-alignment-scores.js

const assert = require("assert");
const {
  isBigMoneyDonor,
  scoreMemberAlignment,
  alignmentView,
  smallDonorPercentile,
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
assert.strictEqual(sanders.big_money_share, 10);
assert.strictEqual(sanders.big_money_alignment, 8);
assert.strictEqual(sanders.big_money_basis, "funding_mix");
assert.ok(sanders.big_money_alignment <= 20);
assert.ok(sanders.small_donor_alignment >= 60);
assert.strictEqual(sanders.small_donor_basis, "small_dollar_only");
assert.ok(alignmentView(sanders).bigText.includes("Based on funding mix; no scored votes on these donors' interests yet"));

const alignedVotes = Array.from({ length: 10 }, (_, i) => ({
  govtrack_vote_id: `health-${i}`,
  bill_title: "Lower Costs, More Transparency Act",
  vote_question: "On Passage",
  vote_position: "Yea",
}));
const lowShare = scoreMemberAlignment({
  donations: [
    { pac_name: "NEA FUND", organization_type: "L", industry: "labor", total_amount: 87200, contribution_count: 10 },
    { pac_name: "AKSM UROLOGY PAC", organization_type: "C", industry: "healthcare", total_amount: 12800, contribution_count: 1 },
  ],
  votes: alignedVotes,
  fec: { receipts: 1000, individual_unitemized_contributions: 660 },
});
assert.ok(lowShare.big_money_share <= 13);
assert.ok(lowShare.big_money_alignment == null || lowShare.big_money_alignment <= 20, `low big-money share scored ${lowShare.big_money_alignment}`);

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
const thin = scoreMemberAlignment({
  donations: [
    { pac_name: "OUTSIDE GROUP", donation_kind: "super_pac", total_amount: 900000, contribution_count: 1 },
    { pac_name: "THE BOEING COMPANY PAC", organization_type: "C", industry: "defense", total_amount: 2000, contribution_count: 1 },
  ],
  votes: defenseVotes,
  fec: { receipts: 1000, individual_unitemized_contributions: 100 },
});
assert.strictEqual(thin.big_money_basis, "funding_mix_limited");
assert.ok(thin.big_money_alignment < 90, `thin evidence scored ${thin.big_money_alignment}`);
assert.ok(thin.big_money_confidence < 0.5);
assert.strictEqual(thin.big_money_basis, "funding_mix_limited");
assert.ok(alignmentView(thin).bigText.includes("limited scored votes"));
assert.ok(strong.big_money_confidence == null || strong.big_money_scored_votes >= 10);

const view = alignmentView({
  big_money_alignment: 12,
  big_money_share: 13,
  big_money_amount: 15000,
  recorded_money_total: 117612,
  small_donor_alignment: 47,
  small_dollar_share: 46.8,
  small_donor_percentile: 97,
  small_donor_basis: "small_dollar_only",
});
assert.strictEqual(view.smallScore, 97);
assert.strictEqual(view.smallText, "47% of receipts from small donors · higher than 97% of members");
assert.ok(!/\b(red|yellow|green)\b/i.test(`${view.bigText} ${view.smallText} ${view.bigShareText}`));
assert.strictEqual(smallDonorPercentile(46.8, [1, 6, 22, 46.8, 51]), 60);
assert.strictEqual(smallDonorPercentile(null, [1, 6, 22]), null);
assert.strictEqual(scoreMemberAlignment({ fec: { no_match: true } }).small_donor_basis, "no FEC match");
assert.strictEqual(alignmentView({ small_donor_basis: "no FEC match" }).smallText, "Not yet assessed");
const { causeFromCommittee } = require("../lib/pacAttribution");
assert.strictEqual(causeFromCommittee({ committeeName: "BANKS FOR SENATE" }).industry, null);
assert.strictEqual(causeFromCommittee({ committeeName: "UNION PACIFIC CORP. FUND FOR EFFECTIVE GOVERNMENT" }).industry, null);
assert.strictEqual(causeFromCommittee({ committeeName: "AMERICA'S CREDIT UNIONS PAC" }).industry, "finance");
assert.strictEqual(causeFromCommittee({ committeeName: "NATIONAL APARTMENT ASSOCIATION POLITICAL ACTION COMMITTEE" }).industry, "housing");
assert.strictEqual(causeFromCommittee({ committeeName: "CPAC ACTION PAC" }).industry, null);
const { classifyDonation } = require("../lib/donorIndustries");
assert.strictEqual(classifyDonation({ pac_name: "AMERICA'S CREDIT UNIONS PAC", dimension: null }), "economic");
assert.strictEqual(classifyDonation({ pac_name: "NATIONAL APARTMENT ASSOCIATION POLITICAL ACTION COMMITTEE", dimension: "economic", org_type: "L" }), "housing");
assert.strictEqual(classifyDonation({ pac_name: "CPAC ACTION PAC", dimension: "economic" }), null);
const { verifiedCandidateId } = require("../lib/fecTotals");
assert.ok(require("../lib/fecTotals").verifiedCandidateIds({ bioguide_id: "I000058", chamber: "House" }).includes("H2MD04232"));
assert.strictEqual(verifiedCandidateId({ bioguide_id: "P000034", chamber: "House" }), "H8NJ03073");
assert.strictEqual(verifiedCandidateId({ bioguide_id: "C001123", chamber: "House" }), "H8CA39174");
assert.strictEqual(verifiedCandidateId({ name: "Frank Pallone, Jr.", chamber: "House", state: "NJ" }), null);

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
assert.ok(ui.includes("compact"));
const feedCard = fs.readFileSync(path.join(__dirname, "..", "components/ThroughlineStoryCard.jsx"), "utf8");
assert.ok(feedCard.includes("AlignmentScores"));
assert.ok(feedCard.includes("compact"));
assert.ok(feedCard.includes("loadAlignmentScores"));
const exploreSrc = fs.readFileSync(path.join(__dirname, "..", "pages/explore.jsx"), "utf8");
assert.ok(exploreSrc.includes("pol-card-scores-phone"));
assert.ok(exploreSrc.includes("small_donor_percentile"));
assert.ok(ui.includes("Voted with donor's interest"));
assert.ok(ui.includes("Lines up with your answers"));
assert.ok(!/\b(Red|Yellow|Green)\b/.test(ui));
assert.ok(ui.includes("Not yet assessed"));

async function assertSpread() {
  const path = require("path");
  require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert.ok(url && key, "Supabase URL and key are required for the score spread test");
  const { createClient } = require("@supabase/supabase-js");
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("politicians")
      .select("das_scored_votes, big_money_alignment, small_donor_alignment, small_donor_percentile, small_dollar_share, donor_alignment_score, small_donor_basis")
      .gte("das_scored_votes", 10)
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  assert.ok(rows.length > 0, "no eligible members");
  const publishedBig = rows.filter((row) => row.big_money_alignment != null);
  const unpublished = rows.filter((row) => row.big_money_alignment == null);
  assert.ok(unpublished.every((row) => row.small_donor_basis === "no FEC match" || row.small_donor_basis === "unavailable"), `big_money_alignment missing for ${unpublished.length} eligible members`);
  assert.ok(publishedBig.length > 0, "no published alignment scores");
  const missingShare = rows.filter((row) => row.small_dollar_share == null);
  assert.ok(missingShare.every((row) => row.small_donor_percentile == null), "missing small-dollar share must not get a percentile");
  for (const field of ["big_money_alignment", "small_donor_percentile"]) {
    const published = rows.filter((row) => row[field] != null);
    const stuck = published.filter((row) => row[field] === 0 || row[field] === 100).length;
    assert.ok(published.length === 0 || stuck / published.length <= 0.10, `${field} has ${stuck} of ${published.length} members at exactly 0 or 100`);
  }
  const stale = rows.filter((row) => row.donor_alignment_score !== row.big_money_alignment);
  assert.strictEqual(stale.length, 0, `${stale.length} legacy scores do not match big-money alignment`);

  const { data: named, error: namedError } = await supabase
    .from("politicians")
    .select("slug, big_money_alignment, donor_alignment_score, small_donor_percentile, small_dollar_share")
    .in("slug", ["lindsey-graham", "bernie-sanders"]);
  if (namedError) throw new Error(namedError.message);
  const bySlug = new Map((named || []).map((row) => [row.slug, row]));
  for (const slug of ["lindsey-graham", "bernie-sanders"]) {
    const row = bySlug.get(slug);
    assert.ok(row, `${slug} is missing`);
    assert.strictEqual(row.donor_alignment_score, row.big_money_alignment, `${slug} legacy score must match big-money alignment`);
  }
  assert.ok(bySlug.get("lindsey-graham").donor_alignment_score > bySlug.get("bernie-sanders").donor_alignment_score, "legacy score must stay higher when a member lines up more with big donors");
  assert.ok(bySlug.get("bernie-sanders").small_donor_percentile >= 95, "Sanders small-donor percentile should be near the top");
  assert.ok(bySlug.get("lindsey-graham").small_donor_percentile <= 20, "Graham small-donor percentile should stay low");
}

assertSpread().then(() => {
  console.log("alignment score tests passed");
}).catch((err) => {
  console.error(err.message);
  process.exit(1);
});
