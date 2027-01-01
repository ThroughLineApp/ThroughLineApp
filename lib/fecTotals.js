// FEC candidate totals used for the small-dollar share.
// Individual unitemized contributions are the FEC line for gifts of $200 or less.

"use strict";

const FEC_ROOT = "https://api.open.fec.gov/v1";

function fecKey() {
  return process.env.FEC_API_KEY || "DEMO_KEY";
}

function officeFor(chamber) {
  const value = String(chamber || "").toLowerCase();
  if (value.startsWith("sen")) return "S";
  if (value.startsWith("house") || value.startsWith("rep")) return "H";
  return null;
}

function lastName(name) {
  const parts = String(name || "").replace(/".*?"/g, " ").trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : "";
}

async function fecGet(path, params) {
  const url = new URL(FEC_ROOT + path);
  url.searchParams.set("api_key", fecKey());
  for (const [key, value] of Object.entries(params || {})) {
    if (value != null && value !== "") url.searchParams.set(key, String(value));
  }
  const response = await fetch(url);
  if (response.status === 429) {
    const err = new Error("FEC rate limit");
    err.rateLimited = true;
    throw err;
  }
  if (!response.ok) throw new Error(`FEC HTTP ${response.status}`);
  return response.json();
}

const CROSSWALK = require("../data/fecCandidateIds.json");

function uniqueIds(values) {
  const ids = [];
  for (const value of values || []) {
    const id = String(value || "").trim().toUpperCase();
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function allVerifiedCandidateIds(member) {
  const row = member?.bioguide_id ? CROSSWALK[member.bioguide_id] : null;
  return uniqueIds([
    ...(Array.isArray(member?.fec_candidate_ids) ? member.fec_candidate_ids : []),
    member?.fec_candidate_id,
    ...(Array.isArray(row?.fec_ids) ? row.fec_ids : []),
    row?.fec,
  ]);
}

function verifiedCandidateIds(member) {
  const ids = allVerifiedCandidateIds(member);
  const office = officeFor(member?.chamber);
  const scoped = office ? ids.filter((id) => id.startsWith(office)) : ids;
  return scoped.length ? scoped : ids;
}

function verifiedCandidateId(member) {
  const ids = verifiedCandidateIds(member);
  const stored = String(member?.fec_candidate_id || "").trim().toUpperCase();
  if (stored && ids.includes(stored)) return stored;
  return ids[0] || null;
}

async function findCandidateId(member) {
  return verifiedCandidateId(member);
}

async function latestTotals(candidateId) {
  for (const cycle of fecCycles().slice(0, 3)) {
    const body = await fecGet(`/candidate/${candidateId}/totals/`, { cycle, per_page: 1 });
    const row = (body.results || [])[0];
    if (row && Number(row.receipts) > 0) {
      return {
        fec_candidate_id: candidateId,
        fec_cycle: cycle,
        fec_receipts: Number(row.receipts),
        small_dollar_amount: Number(row.individual_unitemized_contributions) || 0,
      };
    }
  }
  return null;
}

const fs = require("fs");
const CACHE_PATH = "/tmp/fec-small-dollar-cache.json";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function fecCycles(now = new Date()) {
  const year = now.getUTCFullYear();
  const current = year % 2 === 0 ? year : year + 1;
  return [current, current - 2, current - 4, current - 6, current - 8];
}

// A cycle named for a year that has not started yet may not have a bulk file.
// On 2027-01-01 the upcoming cycle is 2028, while 2026 is already published.
function cycleNotYetPublished(cycle, now = new Date()) {
  return Number(cycle) > now.getUTCFullYear();
}

function isMissingFile(err) {
  return /HTTP 404\b/.test(String(err?.message || err || ""));
}

function readCache() {
  try {
    const parsed = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
    if (!parsed || Date.now() - Number(parsed.savedAt || 0) > CACHE_TTL_MS) return {};
    return parsed.rows || {};
  } catch (_) { return {}; }
}

function writeCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify({ savedAt: Date.now(), rows: cache }));
}

function clearSmallDollarCache() {
  try { fs.unlinkSync(CACHE_PATH); } catch (_) { /* no cache file yet */ }
}

const VERIFIED_URLS = {
  T000493: "https://tedford.house.gov",
  B000944: "https://www.brown.senate.gov",
  H001082: "https://www.hern.senate.gov",
};

function fillMissingUrls(rows) {
  for (const row of rows || []) {
    const url = VERIFIED_URLS[row?.id?.bioguide];
    if (!url) continue;
    const term = (row.terms || [])[row.terms.length - 1];
    if (term && !term.url) term.url = url;
  }
  return rows;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const header = rows.shift() || [];
  return rows.filter((item) => item.length > 1).map((item) => {
    const obj = {};
    header.forEach((key, index) => { obj[key] = item[index]; });
    return obj;
  });
}

