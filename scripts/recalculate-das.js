// One DAS job. Replaces the donation-size math in pipeline_das.js and
// recalculate_das.js.
// Run: node scripts/recalculate-das.js
//
// A scored vote is a bill_votes row whose bill title and date match a
// throughline_events row that already has a dimension. bill_votes has no
// dimension column of its own.

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const { scoreAllMembers } = require("../lib/das");

function normBill(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function dayOf(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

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

async function loadDonors(supabase) {
  try {
    return await fetchAll(
      supabase,
      "pac_donors",
      "politician_id, total_amount, dimension, catcode, org_type"
    );
  } catch (err) {
    if (!/org_type/i.test(err.message)) throw err;
    console.log("pac_donors.org_type is missing. Run supabase/das.sql to store FEC organization type. Classifying without it.");
    return fetchAll(supabase, "pac_donors", "politician_id, total_amount, dimension, catcode");
  }
}

function dimensionForVote(vote, tags) {
  const bill = normBill(vote.bill_title);
  const day = dayOf(vote.voted_at);
  if (bill && day && tags.has(`${vote.politician_id}|${bill}|${day}`)) {
    return tags.get(`${vote.politician_id}|${bill}|${day}`);
  }
  if (bill && tags.has(`${vote.politician_id}|${bill}|`)) {
    return tags.get(`${vote.politician_id}|${bill}|`);
  }
  return null;
}

function primaryClassifiedDimension(donations) {
  const { classifyDonation } = require("../lib/donorIndustries");
  const money = new Map();
  for (const row of donations || []) {
    const dimension = classifyDonation(row);
    const amount = Number(row.amount ?? row.total_amount) || 0;
    if (!dimension || amount <= 0) continue;
    money.set(dimension, (money.get(dimension) || 0) + amount);
  }
  let best = null;
  let bestAmount = 0;
  for (const [dimension, amount] of money) {
    if (amount > bestAmount) {
      best = dimension;
      bestAmount = amount;
    }
  }
  return best;
}

function buildMembers(politicians, donors, votes, events) {
  const tags = new Map();
  for (const event of events) {
    if (!event.politician_id || !event.dimension) continue;
    const bill = normBill(event.bill_name_enriched || event.bill_name);
    const day = dayOf(event.vote_date);
    if (!bill) continue;
    const key = `${event.politician_id}|${bill}|${day}`;
    const prior = tags.get(key);
    if (prior && prior !== event.dimension) tags.set(key, null);
    else if (!prior) tags.set(key, event.dimension);
  }

  const donationsBy = new Map();
  for (const row of donors) {
    if (!row.politician_id) continue;
    if (!donationsBy.has(row.politician_id)) donationsBy.set(row.politician_id, []);
    donationsBy.get(row.politician_id).push({
      amount: row.total_amount,
      dimension: row.dimension,
      catcode: row.catcode,
      org_type: row.org_type,
    });
  }

  const primaryBy = new Map();
  for (const [politicianId, donations] of donationsBy) {
    primaryBy.set(politicianId, primaryClassifiedDimension(donations));
  }

  const ballotsBy = new Map();
  let tagged = 0;
  for (const vote of votes) {
    // Feed events only carry a dimension when one of the paired donors
    // classifies. A member whose paired donors are unclassified still has
    // roll calls, so fall back to that member's largest classified donor issue.
    const dimension = dimensionForVote(vote, tags) || primaryBy.get(vote.politician_id) || null;
    if (!dimension) continue;
    tagged += 1;
    if (!ballotsBy.has(vote.politician_id)) ballotsBy.set(vote.politician_id, []);
    ballotsBy.get(vote.politician_id).push({
      voteId: vote.govtrack_vote_id || `${normBill(vote.bill_title)}|${dayOf(vote.voted_at)}`,
      position: vote.vote_position,
      dimension,
    });
  }

  return {
    tagged,
    members: politicians.map((pol) => ({
      id: pol.id,
      donations: donationsBy.get(pol.id) || [],
      ballots: ballotsBy.get(pol.id) || [],
    })),
  };
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  console.log("Loading politicians, donations, votes, and issue tags...");
  const politicians = await fetchAll(supabase, "politicians", "id, name");
  const donors = await loadDonors(supabase);
  const votes = await fetchAll(supabase, "bill_votes", "politician_id, govtrack_vote_id, bill_title, vote_position, voted_at");
  const events = await fetchAll(supabase, "throughline_events", "politician_id, dimension, bill_name, bill_name_enriched, vote_date");
  const { members, tagged } = buildMembers(politicians, donors, votes, events);
  const scores = scoreAllMembers(members);

  let ready = 0;
  let thin = 0;
  let failed = 0;
  for (const pol of politicians) {
    const score = scores.get(pol.id);
    const { error } = await supabase.from("politicians").update({
      donor_alignment_score: score.donor_alignment_score,
      das_scored_votes: score.das_scored_votes,
      das_classified_pct: score.das_classified_pct,
    }).eq("id", pol.id);
    if (error) {
      failed += 1;
      if (failed === 1) console.error(error.message);
      if (/das_scored_votes|das_classified_pct/i.test(error.message)) {
        console.error("Run supabase/das.sql in the Supabase SQL editor, then run this again.");
        process.exit(1);
      }
      continue;
    }
    if (score.enough) ready += 1;
    else thin += 1;
  }

  console.log(JSON.stringify({
    politicians: politicians.length,
    billVotes: votes.length,
    votesWithIssueTag: tagged,
    scored: ready,
    notEnoughData: thin,
    failed,
  }, null, 2));
}

const entry = process.argv[1] || "";
if (/recalculate-das|recalculate_das|pipeline_das/.test(entry)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { buildMembers, normBill, dayOf };
