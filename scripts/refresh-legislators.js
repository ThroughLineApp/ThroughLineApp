// Refresh public/legislators-current.json from unitedstates/congress-legislators
// and regenerate the party and FEC ID files derived from it.
// Run: npm run refresh-legislators

"use strict";

const fs = require("fs");
const path = require("path");

const SOURCE = "https://unitedstates.github.io/congress-legislators/legislators-current.json";
const ROOT = path.join(__dirname, "..");
const LEGISLATORS_PATH = path.join(ROOT, "public", "legislators-current.json");
const PARTIES_PATH = path.join(ROOT, "data", "officialParties.js");
const FEC_PATH = path.join(ROOT, "data", "fecCandidateIds.json");

function currentTerm(row) {
  const terms = row?.terms || [];
  return terms[terms.length - 1] || {};
}

function seatOf(row) {
  const term = currentTerm(row);
  return {
    bioguide: row?.id?.bioguide || null,
    chamber: term.type === "sen" ? "Senate" : term.type === "rep" ? "House" : term.type || null,
    state: term.state || null,
    district: term.district ?? null,
    party: term.party || null,
    url: term.url || null,
  };
}

const VERIFIED_URLS = {
  H001082: "https://www.hern.senate.gov",
  T000493: "https://tedford.house.gov",
  B000944: "https://www.brown.senate.gov",
};

function fillVerifiedUrls(rows) {
  for (const row of rows) {
    const url = VERIFIED_URLS[row?.id?.bioguide];
    if (!url) continue;
    const term = currentTerm(row);
    if (!term.url) term.url = url;
    if (row.id.bioguide === "H001082") term.url = url;
  }
  return rows;
}

function assertOfficialSeats(rows) {
  const byId = new Map(rows.map((row) => [row?.id?.bioguide, seatOf(row)]));
  const hern = byId.get("H001082");
  const tedford = byId.get("T000493");
  const brown = byId.get("B000944");
  if (!hern || hern.chamber !== "Senate" || hern.state !== "OK") {
    throw new Error("Cross-check failed: Kevin Hern is not listed as a Senate member from Oklahoma");
  }
  if (!tedford || tedford.chamber !== "House" || tedford.state !== "OK" || tedford.district !== 1) {
    throw new Error("Cross-check failed: Mark Tedford is not listed as the House member for OK-1");
  }
  if (!brown || brown.chamber !== "Senate" || brown.state !== "OH") {
    throw new Error("Cross-check failed: Sherrod Brown is not listed as a Senate member from Ohio");
  }
  if (byId.has("A000383") || byId.has("H001104") || byId.has("G000359")) {
    throw new Error("Cross-check failed: a departed senator is still in the current roster");
  }
}

function writeParties(rows) {
  const parties = {};
  for (const row of rows) {
    const bioguide = row?.id?.bioguide;
    const party = currentTerm(row).party;
    if (bioguide && party) parties[bioguide] = party;
  }
  const body = Object.keys(parties).sort().map((key) => `  ${JSON.stringify(key)}: ${JSON.stringify(parties[key])}`).join(",\n");
  fs.writeFileSync(PARTIES_PATH, `// Current official party from the congressional legislators file.\n// Generated from public/legislators-current.json. Do not edit by hand.\nmodule.exports = {\n${body}\n};\n`);
}

function writeFecCrosswalk(rows) {
  const existing = fs.existsSync(FEC_PATH) ? JSON.parse(fs.readFileSync(FEC_PATH, "utf8")) : {};
  for (const row of rows) {
    const bioguide = row?.id?.bioguide;
    const fec = row?.id?.fec || [];
    if (!bioguide || !fec.length) continue;
    const chamber = seatOf(row).chamber;
    const prefix = chamber === "Senate" ? "S" : "H";
    const chosen = fec.find((id) => String(id).startsWith(prefix)) || fec[0];
    existing[bioguide] = { fec: chosen, fec_ids: fec, chamber };
  }
  fs.writeFileSync(FEC_PATH, `${JSON.stringify(existing, null, 2)}\n`);
}

async function downloadLegislators(fetchImpl = fetch) {
  const response = await fetchImpl(SOURCE);
  if (!response.ok) throw new Error(`Legislator download failed: HTTP ${response.status}`);
  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length < 500) throw new Error("Legislator download did not return the current roster");
  fillVerifiedUrls(rows);
  assertOfficialSeats(rows);
  return rows;
}

async function refreshLegislators({ write = true } = {}) {
  const rows = await downloadLegislators();
  if (write) {
    fs.writeFileSync(LEGISLATORS_PATH, `${JSON.stringify(rows, null, 2)}\n`);
    writeParties(rows);
    writeFecCrosswalk(rows);
  }
  return rows;
}

async function refreshLegislatorsCache() {
  const rows = await downloadLegislators();
  const cachePath = "/tmp/legislators-current.json";
  fs.writeFileSync(cachePath, JSON.stringify(rows));
  return { path: cachePath, members: rows.length };
}

if (require.main === module) {
  refreshLegislators().then((rows) => {
    console.log(`Wrote ${rows.length} current legislators`);
  }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { refreshLegislators, refreshLegislatorsCache, assertOfficialSeats, seatOf };
