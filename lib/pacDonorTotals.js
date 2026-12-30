// Net FEC committee-to-candidate gifts into one total per donor row.
//
// Memo code X is excluded. A refund, a void, or a 22Z reversal reduces the
// total even when the file stores that reversal as a positive amount.
// Negative amounts on 24K, 24C, 24E, and 24Z are kept and netted.
// A fully reversed gift stays as a row with total_amount 0. The row is not
// dropped, so a later correction can set an old positive total down to 0.

"use strict";

const CONTRIBUTION_TYPES = new Set(["24K", "24C", "24E", "24Z"]);
const REFUND_TYPES = new Set(["22Z"]);

function signedAmount(transType, amount) {
  const kind = String(transType || "").trim().toUpperCase();
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  if (REFUND_TYPES.has(kind)) return -Math.abs(value);
  if (CONTRIBUTION_TYPES.has(kind)) return value;
  return null;
}

function includePas2Row(row) {
  if (!row || row.length < 17) return false;
  const memo = String(row[19] || "").trim().toUpperCase();
  if (memo === "X") return false;
  const signed = signedAmount(row[5], row[14]);
  return signed != null && signed !== 0;
}

function floorAmount(value) {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return amount < 0 ? 0 : amount;
}

// Election code G2024 or P2024 is the 2024 cycle. An odd year rolls forward.
// When the code is missing, use the bulk file's cycle.
function electionCycle(electionCode, fileCycle) {
  const raw = String(electionCode || "").trim();
  const year = raw.length >= 4 ? raw.slice(-4) : "";
  if (/^\d{4}$/.test(year)) {
    const numeric = Number(year);
    return String(numeric % 2 === 0 ? numeric : numeric + 1);
  }
  const fallback = String(fileCycle || "").trim();
  return fallback || null;
}

function pas2Key(row, fileCycle) {
  if (!row || row.length < 17) return null;
  const cycle = electionCycle(row[3], fileCycle);
  const pacId = String(row[0] || "").trim();
  const candidateId = String(row[16] || "").trim();
  if (!cycle || !pacId || !candidateId) return null;
  return giftKey(pacId, candidateId, cycle);
}

function emptyBucket() {
  return { total: 0, count: 0, outside: 0, direct: 0, party: 0, latest: "" };
}

function addGift(bucket, kind, signed, date) {
  const type = String(kind || "").trim().toUpperCase();
  bucket.total += signed;
  if (signed > 0) bucket.count += 1;
  if (type === "24E") bucket.outside += signed;
  else if (type === "24C") bucket.party += signed;
  else bucket.direct += signed;
  if (date && date > bucket.latest) bucket.latest = date;
  return bucket;
}

function finalizedBucket(bucket) {
  // Floor each bucket, then add. Flooring the raw sum separately can leave
  // total smaller than direct + outside + party.
  const outside_amount = floorAmount(bucket.outside);
  const direct_amount = floorAmount(bucket.direct);
  const party_amount = floorAmount(bucket.party);
  return {
    total_amount: Math.round((outside_amount + direct_amount + party_amount) * 100) / 100,
    contribution_count: bucket.count || 0,
    outside_amount,
    direct_amount,
    party_amount,
    latest_date: bucket.latest || null,
  };
}

function giftKey(pacId, candidateId, cycle) {
  return `${String(pacId || "").trim().toUpperCase()}|${String(candidateId || "").trim().toUpperCase()}|${String(cycle || "").trim()}`;
}

module.exports = {
  CONTRIBUTION_TYPES,
  REFUND_TYPES,
  signedAmount,
  includePas2Row,
  floorAmount,
  electionCycle,
  pas2Key,
  emptyBucket,
  addGift,
  finalizedBucket,
  giftKey,
};
