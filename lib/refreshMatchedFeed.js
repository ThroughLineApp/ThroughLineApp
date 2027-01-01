// Rebuild the precomputed matched feed and refresh FEC organization types.
// Called by the admin backfill route and the cron route.

import { createClient } from "@supabase/supabase-js";
import { backfillBillBriefs } from "./backfillBillBriefs";
import donorBillMatch from "./donorBillMatch";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { recalculateAlignment } = require("../scripts/recalculate-alignment");

const { donorInterestRecord } = donorBillMatch;
const { plainStoredShortTitle, splitVoteTitle } = require("./voteTitle");

const FEC_COMMITTEE_MASTER = "https://www.fec.gov/files/bulk-downloads/2026/cm26.zip";

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function inflateZipText(buffer) {
  const { inflateRawSync } = await import("zlib");
  // Minimal ZIP reader for the single cm.txt entry in the FEC archive.
  const view = Buffer.from(buffer);
  let offset = 0;
  while (offset + 30 < view.length) {
    if (view.readUInt32LE(offset) !== 0x04034b50) break;
    const method = view.readUInt16LE(offset + 8);
    const compressed = view.readUInt32LE(offset + 18);
    const nameLen = view.readUInt16LE(offset + 26);
    const extraLen = view.readUInt16LE(offset + 28);
    const name = view.slice(offset + 30, offset + 30 + nameLen).toString("utf8");
    const start = offset + 30 + nameLen + extraLen;
    const data = view.slice(start, start + compressed);
    if (name.endsWith("cm.txt")) {
      if (method === 0) return data.toString("utf8");
      if (method === 8) return inflateRawSync(data).toString("utf8");
      throw new Error(`Unsupported ZIP method ${method}`);
    }
    offset = start + compressed;
  }
  throw new Error("cm.txt missing from FEC committee archive");
}

function organizationTypes(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split("|");
    const id = (parts[0] || "").trim().toUpperCase();
    const code = (parts[12] || "").trim().toUpperCase();
    if (/^C\d{8}$/.test(id) && code) rows.push({ committee_id: id, organization_type: code });
  }
  return rows;
}

async function refreshOrganizationTypes(supabase) {
  const response = await fetch(FEC_COMMITTEE_MASTER);
  if (!response.ok) throw new Error(`FEC committee master HTTP ${response.status}`);
  const text = await inflateZipText(await response.arrayBuffer());
  const rows = organizationTypes(text);
  let updated = 0;
  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400);
    const { data, error } = await supabase.rpc("set_pac_organization_types", { p_rows: chunk });
    if (error) throw error;
    updated += Number(data) || 0;
  }
  return updated;
}

function cardShortTitle(payload) {
  const stored = plainStoredShortTitle(payload?.short_title);
  if (stored) return stored;
  return plainStoredShortTitle(splitVoteTitle({
    rawName: payload?.vote_question || payload?.bill_name,
    enriched: payload?.bill_name_enriched,
    billTitle: payload?.bill_title,
    billId: payload?.bill_id,
    shortTitle: payload?.short_title,
  }).shortTitle);
}

async function stampShortTitles(supabase) {
  let stamped = 0;
  for (let from = 0; ; from += 200) {
    const { data, error } = await supabase
      .from("matched_feed_cards")
      .select("event_id, payload")
      .order("event_id")
      .range(from, from + 199);
    if (error) throw error;
    for (const row of data || []) {
      const payload = row.payload || {};
      if (plainStoredShortTitle(payload.short_title)) continue;
      const shortTitle = cardShortTitle(payload);
      if (!shortTitle) continue;
      const updated = await supabase
        .from("matched_feed_cards")
        .update({ payload: { ...payload, short_title: shortTitle } })
        .eq("event_id", row.event_id);
      if (updated.error) throw updated.error;
      stamped += 1;
    }
    if (!data || data.length < 200) break;
  }
  return stamped;
}

async function stampDonorInterest(supabase) {
  let stamped = 0;
  for (let from = 0; ; from += 200) {
    const { data, error } = await supabase
      .from("matched_feed_cards")
      .select("event_id, payload")
      .order("event_id")
      .range(from, from + 199);
    if (error) throw error;
    for (const row of data || []) {
      const payload = row.payload || {};
      const record = donorInterestRecord({
        industry: payload.industry,
        bill_id: payload.bill_id,
        bill_title: payload.bill_title,
        short_title: payload.short_title,
        vote_question: payload.vote_question || payload.bill_name,
        how_voted: payload.how_voted,
      });
      const nextPayload = {
        ...payload,
        donor_interest_vote: record.donor_interest_vote,
        donor_interest_rule: record.donor_interest_rule,
        donor_interest_side: record.donor_interest_side,
      };
      const updated = await supabase
        .from("matched_feed_cards")
        .update({
          payload: nextPayload,
          donor_interest_vote: record.donor_interest_vote,
          donor_interest_rule: record.donor_interest_rule,
        })
        .eq("event_id", row.event_id);
      if (updated.error) throw updated.error;
      stamped += 1;
    }
    if (!data || data.length < 200) break;
  }
  return stamped;
}

async function refreshMatchedFeed() {
  const supabase = serviceClient();
  let organizationTypesUpdated = 0;
  try {
    organizationTypesUpdated = await refreshOrganizationTypes(supabase);
  } catch (err) {
    console.error("Organization type refresh skipped:", err.message);
  }
  const started = await supabase.rpc("refresh_matched_feed_start");
  if (started.error) throw started.error;
  let inserted = 0;
  let after = null;
  for (let step = 0; step < 200; step += 1) {
    const batch = await supabase.rpc("refresh_matched_feed_batch", { p_after: after, p_limit: 2 });
    if (batch.error) throw batch.error;
    inserted += Number(batch.data?.inserted) || 0;
    if (batch.data?.done) break;
    after = batch.data?.next_id || null;
    if (!after) break;
  }
  const finished = await supabase.rpc("refresh_matched_feed_finish");
  if (finished.error) throw finished.error;
  const shortTitlesStamped = await stampShortTitles(supabase);
  const donorInterestStamped = await stampDonorInterest(supabase);
  const briefs = await backfillBillBriefs();
  const alignment = await recalculateAlignment(supabase);
  return { inserted: finished.data ?? inserted, organizationTypesUpdated, shortTitlesStamped, donorInterestStamped, briefs, alignment };
}

export { refreshMatchedFeed, stampDonorInterest, stampShortTitles };
