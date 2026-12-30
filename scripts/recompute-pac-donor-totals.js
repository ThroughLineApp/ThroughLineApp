// Recompute pac_donors totals from the FEC 2024 and 2026 committee-to-candidate
// bulk files. Match on FEC committee ID, recipient candidate ID, and cycle.
//
// Memo X lines are excluded. Refunds, voids, negative amounts, and 22Z
// reversals are netted. A negative net is stored as 0 and the row is kept.
//
// Dry run writes a CSV and does not change the database:
//   node scripts/recompute-pac-donor-totals.js --csv /tmp/pac-donor-totals.csv
//
// Apply copies pac_donors to _backup_pac_donors_netting_20261230, updates
// changed rows in small batches, then recomputes alignment and DAS:
//   node scripts/recompute-pac-donor-totals.js --apply --csv /tmp/pac-donor-totals.csv
//
// Run supabase/migrations/20261230160000_pac_donors_netting_backup.sql first.
// Safe to run twice. A second apply finds no remaining differences.

"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");
const {
  includePas2Row,
  signedAmount,
  emptyBucket,
  addGift,
  finalizedBucket,
  giftKey,
  pas2Key,
} = require("../lib/pacDonorTotals");

const BACKUP = "_backup_pac_donors_netting_20261230";
const BATCH = 25;
const FILES = [
  { cycle: "2024", url: "https://www.fec.gov/files/bulk-downloads/2024/pas224.zip", dest: "/tmp/fec/pas224.zip" },
  { cycle: "2026", url: "https://www.fec.gov/files/bulk-downloads/2026/pas226.zip", dest: "/tmp/fec/pas226.zip" },
];

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] || null;
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function unzipText(zipPath) {
  const listing = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n");
  return execFileSync("unzip", ["-p", zipPath, listing[0]], { encoding: "latin1", maxBuffer: 200 * 1024 * 1024 });
}

async function downloadIfMissing(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`download failed ${response.status} ${url}`);
  fs.writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
}

function receiptDate(row) {
  const raw = String(row[13] || "").trim();
  if (raw.length === 8) return `${raw.slice(4, 8)}-${raw.slice(0, 2)}-${raw.slice(2, 4)}`;
  const image = String(row[4] || "").trim();
  if (image.length >= 8 && /^\d{8}/.test(image)) return `${image.slice(0, 4)}-${image.slice(4, 6)}-${image.slice(6, 8)}`;
  return "";
}

function ingestPas2(lines, fileCycle, totals = new Map(), present = new Set()) {
  for (const line of lines) {
    const row = String(line || "").split("|");
    const key = pas2Key(row, fileCycle);
    // A memo-only filing still means the bulk file covers this key.
    if (key) present.add(key);
    if (!key || !includePas2Row(row)) continue;
    const signed = signedAmount(row[5], row[14]);
    if (!totals.has(key)) totals.set(key, emptyBucket());
    addGift(totals.get(key), row[5], signed, receiptDate(row));
  }
  return { totals, present };
}

function mergeBucket(target, source) {
  target.total += source.total || 0;
  target.count += source.count || 0;
  target.outside += source.outside || 0;
  target.direct += source.direct || 0;
  target.party += source.party || 0;
  if (source.latest && source.latest > target.latest) target.latest = source.latest;
  return target;
}

function loadCycle(zipPath, cycle) {
  const totals = new Map();
  const present = new Set();
  if (!fs.existsSync(zipPath)) return { totals, present };
  return ingestPas2(unzipText(zipPath).split(/\r?\n/), cycle, totals, present);
}

async function fetchAll(supabase, table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).order("id").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function sameMoney(left, right) {
  return Math.round((Number(left) || 0) * 100) === Math.round((Number(right) || 0) * 100);
}

function diffRows(stored, fec, present) {
  const changes = [];
  const covered = present instanceof Set ? present : new Set(present || []);
  for (const row of stored) {
    const candidate = String(row.recipient_fec_candidate_id || "").trim().toUpperCase();
    const cycle = String(row.cycle || "").trim();
    if (!candidate || (cycle !== "2024" && cycle !== "2026")) {
      changes.push({ row, skip: "missing recipient candidate ID or cycle", next: null });
      continue;
    }
    const key = giftKey(row.pac_id, candidate, cycle);
    // Rows imported from newer OpenFEC filings are not in the bulk zip yet.
    // Leave those totals alone instead of writing 0.
    if (!covered.has(key)) {
      changes.push({ row, skip: "key absent from FEC bulk files", next: null });
      continue;
    }
    const bucket = fec.get(key) || emptyBucket();
    const next = finalizedBucket(bucket);
    const changed = !sameMoney(row.total_amount, next.total_amount)
      || !sameMoney(row.direct_amount, next.direct_amount)
      || !sameMoney(row.outside_amount, next.outside_amount)
      || !sameMoney(row.party_amount, next.party_amount)
      || Number(row.contribution_count || 0) !== next.contribution_count;
    if (changed) changes.push({ row, skip: null, next });
  }
  return changes;
}