function currentCycles() {
  return fecCycles();
}
const NICKNAMES = {
  bill: ["william", "will"],
  will: ["william"],
  mike: ["michael"],
  jim: ["james"],
  jimmy: ["james"],
  joe: ["joseph"],
  tom: ["thomas"],
  tommy: ["thomas"],
  bob: ["robert"],
  rob: ["robert"],
  dick: ["richard"],
  rick: ["richard"],
  liz: ["elizabeth"],
  lizzie: ["elizabeth"],
  beth: ["elizabeth"],
  gabe: ["gabriel"],
  lou: ["louis", "luis"],
  luis: ["louis"],
  greg: ["gregory"],
  steve: ["steven", "stephen"],
  dan: ["daniel"],
  dave: ["david"],
  chris: ["christopher"],
  matt: ["matthew"],
  nick: ["nicholas"],
  tony: ["anthony"],
  andy: ["andrew"],
  drew: ["andrew"],
  pat: ["patrick", "patricia"],
  sue: ["susan"],
  kate: ["katherine", "catherine"],
  katie: ["katherine", "catherine"],
  jack: ["john"],
  johnny: ["john"],
  ted: ["edward", "theodore"],
  ed: ["edward"],
  fred: ["frederick"],
  alex: ["alexander", "alexandra"],
  sam: ["samuel", "samantha"],
  ben: ["benjamin"],
  josh: ["joshua"],
  zach: ["zachary"],
  tim: ["timothy"],
  ron: ["ronald"],
  don: ["donald"],
  jerry: ["gerald", "jerome"],
  larry: ["lawrence"],
  terry: ["terrence", "terrance"],
  peggy: ["margaret"],
  maggie: ["margaret"],
  peg: ["margaret"],
  becky: ["rebecca"],
  debbie: ["deborah"],
  cindy: ["cynthia"],
  sandy: ["sandra"],
  chuck: ["charles"],
  charlie: ["charles"],
};

let bulkRows = null;
let bulkRefreshed = false;
let bulkFetch = (...args) => fetch(...args);

function fecDownloadError(message) {
  const err = new Error(message);
  err.fecDownloadFailed = true;
  return err;
}

function resetBulkSummaries() {
  bulkRows = null;
  bulkRefreshed = false;
}

function setBulkFetch(fetchImpl) {
  bulkFetch = fetchImpl || ((...args) => fetch(...args));
}

function parseSummaryCsv(text, cycle) {
  if (!text || !String(text).includes("Cand_Id")) {
    throw fecDownloadError(`FEC candidate summary ${cycle} could not be parsed`);
  }
  return parseCsv(text).map((row) => ({ ...row, cycle }));
}

async function readCycleSummary(cycle, { refresh = false, attempts = 3 } = {}) {
  const local = `/tmp/fec/candidate_summary_${cycle}.csv`;
  if (!refresh && fs.existsSync(local) && fs.statSync(local).size > 0) {
    return parseSummaryCsv(fs.readFileSync(local, "utf8"), cycle);
  }
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await bulkFetch(`https://www.fec.gov/files/bulk-downloads/${cycle}/candidate_summary_${cycle}.csv`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const text = await response.text();
      const rows = parseSummaryCsv(text, cycle);
      fs.mkdirSync("/tmp/fec", { recursive: true });
      fs.writeFileSync(local, text);
      return rows;
    } catch (err) {
      lastError = err;
      console.error(`FEC candidate summary ${cycle} download attempt ${attempt} failed: ${err.message}`);
    }
  }
  if (fs.existsSync(local) && fs.statSync(local).size > 0) {
    console.error(`FEC candidate summary ${cycle} download failed; using that cycle's cached file.`);
    return parseSummaryCsv(fs.readFileSync(local, "utf8"), cycle);
  }
  throw fecDownloadError(`FEC candidate summary ${cycle} failed after ${attempts} attempts: ${lastError?.message || "unknown error"}`);
}

async function loadBulkSummaries({ refresh = false, now = new Date() } = {}) {
  if (bulkRows && (!refresh || bulkRefreshed)) return bulkRows;
  const rows = [];
  for (const cycle of fecCycles(now)) {
    try {
      const cycleRows = await readCycleSummary(cycle, { refresh });
      rows.push(...cycleRows);
    } catch (err) {
      // Only a not-yet-published upcoming cycle may be skipped, and only on 404.
      // A 404 or any other failure for a cycle that should already exist still fails
      // the refresh so stored totals are kept.
      if (cycleNotYetPublished(cycle, now) && isMissingFile(err)) {
        console.error(`FEC candidate summary ${cycle} is not published yet; refreshing earlier cycles.`);
        continue;
      }
      throw err;
    }
  }
  if (!rows.length) throw fecDownloadError("FEC candidate summary refresh found no published cycle");
  bulkRows = rows;
  if (refresh) {
    bulkRefreshed = true;
    clearSmallDollarCache();
  }
  return rows;
}

