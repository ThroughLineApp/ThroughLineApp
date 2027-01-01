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

async function loadCandidateMaster() {
  const { downloadJson } = require("../lib/legislatorRoster");
  void downloadJson;
  const cycles = require("../lib/fecTotals").fecCycles().slice(0, 2);
  const rows = [];
  const errors = [];
  for (const cycle of cycles) {
    const dest = `/tmp/fec/cn${String(cycle).slice(2)}.zip`;
    try {
      const stale = fs.existsSync(dest) && Date.now() - fs.statSync(dest).mtimeMs > 24 * 60 * 60 * 1000;
      if (!fs.existsSync(dest) || fs.statSync(dest).size === 0 || stale) {
        fs.mkdirSync("/tmp/fec", { recursive: true });
        try {
          const response = await fetch(`https://www.fec.gov/files/bulk-downloads/${cycle}/cn${String(cycle).slice(2)}.zip`, {
            signal: AbortSignal.timeout(30000),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          fs.writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
            console.error(`FEC candidate file ${cycle} download failed; using the last cached file. ${err.message}`);
          } else {
            throw err;
          }
        }
      }
      const text = await require("../lib/zipText").readZipText(dest);
      rows.push(...require("../lib/fecCandidateMatch").parseCandidateMaster(text));
    } catch (err) {
      const { cycleNotYetPublished } = require("../lib/fecTotals");
      if (cycleNotYetPublished(cycle) && /HTTP 404\b/.test(err.message)) {
        console.error(`FEC candidate file ${cycle} is not published yet; using earlier cycles.`);
        continue;
      }
      errors.push(`${cycle}: ${err.message}`);
    }
  }
  if (errors.length) console.error(`FEC candidate supplement failed: ${errors.join("; ")}`);
  if (!rows.length) throw new Error("FEC candidate supplement found no candidate rows");
  return rows;
}

async function writeFecCrosswalk(rows) {
  const existing = fs.existsSync(FEC_PATH) ? JSON.parse(fs.readFileSync(FEC_PATH, "utf8")) : {};
  let candidates = [];
  try {
    candidates = await loadCandidateMaster();
  } catch (err) {
    console.error(`FEC candidate supplement failed: ${err.message}`);
  }
  const { matchCandidate } = require("../lib/fecCandidateMatch");
  for (const row of rows) {
    const bioguide = row?.id?.bioguide;
    if (!bioguide) continue;
    const chamber = seatOf(row).chamber;
    const prefix = chamber === "Senate" ? "S" : "H";
    const fec = [...(row?.id?.fec || [])];
    if (!fec.some((id) => String(id).startsWith(prefix)) && candidates.length) {
      const seat = seatOf(row);
      const matched = matchCandidate({
        name: row?.name?.official_full || `${row?.name?.first || ""} ${row?.name?.last || ""}`,
        chamber,
        state: seat.state,
        district: seat.district,
      }, candidates);
      if (matched) fec.push(matched);
    }
    if (!fec.length) continue;
    const chosen = fec.find((id) => String(id).startsWith(prefix)) || fec[0];
    existing[bioguide] = { fec: chosen, fec_ids: fec, chamber };
  }
  fs.writeFileSync(FEC_PATH, `${JSON.stringify(existing, null, 2)}\n`);
}

async function downloadLegislators() {
  const rows = await downloadJson(SOURCE, 15000);
  assertRoster(rows);
  require("../lib/fecTotals").fillMissingUrls(rows);
  return rows;
}

async function refreshLegislators({ write = true } = {}) {
  const rows = await downloadLegislators();
  if (write) {
    fs.writeFileSync(LEGISLATORS_PATH, `${JSON.stringify(rows, null, 2)}\n`);
    writeParties(rows);
    await writeFecCrosswalk(rows);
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
    const { storeRoster, downloadJson, HISTORICAL } = require("../lib/legislatorRoster");
    const { syncPoliticiansFromRoster } = require("../lib/syncLegislators");
    await storeRoster(supabase, rows);
    let historical = [];
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        historical = await downloadJson(HISTORICAL, 20000);
        if (Array.isArray(historical) && historical.length > 1000) break;
      } catch (err) {
        console.error(`Historical roster attempt ${attempt} failed: ${err.message}`);
        historical = [];
      }
    }
    const sync = await syncPoliticiansFromRoster(supabase, rows, Array.isArray(historical) ? historical : [], {
      deadline: Date.now() + 45000,
    });
    return { members: rows.length, stored: true, sync };
  }
  return { members: rows.length, stored: false };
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
