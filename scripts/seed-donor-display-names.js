// Load data/donorDisplayNames.json into public.donor_display_names.
// Run after the donor_display_names migration:
//   node scripts/seed-donor-display-names.js
// Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Only rows with reviewed = true are applied by the app. Other names use master's formatter.

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const rows = require("../data/donorDisplayNames.json");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  for (let from = 0; from < rows.length; from += 400) {
    const slice = rows.slice(from, from + 400).map((row) => ({
      raw_name: row.raw_name,
      display_name: row.display_name,
      source: row.source,
      reviewed: row.reviewed === true,
    }));
    const { error } = await supabase.from("donor_display_names").upsert(slice, { onConflict: "raw_name" });
    if (error) throw new Error(error.message);
  }
  console.log(`seeded ${rows.length} donor display names`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
