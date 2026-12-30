// Party and place labels. Kept separate from donor-name formatting so the
// browser bundle does not load the donor display-name map.

"use strict";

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

module.exports = { partyPlaceLabel };
