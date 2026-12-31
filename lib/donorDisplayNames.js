// Server-only donor display names. The browser must not import this module.

"use strict";

let cached = null;

function usableDisplayName(row) {
  if (!row || !row.display_name || row.reviewed !== true) return null;
  return row.display_name;
}

async function loadDisplayNameMap(supabase) {
  if (cached) return cached;
  const map = new Map();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("donor_display_names")
      .select("raw_name, display_name, reviewed")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const row of data || []) {
      const display = usableDisplayName(row);
      if (display) map.set(row.raw_name, display);
    }
    if (!data || data.length < 1000) break;
  }
  cached = map;
  return map;
}

function formatDonorName(name, map) {
  const raw = String(name || "").trim();
  if (!raw) return raw;
  if (map && map.has(raw)) return map.get(raw);
  // Unreviewed names stay as the FEC filed them. Title-casing produced
  // mixed output such as "SOME Unknown Donor NAME".
  return raw;
}

async function formatDonorNames(supabase, names) {
  const map = await loadDisplayNameMap(supabase);
  const formatted = {};
  for (const name of names || []) {
    const raw = String(name || "").trim();
    if (raw) formatted[raw] = formatDonorName(raw, map);
  }
  return formatted;
}

module.exports = { loadDisplayNameMap, formatDonorName, formatDonorNames, usableDisplayName };
