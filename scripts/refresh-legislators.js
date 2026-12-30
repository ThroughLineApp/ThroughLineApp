// Refresh public/legislators-current.json from unitedstates/congress-legislators
// and regenerate the party and FEC ID files derived from it.
// Run: npm run refresh-legislators

"use strict";

const fs = require("fs");
const path = require("path");
const { SOURCE, HISTORICAL, assertRoster, downloadJson } = require("../lib/legislatorRoster");

const ROOT = path.join(__dirname, "..");
const LEGISLATORS_PATH = path.join(ROOT, "public", "legislators-current.json");
const HISTORICAL_PATH = path.join("/tmp", "legislators-historical.json");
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

async function downloadLegislators() {
  const rows = await downloadJson(SOURCE, 15000);
  assertRoster(rows);
  return rows;
}

async function refreshLegislators({ write = true } = {}) {
  const rows = await downloadLegislators();
  if (write) {
    fs.writeFileSync(LEGISLATORS_PATH, `${JSON.stringify(rows, null, 2)}\n`);
    writeParties(rows);
    writeFecCrosswalk(rows);
    try {
      const historical = await downloadJson(HISTORICAL, 30000);
      if (Array.isArray(historical) && historical.length > 1000) {
        fs.writeFileSync(HISTORICAL_PATH, JSON.stringify(historical));
      }
    } catch (err) {
      console.error(`Historical roster skipped: ${err.message}`);
    }
  }
  return rows;
}

async function refreshLegislatorsCache(supabase) {
  const rows = await downloadLegislators();
  if (supabase) {
    const { storeRoster } = require("../lib/legislatorRoster");
    await storeRoster(supabase, rows);
  }
  return { members: rows.length, stored: Boolean(supabase) };
}

if (require.main === module) {
  refreshLegislators().then((rows) => {
    console.log(`Wrote ${rows.length} current legislators`);
  }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { refreshLegislators, refreshLegislatorsCache, assertRoster, seatOf };
