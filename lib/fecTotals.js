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

async function findCandidateId(member) {
  if (member.fec_candidate_id) return member.fec_candidate_id;
  const office = officeFor(member.chamber);
  const query = lastName(member.name);
  if (!office || !query || !member.state) return null;
  const body = await fecGet("/candidates/search/", {
    q: query,
    office,
    state: member.state,
    per_page: 8,
    sort: "-receipts",
  });
  const rows = body.results || [];
  const last = lastName(member.name).toLowerCase();
  const match = rows.find((row) => String(row.name || "").toLowerCase().includes(last) && row.state === member.state);
  return match?.candidate_id || rows[0]?.candidate_id || null;
}

async function latestTotals(candidateId) {
  for (const cycle of [2026, 2024, 2022]) {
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

function readCache() {
  try { return JSON.parse(fs.readFileSync(CACHE_PATH, "utf8")); } catch (_) { return {}; }
}

function writeCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache));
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

const CYCLES = [2026, 2024, 2022, 2020, 2018];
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

async function loadBulkSummaries({ refresh = false } = {}) {
  if (bulkRows && (!refresh || bulkRefreshed)) return bulkRows;
  const rows = [];
  for (const cycle of CYCLES) {
    const local = `/tmp/fec/candidate_summary_${cycle}.csv`;
    let text = "";
    if (!refresh && fs.existsSync(local)) text = fs.readFileSync(local, "utf8");
    else {
      const response = await fetch(`https://www.fec.gov/files/bulk-downloads/${cycle}/candidate_summary_${cycle}.csv`);
      if (!response.ok) {
        if (fs.existsSync(local)) text = fs.readFileSync(local, "utf8");
        else continue;
      } else {
        text = await response.text();
        fs.mkdirSync("/tmp/fec", { recursive: true });
        fs.writeFileSync(local, text);
      }
    }
    for (const row of parseCsv(text)) rows.push({ ...row, cycle });
  }
  bulkRows = rows;
  if (refresh) bulkRefreshed = true;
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
  const office = officeFor(member.chamber);
  const parts = nameParts(member.name);
  if (!office || !parts.length || !member.state) return null;
  const last = parts[parts.length - 1];
  const pool = (await loadBulkSummaries({ refresh })).filter((row) => {
    if (row.Cand_Office !== office || row.Cand_Office_St !== member.state) return false;
    return String(row.Cand_Name || "").toLowerCase().includes(last);
  });
  let rows = pool.filter((row) => firstNameMatches(member.name, row.Cand_Name) && Number(row.Total_Receipt) > 0);
  if (!rows.length) {
    const incumbents = pool.filter((row) => String(row.Cand_Incumbent_Challenger_Open_Seat || "").toUpperCase() === "INCUMBENT" && Number(row.Total_Receipt) > 0);
    const ids = new Set(incumbents.map((row) => row.Cand_Id));
    if (ids.size === 1) rows = incumbents;
  }
  const usable = rows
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

async function loadSmallDollarTotals(member, { refresh = false } = {}) {
  const cache = readCache();
  const key = member.slug || member.id || member.name;
  if (!refresh && key && cache[key]) return cache[key];
  let totals = await totalsFromBulk(member, { refresh });
  if (!totals && process.env.FEC_API_FALLBACK === "1") {
    const candidateId = await findCandidateId(member);
    if (candidateId) totals = await latestTotals(candidateId);
  }
  if (key && totals) {
    cache[key] = totals;
    writeCache(cache);
  }
  return totals;
}

module.exports = { findCandidateId, latestTotals, loadSmallDollarTotals, officeFor };
