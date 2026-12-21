// Seed verified public statements and vote explanations for the 48 priority members.
// Run: node scripts/seed-priority-statements.js
// Optional: --dry-run
//
// Quotes live in data/priority-dual-trace.json. Every quote was taken from a
// public page with a real URL. This script never invents a quote or a URL.
// After statements land, it refreshes rhetoric_score / rhetoric_count on
// politician_pillar_scores without touching vote_score.

"use strict";

const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const { rhetoricFromStatements, mergeScoreRows } = require("../lib/pillarVoteScore");
const { DIMENSIONS } = require("../lib/politicianMatch");

const DRY_RUN = process.argv.includes("--dry-run");
const DATA_PATH = path.join(__dirname, "..", "data", "priority-dual-trace.json");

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

async function main() {
  const payload = JSON.parse(fs.readFileSync(DATA_PATH, "utf8"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const politicians = await fetchAll(supabase, "politicians", "id, slug, name, is_priority");
  const bySlug = new Map(politicians.map((row) => [row.slug, row]));
  const missingPriority = (payload.priority_slugs || []).filter((slug) => !bySlug.get(slug));
  if (missingPriority.length) {
    console.error("Priority slugs missing from politicians:", missingPriority.join(", "));
  }

  const statementRows = [];
  const skipped = [];
  for (const row of payload.statements || []) {
    const pol = bySlug.get(row.slug);
    if (!pol) {
      skipped.push(row.slug);
      continue;
    }
    if (!row.quote || !row.source_url) {
      throw new Error(`Statement for ${row.slug} is missing a quote or source URL`);
    }
    statementRows.push({
      politician_id: pol.id,
      pillar: row.pillar,
      quote: row.quote,
      stance_value: row.stance_value,
      source_type: row.source_type,
      source_url: row.source_url,
      published_at: row.published_at || null,
    });
  }

  const explanationRows = [];
  for (const row of payload.explanations || []) {
    const pol = bySlug.get(row.slug);
    if (!pol) continue;
    explanationRows.push({
      politician_id: pol.id,
      bill_vote_id: row.bill_vote_id || null,
      bill_title: row.bill_title || null,
      vote_cast: row.vote_cast || null,
      vote_date: row.vote_date || null,
      pillar: row.pillar,
      bill_summary: row.bill_summary || null,
      stated_reason_summary: row.stated_reason_summary || null,
      reason_category: row.reason_category || "no_statement_found",
      source_url: row.source_url || null,
      source_title: row.source_title || null,
      published_at: row.published_at || null,
    });
  }

  console.log(JSON.stringify({
    priorityListed: (payload.priority_slugs || []).length,
    statementsReady: statementRows.length,
    explanationsReady: explanationRows.length,
    skippedUnknownSlug: [...new Set(skipped)],
    dryRun: DRY_RUN,
  }, null, 2));

  if (DRY_RUN) return;

  if (statementRows.length) {
    const { error } = await supabase.from("politician_statements").upsert(statementRows, {
      onConflict: "politician_id,pillar,source_url,quote",
    });
    if (error) {
      console.error(error.message);
      if (/politician_statements/i.test(error.message)) {
        console.error("Run supabase/migrations/20261221170000_dual_trace_pillar_scores.sql first.");
      }
      process.exit(1);
    }
  }

  if (explanationRows.length) {
    const { error } = await supabase.from("vote_explanations").upsert(explanationRows, {
      onConflict: "politician_id,pillar,bill_vote_id,bill_title,vote_date",
    });
    if (error) {
      // Unique index uses COALESCE expressions, so upsert-onConflict may not match.
      // Fall back to insert-ignore by deleting matching keys first.
      console.log(`vote_explanations upsert note: ${error.message}`);
      for (const row of explanationRows) {
        await supabase.from("vote_explanations")
          .delete()
          .eq("politician_id", row.politician_id)
          .eq("pillar", row.pillar)
          .eq("bill_vote_id", row.bill_vote_id);
        const inserted = await supabase.from("vote_explanations").insert(row);
        if (inserted.error) {
          console.error(inserted.error.message);
          process.exit(1);
        }
      }
    }
  }

  const statements = await fetchAll(supabase, "politician_statements", "politician_id, pillar, stance_value");
  let existing = [];
  try {
    existing = await fetchAll(supabase, "politician_pillar_scores", "politician_id, pillar, vote_score, vote_count, rhetoric_score, rhetoric_count, gap_score");
  } catch (err) {
    console.log(`politician_pillar_scores unavailable: ${err.message}`);
  }
  const existingBy = new Map();
  for (const row of existing) {
    existingBy.set(`${row.politician_id}|${row.pillar}`, row);
  }
  const statementsBy = new Map();
  for (const row of statements) {
    if (!statementsBy.has(row.politician_id)) statementsBy.set(row.politician_id, []);
    statementsBy.get(row.politician_id).push(row);
  }

  const updates = [];
  for (const pol of politicians.filter((row) => row.is_priority)) {
    const rhetoric = rhetoricFromStatements(statementsBy.get(pol.id) || []);
    const votePillars = {};
    for (const pillar of DIMENSIONS) {
      const prior = existingBy.get(`${pol.id}|${pillar}`) || {};
      votePillars[pillar] = {
        vote_score: prior.vote_score ?? null,
        vote_count: prior.vote_count || 0,
      };
    }
    updates.push(...mergeScoreRows({
      politicianId: pol.id,
      votePillars,
      rhetoricPillars: rhetoric,
    }));
  }

  if (updates.length) {
    const { error } = await supabase.from("politician_pillar_scores").upsert(updates, {
      onConflict: "politician_id,pillar",
    });
    if (error) {
      console.error(error.message);
      process.exit(1);
    }
  }

  console.log(`Wrote ${statementRows.length} statements, ${explanationRows.length} explanations, ${updates.length} pillar rows.`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
