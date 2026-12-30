// A donor row counts for a member only when the FEC filing names one of that
// member's verified candidate IDs. Missing or foreign recipient IDs are left out.

"use strict";

const { allVerifiedCandidateIds } = require("./fecTotals");

function donorVerifiedForMember(row, member) {
  const recipient = String(row?.recipient_fec_candidate_id || "").trim().toUpperCase();
  if (!recipient || !member) return false;
  return allVerifiedCandidateIds(member).includes(recipient);
}

function verifiedDonors(rows, member) {
  return (rows || []).filter((row) => donorVerifiedForMember(row, member));
}

// Undated non-memo independent expenditures still count as Outside.
// The cycle comes from the filing's report period (P2024, G2026). If that
// period is missing, the receipt date sets the cycle: an even year stays,
// and an odd year rolls into the next even-year cycle. Attribution uses the
// candidate ID on the filing. Memo lines are left out so the same spending
// is not counted twice.
function receiptDateFromImage(imageNumber) {
  const raw = String(imageNumber || "").trim();
  if (!/^\d{8}/.test(raw)) return null;
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

function independentExpenditureCycle(reportPeriod, receiptDate) {
  const year = String(reportPeriod || "").trim().slice(-4);
  if (/^\d{4}$/.test(year)) {
    const numeric = Number(year);
    return String(numeric % 2 === 0 ? numeric : numeric + 1);
  }
  const receiptYear = Number(String(receiptDate || "").slice(0, 4));
  if (!Number.isFinite(receiptYear) || receiptYear < 1976) return null;
  return String(receiptYear % 2 === 0 ? receiptYear : receiptYear + 1);
}

function sumVerifiedDonorRows(rows, member) {
  const byPac = new Map();
  for (const row of verifiedDonors(rows, member)) {
    const pacId = String(row.pac_id || "").toUpperCase();
    const prior = byPac.get(pacId);
    const amount = Number(row.total_amount) || 0;
    if (!prior) {
      byPac.set(pacId, { ...row, pac_id: pacId, total_amount: amount });
      continue;
    }
    prior.total_amount += amount;
    if (row.latest_date && (!prior.latest_date || row.latest_date > prior.latest_date)) {
      prior.latest_date = row.latest_date;
    }
    if (!prior.pac_name && row.pac_name) prior.pac_name = row.pac_name;
  }
  return [...byPac.values()];
}

module.exports = {
  donorVerifiedForMember,
  verifiedDonors,
  receiptDateFromImage,
  independentExpenditureCycle,
  sumVerifiedDonorRows,
};
