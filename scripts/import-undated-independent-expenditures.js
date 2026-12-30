// Add undated non-memo independent expenditures to pac_donors.
// These 24E rows have no expenditure date. They count as Outside. The cycle
// comes from the filing report period, or from the receipt date when that
// period is missing. Attribution uses the candidate ID on the filing.
// Run: node scripts/import-undated-independent-expenditures.js

"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");
const { allVerifiedCandidateIds } = require("../lib/fecTotals");
const {
  receiptDateFromImage,
  independentExpenditureCycle,
} = require("../lib/donorAttribution");

function unzipText(zipPath) {
  const listing = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n");
  return execFileSync("unzip", ["-p", zipPath, listing[0]], { encoding: "latin1", maxBuffer: 200 * 1024 * 1024 });
}

function loadCommittees(zipPaths) {
  const byId = new Map();
  for (const zipPath of zipPaths) {
    if (!fs.existsSync(zipPath)) continue;
    for (const line of unzipText(zipPath).split(/\r?\n/)) {
      const row = line.split("|");
      if (row.length < 2) continue;
      const id = row[0].trim().toUpperCase();
      if (id && !byId.has(id)) byId.set(id, row[1].trim());
    }
  }
  return byId;
}

function loadIndependent(zipPath, fallbackCycle, wanted, undatedOnly) {
  const groups = new Map();
  if (!fs.existsSync(zipPath)) return groups;
  for (const line of unzipText(zipPath).split(/\r?\n/)) {
    const row = line.split("|");
    if (row.length < 20) continue;
    if (row[5].trim() !== "24E") continue;
    if (String(row[19] || "").trim().toUpperCase() === "X") continue;
    if (undatedOnly && row[13].trim()) continue;
    if (!undatedOnly && !row[13].trim()) continue;
    const candidateId = row[16].trim().toUpperCase();
    const politicianId = wanted.get(candidateId);
    if (!politicianId) continue;
    const amount = Number(row[14]);
    if (!Number.isFinite(amount) || amount === 0) continue;
    const receipt = receiptDateFromImage(row[4]);
    const cycle = undatedOnly
      ? (independentExpenditureCycle(row[3], receipt) || fallbackCycle)
      : fallbackCycle;
    const pacId = row[0].trim().toUpperCase();
    const key = `${politicianId}|${pacId}|${cycle}|${candidateId}`;
    const prior = groups.get(key) || {
      politician_id: politicianId,
      pac_id: pacId,
      cycle,
      recipient_fec_candidate_id: candidateId,
      amount: 0,
      count: 0,
      latest_date: null,
    };
    prior.amount += amount;
    if (amount > 0) prior.count += 1;
    if (receipt && (!prior.latest_date || receipt > prior.latest_date)) prior.latest_date = receipt;
    groups.set(key, prior);
  }
  return groups;
}

async function fetchAll(supabase, table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function main() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const members = await fetchAll(supabase, "politicians", "id, fec_candidate_id, fec_candidate_ids, is_current");
  const wanted = new Map();
  for (const member of members) {
    if (member.is_current === false) continue;
    for (const id of allVerifiedCandidateIds(member)) wanted.set(id, member.id);
  }
  const committees = loadCommittees(["/tmp/fec/cm24.zip", "/tmp/fec/cm26.zip"]);
  const groups = new Map([
    ...loadIndependent("/tmp/fec/pas224.zip", "2024", wanted, true),
    ...loadIndependent("/tmp/fec/pas226.zip", "2026", wanted, true),
  ]);
  const dated = new Map([
    ...loadIndependent("/tmp/fec/pas224.zip", "2024", wanted, false),
    ...loadIndependent("/tmp/fec/pas226.zip", "2026", wanted, false),
  ]);
  const existing = await fetchAll(
    supabase,
    "pac_donors",
    "id, politician_id, pac_id, cycle, recipient_fec_candidate_id, total_amount, outside_amount, contribution_count, latest_date, pac_name",
  );
  const byKey = new Map(existing.map((row) => [
    `${row.politician_id}|${row.pac_id}|${row.cycle}|${row.recipient_fec_candidate_id || ""}`,
    row,
  ]));

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const samples = [];
  for (const group of groups.values()) {
    const key = `${group.politician_id}|${group.pac_id}|${group.cycle}|${group.recipient_fec_candidate_id}`;
    const row = byKey.get(key);
    if (!row) {
      const { error } = await supabase.from("pac_donors").insert({
        politician_id: group.politician_id,
        pac_id: group.pac_id,
        pac_name: committees.get(group.pac_id) || null,
        cycle: group.cycle,
        recipient_fec_candidate_id: group.recipient_fec_candidate_id,
        total_amount: Math.round(group.amount * 100) / 100,
        outside_amount: Math.round(group.amount * 100) / 100,
        direct_amount: 0,
        party_amount: 0,
        contribution_count: group.count,
        latest_date: group.latest_date,
      });
      if (error) throw new Error(error.message);
      inserted += 1;
    } else {
      const outside = Number(row.outside_amount) || 0;
      const datedAmount = dated.get(key)?.amount || 0;
      // Stored outside already includes these undated filings.
      if (outside + 1 >= datedAmount + group.amount) {
        skipped += 1;
        continue;
      }
      const nextOutside = Math.round((outside + group.amount) * 100) / 100;
      const nextTotal = Math.round(((Number(row.total_amount) || 0) + group.amount) * 100) / 100;
      const { error } = await supabase.from("pac_donors").update({
        total_amount: nextTotal,
        outside_amount: nextOutside,
        contribution_count: (Number(row.contribution_count) || 0) + group.count,
        latest_date: group.latest_date && (!row.latest_date || group.latest_date > row.latest_date) ? group.latest_date : row.latest_date,
        pac_name: row.pac_name || committees.get(group.pac_id) || null,
      }).eq("id", row.id);
      if (error) throw new Error(error.message);
      updated += 1;
    }
    if (group.pac_id === "C00030718" && samples.length < 8) {
      samples.push({ candidate: group.recipient_fec_candidate_id, cycle: group.cycle, amount: group.amount });
    }
  }
  console.log(JSON.stringify({ groups: groups.size, inserted, updated, skipped, samples }, null, 2));
}

if (/import-undated-independent-expenditures/.test(process.argv[1] || "")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { loadIndependent };
