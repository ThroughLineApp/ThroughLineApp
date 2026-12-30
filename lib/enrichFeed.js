// Attach bill titles, confident issue chips, and each donor's share of the
// member's PAC money. Failures leave the original rows in place.

import supabase from "./supabase";
import { canonicalBillKey, parseBill } from "./billTags";
import { confidentIssueTags } from "./issueConfidence";
import { splitVoteTitle } from "./voteTitle";
import { donorInterestRecord, storedDonorInterest } from "./donorBillMatch";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { donorVerifiedForMember } = require("./donorAttribution");

function congressFromDate(value) {
  const year = Number(String(value || "").slice(0, 4));
  if (!Number.isFinite(year) || year < 1789) return null;
  return Math.floor((year - 1789) / 2) + 1;
}

function billKeyFor(row) {
  const direct = canonicalBillKey(row);
  if (direct) return direct;
  const congress = congressFromDate(row.vote_date || row.voteDate);
  if (!congress) return null;
  return parseBill({
    congress,
    bill_id: row.bill_id,
    bill_name: row.vote_question || row.bill_name,
    bill_link: row.bill_link,
  })?.key || null;
}

async function loadBillMeta(rows) {
  const keys = [...new Set(rows.map(billKeyFor).filter(Boolean))];
  if (!keys.length) return new Map();
  const { data, error } = await supabase
    .from("bill_issue_tags")
    .select("bill_key, bill_title, short_title, policy_area, issue_tags")
    .in("bill_key", keys);
  if (error) return new Map();
  return new Map((data || []).map((row) => [row.bill_key, row]));
}

async function loadAttributions(rows) {
  const ids = [...new Set(rows.map((row) => String(row.donor_pac_id || row.donor_name || "").toUpperCase()).filter((id) => /^C\d{8}$/.test(id)))];
  if (!ids.length) return new Map();
  const found = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const { data, error } = await supabase
      .from("pac_attributions")
      .select("committee_id, committee_name, connected_organization, industry, cause_label, donation_kind")
      .in("committee_id", chunk);
    if (error) return found;
    for (const row of data || []) found.set(row.committee_id, row);
  }
  return found;
}

async function loadShares(rows) {
  const politicianIds = [...new Set(rows.map((row) => row.politician_id).filter(Boolean))];
  if (!politicianIds.length) return new Map();
  const data = [];
  for (let from = 0; from < 30000; from += 1000) {
    const page = await supabase
      .from("pac_donors")
      .select("politician_id, pac_id, total_amount, recipient_fec_candidate_id")
      .in("politician_id", politicianIds)
      .range(from, from + 999);
    if (page.error) return new Map();
    data.push(...(page.data || []));
    if (!page.data || page.data.length < 1000) break;
  }
  const { data: members } = await supabase
    .from("politicians")
    .select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids")
    .in("id", politicianIds);
  const byId = new Map((members || []).map((member) => [member.id, member]));
  const totals = new Map();
  const gifts = new Map();
  for (const row of data) {
    if (!donorVerifiedForMember(row, byId.get(row.politician_id))) continue;
    const amount = Number(row.total_amount) || 0;
    totals.set(row.politician_id, (totals.get(row.politician_id) || 0) + amount);
    const giftKey = `${row.politician_id}|${String(row.pac_id || "").toUpperCase()}`;
    gifts.set(giftKey, (gifts.get(giftKey) || 0) + amount);
  }
  const shares = new Map();
  for (const row of rows) {
    const pacId = String(row.donor_pac_id || row.donor_name || "").toUpperCase();
    const total = totals.get(row.politician_id) || 0;
    const gift = gifts.get(`${row.politician_id}|${pacId}`);
    if (total > 0 && gift != null) shares.set(row.id, gift / total);
  }
  return shares;
}

