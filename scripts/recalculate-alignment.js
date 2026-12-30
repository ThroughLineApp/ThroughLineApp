// Recompute big-money alignment and small-donor alignment, then store both.
// donor_alignment_score keeps its original meaning: the same value as
// big-money alignment, where higher means the member lines up more with big donors.
// Run: node scripts/recalculate-alignment.js
// The admin matched-feed refresh calls the same job.

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });

const { createClient } = require("@supabase/supabase-js");
const { scoreMemberAlignment, assignSmallDonorPercentiles } = require("../lib/alignmentScores");
const { scoreAllMembers, MIN_SCORED_VOTES } = require("../lib/das");
const { buildMembers } = require("./recalculate-das");
const { loadSmallDollarTotals, loadBulkSummaries, verifiedCandidateIds } = require("../lib/fecTotals");
const { donorVerifiedForMember } = require("../lib/donorAttribution");

async function fetchAll(supabase, table, columns, filter) {
  const rows = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    let query = supabase.from(table).select(columns).range(from, from + page - 1);
    if (filter) query = filter(query);
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < page) break;
  }
  return rows;
}

async function fetchAllById(supabase, table, columns) {
  const rows = [];
  let last = null;
  for (;;) {
    let query = supabase.from(table).select(`id, ${columns}`).order("id").limit(1000);
    if (last) query = query.gt("id", last);
    const { data, error } = await query;
    if (error) throw new Error(`${table}: ${error.message}`);
    if (!data || !data.length) break;
    rows.push(...data);
    last = data[data.length - 1].id;
    if (data.length < 1000) break;
  }
  return rows;
}

function groupBy(rows, key) {
  const map = new Map();
  for (const row of rows) {
    const id = row[key];
    if (!id) continue;
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(row);
  }
  return map;
}

async function loadAttributions(supabase) {
  const rows = await fetchAll(
    supabase,
    "pac_attributions",
    "committee_id, committee_name, connected_organization, committee_type, organization_type, industry, cause_label, donation_kind"
  );
  const map = new Map();
  for (const row of rows) map.set(String(row.committee_id || "").toUpperCase(), row);
  return map;
}

function billLookupKey(value) {
  const text = String(value || "").toUpperCase();
  const match = text.match(/\b(H\.?\s*CON\.?\s*RES\.?|S\.?\s*CON\.?\s*RES\.?|H\.?\s*J\.?\s*RES\.?|S\.?\s*J\.?\s*RES\.?|H\.?\s*R\.?|S\.?)\s*0*(\d+)\b/);
  if (!match) return null;
  const kind = match[1].replace(/[^A-Z]/g, "");
  const type = kind === "HR" ? "hr"
    : kind === "S" ? "s"
      : kind === "HJRES" ? "hjres"
        : kind === "SJRES" ? "sjres"
          : kind === "HCONRES" ? "hconres"
            : kind === "SCONRES" ? "sconres"
              : null;
  return type ? `${type}:${Number(match[2])}` : null;
}

function indexBillTags(bills) {
  const map = new Map();
  for (const bill of bills || []) {
    const key = String(bill.bill_key || "");
    const parts = key.split(":");
    if (parts.length === 3) map.set(`${parts[1]}:${Number(parts[2])}`, bill);
    const title = String(bill.bill_title || "").trim().toLowerCase();
    if (title && !map.has(title)) map.set(title, bill);
  }
  return map;
}

function enrichVote(vote, tags) {
  const question = vote.bill_title || vote.vote_question || "";
  const tag = tags.get(billLookupKey(question)) || tags.get(String(question).trim().toLowerCase()) || null;
  return {
    ...vote,
    vote_question: question,
    bill_title: tag?.bill_title || tag?.short_title || question,
    bill_id: vote.bill_id || tag?.bill_key || null,
  };
}

