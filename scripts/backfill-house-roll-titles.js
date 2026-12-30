// Fill real bill titles for House rolls 373-383 when the stored title is only
// a legislation code such as "HR 6504". Safe to run twice: rows that already
// have a longer title are left unchanged.
//
// Run: node scripts/backfill-house-roll-titles.js

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");
const { fetchCongressBillTitle, legislationCodeOnly } = require("../lib/refreshVotes");

const ROLLS = [373, 374, 375, 376, 377, 378, 379, 380, 381, 382, 383];

function rollIds() {
  const ids = [];
  for (const roll of ROLLS) {
    ids.push(`congressgov-house-119-2-${roll}`);
    ids.push(`RH119${String(roll).padStart(4, "0")}`);
  }
  return ids;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const apiKey = process.env.CONGRESS_API_KEY;
  if (!url || !key || !apiKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and CONGRESS_API_KEY are required");
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const ids = rollIds();
  const { data: votes, error } = await supabase
    .from("bill_votes")
    .select("govtrack_vote_id, bill_title")
    .in("govtrack_vote_id", ids);
  if (error) throw error;

  const titles = new Map();
  for (const row of votes || []) {
    if (!legislationCodeOnly(row.bill_title) && titles.has(row.govtrack_vote_id)) continue;
    if (!legislationCodeOnly(row.bill_title)) {
      titles.set(row.govtrack_vote_id, row.bill_title);
      continue;
    }
    const title = await fetchCongressBillTitle(119, row.bill_title, apiKey);
    if (title) titles.set(row.govtrack_vote_id, title);
  }

  let voteUpdates = 0;
  let eventUpdates = 0;
  let cardUpdates = 0;
  for (const [voteId, title] of titles) {
    if (legislationCodeOnly(title)) continue;
    const { data: codeRows, error: codeError } = await supabase
      .from("bill_votes")
      .select("id, bill_title")
      .eq("govtrack_vote_id", voteId);
    if (codeError) throw codeError;
    for (const row of codeRows || []) {
      if (!legislationCodeOnly(row.bill_title)) continue;
      const updated = await supabase.from("bill_votes").update({ bill_title: title }).eq("id", row.id);
      if (updated.error) throw updated.error;
      voteUpdates += 1;
    }
    const { data: events, error: eventError } = await supabase
      .from("throughline_events")
      .select("id, bill_name, bill_name_enriched, source_url")
      .like("source_url", `%/house/119/2/${voteId.split("-").pop()}`);
    if (eventError) throw eventError;
    for (const event of events || []) {
      const patch = {};
      if (legislationCodeOnly(event.bill_name)) patch.bill_name = title;
      if (!event.bill_name_enriched || legislationCodeOnly(event.bill_name_enriched)) patch.bill_name_enriched = title;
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
    const voteId = `congressgov-house-119-2-${Number(match[1])}`;
    const title = titles.get(voteId);
    if (!title || legislationCodeOnly(title)) continue;
    const next = { ...payload };
    let changed = false;
    for (const field of ["bill_name", "bill_title", "bill_name_enriched"]) {
      if (!next[field] || legislationCodeOnly(next[field])) {
        next[field] = title;
        changed = true;
      }
    }
    if (!changed) continue;
    const updated = await supabase.from("matched_feed_cards").update({ payload: next }).eq("event_id", card.event_id);
    if (updated.error) throw updated.error;
    cardUpdates += 1;
  }

  console.log(JSON.stringify({ rolls: ROLLS.length, titles: titles.size, voteUpdates, eventUpdates, cardUpdates }, null, 2));
}

if (/backfill-house-roll-titles/.test(process.argv[1] || "")) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}

module.exports = { rollIds, ROLLS };
