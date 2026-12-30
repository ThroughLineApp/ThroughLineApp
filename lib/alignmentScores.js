// Two alignment scores. They replace the single donor alignment score in the UI.
//
// Big-money alignment (warning measure)
// ------------------------------------
// Big-money donors are super PACs, corporate PACs (FEC organization type C or W),
// trade or industry PACs (organization type T), undisclosed committees, and
// other committees whose average recorded gift is $200 or more.
// Labor committees (organization type L) and membership committees
// (organization type M) stay out of this set unless the committee is a super
// PAC or an undisclosed committee.
//
// For each big-money donor, scored votes are the member's stored roll calls
// where the donor-interest rules return "with" or "against". "unknown" does
// not count. A donor with no scored vote is left out of the alignment average.
//
//   donor_rate = votes with that donor's interest / scored votes for that donor
//   vote_rate = sum(amount * donor_rate) / sum(amount of scored big-money donors)
//   big_money_share = big-money dollars / the member's total recorded committee money
//   coverage = scored big-money dollars / all big-money dollars
//   w = min(1, coverage / 0.25) * min(1, scored donor-vote matches / 50)
//   blended_vote_rate = w * vote_rate + (1 - w) * 0.5
//   big_money_alignment = round(100 * big_money_share * (0.5 + 0.5 * blended_vote_rate))
//
// The share is measured against all recorded committee money, not only against
// other big-money donors. A member who takes little big money stays low even
// when those few donors' interests line up. The vote rate can raise or lower
// the score, and a zero vote rate does not by itself force the score to 0.
// w rises continuously with both dollar coverage and the number of matches.
// Full vote weight needs scored donors to cover at least 25% of big money and
// at least 50 donor-vote matches. A quarter of big money is enough that the
// scored donors are not a rounding error, and 50 matches is enough that one
// bill cannot set the vote rate. When w is under 0.5, the page says the scored
// votes are limited. When no big-money donor has a scored vote, w is 0 and the
// vote rate is the neutral 0.5:
//
//   big_money_alignment = round(100 * big_money_share * 0.75)
//
// Small-donor and constituent alignment (positive measure)
// ------------------------------------------------------
// Small-dollar share uses the FEC candidate total for individual unitemized
// contributions, which are contributions of $200 or less:
//
//   small_dollar_share = individual_unitemized_contributions / receipts
//
// Constituent stated-preference data is not stored in this app. When it is
// missing, the stored share score is the small-dollar share alone.
// If a constituent match rate is ever stored, the share score is:
//
//   round(100 * (0.5 * small_dollar_share + 0.5 * constituent_match_rate))
//
// The bar shows the member's percentile of that small-dollar share among
// members with at least 10 scored votes. The page also states the actual share.
//
// Sources: FEC candidate totals (api.open.fec.gov), committee gifts in
// pac_donors, committee types in pac_attributions, roll calls in bill_votes,
// and the donor-interest rules in lib/donorBillMatch.js.
//
// Legacy donor_alignment_score
// ---------------------------
// Existing readers, including Groundline, still use donor_alignment_score.
// Refresh stores the same value as big_money_alignment. Higher means the
// member's votes and funding line up more with big donors.

"use strict";

const { donorInterestRecord, industryKey } = require("./donorBillMatch");
const { causeFromCommittee } = require("./pacAttribution");

const LARGE_DONOR_AVERAGE = 200;
const SUPER_PAC_TYPES = new Set(["O", "U", "I"]);
const COVERAGE_TARGET = 0.25;
const MATCH_TARGET = 50;
const LIMITED_EVIDENCE_WEIGHT = 0.5;

const HOW_CALCULATED = {
  bigMoney: "Big-money alignment starts from the share of this member's recorded committee money that came from independent expenditures, corporate and trade PACs, undisclosed committees, and other large donors. Direct contributions count by the committee's own type. Independent expenditures count as outside money even when the same committee also made a direct gift. The vote rate is how often the member's votes matched those donors' interests, weighted by each scored donor's dollars. That vote rate is blended toward 0.5 by a confidence weight w. w equals the smaller of 1 and scored-donor coverage divided by 25%, times the smaller of 1 and the number of donor-vote matches divided by 50. The score is the big-money share times 0.5 plus half of that blended vote rate, scaled to 0-100. Votes where the donor interest is unclear are left out. When w is under 0.5, the page says the scored votes are limited. When none of those donors has a scored vote, w is 0 and the score is the big-money share times 0.75.",
  smallDonor: "Small-donor and constituent alignment uses the share of FEC receipts that came from individual contributions of $200 or less, from the latest FEC cycle on file. The bar is that member's percentile among members with at least 10 scored votes. A higher bar means a larger small-dollar share than more members. The page also states the actual share in plain words. Constituent preference data is not on file, so the ranking uses only that small-dollar share.",
  sources: "Sources: FEC candidate summaries for small-dollar receipts, FEC committee records for donor type and amount, and Congress.gov roll calls scored with the stored donor-interest rules.",
};