function enrichDonation(row, attributions) {
  const attr = attributions.get(String(row.pac_id || "").toUpperCase()) || {};
  return {
    ...row,
    pac_name: row.pac_name || attr.committee_name,
    organization_type: attr.organization_type || row.org_type || null,
    committee_type: attr.committee_type || null,
    industry: attr.industry || null,
    cause_label: attr.cause_label || null,
    connected_organization: attr.connected_organization || null,
    donation_kind: attr.donation_kind || null,
  };
}

async function loadLegacyScores(supabase, politicians) {
  const donors = (await fetchAll(supabase, "pac_donors", "politician_id, total_amount, dimension, catcode, org_type, recipient_fec_candidate_id"))
    .filter((row) => donorVerifiedForMember(row, politicians.find((member) => member.id === row.politician_id)));
  const votes = await fetchAll(supabase, "bill_votes", "politician_id, govtrack_vote_id, bill_title, vote_position, voted_at");
  const bills = await fetchAll(supabase, "bill_issue_tags", "bill_key, bill_title, short_title, policy_area, subjects, issue_tags");
  const { members } = buildMembers(politicians, donors, votes, bills);
  return scoreAllMembers(members);
}

async function recalculateAlignment(supabase, { fetchFec = true, onlySlugs = null, write = true, collected = null } = {}) {
  const politicians = await fetchAll(
    supabase,
    "politicians",
    "id, name, slug, state, chamber, bioguide_id, fec_candidate_id, fec_candidate_ids, fec_receipts, small_dollar_amount, fec_cycle, das_scored_votes, donor_alignment_score, das_classified_pct"
  );
  const legacy = await loadLegacyScores(supabase, politicians);
  const selected = onlySlugs
    ? politicians.filter((row) => onlySlugs.includes(row.slug))
    : politicians;
  const donors = await fetchAll(
    supabase,
    "pac_donors",
    "politician_id, pac_id, pac_name, total_amount, contribution_count, org_type, outside_amount, party_amount, direct_amount, recipient_fec_candidate_id"
  );
  const verified = donors.filter((row) => donorVerifiedForMember(row, politicians.find((member) => member.id === row.politician_id)));
  const excluded = donors.length - verified.length;
  if (excluded) console.error(`Excluded ${excluded} donor rows whose recipient candidate ID is missing or not verified for the member.`);
  donors.splice(0, donors.length, ...verified);
  const votes = await fetchAll(
    supabase,
    "bill_votes",
    "politician_id, govtrack_vote_id, bill_id, bill_title, vote_position, how_voted, voted_at"
  );
  const bills = await fetchAll(
    supabase,
    "bill_issue_tags",
    "bill_key, bill_title, short_title, policy_area, subjects"
  );
  const tags = indexBillTags(bills);
  const attributions = await loadAttributions(supabase);
  const donorsBy = groupBy(donors, "politician_id");
  const votesBy = groupBy((votes || []).map((vote) => enrichVote(vote, tags)), "politician_id");

  let updated = 0;
  let failed = 0;
  let fecLoaded = 0;
  let fecSkipped = 0;
  let fecDownloadFailed = false;
  const samples = [];
  const pending = [];

  if (fetchFec) {
    try {
      await loadBulkSummaries({ refresh: true });
    } catch (err) {
      fecDownloadFailed = true;
      fetchFec = false;
      console.error(`FEC bulk download failed; keeping stored small-donor values. ${err.message}`);
    }
  }

  for (const member of politicians) {
    let fec = null;
    if (fetchFec) {
      try {
        const fresh = await loadSmallDollarTotals(member, { refresh: false });
        if (fresh) {
          fec = fresh;
          fecLoaded += 1;
        } else {
          fecSkipped += 1;
        }
      } catch (err) {
        fecDownloadFailed = true;
        fetchFec = false;
        console.error(`FEC totals lookup failed for ${member.name}; keeping stored small-donor values. ${err.message}`);
      }
    }
    const storedVerified = member.fec_candidate_id
      && verifiedCandidateIds(member).includes(member.fec_candidate_id)
      && member.fec_receipts
      && member.small_dollar_amount != null;
    if (!fec && (!fetchFec || fecDownloadFailed) && storedVerified) {
      fec = {
        fec_candidate_id: member.fec_candidate_id,
        fec_cycle: member.fec_cycle,
        fec_receipts: member.fec_receipts,
        small_dollar_amount: member.small_dollar_amount,
      };
    }
    if (!fec && fecDownloadFailed) {
      fec = {
        fec_candidate_id: member.fec_candidate_id || null,
        fec_cycle: member.fec_cycle || null,
        fec_receipts: member.fec_receipts ?? null,
        small_dollar_amount: member.small_dollar_amount ?? null,
        keep_stored: true,
      };
    }
    if (!fec) fec = verifiedCandidateIds(member).length ? { fec_candidate_id: verifiedCandidateIds(member)[0] } : { no_match: true };

    const score = scoreMemberAlignment({
      donations: (donorsBy.get(member.id) || []).map((row) => enrichDonation(row, attributions)),
      votes: votesBy.get(member.id) || [],
      bills,
      fec,
      constituentMatchRate: null,
    });

    const legacyScore = legacy.get(member.id) || {};
    const scoredVotes = Number(legacyScore.das_scored_votes) || 0;
    const publish = scoredVotes >= MIN_SCORED_VOTES;
    const publishedBig = publish ? score.big_money_alignment : null;
    const patch = {
      donor_alignment_score: publishedBig,
      das_scored_votes: scoredVotes,
      das_classified_pct: member.das_classified_pct ?? legacyScore.das_classified_pct ?? null,
      big_money_alignment: publish ? score.big_money_alignment : null,
      big_money_share: publish ? score.big_money_share : null,
      big_money_amount: publish ? score.big_money_amount : null,
      recorded_money_total: publish ? score.recorded_money_total : null,
      big_money_scored_votes: publish ? score.big_money_scored_votes : null,
      big_money_basis: publish ? score.big_money_basis : null,
      small_donor_alignment: publish ? score.small_donor_alignment : null,
      small_dollar_share: publish ? score.small_dollar_share : null,
      small_donor_basis: publish || score.small_dollar_share == null ? score.small_donor_basis : null,
      constituent_alignment: publish ? score.constituent_alignment : null,
      small_donor_percentile: null,
      fec_candidate_id: fec?.keep_stored || (fec?.no_match && member.fec_candidate_id)
        ? (member.fec_candidate_id || null)
        : (fec?.fec_candidate_id || null),
      fec_cycle: fec?.keep_stored || (fec?.no_match && member.fec_candidate_id) ? (member.fec_cycle || null) : (fec?.no_match ? null : (fec?.fec_cycle || null)),
      fec_receipts: fec?.keep_stored || (fec?.no_match && member.fec_receipts != null) ? (member.fec_receipts ?? null) : (fec?.no_match ? null : (fec?.fec_receipts ?? null)),
      small_dollar_amount: fec?.keep_stored || (fec?.no_match && member.small_dollar_amount != null) ? (member.small_dollar_amount ?? null) : (fec?.no_match ? null : (fec?.small_dollar_amount ?? null)),
      alignment_scored_at: new Date().toISOString(),
    };

    pending.push({ member, score, publish, scoredVotes, patch });
  }

  const ranked = assignSmallDonorPercentiles(pending.map((row) => ({
    publish: row.publish,
    small_dollar_share: row.patch.small_dollar_share,
  })));
  const selectedIds = new Set(selected.map((row) => row.id));

  for (let i = 0; i < pending.length; i += 1) {
    const row = pending[i];
    if (!selectedIds.has(row.member.id)) continue;
    const patch = {
      ...row.patch,
      small_donor_percentile: ranked[i].small_donor_percentile,
    };
    if (write) {
      const { error } = await supabase.from("politicians").update(patch).eq("id", row.member.id);
      if (error) {
        failed += 1;
        if (failed === 1) console.error(error.message);
        continue;
      }
    }
    updated += 1;
    if (collected) collected.push({ id: row.member.id, name: row.member.name, slug: row.member.slug, publish: row.publish, scoredVotes: row.scoredVotes, ...patch });
    if (samples.length < 12 || ["bernie-sanders", "elizabeth-warren", "lindsey-graham", "katie-boyd-britt"].includes(row.member.slug)) {
      samples.push({
        name: row.member.name,
        slug: row.member.slug,
        big_money_alignment: row.score.big_money_alignment,
        big_money_share: row.score.big_money_share,
        small_donor_alignment: row.score.small_donor_alignment,
        small_donor_percentile: patch.small_donor_percentile,
        small_donor_basis: row.score.small_donor_basis,
      });
    }
  }

  return { members: selected.length, updated, failed, fecLoaded, fecSkipped, fecDownloadFailed, samples };
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error("Missing Supabase URL or key");
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const only = process.argv.includes("--sample")
    ? ["bernie-sanders", "elizabeth-warren", "lindsey-graham", "dale-w-strong"]
    : null;
  const jsonOut = process.argv.includes("--json-out")
    ? process.argv[process.argv.indexOf("--json-out") + 1]
    : null;
  if (jsonOut) {
    const collected = [];
    const result = await recalculateAlignment(supabase, {
      write: false,
      collected,
      onlySlugs: only,
      fetchFec: !process.argv.includes("--stored-fec"),
    });
    require("fs").writeFileSync(jsonOut, JSON.stringify({ result, rows: collected }, null, 2));
    console.log(JSON.stringify({ ...result, rows: collected.length, out: jsonOut }, null, 2));
    return;
  }
  const dry = process.argv.includes("--dry-run");
  if (dry) {
    const politicians = await fetchAll(supabase, "politicians", "id, name, slug, state, chamber");
    const want = new Set(only || politicians.slice(0, 10).map((row) => row.slug));
    const donors = (await fetchAll(supabase, "pac_donors", "politician_id, pac_id, pac_name, total_amount, contribution_count, org_type, recipient_fec_candidate_id"))
      .filter((row) => donorVerifiedForMember(row, politicians.find((member) => member.id === row.politician_id)));
    const votes = await fetchAll(supabase, "bill_votes", "politician_id, govtrack_vote_id, bill_id, bill_title, vote_position, how_voted, voted_at");
    const bills = await fetchAll(supabase, "bill_issue_tags", "bill_key, bill_title, short_title, policy_area, subjects");
    const tags = indexBillTags(bills);
    const attributions = await loadAttributions(supabase);
    const donorsBy = groupBy(donors, "politician_id");
    const votesBy = groupBy(votes.map((vote) => enrichVote(vote, tags)), "politician_id");
    const rows = [];
    for (const member of politicians.filter((row) => want.has(row.slug))) {
      let fec = null;
      try { fec = await loadSmallDollarTotals(member, { refresh: true }); } catch (err) { fec = { error: err.message }; }
      const score = scoreMemberAlignment({
        donations: (donorsBy.get(member.id) || []).map((row) => enrichDonation(row, attributions)),
        votes: votesBy.get(member.id) || [],
        bills,
        fec: fec && !fec.error ? fec : null,
      });
      rows.push({ name: member.name, slug: member.slug, fec, ...score });
    }
    console.log(JSON.stringify(rows, null, 2));
    return;
  }
  const result = await recalculateAlignment(supabase, {
    onlySlugs: only,
    fetchFec: !process.argv.includes("--stored-fec"),
  });
  console.log(JSON.stringify(result, null, 2));
}

const entry = process.argv[1] || "";
if (/recalculate-alignment/.test(entry)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}

module.exports = { recalculateAlignment, enrichDonation };
