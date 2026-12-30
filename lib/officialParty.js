// Official party comes from the current term in the congressional legislators file.
// The politicians table stores a caucus letter for some independents, so display
// code should prefer this value and fall back to the stored field only when the
// bioguide id is missing from that file.

"use strict";

const OFFICIAL_PARTIES = require("../data/officialParties");

function officialParty(bioguideId, fallback) {
  const id = String(bioguideId || "").trim().toUpperCase();
  if (id && OFFICIAL_PARTIES[id]) return OFFICIAL_PARTIES[id];
  return fallback || "";
}

module.exports = { officialParty, OFFICIAL_PARTIES };
