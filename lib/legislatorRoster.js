const fs = require("fs");
const path = require("path");

const SOURCE = "https://unitedstates.github.io/congress-legislators/legislators-current.json";
const HISTORICAL = "https://unitedstates.github.io/congress-legislators/legislators-historical.json";
const CACHE_MS = 10 * 60 * 1000;

let memory = { rows: null, loadedAt: 0 };

function bundledRoster() {
  const filePath = path.join(process.cwd(), "public", "legislators-current.json");
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function assertRoster(rows) {
  if (!Array.isArray(rows) || rows.length < 500 || rows.length > 600) {
    throw new Error("Legislator roster count is outside the expected range");
  }
  const seats = new Set();
  const bioguides = new Set();
  let senators = 0;
  let representatives = 0;
  for (const row of rows) {
    const bioguide = row?.id?.bioguide;
    const terms = row?.terms || [];
    const term = terms[terms.length - 1] || {};
    if (!bioguide || !row?.name || !term.type || !term.state || !term.start) {
      throw new Error("Legislator roster row is missing required fields");
    }
    if (bioguides.has(bioguide)) throw new Error(`Duplicate bioguide ${bioguide}`);
    bioguides.add(bioguide);
    if (term.type === "sen") senators += 1;
    if (term.type === "rep" && !["DC", "PR", "GU", "VI", "AS", "MP"].includes(term.state)) representatives += 1;
    const seat = term.type === "sen"
      ? `sen:${term.state}:${term.class || term.start}`
      : `rep:${term.state}:${term.district ?? "x"}`;
    if (seats.has(seat) && term.type === "rep") throw new Error(`Duplicate seat ${seat}`);
    seats.add(seat);
  }
  if (senators < 90 || senators > 100) throw new Error(`Unexpected senator count ${senators}`);
  if (representatives < 400 || representatives > 435) throw new Error(`Unexpected representative count ${representatives}`);
  return { members: rows.length, senators, representatives };
}

async function downloadJson(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { "User-Agent": "Throughline/1.0" } });
    if (!response.ok) throw new Error(`Legislator download failed: HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function readStoredRoster(supabase) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("legislator_roster")
    .select("payload, refreshed_at")
    .eq("id", "current")
    .maybeSingle();
  if (error || !data?.payload) return null;
  return data.payload;
}

async function loadLegislators(supabase) {
  if (memory.rows && Date.now() - memory.loadedAt < CACHE_MS) return memory.rows;
  let rows = null;
  try {
    rows = await readStoredRoster(supabase);
    if (rows) assertRoster(rows);
  } catch (_) {
    rows = null;
  }
  if (!rows) rows = bundledRoster();
  memory = { rows, loadedAt: Date.now() };
  return rows;
}

async function storeRoster(supabase, rows) {
  assertRoster(rows);
  const { error } = await supabase.from("legislator_roster").upsert({
    id: "current",
    payload: rows,
    refreshed_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

module.exports = {
  SOURCE,
  HISTORICAL,
  assertRoster,
  downloadJson,
  loadLegislators,
  storeRoster,
  bundledRoster,
};