function averageGift(row) {
  const amount = Number(row.total_amount ?? row.amount) || 0;
  const count = Number(row.contribution_count) || 0;
  if (count <= 0) return amount;
  return amount / count;
}

function isBigMoneyDonor(row = {}) {
  const kind = String(row.donation_kind || row.donationKind || "").trim();
  const org = String(row.organization_type || row.organizationType || row.org_type || "").trim().toUpperCase();
  const type = String(row.committee_type || row.committeeType || "").trim().toUpperCase();
  if (kind === "independent_expenditure" || kind === "undisclosed" || kind === "super_pac") return true;
  if (kind !== "pac" && kind !== "party" && SUPER_PAC_TYPES.has(type)) return true;
  if (org === "C" || org === "W" || org === "T") return true;
  if (org === "L" || org === "M") return false;
  const industry = String(row.industry || "").trim().toLowerCase();
  if (industry === "labor" || industry === "labor union") return false;
  return averageGift(row) >= LARGE_DONOR_AVERAGE;
}

function donorIndustry(row = {}) {
  const direct = industryKey({
    industry: row.industry,
    cause_label: row.cause_label || row.causeLabel,
    name: row.pac_name || row.name,
    connected_organization: row.connected_organization || row.connectedOrganization,
  });
  if (direct) return direct;
  const inferred = causeFromCommittee({
    committeeName: row.pac_name || row.name,
    connectedOrganization: row.connected_organization || row.connectedOrganization || row.cause_label,
  });
  const mapped = industryKey({ industry: inferred.industry, name: row.pac_name || row.name });
  if (mapped) return mapped;
  const haystack = `${row.pac_name || row.name || ""} ${row.connected_organization || row.cause_label || ""}`.toLowerCase();
  if (/\b(leidos|honeywell|saic|science applications|huntington ingalls|general electric|booz allen)\b/.test(haystack)) return "defense";
  return null;
}

function voteKey(vote) {
  return String(vote.govtrack_vote_id || vote.voteId || `${vote.bill_title || ""}|${vote.voted_at || vote.vote_date || ""}`);
}

function scoreDonorVotes(donor, votes, billsByTitle) {
  const industry = donorIndustry(donor);
  if (!industry) return { scored: 0, withCount: 0, rate: null, industry: null };
  const seen = new Set();
  let scored = 0;
  let withCount = 0;
  for (const vote of votes || []) {
    const key = voteKey(vote);
    if (!key || seen.has(key)) continue;
    const title = String(vote.bill_title || vote.billTitle || "").trim();
    const bill = billsByTitle.get(title.toLowerCase()) || {};
    const record = donorInterestRecord({
      industry,
      bill_id: vote.bill_id || bill.bill_id,
      bill_title: title || bill.bill_title,
      short_title: bill.short_title,
      subjects: bill.subjects,
      policy_area: bill.policy_area,
      vote_question: vote.vote_question || title,
      how_voted: vote.vote_position || vote.how_voted || vote.howVoted,
    });
    if (record.donor_interest_vote !== "with" && record.donor_interest_vote !== "against") continue;
    seen.add(key);
    scored += 1;
    if (record.donor_interest_vote === "with") withCount += 1;
  }
  return {
    scored,
    withCount,
    rate: scored > 0 ? withCount / scored : null,
    industry,
  };
}

function indexBills(bills) {
  const map = new Map();
  for (const bill of bills || []) {
    const title = String(bill.bill_title || bill.title || "").trim().toLowerCase();
    if (title && !map.has(title)) map.set(title, bill);
    const shortTitle = String(bill.short_title || "").trim().toLowerCase();
    if (shortTitle && !map.has(shortTitle)) map.set(shortTitle, bill);
  }
  return map;
}

