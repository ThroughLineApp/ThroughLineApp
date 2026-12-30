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
const STATE_CODES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "IA", "ID", "IL", "IN",
  "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC", "ND", "NE", "NH", "NJ",
  "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VA", "VT", "WA",
  "WI", "WV", "WY",
]);
// Short all-caps tokens taken from distinct donor names in the database.
// Ordinary words such as JOBS and KOCH stay off this list so they title-case.
const KEEP_UPPER = new Set([
  "PAC", "USA", "US", "LLC", "LLP", "PC", "AFL", "CIO", "NEA", "API",
  "RTX", "SEIU", "AFSCME", "COPE", "NRA", "AIPAC", "UAW", "IBEW", "USW", "CAP",
  "ICBA", "IUOE", "LIUNA", "OPEIU", "RWDSU", "IATSE", "AFT", "CWA", "UA",
  "DSCC", "DCCC", "NRSC", "NRCC", "DNC", "RNC",
  "AKA", "DBA", "FKA", "SSF", "ASSN", "ASSOC", "CMTE", "GOVT", "INTL", "EDUC", "COMM",
  "HSBC", "PNC", "UBS", "BNY", "BP", "GE", "GM", "CVS", "IBM", "SES", "IHG", "AI",
  "COM", "ORG", "NET", "ENT", "OB", "EMPL", "ELEC", "GYN",
  "MAGA", "LGBTQ", "LGBT", "II", "III", "IV",
  "AAP", "AAPI", "AAPS", "AAJ", "AAOS", "AACAP", "AAEM", "AAHOA", "AACS", "AAR", "AAPAN",
  "ACA", "ACC", "ACP", "ACU", "ADF", "ADM", "AES", "AFP", "AFS", "AFSA", "AHIP", "AIPLA",
  "AMC", "AMFA", "AMFAM", "AMGA", "AMI", "AMO", "AMRPA", "APC", "APIA",
  "ASA", "ASC", "ASCAP", "ASCP", "ASHA", "ASLRRA", "ASPPA", "ATA", "ATI", "AUVSI",
  "BMI", "BMO", "BSA", "CACI", "CBOE", "CMA", "CTIA", "CUNA",
  "DLA", "EDF", "FAA", "FEC", "HBI", "HCA",
  "IAAPA", "ICI", "ICSC", "ICU", "IDFA", "IIUSA", "IPA", "IPAA",
  "NABH", "NABIP", "NAFCU", "NAM", "NAPEO", "NARFE", "NARPM", "NASCOE", "NATSO",
  "NBAA", "NCBA", "NCTA", "NEMA", "NJASAP", "NOSSCR", "NPA", "NRDC", "NSSF",
  "OOIDA", "PBA", "PCMA", "SCPBA", "SEEC", "SIA", "SRPPIC", "SWAPA",
  "TIAA", "USAA", "USACS", "USRPA", "WISPA", "MEBA", "ABA", "AMA", "ADA",
  "APL", "LPA", "OSI", "SSAB", "IP", "AKSM", "BIRPC",
  "ALPI", "AMHP", "ANFP", "AO", "AON", "APDA", "ARPS", "ASCO", "ATN", "AZOA",
  "BAE", "BAPS", "BASF", "BOG", "BOK", "CAAG", "CAE", "CAI", "CCAGW", "CCFI",
  "CE4A", "CFFE", "CGI", "CIPA", "CME", "CMHA", "CMU", "CNA", "CRPPA", "CVA",
  "DFA", "DGA", "DMFI", "DTE", "EB4C", "EDJ", "EDP", "EDPMA", "EMD", "EQT",
  "FCU", "FECR", "FMEA", "FMI", "GCE", "GCI", "GOA", "GPA", "GPSA", "HAFA",
  "IAP", "IEC", "IEX", "IONQ", "IRFA", "ITC", "ITG", "JDCA", "KCI", "LMI",
  "LRA", "LSEG", "LSTA", "MBDA", "MDU", "NCHA", "NCO", "NEPA", "NMI", "NYIC",
  "OAV", "OGE", "PCAF", "RGA", "RPA", "RWA", "RWE", "SSA", "UCA", "UCB", "UGI",
  "UPIC", "USAP", "USCR", "VNA", "WEC",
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

function insideParentheses(raw, offset, length) {
  const open = raw.lastIndexOf("(", offset);
  if (open === -1) return false;
  const close = raw.indexOf(")", offset + length);
  if (close === -1) return false;
  const nested = raw.indexOf("(", open + 1);
  return nested === -1 || nested > close;
}

function titleCaseDonorName(name) {
  const raw = String(name || "").trim();
  if (!raw || raw !== raw.toUpperCase() || !/[A-Z]/.test(raw)) return raw;
  if (NAME_OVERRIDES.has(raw)) return NAME_OVERRIDES.get(raw);
  return raw.replace(/[A-Za-z0-9']+/g, (word, offset) => {
    const upper = word.toUpperCase();
    const letters = upper.replace(/[^A-Z0-9]/g, "");
    // All-caps tokens inside parentheses keep their capitals, including ICBA and MORPAC.
    if (insideParentheses(raw, offset, word.length)) return upper;
    // BANKPAC, KOCHPAC, MORPAC, AMPAC, AAPAC, and other tokens ending in PAC stay uppercase.
    if (letters === "PAC" || letters.endsWith("PAC")) return upper;
    const lower = word.toLowerCase();
    if (upper === "INC") return "Inc";
    if (SMALL_WORDS.has(lower)) {
      if (offset === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
      return lower;
    }
    if (letters.length === 1) return upper;
    if (KEEP_UPPER.has(letters) || STATE_CODES.has(letters)) return upper;
    // PEOPLE stays uppercase in AFSCME PEOPLE, and title-cases in ordinary names.
    if (letters === "PEOPLE" && /\bAFSCME\s+PEOPLE\b/.test(raw)) return upper;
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
