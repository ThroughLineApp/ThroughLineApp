// Tag bills already stored on throughline_events.
//
// Run supabase/bill_issue_tags.sql in the Supabase SQL editor first, then:
//
//   node scripts/backfill-bill-tags.js
//
// One Congress.gov lookup per canonical bill. Rows that share a bill share
// the cache. Run it again and cached bills are not fetched. --limit caps
// new lookups. --retry-empty sends cached bills that still have no tags
// through the LLM when ANTHROPIC_API_KEY is set.
//
// Uses SUPABASE_SERVICE_ROLE_KEY and CONGRESS_API_KEY from .env.local.

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const {
  canonicalBillKey,
  normalizeTagList,
  tagBills,
  supabaseBillTagCache,
} = require("../lib/billTags");

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] || null;
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function sameTags(left, right) {
  return normalizeTagList(left).join(",") === normalizeTagList(right).join(",");
}

async function loadEvents(supabase) {
  const rows = [];
  for (let offset = 0; offset < 200000; offset += 1000) {
    const { data, error } = await supabase
      .from("throughline_events")
      .select("id, bill_id, bill_name, bill_name_enriched, bill_link, issue_tags")
      .range(offset, offset + 999);
    if (error) {
      if (/issue_tags/i.test(error.message)) {
        throw new Error("throughline_events.issue_tags is missing. Run supabase/bill_issue_tags.sql in the Supabase SQL editor.");
      }
      throw new Error(error.message);
    }
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function updateTags(supabase, ids, issueTags) {
  let updated = 0;
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { error } = await supabase
      .from("throughline_events")
      .update({ issue_tags: issueTags })
      .in("id", chunk);
    if (error) throw new Error(error.message);
    updated += chunk.length;
  }
  return updated;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }
  if (!process.env.CONGRESS_API_KEY) {
    console.error("Missing CONGRESS_API_KEY in .env.local");
    process.exit(1);
  }
  const limitArg = arg("--limit");
  const limit = limitArg == null ? null : Number(limitArg);
  if (limit != null && (!Number.isFinite(limit) || limit < 0)) {
    console.error("--limit must be a number");
    process.exit(1);
  }
  const retryEmpty = hasFlag("--retry-empty");

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const events = await loadEvents(supabase);
  const groups = new Map();
  let unkeyed = 0;
  for (const row of events) {
    const billKey = canonicalBillKey(row);
    if (!billKey) {
      unkeyed += 1;
      continue;
    }
    if (!groups.has(billKey)) groups.set(billKey, { sample: row, rows: [] });
    groups.get(billKey).rows.push(row);
  }

  const cache = supabaseBillTagCache(supabase);
  const keys = [...groups.keys()].sort();
  const known = await cache.readCache(keys);
  if (cache.state.disabled) {
    console.error("bill_issue_tags is missing. Run supabase/bill_issue_tags.sql in the Supabase SQL editor.");
    process.exit(1);
  }

  const force = new Set();
  const samples = [];
  let budget = limit == null ? Infinity : limit;
  for (const billKey of keys) {
    const cached = known.get(billKey);
    const retry = retryEmpty && process.env.ANTHROPIC_API_KEY && cached && !cached.issue_tags.length && cached.source === "rules";
    if (cached && !retry) {
      samples.push(groups.get(billKey).sample);
      continue;
    }
    if (budget <= 0) continue;
    budget -= 1;
    samples.push(groups.get(billKey).sample);
    if (retry) force.add(billKey);
  }

  const tagged = await tagBills(samples, {
    readCache: (chunk) => cache.readCache(chunk),
    writeCache: (row) => cache.writeCache(row),
    congressApiKey: process.env.CONGRESS_API_KEY,
    anthropicApiKey: process.env.ANTHROPIC_API_KEY || null,
    forceKeys: force,
    pauseMs: 120,
    log: (line) => console.log(line),
  });
  if (cache.state.disabled) {
    console.error("bill_issue_tags is missing. Run supabase/bill_issue_tags.sql in the Supabase SQL editor.");
    process.exit(1);
  }

  let updated = 0;
  for (const [billKey, group] of groups) {
    const result = tagged.byKey.get(billKey);
    if (!result) continue;
    const ids = group.rows.filter((row) => !sameTags(row.issue_tags, result.issue_tags)).map((row) => row.id);
    if (!ids.length) continue;
    updated += await updateTags(supabase, ids, result.issue_tags);
  }

  console.log(JSON.stringify({
    events: events.length,
    uniqueBills: keys.length,
    unkeyed,
    cacheHits: tagged.stats.cacheHits,
    fetched: tagged.stats.fetched,
    llmCalls: tagged.stats.llmCalls,
    failed: tagged.stats.failed,
    rowsUpdated: updated,
  }, null, 2));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
