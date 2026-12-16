// One-time or manual catch-up for congressional roll-call votes.
// Run: node scripts/refresh-votes.js
//      node scripts/refresh-votes.js --since 2026-04-30 --max-house 80 --max-senate 40
//
// Uses SUPABASE_SERVICE_ROLE_KEY and CONGRESS_API_KEY from .env.local.
// Writes bill_votes. Safe to run twice.

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const { refreshVotes } = require("../lib/refreshVotes");

function arg(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return null;
  return process.argv[index + 1] || null;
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

  const sinceArg = arg("--since");
  const since = sinceArg ? new Date(`${sinceArg}T00:00:00Z`) : null;
  if (since && Number.isNaN(since.getTime())) {
    console.error("--since must be YYYY-MM-DD");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const summary = await refreshVotes({
    supabase,
    congressApiKey: process.env.CONGRESS_API_KEY,
    legiscanApiKey: process.env.LEGISCAN_API_KEY,
    since,
    backfillDays: Number(arg("--backfill-days")) || 120,
    maxHouse: Number(arg("--max-house")) || 80,
    maxSenate: Number(arg("--max-senate")) || 40,
    log: (line) => console.log(line),
  });

  console.log(JSON.stringify(summary, null, 2));
  if (summary.errors.length) process.exit(1);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
