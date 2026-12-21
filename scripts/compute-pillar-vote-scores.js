// Compute live 12-pillar vote_score rows for every politician.
// Run: node scripts/compute-pillar-vote-scores.js
// Optional: --dry-run
//
// Reads throughline_events and bill_votes, looks up official bill titles
// from bill_issue_tags (and Congress.gov when a title is missing), then
// upserts politician_pillar_scores. Rhetoric counts come from
// politician_statements when that table has rows.
//
// Requires supabase/migrations/20261221170000_dual_trace_pillar_scores.sql.

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const { canonicalBillKey } = require("../lib/billTags");
const {
  scorePoliticianVotes,
  rhetoricFromStatements,
  mergeScoreRows,
} = require("../lib/pillarVoteScore");

const DRY_RUN = process.argv.includes("--dry-run");
const CONGRESS_FETCH = !process.argv.includes("--no-fetch");

async function fetchAll(supabase, table, columns) {
  const rows = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + page - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < page) break;
  }
  return rows;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function titleFromHtml(html) {
  const text = String(html || "");
  const h1 = text.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1) {
    return h1[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }
  const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!title) return null;
  return title[1].replace(/\s+\|\s+Congress\.gov.*$/i, "").replace(/\s+/g, " ").trim();
}

async function fetchCongressTitle(billLink) {
  if (!billLink || !/^https:\/\/www\.congress\.gov\/bill\//i.test(billLink)) return null;
  try {
    const res = await fetch(billLink, {
      headers: { "User-Agent": "ThroughlinePillarScore/1.0 (civic research)" },
    });
    if (!res.ok) return null;
    return titleFromHtml(await res.text());
  } catch {
    return null;
  }
}

function eventKey(row) {
  return [
    row.politician_id,
    row.bill_id || row.bill_link || row.bill_name,
    String(row.vote_date || "").slice(0, 10),
    String(row.how_voted || "").toLowerCase(),
  ].join("|");
}

async function loadTitleCache(events, tagRows) {
  const titles = new Map();
  for (const row of tagRows || []) {
    if (row.bill_key && row.bill_title) titles.set(row.bill_key, row.bill_title);
  }

  const missing = new Map();
  for (const event of events) {
    const key = canonicalBillKey({
      bill_link: event.bill_link,
      bill_id: event.bill_id,
      congress: 119,
    }) || canonicalBillKey({ bill_link: event.bill_link, bill_id: event.bill_id, congress: 118 });
    if (key && titles.has(key)) continue;
    if (event.bill_link && !missing.has(event.bill_link)) missing.set(event.bill_link, key);
  }

  if (CONGRESS_FETCH) {
    let fetched = 0;
    for (const [link, key] of missing) {
      const title = await fetchCongressTitle(link);
      fetched += 1;
      if (title && key) titles.set(key, title);
      else if (title) titles.set(link, title);
      if (fetched % 20 === 0) await sleep(250);
    }
  }
  return titles;
}

function officialTitle(event, titles) {
  const key = canonicalBillKey({
    bill_link: event.bill_link,
    bill_id: event.bill_id,
    congress: 119,
  });
  if (key && titles.get(key)) return titles.get(key);
  if (event.bill_link && titles.get(event.bill_link)) return titles.get(event.bill_link);
  return event.bill_name_enriched || null;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log("Loading politicians, votes, tags, and statements...");
  const politicians = await fetchAll(supabase, "politicians", "id, name, slug");
  const events = await fetchAll(
    supabase,
    "throughline_events",
    "politician_id, bill_id, bill_link, bill_name, bill_name_enriched, how_voted, vote_date, dimension, issue_tags"
  );
  let tags = [];
  try {
    tags = await fetchAll(supabase, "bill_issue_tags", "bill_key, bill_title, issue_tags");
  } catch (err) {
    console.log(`bill_issue_tags unavailable: ${err.message}`);
  }

  let statements = [];
  try {
    statements = await fetchAll(supabase, "politician_statements", "politician_id, pillar, stance_value");
  } catch (err) {
    console.log(`politician_statements unavailable: ${err.message}`);
  }

  const titles = await loadTitleCache(events, tags);
  const eventsByPol = new Map();
  const seen = new Set();
  for (const event of events) {
    if (!event.politician_id || !event.how_voted) continue;
    const dedupe = eventKey(event);
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    if (!eventsByPol.has(event.politician_id)) eventsByPol.set(event.politician_id, []);
    eventsByPol.get(event.politician_id).push({
      ...event,
      official_title: officialTitle(event, titles),
      question: event.bill_name,
    });
  }

  const statementsByPol = new Map();
  for (const row of statements) {
    if (!statementsByPol.has(row.politician_id)) statementsByPol.set(row.politician_id, []);
    statementsByPol.get(row.politician_id).push(row);
  }

  let written = 0;
  let limited = 0;
  for (const pol of politicians) {
    const votePillars = scorePoliticianVotes(eventsByPol.get(pol.id) || []);
    const rhetoricPillars = rhetoricFromStatements(statementsByPol.get(pol.id) || []);
    const rows = mergeScoreRows({
      politicianId: pol.id,
      votePillars,
      rhetoricPillars,
    });
    limited += rows.filter((row) => row.vote_score == null).length;
    if (DRY_RUN) {
      written += rows.length;
      continue;
    }
    const { error } = await supabase.from("politician_pillar_scores").upsert(rows, {
      onConflict: "politician_id,pillar",
    });
    if (error) {
      console.error(error.message);
      if (/politician_pillar_scores/i.test(error.message)) {
        console.error("Run supabase/migrations/20261221170000_dual_trace_pillar_scores.sql first.");
        process.exit(1);
      }
      continue;
    }
    written += rows.length;
  }

  console.log(JSON.stringify({
    politicians: politicians.length,
    uniqueVotes: seen.size,
    titlesCached: titles.size,
    rowsWritten: written,
    limitedPillarRows: limited,
    dryRun: DRY_RUN,
  }, null, 2));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
