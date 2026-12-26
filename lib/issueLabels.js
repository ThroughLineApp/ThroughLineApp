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

function issueKeysFromEvent(event) {
  const keys = [];
  const add = (value) => {
    const key = cleanKey(value).toLowerCase();
    if (DIMENSION_LABELS[key] && !keys.includes(key)) keys.push(key);
  };
  const tags = Array.isArray(event?.issue_tags) ? event.issue_tags : [];
  for (const tag of tags) add(tag);
  add(event?.dimension);
  add(event?.donor_industry);
  return keys;
}

function issueKeyFromEvent(event) {
  return issueKeysFromEvent(event)[0] || "";
}

function issueLabelFromEvent(event) {
  const key = issueKeyFromEvent(event);
  return key ? DIMENSION_LABELS[key] : null;
}

function presentIssueKeys(events) {
  const present = new Set();
  for (const event of events || []) {
    for (const key of issueKeysFromEvent(event)) present.add(key);
  }
  return Object.keys(DIMENSION_LABELS).filter((key) => present.has(key));
}

function donorIndustryLabel(value) {
  const raw = cleanKey(value);
  if (!raw) return null;
  return DIMENSION_LABELS[raw.toLowerCase()] || raw;
}

module.exports = {
  DIMENSION_LABELS,
  issueKeysFromEvent,
  issueKeyFromEvent,
  issueLabelFromEvent,
  presentIssueKeys,
  donorIndustryLabel,
};
