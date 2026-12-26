// Feed-card donor line: committee type, plus industry or cause when known.
// "No connected organization on file" stays on the detail page.

"use strict";

const ORGANIZATION_TYPE_LABELS = {
  C: "Corporate PAC",
  L: "Labor union PAC",
  M: "Membership PAC",
  T: "Trade association PAC",
  V: "Cooperative PAC",
  W: "Corporation without capital stock PAC",
};

function committeeTypeLabel(donor = {}) {
  const type = String(donor.committeeType || donor.committee_type || "").trim().toUpperCase();
  const designation = String(donor.designation || "").trim().toUpperCase();
  const orgType = String(donor.organizationType || donor.organization_type || "").trim().toUpperCase();
  const kind = String(donor.donationKind || donor.donation_kind || "").trim();
  const name = String(donor.name || donor.committeeName || "");
  if (designation === "D" || /leadership pac/i.test(name)) return "Leadership PAC";
  if (type === "X" || type === "Y" || type === "Z" || /\b(dscc|dccc|nrsc|nrcc|dnc|rnc)\b/i.test(name)) return "Party committee";
  if (kind === "super_pac" || type === "O" || type === "U" || type === "I") return "Super PAC";
  if (ORGANIZATION_TYPE_LABELS[orgType]) return ORGANIZATION_TYPE_LABELS[orgType];
  if (kind === "individual") return "Individual";
  if (kind === "undisclosed") return "Undisclosed";
  return "PAC";
}

function donorSubtitle(donor = {}) {
  const type = committeeTypeLabel(donor);
  const cause = String(donor.causeLabel || donor.cause_label || donor.industry || "").trim();
  const causeLooksLikeOrg = cause && cause === String(donor.connectedOrganization || donor.connected_organization || "").trim();
  const bits = [type];
  if (cause && !causeLooksLikeOrg) bits.push(cause);
  else if (cause && causeLooksLikeOrg && !/^(pac|committee)$/i.test(cause)) bits.push(cause);
  return bits.join(" · ");
}

function donorMonogram(name) {
  const cleaned = String(name || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b(political action committee|pac|inc|incorporated|corporation|committee|the|for|of|and|llc)\b/gi, " ")
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned.split(" ").filter(Boolean);
  if (!words.length) return "PAC";
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 3).map((word) => word[0]).join("").toUpperCase();
}

function shareCaption(donationKind) {
  if (String(donationKind || "") === "super_pac") return "Share of outside money spent for this member";
  return "Share of this member's PAC money";
}

function circleSize(amount, { compact = false } = {}) {
  const value = Math.max(1, Math.abs(Number(amount) || 0));
  const minAmt = 1000;
  const maxAmt = 50000000;
  const minSize = compact ? 44 : 48;
  const maxSize = compact ? 78 : 92;
  const clamped = Math.min(maxAmt, Math.max(minAmt, value));
  const t = (Math.log10(clamped) - Math.log10(minAmt)) / (Math.log10(maxAmt) - Math.log10(minAmt));
  return Math.round(minSize + t * (maxSize - minSize));
}

module.exports = {
  committeeTypeLabel,
  donorSubtitle,
  donorMonogram,
  circleSize,
  shareCaption,
  ORGANIZATION_TYPE_LABELS,
};
