// Match a donor's industry or cause to the bill in front of them.
// The mapping lives in data/donorBillMatch.js.

"use strict";

const { DONOR_BILL_MATCH } = require("../data/donorBillMatch");
const { causeFromCommittee } = require("./pacAttribution");

function clean(value) {
  return String(value || "").trim().toLowerCase();
}

function industryKey(donor = {}) {
  const direct = clean(donor.industry || donor.cause_label || donor.causeLabel || donor.cause);
  for (const [key, rule] of Object.entries(DONOR_BILL_MATCH)) {
    if (rule.labels.includes(direct) || direct === key) return key;
  }
  const inferred = causeFromCommittee({
    committeeName: donor.name || donor.committee_name || donor.committeeName || donor.donor_pac_name || donor.donor_name,
    connectedOrganization: donor.connected_organization || donor.connectedOrganization,
  });
  return inferred.industry && DONOR_BILL_MATCH[inferred.industry] ? inferred.industry : null;
}

function billHaystack(bill = {}) {
  return [
    bill.bill_title || bill.billTitle || bill.bill_name || bill.billName,
    bill.bill_name_enriched,
    bill.vote_question,
  ].map(clean).join(" ");
}

function donorMatchesBill(donor = {}, bill = {}) {
  const key = industryKey(donor);
  const rule = key ? DONOR_BILL_MATCH[key] : null;
  if (!rule) return false;
  const area = clean(bill.policy_area || bill.policyArea);
  const haystack = billHaystack(bill);
  const titleHit = rule.titleTerms.some((term) => haystack.includes(term));
  // A stored policy area is the bill topic. A leftover dimension, such as
  // "foreign" on the college sports bill, does not override it.
  if (area) {
    if (!rule.policyAreas.includes(area) && !titleHit) return false;
    if ((rule.tightPolicyAreas || []).includes(area)) return true;
    return titleHit;
  }
  const topics = (bill.issue_tags || bill.issues || []).map(clean);
  if (topics.some((topic) => rule.topics.includes(topic))) return true;
  return titleHit;
}

const MAX_DONATION_VOTE_GAP_DAYS = 730;

function matchedIssueChips(donor = {}) {
  const key = industryKey(donor);
  const rule = key ? DONOR_BILL_MATCH[key] : null;
  return rule ? [...rule.topics] : [];
}

function donationPrecedesVoteWithinGap(donationDate, voteDate, maxDays = MAX_DONATION_VOTE_GAP_DAYS) {
  const donated = Date.parse(donationDate || "");
  const voted = Date.parse(voteDate || "");
  if (!Number.isFinite(donated) || !Number.isFinite(voted) || donated >= voted) return false;
  return Math.round((voted - donated) / 86400000) <= maxDays;
}

function matchedReceipts(rows) {
  return (rows || []).filter((row) => donorMatchesBill({
    industry: row.industry,
    cause_label: row.cause_label || row.causeLabel,
    name: row.donor_name || row.donor_pac_name,
    donor_name: row.donor_name,
    connected_organization: row.connected_organization,
  }, row));
}

module.exports = {
  DONOR_BILL_MATCH,
  industryKey,
  donorMatchesBill,
  matchedReceipts,
  matchedIssueChips,
  donationPrecedesVoteWithinGap,
  MAX_DONATION_VOTE_GAP_DAYS,
};
