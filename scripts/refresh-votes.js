// One-time backfill of congressional roll calls into throughline_events.
//
// Run supabase/throughline_events_vote_refresh.sql in the Supabase SQL editor
// first, then:
//
//   node scripts/refresh-votes.js
//
// That walks 2026-05-01 through today, oldest roll call first, and is safe to
// run again. Each member is paired with their 5 largest pac_donors rows
// (real committee name in donor_pac_name, committee id in donor_name).
// Yea and Nay are both stored.
//
//   node scripts/refresh-votes.js --donors 0
//
// pairs every pac_donors row. That is much larger than the default and can
// take a long time.
//
// Uses SUPABASE_SERVICE_ROLE_KEY and CONGRESS_API_KEY from .env.local.
// Issue tags are cached per bill. ANTHROPIC_API_KEY is optional and is used
// only when the rules find no tag.

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const {
  refreshVotes,
  loadPacDonors,
  topDonorsByPolitician,
  floorRefreshSince,
  VOTE_FLOOR,
  DEFAULT_DONORS_PER_POLITICIAN,
} = require("../lib/refreshVotes");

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

  const sinceArg = arg("--since") || VOTE_FLOOR;
  const requested = new Date(`${sinceArg}T00:00:00Z`);
  if (Number.isNaN(requested.getTime())) {
    console.error("--since must be YYYY-MM-DD");
    process.exit(1);
  }
  const since = floorRefreshSince(requested, null);
  const donorArg = arg("--donors");
  const donorLimit = donorArg == null
    ? DEFAULT_DONORS_PER_POLITICIAN
    : Number(donorArg);
  if (!Number.isFinite(donorLimit) || donorLimit < 0) {
    console.error("--donors must be a number (0 pairs every committee)");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(`Loading pac_donors for the backfill from ${since.toISOString().slice(0, 10)}...`);
  const donorRows = await loadPacDonors(supabase);
  const { data: members } = await supabase.from("politicians").select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids");
  const byId = new Map((members || []).map((member) => [member.id, member]));
  const { donorVerifiedForMember } = require("../lib/donorAttribution");
  const donorsByPolitician = topDonorsByPolitician(donorRows.filter((row) => donorVerifiedForMember(row, byId.get(row.politician_id))), donorLimit);
  console.log(`Indexed donors for ${donorsByPolitician.size} politicians.`);

  const seenIds = new Set();
  let rounds = 0;
  while (rounds < 500) {
    rounds += 1;
    const summary = await refreshVotes({
      supabase,
      congressApiKey: process.env.CONGRESS_API_KEY,
      legiscanApiKey: process.env.LEGISCAN_API_KEY,
      since,
      seenIds,
      donorsByPolitician,
      maxDonorsPerPolitician: donorLimit,
      maxHouse: Number(arg("--max-house")) || 20,
      maxSenate: Number(arg("--max-senate")) || 12,
      allowSkip: true,
      log: (line) => console.log(line),
    });
    const report = {
      round: rounds,
      since: summary.since,
      houseRollCalls: summary.house.rollCalls,
      senateRollCalls: summary.senate.rollCalls,
      eventsUpserted: summary.eventsUpserted,
      billVotesUpserted: summary.upserted,
      moreRemaining: summary.moreRemaining,
      skipped: summary.skipped,
      errors: summary.errors.concat(summary.house.errors, summary.senate.errors),
    };
    console.log(JSON.stringify(report, null, 2));
    const got = summary.house.rollCalls + summary.senate.rollCalls;
    if (summary.errors.length) process.exit(1);
    if (!got && !summary.skipped.length) {
      if (report.errors.length) process.exit(1);
      break;
    }
    if (!got && !summary.moreRemaining) break;
    if (!summary.moreRemaining && !summary.skipped.length) break;
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