function nameParts(name) {
  return String(name || "").toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
}

function givenNames(name) {
  return nameParts(name).filter((part) => part.length > 1);
}

function firstNameMatches(memberName, candidateName) {
  const member = givenNames(memberName);
  const cand = String(candidateName || "").toLowerCase();
  const given = cand.includes(",") ? cand.split(",")[1] : cand;
  const candParts = nameParts(given);
  if (!member.length || !candParts.length) return false;
  const aliases = new Set(member);
  for (const part of member) {
    for (const nick of NICKNAMES[part] || []) aliases.add(nick);
    for (const [nick, formal] of Object.entries(NICKNAMES)) {
      if (formal.includes(part)) aliases.add(nick);
    }
  }
  aliases.add("lou");
  return candParts.some((part) => aliases.has(part) || member.some((own) => own.length > 2 && (part.startsWith(own) || own.startsWith(part))));
}

async function totalsFromBulk(member, { refresh = false } = {}) {
  const candidateIds = new Set(verifiedCandidateIds(member));
  if (!candidateIds.size) return null;
  const usable = (await loadBulkSummaries({ refresh }))
    .filter((row) => candidateIds.has(row.Cand_Id) && Number(row.Total_Receipt) > 0)
    .map((row) => ({
      fec_candidate_id: row.Cand_Id,
      fec_cycle: row.cycle,
      fec_receipts: Number(row.Total_Receipt) || 0,
      small_dollar_amount: Number(row.Individual_Unitemized_Contribution) || 0,
    }))
    .filter((row) => row.fec_receipts > 0)
    .sort((a, b) => b.fec_cycle - a.fec_cycle || b.fec_receipts - a.fec_receipts);
  return usable[0] || null;
}

function convertedCommitteeOwner(committeeId, date) {
  let rows = {};
  try { rows = require("../data/convertedCommittees.json"); } catch (_) { return null; }
  const id = String(committeeId || "").trim().toUpperCase();
  for (const [bioguide, row] of Object.entries(rows)) {
    if (String(row.committee_id || "").toUpperCase() !== id) continue;
    if (!date) return null;
    if (row.campaign_end && String(date).slice(0, 10) > row.campaign_end) return null;
    return { bioguide_id: bioguide, candidate_id: row.candidate_id, campaign_end: row.campaign_end };
  }
  return null;
}

function convertedCommitteeTotals(member) {
  let rows = {};
  try { rows = require("../data/convertedCommittees.json"); } catch (_) { return null; }
  const row = member?.bioguide_id ? rows[member.bioguide_id] : null;
  if (!row || !row.receipts) return null;
  return {
    fec_candidate_id: row.candidate_id,
    fec_cycle: row.cycle,
    fec_receipts: row.receipts,
    small_dollar_amount: row.unitemized,
    campaign_end: row.campaign_end,
    committee_id: row.committee_id,
  };
}

async function loadSmallDollarTotals(member, { refresh = false } = {}) {
  const converted = convertedCommitteeTotals(member);
  if (converted) return converted;
  const cache = readCache();
  const candidateIds = verifiedCandidateIds(member);
  const key = member.bioguide_id || candidateIds[0] || member.slug || member.id;
  if (!refresh && key && cache[key] && candidateIds.includes(cache[key].fec_candidate_id)) return cache[key];
  let totals = await totalsFromBulk(member, { refresh });
  if (!totals && candidateIds.length && process.env.FEC_API_FALLBACK === "1") {
    for (const candidateId of candidateIds) {
      totals = await latestTotals(candidateId);
      if (totals) break;
    }
  }
  if (key && totals) {
    cache[key] = totals;
    writeCache(cache);
  }
  return totals;
}

module.exports = {
  findCandidateId,
  latestTotals,
  loadSmallDollarTotals,
  loadBulkSummaries,
  resetBulkSummaries,
  setBulkFetch,
  clearSmallDollarCache,
  officeFor,
  verifiedCandidateId,
  verifiedCandidateIds,
  allVerifiedCandidateIds,
  convertedCommitteeOwner,
  fecCycles,
  cycleNotYetPublished,
  fillMissingUrls,
};
