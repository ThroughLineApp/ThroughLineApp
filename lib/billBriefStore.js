// Supabase cache for Congress.gov bill briefs.
// Reads use the anon client. Writes need SUPABASE_SERVICE_ROLE_KEY.

import { createClient } from "@supabase/supabase-js";
import supabase from "./supabase";

function writer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function billBriefStore() {
  return {
    async read(billKey) {
      const { data, error } = await supabase
        .from("bill_briefs")
        .select("bill_key, summary, latest_action, policy_area, has_crs_summary, fetched_at")
        .eq("bill_key", billKey)
        .maybeSingle();
      if (error) {
        console.error("bill_briefs read failed:", error.message);
        return null;
      }
      return data || null;
    },
    async write(row) {
      const client = writer();
      if (!client) {
        console.error("bill_briefs write skipped: SUPABASE_SERVICE_ROLE_KEY is not configured");
        return;
      }
      const { error } = await client.from("bill_briefs").upsert(row, { onConflict: "bill_key" });
      if (error) console.error("bill_briefs write failed:", error.message);
    },
  };
}
