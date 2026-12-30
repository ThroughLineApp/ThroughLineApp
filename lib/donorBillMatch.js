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
  if (key === "defense" && /continuing appropriations|continuing resolution/.test(billTitle(bill))) return false;
  const specific = specificHit(rule, bill);
  // Budget resolutions, continuing resolutions, broad appropriations, omnibus
  // bills, and rules match only when the title specifically targets this industry.
  if (/^providing for consideration of/.test(billTitle(bill))) return false;
  if (isBroadVehicle(bill)) return specific;
  if (/commemorative coin|congressional gold medal/.test(billTitle(bill))) return specific;
  if (specific) {
    const titleHit = termHit(billTitle(bill), rule.titleTerms);
    const area = clean(bill.policy_area || bill.policyArea);
    if (!titleHit && area && (rule.specificPolicyAreas || []).length && !(rule.specificPolicyAreas || []).includes(area)) return false;
    return true;
  }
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

// Favored passage side for a donor industry on a specific bill.
// unknown stays unknown. Procedural votes use the same side, except a
// motion to recommit, which favors the opposite side.
const DONOR_PASSAGE_OVERRIDES = {
  "HR 3633": { crypto: "Yea" },
  "HR 8800": { defense: "Yea" },
  "S 4784": { defense: "Yea" },
  "SJRES 188": { oil_gas: "Nay" },
  "SJRES 3": { crypto: "Yea" },
};

function billKey(value) {
  return String(value || "").toUpperCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
}

function passageDecision(industry, bill = {}) {
  const key = industryKey({ industry, name: bill.donorName });
  const id = billKey(bill.bill_id || bill.billId);
  const override = DONOR_PASSAGE_OVERRIDES[id];
  if (override && override[key]) return { side: override[key], rule: `override:${id}:${key}` };
  const title = `${bill.bill_title || bill.billTitle || ""} ${bill.short_title || bill.shortTitle || ""}`.toLowerCase();
  if (key === "defense" && /national defense authorization|\bndaa\b/.test(title)) return { side: "Yea", rule: "rule:defense:ndaa" };
  if (key === "defense" && /war powers|remove (?:u\.s\.|united states) (?:armed )?forces|removal of u\.s\. forces/.test(title)) return { side: "Nay", rule: "rule:defense:war_powers" };
  if (key === "crypto" && /digital asset market clarity|digital asset/.test(title) && !/disapprov/.test(title)) return { side: "Yea", rule: "rule:crypto:digital_asset" };
  if (key === "crypto" && /disapprov/.test(title) && /digital asset|broker reporting/.test(title)) return { side: "Yea", rule: "rule:crypto:disapproval" };
  if (key === "oil_gas" && /disapprov/.test(title) && /repeal/.test(title) && /power plant|emission/.test(title)) return { side: "Nay", rule: "rule:oil_gas:emissions_repeal" };
  return { side: null, rule: "unknown" };
}

function passageSide(industry, bill = {}) {
  return passageDecision(industry, bill).side;
}

function voteMotion(question) {
  const text = String(question || "").toLowerCase();
  if (/recommit/.test(text)) return "recommit";
  if (/cloture|motion to proceed|motion to discharge|motion to concur|passage|pass\b|on the (?:joint )?resolution|con\.? ?res|sjres|hjres|hconres/.test(text)) return "advance";
  if (!text || /^[hs]/.test(text)) return "advance";
  return "unknown";
}

function donorInterestVote(input = {}) {
  const side = passageSide(input.industry, input);
  if (!side) return "unknown";
  const motion = voteMotion(input.vote_question || input.voteQuestion || input.procedural_step || input.proceduralStep);
  if (motion === "unknown") return "unknown";
  if (motion === "recommit") return side === "Yea" ? "Nay" : "Yea";
  return side;
}

function donorInterestRecord(input = {}) {
  const decision = passageDecision(input.industry, input);
  let side = decision.side;
  let rule = decision.rule;
  if (!side) {
    return { donor_interest_vote: "unknown", donor_interest_rule: rule, donor_interest_side: "unknown" };
  }
  const motion = voteMotion(input.vote_question || input.voteQuestion || input.procedural_step || input.proceduralStep);
  if (motion === "unknown") {
    return { donor_interest_vote: "unknown", donor_interest_rule: `${rule}:motion_unknown`, donor_interest_side: "unknown" };
  }
  if (motion === "recommit") {
    side = side === "Yea" ? "Nay" : "Yea";
    rule = `${rule}:recommit`;
  }
  const aligned = donorInterestAlignment(input.how_voted || input.howVoted, side);
  const vote = aligned.label === "Voted with donor's interest"
    ? "with"
    : aligned.label === "Voted against donor's interest"
      ? "against"
      : "unknown";
  return { donor_interest_vote: vote, donor_interest_rule: rule, donor_interest_side: side };
}

function storedDonorInterest(value) {
  return value === "with" || value === "against" || value === "unknown" ? value : null;
}

function donorInterestAlignment(howVoted, interest) {
  const vote = String(howVoted || "").trim().toLowerCase();
  const voted = vote === "yea" || vote === "aye" || vote === "yes" ? "Yea" : vote === "nay" || vote === "no" ? "Nay" : null;
  if (!voted || (interest !== "Yea" && interest !== "Nay")) {
    return { tone: "neutral", label: voted ? "Donor interest unclear" : "Vote not recorded", interest: "unknown" };
  }
  const withDonor = voted === interest;
  return {
    tone: withDonor ? "against" : "with",
    label: withDonor ? "Voted with donor's interest" : "Voted against donor's interest",
    interest,
    voteWord: voted,
  };
}

module.exports = {
  DONOR_BILL_MATCH,
  DONOR_PASSAGE_OVERRIDES,
  donorInterestVote,
  donorInterestRecord,
  storedDonorInterest,
  donorInterestAlignment,
  industryKey,
  donorMatchesBill,
  conglomerateMatchesBill,
  matchedReceipts,
  matchedIssueChips,
  donationPrecedesVoteWithinGap,
  MAX_DONATION_VOTE_GAP_DAYS,
  isBroadVehicle,
};
