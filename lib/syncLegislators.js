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
    fec_candidate_ids: [...new Set([...(fec || []), ...(require("./fecTotals").allVerifiedCandidateIds({ bioguide_id: row?.id?.bioguide, chamber: latest.chamber }) || [])].filter(Boolean))],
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

function officialParty(row) {
  const party = currentTerm(row).party;
  if (party === "Democrat") return "D";
  if (party === "Republican") return "R";
  return party ? "I" : null;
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
    if (end <= today) return { date: end, provisional: false };
  }
  const stored = politician.served_until ? String(politician.served_until).slice(0, 10) : null;
  if (stored && stored <= today) return { date: stored, provisional: false };
  const lastVote = politician.last_vote_date ? String(politician.last_vote_date).slice(0, 10) : null;
  if (lastVote && lastVote <= today) return { date: lastVote, provisional: true };
  return { date: today, provisional: true };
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
        party: officialParty(row) || "I",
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
      if (key === "fec_candidate_id" || key === "fec_candidate_ids") continue;
      if (!same(existing[key], value)) patch[key] = value;
    }
    const party = officialParty(row);
    if (party && existing.party !== party) patch.party = party;
    if (Object.keys(patch).length > 1) updates.push(patch);
  }
  const departures = (politicians || [])
    .filter((row) => row.bioguide_id && row.is_current !== false && !rosterIds.has(row.bioguide_id))
    .map((row) => {
      const end = departureEnd(row, historicalById, today);
      return {
        id: row.id,
        bioguide_id: row.bioguide_id,
        is_current: false,
        served_until: end.date,
        served_until_provisional: end.provisional,
      };
    });
  for (const row of politicians || []) {
    if (row.is_current !== false || !row.served_until_provisional) continue;
    const historical = historicalById.get(row.bioguide_id);
    const end = historical?.terms?.[historical.terms.length - 1]?.end;
    if (!end || String(end).slice(0, 10) > today) continue;
    updates.push({ id: row.id, served_until: String(end).slice(0, 10), served_until_provisional: false });
  }
  return { updates, inserts, departures };
}

async function downloadCandidateFile(cycle) {
  const fs = require("fs");
  const dest = `/tmp/fec/cn${String(cycle).slice(2)}.zip`;
  const fresh = fs.existsSync(dest) && fs.statSync(dest).size > 0 && Date.now() - fs.statSync(dest).mtimeMs < 24 * 60 * 60 * 1000;
  if (fresh) return dest;
  fs.mkdirSync("/tmp/fec", { recursive: true });
  try {
    const response = await fetch(`https://www.fec.gov/files/bulk-downloads/${cycle}/cn${String(cycle).slice(2)}.zip`, {
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`FEC candidate file ${cycle} download failed: HTTP ${response.status}`);
    fs.writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
    return dest;
  } catch (err) {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
      downloadCandidateFile.failures = downloadCandidateFile.failures || [];
      downloadCandidateFile.failures.push(`${cycle}: ${err.message}`);
      console.error(`FEC candidate file ${cycle} download failed: ${err.message}; using that cycle's cached file.`);
      return dest;
    }
    throw err;
  }
}

async function loadCandidateMasters() {
  const { fecCycles } = require("./fecTotals");
  const cycles = fecCycles().slice(0, 2);
  const { parseCandidateMaster } = require("./fecCandidateMatch");
  const candidates = [];
  const errors = [];
  downloadCandidateFile.failures = [];
  for (const cycle of cycles) {
    try {
      const dest = await downloadCandidateFile(cycle);
      if ((downloadCandidateFile.failures || []).some((item) => item.startsWith(`${cycle}:`))) {
        errors.push(downloadCandidateFile.failures.find((item) => item.startsWith(`${cycle}:`)));
      }
      const text = await require("./zipText").readZipText(dest);
      candidates.push(...parseCandidateMaster(text));
    } catch (err) {
      const { cycleNotYetPublished } = require("./fecTotals");
      if (cycleNotYetPublished(cycle) && /HTTP 404\b/.test(err.message)) {
        console.error(`FEC candidate file ${cycle} is not published yet; using earlier cycles.`);
        continue;
      }
      errors.push(`${cycle}: ${err.message}`);
    }
  }
  if (errors.length) console.error(`FEC candidate supplement failed: ${errors.join("; ")}`);
  if (!candidates.length) {
    const fs = require("fs");
    const { parseCandidateMaster } = require("./fecCandidateMatch");
    for (const cycle of cycles) {
      const dest = `/tmp/fec/cn${String(cycle).slice(2)}.zip`;
      if (!fs.existsSync(dest) || fs.statSync(dest).size === 0) continue;
      const text = await require("./zipText").readZipText(dest);
      candidates.push(...parseCandidateMaster(text));
    }
    if (candidates.length) console.error("FEC candidate supplement fell back to the last cached candidate file.");
    else console.error("FEC candidate supplement found no candidate rows.");
  }
  loadCandidateMasters.lastErrors = errors;
  return candidates;
}

function mergeMemberUpdates(updates) {
  const merged = new Map();
  for (const row of updates || []) {
    const current = merged.get(row.id) || { id: row.id };
    const ids = [...new Set([...(current.fec_candidate_ids || []), ...(row.fec_candidate_ids || [])])];
    merged.set(row.id, { ...current, ...row, ...(ids.length ? { fec_candidate_ids: ids } : {}) });
  }
  return [...merged.values()];
}

