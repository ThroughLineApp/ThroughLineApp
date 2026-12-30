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
// Tokens that stay uppercase even when they contain a vowel or run longer than 4 letters.
const KEEP_UPPER = new Set([
  "PAC", "USA", "US", "LLC", "AFL", "CIO", "NEA", "API", "MPAC",
  "RTX", "SEIU", "AFSCME", "COPE", "PEOPLE", "BANKPAC", "KOCHPAC",
  "NRA", "AIPAC", "UAW", "IBEW",
]);
// Full-name overrides for PAC strings the token rule would still mangle.
const NAME_OVERRIDES = new Map([
  ["AFSCME PEOPLE", "AFSCME PEOPLE"],
  ["SEIU COPE", "SEIU COPE"],
  ["RTX", "RTX"],
]);

function hasVowel(word) {
  return /[AEIOUY]/i.test(word);
}

function titleCaseDonorName(name) {
  const raw = String(name || "").trim();
  if (!raw || raw !== raw.toUpperCase() || !/[A-Z]/.test(raw)) return raw;
  if (NAME_OVERRIDES.has(raw)) return NAME_OVERRIDES.get(raw);
  return raw.replace(/[A-Za-z0-9']+/g, (word, offset) => {
    const upper = word.toUpperCase();
    const before = raw[offset - 1];
    const after = raw[offset + word.length];
    const parenthesized = before === "(" && after === ")";
    if (KEEP_UPPER.has(upper)) return upper;
    // Parenthesized short names such as (MPAC) or (KOCHPAC) stay uppercase.
    if (parenthesized && word.length <= 8 && (!hasVowel(word) || KEEP_UPPER.has(upper))) return upper;
    const lower = word.toLowerCase();
    if (upper === "INC") return "Inc";
    if (SMALL_WORDS.has(lower)) {
      if (offset === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
      return lower;
    }
    // Tokens without vowels are acronyms. Normal words, including short ones
    // such as Jobs and Koch, are title-cased.
    if (word.length >= 2 && word.length <= 6 && !hasVowel(word)) return upper;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  });
}

function partyPlaceLabel(party, state) {
  const raw = String(party || "").trim();
  const code = raw.toUpperCase();
  let name = "";
  if (!raw) name = "";
  else if (code === "D" || code === "DEM" || code === "DEMOCRAT" || code === "DEMOCRATIC") name = "Democrat";
  else if (code === "R" || code === "REP" || code === "REPUBLICAN") name = "Republican";
  else if (code === "I" || code === "IND" || code === "INDEPENDENT") name = "Independent";
  else name = raw;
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
