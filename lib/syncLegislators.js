// Keep politicians in step with the latest current roster.
// A member stays current while the roster lists them, even if a stored term
// end date has passed. Departure is recorded only after a successful roster read.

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
  return {
    chamber: latest.chamber || null,
    state: latest.state || null,
    district: latest.chamber === "House" ? latest.district : null,
    served_from: terms[0]?.start || latest.start || null,
    served_until: latest.end || null,
    service_terms: terms,
    lis_id: row?.id?.lis || null,
    is_current: true,
  };
}

function slugFor(name) {
  return String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function planPoliticianSync(roster, politicians) {
  const byBioguide = new Map((politicians || []).map((row) => [row.bioguide_id, row]));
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
        url: currentTerm(row).url || null,
        slug: slugFor(name),
        level: "federal",
        ...service,
      });
      continue;
    }
    updates.push({ id: existing.id, bioguide_id: bioguide, ...service });
  }
  const departures = (politicians || [])
    .filter((row) => row.bioguide_id && row.is_current !== false && !rosterIds.has(row.bioguide_id))
    .map((row) => ({ id: row.id, bioguide_id: row.bioguide_id, is_current: false }));
  return { updates, inserts, departures };
}

async function syncPoliticiansFromRoster(supabase, roster) {
  const { assertRoster } = require("./legislatorRoster");
  assertRoster(roster);
  const politicians = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("politicians")
      .select("id, bioguide_id, is_current")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    politicians.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const plan = planPoliticianSync(roster, politicians);
  for (const row of plan.updates) {
    const { id, ...patch } = row;
    const { error } = await supabase.from("politicians").update(patch).eq("id", id);
    if (error) throw new Error(error.message);
  }
  if (plan.inserts.length) {
    const { error } = await supabase.from("politicians").insert(plan.inserts);
    if (error) throw new Error(error.message);
  }
  for (const row of plan.departures) {
    const { error } = await supabase.from("politicians").update({ is_current: false }).eq("id", row.id);
    if (error) throw new Error(error.message);
  }
  return { updated: plan.updates.length, inserted: plan.inserts.length, departed: plan.departures.length };
}

module.exports = { planPoliticianSync, serviceFromRoster, syncPoliticiansFromRoster };