function donationParts(row) {
  const outside = Number(row.outside_amount);
  const party = Number(row.party_amount);
  const direct = Number(row.direct_amount);
  const hasSplit = Number.isFinite(outside) || Number.isFinite(party) || Number.isFinite(direct);
  if (!hasSplit) return [row];
  const parts = [];
  if (direct > 0) parts.push({ ...row, total_amount: direct, amount: direct, donation_kind: "pac", outside_amount: 0 });
  if (party > 0) parts.push({ ...row, total_amount: party, amount: party, donation_kind: "party", outside_amount: 0 });
  if (outside > 0) parts.push({ ...row, total_amount: outside, amount: outside, donation_kind: "independent_expenditure" });
  return parts;
}

function evidenceWeight(coverage, matches) {
  const coverageWeight = Math.min(1, Math.max(0, coverage) / COVERAGE_TARGET);
  const matchWeight = Math.min(1, Math.max(0, matches) / MATCH_TARGET);
  return coverageWeight * matchWeight;
}

function scoreBigMoney({ donations = [], votes = [], bills = [] } = {}) {
  donations = (donations || []).flatMap(donationParts);
  const billsByTitle = indexBills(bills);
  let total = 0;
  let bigMoney = 0;
  let weighted = 0;
  let scoredDonors = 0;
  let scoredVotes = 0;
  for (const row of donations) {
    const amount = Number(row.total_amount ?? row.amount) || 0;
    if (amount <= 0) continue;
    total += amount;
    if (!isBigMoneyDonor(row)) continue;
    bigMoney += amount;
    const result = scoreDonorVotes(row, votes, billsByTitle);
    if (result.rate == null || total <= 0) continue;
    scoredDonors += 1;
    scoredVotes += result.scored;
  }
  // Second pass so each weight uses the finished total.
  weighted = 0;
  if (total > 0) {
    for (const row of donations) {
      const amount = Number(row.total_amount ?? row.amount) || 0;
      if (amount <= 0 || !isBigMoneyDonor(row)) continue;
      const result = scoreDonorVotes(row, votes, billsByTitle);
      if (result.rate == null) continue;
      weighted += (amount / total) * result.rate;
    }
  }
  const share = total > 0 ? bigMoney / total : null;
  let scoredAmount = 0;
  let alignedAmount = 0;
  if (total > 0) {
    for (const row of donations) {
      const amount = Number(row.total_amount ?? row.amount) || 0;
      if (amount <= 0 || !isBigMoneyDonor(row)) continue;
      const result = scoreDonorVotes(row, votes, billsByTitle);
      if (result.rate == null) continue;
      scoredAmount += amount;
      alignedAmount += amount * result.rate;
    }
  }
  const voteRate = scoredAmount > 0 && scoredVotes > 0 ? alignedAmount / scoredAmount : null;
  const scoredShare = bigMoney > 0 ? scoredAmount / bigMoney : 0;
  const weight = voteRate == null ? 0 : evidenceWeight(scoredShare, scoredVotes);
  const blendedVoteRate = voteRate == null ? 0.5 : (weight * voteRate + (1 - weight) * 0.5);
  let bigMoneyAlignment = null;
  let bigMoneyBasis = null;
  if (share != null && voteRate != null && weight >= LIMITED_EVIDENCE_WEIGHT) {
    bigMoneyAlignment = Math.round(100 * share * (0.5 + 0.5 * blendedVoteRate));
    bigMoneyBasis = "votes_and_funding";
  } else if (share != null && voteRate != null) {
    bigMoneyAlignment = Math.round(100 * share * (0.5 + 0.5 * blendedVoteRate));
    bigMoneyBasis = "funding_mix_limited";
  } else if (share != null) {
    bigMoneyAlignment = Math.round(100 * share * 0.75);
    bigMoneyBasis = "funding_mix";
  }
  return {
    big_money_alignment: bigMoneyAlignment,
    big_money_basis: bigMoneyBasis,
    big_money_share: share == null ? null : Math.round(share * 1000) / 10,
    big_money_amount: Math.round(bigMoney),
    recorded_money_total: Math.round(total),
    big_money_scored_donors: scoredDonors,
    big_money_scored_votes: scoredVotes,
    big_money_scored_share: Math.round(scoredShare * 1000) / 10,
    big_money_confidence: Math.round(weight * 1000) / 1000,
    bigMoneyReady: bigMoneyAlignment != null,
  };
}

function smallDollarShare(fec = {}) {
  const receipts = Number(fec.receipts ?? fec.fec_receipts);
  const small = Number(fec.individual_unitemized_contributions ?? fec.small_dollar_amount);
  if (!Number.isFinite(receipts) || receipts <= 0 || !Number.isFinite(small) || small < 0) return null;
  return small / receipts;
}