function writeCsv(file, changes) {
  const header = [
    "id", "politician_id", "pac_id", "cycle", "recipient_fec_candidate_id",
    "stored_total", "recomputed_total", "delta",
    "stored_direct", "recomputed_direct",
    "stored_outside", "recomputed_outside",
    "stored_party", "recomputed_party",
    "stored_count", "recomputed_count", "skip",
  ];
  const lines = [header.join(",")];
  for (const change of changes) {
    const row = change.row;
    const next = change.next || {};
    const stored = Number(row.total_amount) || 0;
    const recomputed = change.next ? next.total_amount : "";
    lines.push([
      row.id, row.politician_id, row.pac_id, row.cycle, row.recipient_fec_candidate_id,
      stored, recomputed, change.next ? Math.round((next.total_amount - stored) * 100) / 100 : "",
      row.direct_amount, change.next ? next.direct_amount : "",
      row.outside_amount, change.next ? next.outside_amount : "",
      row.party_amount, change.next ? next.party_amount : "",
      row.contribution_count, change.next ? next.contribution_count : "",
      change.skip || "",
    ].map(csvCell).join(","));
  }
  fs.writeFileSync(file, `${lines.join("\n")}\n`);
}

async function backupDonors(supabase, rows) {
  const probe = await supabase.from(BACKUP).select("id").limit(1);
  if (probe.error) {
    throw new Error(`${BACKUP} is missing. Run supabase/migrations/20261230160000_pac_donors_netting_backup.sql first.`);
  }
  if ((probe.data || []).length) return { copied: 0, alreadyPresent: true };
  let copied = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    const { error } = await supabase.from(BACKUP).insert(chunk);
    if (error) throw new Error(`backup insert failed: ${error.message}`);
    copied += chunk.length;
  }
  return { copied, alreadyPresent: false };
}

async function applyChanges(supabase, changes) {
  let updated = 0;
  const writable = changes.filter((change) => change.next);
  for (let i = 0; i < writable.length; i += BATCH) {
    const chunk = writable.slice(i, i + BATCH);
    for (const change of chunk) {
      const { error } = await supabase.from("pac_donors").update({
        total_amount: change.next.total_amount,
        contribution_count: change.next.contribution_count,
        direct_amount: change.next.direct_amount,
        outside_amount: change.next.outside_amount,
        party_amount: change.next.party_amount,
      }).eq("id", change.row.id);
      if (error) throw new Error(`pac_donors update failed: ${error.message}`);
      updated += 1;
    }
  }
  return updated;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  const csvPath = arg("--csv") || "/tmp/pac-donor-totals.csv";
  const apply = hasFlag("--apply");

  for (const file of FILES) await downloadIfMissing(file.url, file.dest);
  const fec = new Map();
  const present = new Set();
  for (const file of FILES) {
    const loaded = loadCycle(file.dest, file.cycle);
    // The same donor, recipient, and cycle can appear in both bulk files,
    // for example a 2025 refund coded G2024 in the 2026 file. Add those
    // buckets together instead of letting the later file replace the earlier one.
    for (const [gift, bucket] of loaded.totals) {
      if (!fec.has(gift)) fec.set(gift, emptyBucket());
      mergeBucket(fec.get(gift), bucket);
    }
    for (const gift of loaded.present) present.add(gift);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const stored = await fetchAll(supabase, "pac_donors", "*");
  const changes = diffRows(stored, fec, present);
  writeCsv(csvPath, changes.filter((change) => change.next || change.skip));

  const summary = {
    stored: stored.length,
    changes: changes.filter((change) => change.next).length,
    skipped: changes.filter((change) => change.skip).length,
    csv: csvPath,
    applied: false,
  };

  if (!apply) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  const backup = await backupDonors(supabase, stored);
  const updated = await applyChanges(supabase, changes);
  const { recalculateAlignment } = require("./recalculate-alignment");
  const alignment = await recalculateAlignment(supabase, {});
  execFileSync(process.execPath, [path.join(__dirname, "recalculate-das.js")], { stdio: "inherit" });
  console.log(JSON.stringify({ ...summary, applied: true, backup, updated, alignment }, null, 2));
}

if (/recompute-pac-donor-totals/.test(process.argv[1] || "")) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { diffRows, loadCycle, ingestPas2, mergeBucket, sameMoney };