function presentRow(row, meta, share, attribution) {
  const rawName = row.vote_question || row.bill_name;
  const title = meta?.bill_title || null;
  const split = splitVoteTitle({
    rawName,
    enriched: row.bill_name_enriched,
    billTitle: title,
    billId: row.bill_id,
    shortTitle: row.short_title || meta?.short_title,
  });
  const tags = confidentIssueTags({
    tags: meta?.issue_tags?.length ? meta.issue_tags : row.issue_tags,
    title: title || row.bill_name_enriched,
    policyArea: meta?.policy_area,
    billName: rawName,
  });
  const storedVote = storedDonorInterest(row.donor_interest_vote);
  const record = storedVote && row.donor_interest_rule
    ? {
      donor_interest_vote: storedVote,
      donor_interest_rule: row.donor_interest_rule,
      donor_interest_side: row.donor_interest_side || null,
    }
    : donorInterestRecord({
      industry: attribution?.industry || row.industry,
      bill_id: row.bill_id,
      bill_title: title || row.bill_title || row.bill_name_enriched,
      short_title: split.shortTitle,
      vote_question: rawName,
      how_voted: row.how_voted,
    });
  return {
    ...row,
    vote_question: rawName,
    bill_title: title || row.bill_name_enriched || split.shortTitle,
    official_title: title || row.bill_name_enriched || null,
    procedural_step: split.proceduralStep,
    bill_name: split.shortTitle,
    short_title: split.shortTitle,
    donor_interest_vote: record.donor_interest_vote,
    donor_interest_rule: record.donor_interest_rule,
    donor_interest_side: record.donor_interest_side,
    policy_area: meta?.policy_area || row.policy_area || null,
    issue_tags: tags,
    donor_share: share ?? row.donor_share ?? null,
    industry: attribution?.industry || row.industry || null,
    cause_label: attribution?.cause_label || row.cause_label || null,
    connected_organization: attribution?.connected_organization || row.connected_organization || null,
    donation_kind: attribution?.donation_kind || row.donation_kind || null,
    donor_name: row.donor_name || attribution?.committee_name || null,
  };
}

async function enrichFeedEvents(rows) {
  const list = rows || [];
  if (!list.length) return list;
  try {
    const [meta, shares, attributions] = await Promise.all([loadBillMeta(list), loadShares(list), loadAttributions(list)]);
    return list.map((row) => {
      const pacId = String(row.donor_pac_id || row.donor_name || "").toUpperCase();
      return presentRow(row, meta.get(billKeyFor(row)), shares.get(row.id), attributions.get(pacId));
    });
  } catch (err) {
    console.error("Feed enrichment skipped:", err.message);
    return list.map((row) => presentRow(row, null, null, null));
  }
}

async function enrichStories(stories) {
  const list = stories || [];
  if (!list.length) return list;
  const rows = list.map((story) => ({
    id: story.id,
    politician_id: story.politicianId,
    donor_name: story.donors?.[0]?.pacId,
    donor_pac_id: story.donors?.[0]?.pacId,
    bill_id: story.bill_id,
    bill_link: story.billUrl,
    bill_name: story.bill_name || story.billName,
    bill_name_enriched: story.bill_name_enriched,
    vote_question: story.bill_name || story.billName,
    vote_date: story.voteDate,
    issue_tags: story.issues,
  }));
  const enriched = await enrichFeedEvents(rows);
  return list.map((story, index) => {
    const row = enriched[index] || {};
    return {
      ...story,
      billName: row.bill_title || story.billName,
      billTitle: row.bill_title || null,
      proceduralStep: row.procedural_step || null,
      shortTitle: row.short_title || null,
      issues: row.issue_tags || [],
      policyArea: row.policy_area || null,
      donorShare: row.donor_share ?? story.donorShare ?? null,
      industry: row.industry || story.industry || null,
      causeLabel: row.cause_label || story.causeLabel || null,
      donationKind: row.donation_kind || story.donationKind || null,
      donors: (story.donors || []).map((donor, index) => index === 0 ? {
        ...donor,
        industry: row.industry || donor.industry || null,
        causeLabel: row.cause_label || donor.causeLabel || null,
        donationKind: row.donation_kind || donor.donationKind || null,
        connectedOrganization: row.connected_organization || donor.connectedOrganization || null,
      } : donor),
    };
  });
}

export { enrichFeedEvents, enrichStories, billKeyFor };
