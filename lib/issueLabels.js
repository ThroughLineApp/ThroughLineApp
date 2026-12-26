// Shared issue labels for politician receipts, throughlines, and alerts.
// throughline_events.donor_industry currently stores the classified issue
// key (economic, healthcare, …), not a separate OpenSecrets industry name.

"use strict";

const DIMENSION_LABELS = {
  economic: "Economic Policy",
  healthcare: "Healthcare",
  climate: "Climate & Energy",
  criminal: "Criminal Justice",
  immigration: "Immigration",
  foreign: "Foreign Policy",
  education: "Education",
  freedom: "Personal Freedom",
  guns: "Gun Policy",
  housing: "Housing & Urban",
  tech: "Tech & Privacy",
  voting: "Electoral Rights",
};

function cleanKey(value) {
  const key = String(value || "").trim();
  if (!key || /^unknown$/i.test(key)) return "";
  return key;
}

function issueKeyFromEvent(event) {
  const tags = Array.isArray(event?.issue_tags) ? event.issue_tags : [];
  for (const tag of tags) {
    const key = cleanKey(tag).toLowerCase();
    if (DIMENSION_LABELS[key]) return key;
  }
  const dimension = cleanKey(event?.dimension).toLowerCase();
  if (DIMENSION_LABELS[dimension]) return dimension;
  const industry = cleanKey(event?.donor_industry).toLowerCase();
  if (DIMENSION_LABELS[industry]) return industry;
  return "";
}

function issueLabelFromEvent(event) {
  const key = issueKeyFromEvent(event);
  return key ? DIMENSION_LABELS[key] : null;
}

function donorIndustryLabel(value) {
  const raw = cleanKey(value);
  if (!raw) return null;
  return DIMENSION_LABELS[raw.toLowerCase()] || raw;
}

module.exports = {
  DIMENSION_LABELS,
  issueKeyFromEvent,
  issueLabelFromEvent,
  donorIndustryLabel,
};