function knownIds(row, chamber) {
  const { allVerifiedCandidateIds } = require("./fecTotals");
  return allVerifiedCandidateIds({ ...row, chamber: chamber || row.chamber });
}

async function attachCandidateMatches(politicians, roster) {
  const candidates = await loadCandidateMasters();
  const { matchCandidate } = require("./fecCandidateMatch");
  const byBioguide = new Map((politicians || []).map((row) => [row.bioguide_id, row]));
  const saved = [];
  for (const row of roster || []) {
    const bioguide = row?.id?.bioguide;
    if (!bioguide) continue;
    const term = (row.terms || [])[row.terms.length - 1] || {};
    const chamber = term.type === "sen" ? "Senate" : "House";
    const existing = byBioguide.get(bioguide);
    const ids = knownIds({
      bioguide_id: bioguide,
      fec_candidate_id: existing?.fec_candidate_id,
      fec_candidate_ids: existing?.fec_candidate_ids,
      chamber,
    }, chamber);
    for (const id of row?.id?.fec || []) {
      if (!ids.includes(id)) ids.push(id);
    }
    if (candidates.length && !ids.some((id) => id.startsWith(chamber === "Senate" ? "S" : "H"))) {
      const matched = matchCandidate({
        name: row?.name?.official_full || `${row?.name?.first || ""} ${row?.name?.last || ""}`,
        chamber,
        state: term.state,
        district: term.district,
      }, candidates);
      if (matched && !ids.includes(matched)) ids.push(matched);
    }
    const prefix = chamber === "Senate" ? "S" : "H";
    const primary = (existing?.fec_candidate_id && ids.includes(existing.fec_candidate_id))
      ? existing.fec_candidate_id
      : (ids.find((id) => id.startsWith(prefix)) || ids[0] || null);
    if (!existing) {
      row.id = row.id || {};
      row.id.fec = ids;
      continue;
    }
    const sameIds = JSON.stringify([...(existing.fec_candidate_ids || [])].sort()) === JSON.stringify([...ids].sort());
    if (primary !== existing.fec_candidate_id || !sameIds) {
      saved.push({ id: existing.id, fec_candidate_id: primary, fec_candidate_ids: ids });
    }
  }
  return saved;
}

async function writeBatches(supabase, rows, writeChunk) {
  let written = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const chunk = rows.slice(i, i + 50);
    await writeChunk(chunk);
    written += chunk.length;
  }
  return written;
}

async function syncPoliticiansFromRoster(supabase, roster, historical = [], { deadline = 0 } = {}) {
  const { assertRoster } = require("./legislatorRoster");
  assertRoster(roster);
  const politicians = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("politicians")
      .select("id, bioguide_id, name, party, is_current, chamber, state, district, served_from, served_until, served_until_provisional, service_terms, lis_id, fec_candidate_id, fec_candidate_ids, url")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    politicians.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const rosterIds = new Set((roster || []).map((row) => row?.id?.bioguide).filter(Boolean));
  for (const row of politicians) {
    if (row.is_current === false || rosterIds.has(row.bioguide_id)) continue;
    const { data } = await supabase
      .from("bill_votes")
      .select("voted_at")
      .eq("politician_id", row.id)
      .order("voted_at", { ascending: false })
      .limit(1);
    row.last_vote_date = data?.[0]?.voted_at || null;
  }
  const fecUpdates = await attachCandidateMatches(politicians, roster);
  const plan = planPoliticianSync(roster, politicians, { historical });
  // Departures and new members run before the existing-member updates.
  // A timeout during those updates must not leave turnover unprocessed.
  await writeBatches(supabase, plan.departures, async (chunk) => {
    const results = await Promise.all(chunk.map((row) => (
      supabase.from("politicians").update({
        is_current: false,
        served_until: row.served_until,
        served_until_provisional: row.served_until_provisional === true,
      }).eq("id", row.id).eq("bioguide_id", row.bioguide_id)
    )));
    const failed = results.find((result) => result.error);
    if (failed) throw new Error(failed.error.message);
  });
  if (plan.inserts.length) {
    await writeBatches(supabase, plan.inserts, async (chunk) => {
      const { error } = await supabase.from("politicians").insert(chunk);
      if (error) throw new Error(error.message);
    });
  }
  const pending = mergeMemberUpdates([...plan.updates, ...fecUpdates]);
  let updated = 0;
  let moreRemaining = false;
  for (let i = 0; i < pending.length; i += 50) {
    if (deadline && Date.now() > deadline) {
      moreRemaining = true;
      break;
    }
    const chunk = pending.slice(i, i + 50);
    const results = await Promise.all(chunk.map((row) => {
      const { id, ...patch } = row;
      return supabase.from("politicians").update(patch).eq("id", id);
    }));
    const failed = results.find((result) => result.error);
    if (failed) throw new Error(failed.error.message);
    updated += chunk.length;
  }
  return {
    updated,
    inserted: plan.inserts.length,
    departed: plan.departures.length,
    moreRemaining,
    fecDownloadFailed: (loadCandidateMasters.lastErrors || []).length > 0,
    fecDownloadErrors: loadCandidateMasters.lastErrors || [],
  };
}

module.exports = { planPoliticianSync, serviceFromRoster, syncPoliticiansFromRoster, mergeMemberUpdates, officialParty };
