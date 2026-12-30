// Resolve a PAC display name from stored committee fields.
// donor_name holds the FEC committee id; donor_pac_name holds the cached name.

"use strict";

function isRawPacId(value) {
  return /^C\d{8}$/i.test(String(value || "").trim());
}

function donorDisplayName(event) {
  const storedName = String(event?.donor_pac_name || "").trim();
  if (storedName && !isRawPacId(storedName)) return storedName;
  const raw = String(event?.donor_name || "").trim();
  if (raw && !isRawPacId(raw)) return raw;
  return "PAC Donor";
}

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "for", "in", "of", "on", "or", "the", "to"]);
const KEEP_UPPER = new Set(["PAC", "USA", "US", "LLC", "AFL", "CIO", "NEA", "API", "MPAC"]);

function titleCaseDonorName(name) {
  const raw = String(name || "").trim();
  if (!raw || raw !== raw.toUpperCase() || !/[A-Z]/.test(raw)) return raw;
  return raw.replace(/[A-Za-z0-9']+/g, (word, offset) => {
    const upper = word.toUpperCase();
    if (KEEP_UPPER.has(upper)) return upper;
    const before = raw[offset - 1];
    if (before === "(" && word.length <= 6) return upper;
    const lower = word.toLowerCase();
    if (offset > 0 && SMALL_WORDS.has(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  });
}

function partyPlaceLabel(party, state) {
  const code = String(party || "").trim().toUpperCase();
  const name = code === "D" || code.startsWith("DEM")
    ? "Democrat"
    : code === "R" || code.startsWith("REP")
      ? "Republican"
      : code
        ? "Independent"
        : "";
  return [name, state].filter(Boolean).join(" · ");
}

function applyPacAttribution(donor, row) {
  if (!donor || !row) return donor;
  return {
    ...donor,
    causeLabel: row.cause_label || donor.causeLabel,
    connectedOrganization: row.connected_organization || donor.connectedOrganization,
    whoTheyAre: row.who_they_are || donor.whoTheyAre,
    donationKind: row.donation_kind || donor.donationKind,
    logoUrl: row.logo_url || donor.logoUrl,
    committeeType: row.committee_type || donor.committeeType,
    designation: row.designation || donor.designation,
    organizationType: row.organization_type || donor.organizationType,
    industry: row.industry || donor.industry,
  };
}

module.exports = { isRawPacId, donorDisplayName, titleCaseDonorName, partyPlaceLabel, applyPacAttribution };
