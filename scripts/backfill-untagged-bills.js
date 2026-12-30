// Tag bills voted on since 2026-09-01 that have no bill_issue_tags row.
// One batch per run. Run again until tagged is 0.
//
//   node scripts/backfill-untagged-bills.js
//   node scripts/backfill-untagged-bills.js --since 2026-09-01 --batch 5
//
// Uses CONGRESS_API_KEY and SUPABASE_SERVICE_ROLE_KEY from .env.local.
// Cached bills are not fetched again.

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");
const { canonicalBillKey, tagBills, supabaseBillTagCache } = require("../lib/billTags");
const { congressFromVoteDate } = require("../lib/refreshVotes");

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] || null;
}

async function loadEvents(supabase, since) {
  const rows = [];
  for (let offset = 0; offset < 200000; offset += 500) {
    const { data, error } = await supabase
      .from("throughline_events")
      .select("id, bill_id, bill_link, bill_name, bill_name_enriched, vote_date, issue_tags")
      .gte("vote_date", since)
      .order("vote_date", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return rows;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
  if (!process.env.CONGRESS_API_KEY) throw new Error("CONGRESS_API_KEY is required");
  const since = arg("--since") || "2026-09-01";
  const batch = Number(arg("--batch") || 5);
  if (!Number.isInteger(batch) || batch < 1 || batch > 20) throw new Error("--batch must be an integer from 1 to 20");

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const events = await loadEvents(supabase, since);
  const groups = new Map();
  for (const row of events) {
    const congress = congressFromVoteDate(row.vote_date);
    const billKey = canonicalBillKey({
      congress,
      bill_id: row.bill_id,
      bill_link: row.bill_link,
      bill_name: row.bill_name_enriched || row.bill_name,
    });
    if (!billKey) continue;
    if (!groups.has(billKey)) groups.set(billKey, { sample: { congress, bill_id: row.bill_id, bill_link: row.bill_link, bill_name: row.bill_name }, rows: [] });
    groups.get(billKey).rows.push(row);
  }

  const cache = supabaseBillTagCache(supabase);
  const keys = [...groups.keys()].sort();
  const known = await cache.readCache(keys);
  if (cache.state.disabled) throw new Error("bill_issue_tags is missing");
  const missing = keys.filter((billKey) => !known.has(billKey)).slice(0, batch);
  const samples = missing.map((billKey) => groups.get(billKey).sample);
  const tagged = samples.length
    ? await tagBills(samples, {
      readCache: (chunk) => cache.readCache(chunk),
      writeCache: (row) => cache.writeCache(row),
      congressApiKey: process.env.CONGRESS_API_KEY,
      anthropicApiKey: process.env.ANTHROPIC_API_KEY || null,
      pauseMs: 120,
      log: (line) => console.log(line),
    })
    : { byKey: new Map(), stats: { fetched: 0, failed: 0, llmCalls: 0 } };

  let updated = 0;
  for (const billKey of missing) {
    const result = tagged.byKey.get(billKey);
    if (!result) continue;
    const ids = groups.get(billKey).rows
      .filter((row) => JSON.stringify(row.issue_tags || []) !== JSON.stringify(result.issue_tags || []))
      .map((row) => row.id);
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      const { error } = await supabase.from("throughline_events").update({ issue_tags: result.issue_tags }).in("id", chunk);
      if (error) throw new Error(error.message);
      updated += chunk.length;
    }
  }

  const stored = await cache.readCache(missing);
  console.log(JSON.stringify({
    since,
    events: events.length,
    uniqueBills: keys.length,
    alreadyTagged: keys.length - keys.filter((billKey) => !known.has(billKey)).length,
    batch: missing.length,
    cachedNow: stored.size,
    remaining: keys.filter((billKey) => !known.has(billKey)).length - stored.size,
    fetched: tagged.stats.fetched,
    failed: tagged.stats.failed,
    rowsUpdated: updated,
  }, null, 2));
}

if (/backfill-untagged-bills/.test(process.argv[1] || "")) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
