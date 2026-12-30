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

module.exports = { donorVerifiedForMember, verifiedDonors };
