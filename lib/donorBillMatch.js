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

function billTitle(bill = {}) {
  return clean(bill.bill_title || bill.billTitle || bill.bill_name || bill.billName || "");
}

function subjectText(bill = {}) {
  const raw = bill.subjects || bill.legislative_subjects || bill.legislativeSubjects || [];
  const list = Array.isArray(raw) ? raw : String(raw).split(/[;|]/);
  return list.map(clean).filter(Boolean).join(" ");
}

function termHit(text, terms) {
  if (!text) return false;
  const padded = ` ${text.replace(/[^a-z0-9]+/g, " ")} `;
  return (terms || []).some((term) => padded.includes(` ${clean(term)} `));
}

function isDefenseAuthorization(text) {
  return /national defense authorization|\bndaa\b/.test(text);
}

function isBroadVehicle(bill = {}) {
  const title = billTitle(bill);
  const id = clean(bill.bill_id || bill.billId || "");
  const text = `${title} ${id}`;
  if (isDefenseAuthorization(text)) return false;
  if (/^providing for consideration of/.test(title)) return true;
  if (/congressional budget|budget resolution|setting forth the congressional budget|concurrent resolution on the budget/.test(text)) return true;
  if (/continuing resolution|continuing appropriations/.test(text)) return true;
  if (/\bomnibus\b/.test(text)) return true;
  if (/making appropriations|appropriations act|consolidated appropriations/.test(text)) return true;
  if (/\b(?:h|s)\s*con\s*res\b|\b(?:hconres|sconres)\b/.test(id) && /budget/.test(title)) return true;
  return false;
}

function subjectCount(bill = {}) {
  const raw = bill.subjects || bill.legislative_subjects || bill.legislativeSubjects || [];
  const list = Array.isArray(raw) ? raw : String(raw).split(/[;|]/);
  return list.map(clean).filter(Boolean).length;
}

function specificHit(rule, bill = {}) {
  const titleHit = termHit(billTitle(bill), rule.titleTerms);
  // Funding bills list nearly every agency they touch. A subject buried in that
  // list does not mean the bill specifically targets the industry.
  if (isBroadVehicle(bill) || subjectCount(bill) > 25) return titleHit;
  return titleHit || termHit(subjectText(bill), rule.subjectTerms);
}

const CONGLOMERATE_PAC_IDS = new Set(["C00236489"]);
const CONGLOMERATE_BUSINESS_TERMS = [
  "oil and gas", "petroleum", "natural gas", "pipeline", "pipelines",
  "refining", "refinery", "refineries", "emission", "emissions",
  "air quality", "chemical", "chemicals", "timber", "paper", "pulp",
  "fertilizer", "fertilizers",
];

function isConglomerateDonor(donor = {}) {
  const pacId = String(donor.pacId || donor.pac_id || donor.donor_pac_id || donor.committee_id || "").trim().toUpperCase();
  if (CONGLOMERATE_PAC_IDS.has(pacId)) return true;
  const name = clean(donor.name || donor.committee_name || donor.donor_name || donor.connected_organization || donor.connectedOrganization);
  return /\bkoch\b/.test(name);
}

function conglomerateMatchesBill(bill = {}) {
  const title = billTitle(bill);
  if (/^providing for consideration of/.test(title) || isBroadVehicle(bill)) return false;
  const subjects = subjectText(bill);
  const titleHit = termHit(title, CONGLOMERATE_BUSINESS_TERMS);
  // A long subject list can mention oil or air quality without the bill
  // specifically targeting that business.
  const businessHit = titleHit || (subjectCount(bill) <= 25 && termHit(subjects, CONGLOMERATE_BUSINESS_TERMS));
  if (/\b(conservation|wildlife|fisher(?:y|ies)|habitat|birds?)\b/.test(title) && !businessHit) return false;
  return businessHit;
}

function isConsumerFinanceRule(bill = {}) {
  const text = `${billTitle(bill)} ${subjectText(bill)}`;
  if (/national defense authorization|\bndaa\b|war powers/.test(text)) return false;
  return /consumer financial protection|military lending|servicemember/.test(text);
}

function donorMatchesBill(donor = {}, bill = {}) {
  if (isConglomerateDonor(donor)) return conglomerateMatchesBill(bill);
  const key = industryKey(donor);
  const rule = key ? DONOR_BILL_MATCH[key] : null;
  if (!rule) return false;
  if (key === "defense" && isConsumerFinanceRule(bill)) return false;
  const specific = specificHit(rule, bill);
  // Budget resolutions, continuing resolutions, broad appropriations, omnibus
  // bills, and rules match only when the title specifically targets this industry.
  if (/^providing for consideration of/.test(billTitle(bill))) return false;
  if (isBroadVehicle(bill)) return specific;
  if (/commemorative coin|congressional gold medal/.test(billTitle(bill))) return specific;
  if (specific) return true;
  if (subjectCount(bill) > 25) return false;
  const area = clean(bill.policy_area || bill.policyArea);
  return Boolean(area) && (rule.specificPolicyAreas || []).includes(area);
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
  conglomerateMatchesBill,
  matchedReceipts,
  matchedIssueChips,
  donationPrecedesVoteWithinGap,
  MAX_DONATION_VOTE_GAP_DAYS,
  isBroadVehicle,
};
