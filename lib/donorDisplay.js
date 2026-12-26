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

module.exports = { isRawPacId, donorDisplayName };
