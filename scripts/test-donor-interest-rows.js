// Fails when a matched feed card lacks a stored donor-interest vote and rule.
// node scripts/test-donor-interest-rows.js

const assert = require("assert");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert.ok(url && key, "Supabase URL and anon key are required");
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const missing = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("matched_feed_cards")
      .select("event_id, donor_interest_vote, donor_interest_rule, payload")
      .range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const row of data || []) {
      const vote = row.donor_interest_vote || row.payload?.donor_interest_vote;
      const rule = row.donor_interest_rule || row.payload?.donor_interest_rule;
      if (!["with", "against", "unknown"].includes(vote) || !String(rule || "").trim()) missing.push(row.event_id);
    }
    if (!data || data.length < 1000) break;
  }
  assert.strictEqual(missing.length, 0, `${missing.length} matched_feed_cards rows lack a stored donor-interest vote`);
  console.log("donor interest rows ok");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