function scoreSmallDonor({ fec = null, constituentMatchRate = null } = {}) {
  const share = fec && !fec.no_match ? smallDollarShare(fec) : null;
  const constituent = constituentMatchRate == null ? null : Number(constituentMatchRate);
  const hasConstituent = Number.isFinite(constituent) && constituent >= 0 && constituent <= 1;
  const missingBasis = fec && fec.no_match ? "no FEC match" : "unavailable";
  if (share == null && !hasConstituent) {
    return {
      small_donor_alignment: null,
      small_dollar_share: null,
      small_donor_basis: missingBasis,
      constituent_alignment: null,
    };
  }
  if (share != null && hasConstituent) {
    return {
      small_donor_alignment: share > 0 && share < 0.005 ? 1 : Math.round(100 * (0.5 * share + 0.5 * constituent)),
      small_dollar_share: Math.round(share * 1000) / 10,
      small_donor_basis: "small_dollar_and_constituent",
      constituent_alignment: Math.round(constituent * 100),
    };
  }
  if (share == null) {
    return {
      small_donor_alignment: null,
      small_dollar_share: null,
      small_donor_basis: missingBasis,
      constituent_alignment: hasConstituent ? Math.round(constituent * 100) : null,
    };
  }
  return {
    small_donor_alignment: share > 0 && share < 0.005 ? 1 : Math.round(share * 100),
    small_dollar_share: Math.round(share * 1000) / 10,
    small_donor_basis: "small_dollar_only",
    constituent_alignment: null,
  };
}

function scoreMemberAlignment(input = {}) {
  return {
    ...scoreBigMoney(input),
    ...scoreSmallDonor(input),
  };
}

function smallDonorPercentile(share, eligibleShares) {
  if (share == null || share === "") return null;
  const value = Number(share);
  const values = (eligibleShares || []).filter((item) => item != null && item !== "").map(Number).filter((item) => Number.isFinite(item));
  if (!Number.isFinite(value) || !values.length) return null;
  const lower = values.filter((item) => item < value).length;
  return Math.round((100 * lower) / values.length);
}

function assignSmallDonorPercentiles(rows) {
  const eligible = (rows || []).filter((row) => row && row.publish && row.small_dollar_share != null);
  const shares = eligible.map((row) => row.small_dollar_share);
  return (rows || []).map((row) => ({
    ...row,
    small_donor_percentile: row && row.publish ? smallDonorPercentile(row.small_dollar_share, shares) : null,
  }));
}

function moneyLabel(amount) {
  const n = Number(amount) || 0;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)} million`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)} thousand`;
  return `$${Math.round(n)}`;
}

function alignmentView(row = {}) {
  const big = row.big_money_alignment;
  const percentile = row.small_donor_percentile;
  const share = row.big_money_share;
  const smallShare = row.small_dollar_share ?? row.small_donor_alignment;
  const shareWords = smallShare == null ? null : Math.round(Number(smallShare));
  return {
    bigReady: big != null,
    bigScore: big,
    bigShare: share,
    bigBasis: row.big_money_basis || (Number(row.big_money_scored_votes) > 0 ? "votes_and_funding" : "funding_mix"),
    bigText: big == null
      ? "Not yet assessed"
      : row.big_money_basis === "funding_mix_limited"
        ? "Based on funding mix; limited scored votes on these donors' interests"
        : (row.big_money_basis === "funding_mix" || !(Number(row.big_money_scored_votes) > 0))
        ? "Based on funding mix; no scored votes on these donors' interests yet"
        : `Big-money share of recorded committee money, combined with how often votes matched those donors' interests, scores ${big}.`,
    bigShareText: share == null
      ? (big == null ? null : "Big-money share of recorded committee money is not on file.")
      : `These donors are ${share}% of recorded committee money (${moneyLabel(row.big_money_amount)} of ${moneyLabel(row.recorded_money_total)}).`,
    smallReady: percentile != null,
    smallScore: percentile,
    smallText: percentile == null || shareWords == null
      ? "Not yet assessed"
      : `${shareWords}% of receipts from small donors · higher than ${percentile}% of members`,
  };
}

module.exports = {
  LARGE_DONOR_AVERAGE,
  COVERAGE_TARGET,
  MATCH_TARGET,
  LIMITED_EVIDENCE_WEIGHT,
  HOW_CALCULATED,
  evidenceWeight,
  averageGift,
  isBigMoneyDonor,
  donorIndustry,
  scoreBigMoney,
  scoreSmallDonor,
  scoreMemberAlignment,
  smallDollarShare,
  smallDonorPercentile,
  assignSmallDonorPercentiles,
  alignmentView,
};
