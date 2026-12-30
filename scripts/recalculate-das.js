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
const { legislationParts, mapBillMetadata } = require("../lib/billTags");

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
      "politician_id, pac_name, total_amount, dimension, catcode, org_type, recipient_fec_candidate_id"
    );
  } catch (err) {
    if (!/org_type/i.test(err.message)) throw err;
    console.log("pac_donors.org_type is missing. Run supabase/das.sql to store FEC organization type. Classifying without it.");
    return fetchAll(supabase, "pac_donors", "politician_id, total_amount, dimension, catcode");
  }
}

function congressFor(date) {
  const text = String(date || "").slice(0, 10);
  const year = Number(text.slice(0, 4));
  if (!Number.isInteger(year) || year < 1789) return null;
  let congress = Math.floor((year - 1789) / 2) + 1;
  if (year % 2 === 1 && text && text < `${year}-01-03`) congress -= 1;
  return congress;
}

function indexBills(bills) {
  const byKey = new Map();
  for (const bill of bills || []) {
    if (!bill?.bill_key) continue;
    byKey.set(bill.bill_key, bill);
  }
  return { byKey };
}

function dimensionFromTags(tags) {
  const list = (Array.isArray(tags) ? tags : []).map((tag) => String(tag || "").trim().toLowerCase()).filter(Boolean);
  return list[0] || null;
}

function dimensionForBill(bill, title) {
  const stored = dimensionFromTags(bill?.issue_tags);
  if (stored) return stored;
  const mapped = mapBillMetadata({
    policyArea: bill?.policy_area,
    subjects: bill?.subjects || [],
    title: bill?.bill_title || bill?.short_title || title || "",
    committees: bill?.committees || [],
  });
  return dimensionFromTags(mapped.issue_tags);
}

function dimensionForVote(vote, index) {
  const title = vote.bill_title || vote.bill_name || "";
  const parts = legislationParts(title);
  if (parts) {
    const congress = congressFor(vote.voted_at);
    const bill = congress ? index.byKey.get(`${congress}:${parts.type}:${parts.number}`) || null : null;
    const dimension = dimensionForBill(bill, title);
    if (dimension) return dimension;
  }
  return dimensionForBill(null, title);
}

function buildMembers(politicians, donors, votes, bills) {
  const index = indexBills(bills);

  const donationsBy = new Map();
  for (const row of donors) {
    if (!row.politician_id) continue;
    if (!donationsBy.has(row.politician_id)) donationsBy.set(row.politician_id, []);
    donationsBy.get(row.politician_id).push({
      amount: row.total_amount,
      dimension: row.dimension,
      catcode: row.catcode,
      org_type: row.org_type,
      pac_name: row.pac_name,
    });
  }

  const ballotsBy = new Map();
  let tagged = 0;
  for (const vote of votes) {
    // Score a vote only when the bill itself maps to an issue dimension.
    const dimension = dimensionForVote(vote, index);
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
  const politicians = await fetchAll(supabase, "politicians", "id, name, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids");
  const { donorVerifiedForMember } = require("../lib/donorAttribution");
  const donors = (await loadDonors(supabase)).filter((row) => donorVerifiedForMember(row, politicians.find((member) => member.id === row.politician_id)));
  const votes = await fetchAll(supabase, "bill_votes", "politician_id, govtrack_vote_id, bill_title, vote_position, voted_at");
  const bills = await fetchAll(supabase, "bill_issue_tags", "bill_key, bill_title, short_title, policy_area, subjects, issue_tags");
  const { members, tagged } = buildMembers(politicians, donors, votes, bills);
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
