// Keep politicians in step with the latest current roster.
// A member stays current while the roster lists them. An expired latest-term
// end date is not a departure by itself. Earlier terms still end on their dates.

"use strict";

function currentTerm(row) {
  const terms = row?.terms || [];
  return terms[terms.length - 1] || {};
}

function serviceFromRoster(row) {
  const terms = (row?.terms || []).map((term) => ({
    chamber: term.type === "sen" ? "Senate" : "House",
    start: term.start || null,
    end: term.end || null,
    state: term.state || null,
    district: term.district ?? null,
  }));
  const latest = terms[terms.length - 1] || {};
  const fec = row?.id?.fec || [];
  const prefix = latest.chamber === "Senate" ? "S" : "H";
  return {
    chamber: latest.chamber || null,
    state: latest.state || null,
    district: latest.chamber === "House" ? latest.district : null,
    served_from: terms[0]?.start || latest.start || null,
    served_until: latest.end || null,
    service_terms: terms,
    lis_id: row?.id?.lis || null,
    fec_candidate_id: fec.find((id) => String(id).startsWith(prefix)) || fec[0] || crosswalkId(row?.id?.bioguide, latest.chamber),
    url: currentTerm(row).url || null,
    is_current: true,
  };
}

function crosswalkId(bioguide, chamber) {
  if (!bioguide) return null;
  try {
    const row = require("../data/fecCandidateIds.json")[bioguide];
    const ids = row?.fec_ids || (row?.fec ? [row.fec] : []);
    const prefix = chamber === "Senate" ? "S" : "H";
    return ids.find((id) => String(id).startsWith(prefix)) || null;
  } catch (_) {
    return null;
  }
}

function slugFor(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((out, key) => {
      out[key] = stable(value[key]);
      return out;
    }, {});
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return value ?? null;
}

function same(a, b) {
  return JSON.stringify(stable(a)) === JSON.stringify(stable(b));
}

function departureEnd(politician, historicalById, today) {
  const historical = historicalById?.get(politician.bioguide_id);
  const historicalEnd = historical?.terms?.[historical.terms.length - 1]?.end;
  if (historicalEnd) {
    const end = String(historicalEnd).slice(0, 10);
    return end <= today ? end : null;
  }
  const stored = politician.served_until ? String(politician.served_until).slice(0, 10) : null;
  if (stored && stored <= today) return stored;
  return null;
}

function planPoliticianSync(roster, politicians, { historical = [], today = new Date().toISOString().slice(0, 10) } = {}) {
  const byBioguide = new Map((politicians || []).map((row) => [row.bioguide_id, row]));
  const historicalById = new Map((historical || []).map((row) => [row?.id?.bioguide, row]));
  const rosterIds = new Set();
  const updates = [];
  const inserts = [];
  for (const row of roster || []) {
    const bioguide = row?.id?.bioguide;
    if (!bioguide) continue;
    rosterIds.add(bioguide);
    const service = serviceFromRoster(row);
    const existing = byBioguide.get(bioguide);
    if (!existing) {
      const name = row?.name?.official_full || `${row?.name?.first || ""} ${row?.name?.last || ""}`.trim();
      inserts.push({
        bioguide_id: bioguide,
        name,
        full_name: name,
        first_name: row?.name?.first || null,
        last_name: row?.name?.last || null,
        party: currentTerm(row).party === "Democrat" ? "D" : currentTerm(row).party === "Republican" ? "R" : "I",
        title: service.chamber === "Senate" ? "Sen." : "Rep.",
        slug: slugFor(name),
        level: "federal",
        ...service,
      });
      continue;
    }
    const patch = { id: existing.id };
    for (const [key, value] of Object.entries(service)) {
      if (key === "url") {
        if (!value || existing.url) continue;
      }
      if (key === "fec_candidate_id" && !value) continue;
      if (!same(existing[key], value)) patch[key] = value;
    }
    if (Object.keys(patch).length > 1) updates.push(patch);
  }
  const departures = (politicians || [])
    .filter((row) => row.bioguide_id && row.is_current !== false && !rosterIds.has(row.bioguide_id))
    .map((row) => ({
      id: row.id,
      bioguide_id: row.bioguide_id,
      is_current: false,
      served_until: departureEnd(row, historicalById, today),
    }));
  return { updates, inserts, departures };
}

async function syncPoliticiansFromRoster(supabase, roster, historical = []) {
  const { assertRoster } = require("./legislatorRoster");
  assertRoster(roster);
  const politicians = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("politicians")
      .select("id, bioguide_id, is_current, chamber, state, district, served_from, served_until, service_terms, lis_id, fec_candidate_id, url")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    politicians.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const plan = planPoliticianSync(roster, politicians, { historical });
  for (let i = 0; i < plan.updates.length; i += 25) {
    const chunk = plan.updates.slice(i, i + 25);
    const results = await Promise.all(chunk.map((row) => {
      const { id, ...patch } = row;
      return supabase.from("politicians").update(patch).eq("id", id);
    }));
    const failed = results.find((result) => result.error);
    if (failed) throw new Error(failed.error.message);
  }
  if (plan.inserts.length) {
    const { error } = await supabase.from("politicians").insert(plan.inserts);
    if (error) throw new Error(error.message);
  }
  for (let i = 0; i < plan.departures.length; i += 25) {
    const chunk = plan.departures.slice(i, i + 25);
    const results = await Promise.all(chunk.map((row) => (
      supabase.from("politicians").update(
        row.served_until ? { is_current: false, served_until: row.served_until } : { is_current: false }
      ).eq("id", row.id)
    )));
    const failed = results.find((result) => result.error);
    if (failed) throw new Error(failed.error.message);
  }
  return { updated: plan.updates.length, inserted: plan.inserts.length, departed: plan.departures.length };
}

module.exports = { planPoliticianSync, serviceFromRoster, syncPoliticiansFromRoster };
