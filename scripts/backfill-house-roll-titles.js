// Set House roll 373-383 titles to the text voted on at the time.
// Prefer the House Clerk vote description, then the Congress.gov title dated
// on or before the vote, then the current bill title. Rows that already store
// a later substituted title are corrected. Safe to run twice.
//
// Run: node scripts/backfill-house-roll-titles.js

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");
const {
  parseHouseClerkMeta,
  resolveHouseVoteTitle,
  legislationCodeOnly,
} = require("../lib/refreshVotes");

const ROLLS = [373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383];
const YEAR = 2026;

function rollIds() {
  const ids = [];
  for (const roll of ROLLS) {
    ids.push(`congressgov-house-119-2-${roll}`);
    ids.push(`RH119${String(roll).padStart(4, "0")}`);
  }
  return ids;
}

async function clerkMeta(roll) {
  const urls = [
    `https://clerk.house.gov/evs/${YEAR}/roll${String(roll).padStart(3, "0")}.xml`,
    `https://clerk.house.gov/evs/${YEAR}/roll${roll}.xml`,
  ];
  for (const url of urls) {
    const response = await fetch(url, { headers: { "User-Agent": "Throughline/1.0" } });
    if (!response.ok) continue;
    return parseHouseClerkMeta(await response.text());
  }
  return null;
}

function needsTitle(current, title) {
  const stored = String(current || "").trim();
  return Boolean(title) && stored !== title;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.CONGRESS_API_KEY;
  if (!url || !key || !apiKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and CONGRESS_API_KEY are required");
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const titles = new Map();
  for (const roll of ROLLS) {
    const clerk = await clerkMeta(roll);
    const legislation = clerk?.legislation || null;
    const title = await resolveHouseVoteTitle({
      clerkDescription: clerk?.description,
      congress: 119,
      legislation,
      voteDate: clerk?.actionDate,
      apiKey,
    });
    if (!title || legislationCodeOnly(title)) continue;
    titles.set(roll, title);
    titles.set(`congressgov-house-119-2-${roll}`, title);
    titles.set(`RH119${String(roll).padStart(4, "0")}`, title);
  }

  let voteUpdates = 0;
  let eventUpdates = 0;
  let cardUpdates = 0;
  for (const roll of ROLLS) {
    const title = titles.get(roll);
    if (!title) continue;
    for (const voteId of [`congressgov-house-119-2-${roll}`, `RH119${String(roll).padStart(4, "0")}`]) {
      const { data: rows, error } = await supabase
        .from("bill_votes")
        .select("id, bill_title")
        .eq("govtrack_vote_id", voteId);
      if (error) throw error;
      for (const row of rows || []) {
        if (!needsTitle(row.bill_title, title)) continue;
        const updated = await supabase.from("bill_votes").update({ bill_title: title }).eq("id", row.id);
        if (updated.error) throw updated.error;
        voteUpdates += 1;
      }
    }

    const { data: events, error: eventError } = await supabase
      .from("throughline_events")
      .select("id, bill_name, bill_name_enriched, source_url")
      .like("source_url", `%/house/119/2/${roll}`);
    if (eventError) throw eventError;
    for (const event of events || []) {
      const patch = {};
      if (needsTitle(event.bill_name, title)) patch.bill_name = title;
      if (needsTitle(event.bill_name_enriched, title)) patch.bill_name_enriched = title;
      if (!Object.keys(patch).length) continue;
      const updated = await supabase.from("throughline_events").update(patch).eq("id", event.id);
      if (updated.error) throw updated.error;
      eventUpdates += 1;
    }
  }

  const { data: cards, error: cardError } = await supabase
    .from("matched_feed_cards")
    .select("event_id, payload");
  if (cardError) throw cardError;
  for (const card of cards || []) {
    const payload = card.payload || {};
    const source = String(payload.source_url || "");
    const match = source.match(/\/house\/119\/2\/(\d+)/);
    if (!match || !ROLLS.includes(Number(match[1]))) continue;
    const title = titles.get(Number(match[1]));
    if (!title) continue;
    const next = { ...payload };
    let changed = false;
    for (const field of ["bill_name", "bill_title", "bill_name_enriched", "short_title"]) {
      if (next[field] && needsTitle(next[field], title)) {
        next[field] = title;
        changed = true;
      } else if (!next[field] && (field === "bill_name" || field === "bill_title")) {
        next[field] = title;
        changed = true;
      }
    }
    if (!changed) continue;
    const updated = await supabase.from("matched_feed_cards").update({ payload: next }).eq("event_id", card.event_id);
    if (updated.error) throw updated.error;
    cardUpdates += 1;
  }

  console.log(JSON.stringify({
    rolls: ROLLS.length,
    titles: ROLLS.filter((roll) => titles.get(roll)).length,
    voteUpdates,
    eventUpdates,
    cardUpdates,
  }, null, 2));
}

if (/backfill-house-roll-titles/.test(process.argv[1] || "")) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { rollIds, ROLLS, needsTitle };
