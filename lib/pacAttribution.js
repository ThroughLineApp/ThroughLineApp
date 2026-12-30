// Classify an FEC committee master row. Cause labels for the largest
// committees live in public.pac_attributions, not in JSX.

const SUPER_PAC_TYPES = new Set(["O", "U", "I"]);
const PAC_TYPES = new Set(["Q", "N", "V", "W"]);

function cleanConnected(value) {
  const text = String(value || "").trim();
  if (!text || /^none$/i.test(text)) return null;
  return text;
}

function donationKindFromType(committeeType) {
  const type = String(committeeType || "").trim().toUpperCase();
  if (SUPER_PAC_TYPES.has(type)) return "super_pac";
  if (PAC_TYPES.has(type)) return "pac";
  if (!type) return "undisclosed";
  return "pac";
}

function candidateCommittee(name) {
  return /\bfor (senate|congress|house|president|governor)\b/i.test(String(name || ""));
}

function causeFromCommittee(row) {
  const connected = cleanConnected(row.connectedOrganization);
  const name = String(row.committeeName || "").trim();
  if (candidateCommittee(name)) return { industry: null, cause: null, causeLabel: null };
  if (/\bcpac\b/i.test(name)) return { industry: null, cause: null, causeLabel: null };
  if (/\bapartment association\b/i.test(`${connected || ""} ${name}`)) {
    return { industry: "housing", cause: "housing", causeLabel: "housing" };
  }
  const haystack = `${connected || ""} ${name}`.toLowerCase()
    .replace(/\bunion pacific\b/g, " ")
    .replace(/\bmore perfect union\b/g, " ")
    .replace(/\bin union usa\b/g, " ");
  const rules = [
    [/\b(petroleum|oil|exxon|chevron|conocophillips|koch)\b|\boil\b|\bgas\b/, "oil_gas", "oil & gas"],
    [/\b(lockheed|boeing|northrop|raytheon|l3harris)\b|general dynamics|\brtx\b/, "defense", "defense contractor"],
    [/\b(pharma|pfizer|merck|lilly|abbvie|amgen|healthcare|hospital)\b/, "healthcare", "health industry"],
    [/\b(bank|banks|bankers|goldman|jpmorgan|financ|credit unions?)\b/, "finance", "banking & finance"],
    [/\b(crypto|bitcoin|blockchain|coinbase|fairshake)\b/, "crypto", "crypto industry"],
    [/\b(union|laborers|teamsters?|machinists?|seiu|afscme|afl-cio)\b/, "labor", "labor union"],
  ];
  for (const [pattern, industry, label] of rules) {
    if (pattern.test(haystack)) return { industry, cause: label, causeLabel: label };
  }
  if (connected) return { industry: null, cause: connected, causeLabel: connected };
  return { industry: null, cause: null, causeLabel: null };
}

function whoTheyAre(row, causeLabel) {
  const name = row.committeeName || "This committee";
  const kind = donationKindFromType(row.committeeType);
  const connected = cleanConnected(row.connectedOrganization);
  if (kind === "super_pac") {
    return `${name} is registered with the FEC as a super PAC. Amounts from this committee are independent expenditures.`;
  }
  if (connected) {
    return `${name} is an FEC-registered political committee connected to ${connected}${causeLabel && causeLabel !== connected ? `, shown here as ${causeLabel}` : ""}.`;
  }
  return `${name} is an FEC-registered political committee.`;
}

module.exports = {
  donationKindFromType,
  causeFromCommittee,
  whoTheyAre,
  cleanConnected,
};
