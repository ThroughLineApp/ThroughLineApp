// Fill bill_briefs for landing examples and every bill on the matched feed.
// Detail pages read this cache and do not call Congress.gov.

import { createClient } from "@supabase/supabase-js";
import billBriefLib from "./billBrief";
import billTags from "./billTags";
import landingThroughlineData from "../data/landingThroughlines";
import { billBriefStore } from "./billBriefStore";

const { billBrief } = billBriefLib;
const { parseBill } = billTags;
const { landingThroughlines } = landingThroughlineData;

function serviceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function congressFromDate(value) {
  const year = Number(String(value || "").slice(0, 4));
  if (!Number.isFinite(year) || year < 1789) return null;
  return Math.floor((year - 1789) / 2) + 1;
}

function addBill(found, input) {
  const parsed = parseBill(input);
  if (!parsed) return;
  if (!found.has(parsed.key)) found.set(parsed.key, { ...input, key: parsed.key });
}

async function backfillBillBriefs() {
  const supabase = serviceClient();
  const store = billBriefStore();
  const found = new Map();
  for (const story of landingThroughlines) {
    if (!story.billUrl) continue;
    addBill(found, { bill_link: story.billUrl, vote_date: story.voteDate, congress: congressFromDate(story.voteDate) });
  }
  const { data, error } = await supabase.from("matched_feed_cards").select("payload");
  if (error) throw error;
  for (const row of data || []) {
    const payload = row.payload || {};
    addBill(found, {
      bill_link: payload.bill_link,
      bill_id: payload.bill_id,
      vote_date: payload.vote_date,
      congress: congressFromDate(payload.vote_date),
      policy_area: payload.policy_area,
    });
  }

  let saved = 0;
  let missing = 0;
  for (const bill of found.values()) {
    const cached = await store.read(bill.key);
    if (cached?.has_crs_summary && cached.summary) {
      saved += 1;
      continue;
    }
    const brief = await billBrief({
      billLink: bill.bill_link,
      billId: bill.bill_id,
      voteDate: bill.vote_date,
      policyArea: bill.policy_area,
    }, store);
    if (brief.hasCrsSummary) saved += 1;
    else missing += 1;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return { bills: found.size, saved, missing };
}

export { backfillBillBriefs };
