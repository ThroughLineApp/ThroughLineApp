import supabase from "../../../lib/supabase";
import { topicsFromProfile } from "../../../lib/feedUtils";
import storyLib from "../../../lib/throughlineStories";
import { enrichStories } from "../../../lib/enrichFeed";
import { donorMatchesBill } from "../../../lib/donorBillMatch";
import { attachAlignment } from "../../../lib/attachAlignment";
import displayNames from "../../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;

const { groupThroughlineStories, hasAnyFollows, rankThroughlineStories } = storyLib;

const EVENT_COLUMNS = [
  "id", "politician_id", "donor_name", "donor_pac_name", "donation_amount",
  "donation_date", "bill_name", "bill_name_enriched", "bill_link", "source_url",
  "vote_date", "how_voted", "dimension", "issue_tags", "days_between", "donor_industry", "throughline_summary",
].join(", ");

const POLITICIAN_COLUMNS = "politicians!inner(id, name, party, state, chamber, slug, bioguide_id)";

function listParam(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const follows = {
    politicians: listParam(req.query.follows).filter((id) => /^[0-9a-f-]{36}$/i.test(id)),
    topics: listParam(req.query.topics).filter((topic) => /^[A-Za-z0-9_-]+$/.test(topic)),
    donors: listParam(req.query.donors).map((id) => id.toUpperCase()).filter((id) => /^C\d{8}$/.test(id)),
  };

  if (!hasAnyFollows(follows)) {
    return res.status(200).json({ stories: [], empty: true });
  }

  try {
    const { data, error } = await supabase.rpc("read_matched_feed", {
      p_page: 0,
      p_page_size: 30,
      p_state: null,
      p_politicians: follows.politicians.length ? follows.politicians : null,
      p_topics: follows.topics.length ? follows.topics : null,
    });
    if (error) throw error;
    const displayMap = await loadDisplayNameMap(supabase);
    let events = (await attachAlignment(supabase, data?.events || [])).map((event) => ({
      ...event,
      donor_name: formatDonorName(event.donor_name, displayMap),
    }));
    if (follows.donors.length) {
      const donors = new Set(follows.donors);
      events = events.filter((event) => donors.has(String(event.donor_pac_id || "").toUpperCase()));
    }
    const stories = events.map((event) => ({
      id: event.id,
      kind: "throughline",
      politicianId: event.politician_id,
      politicianName: event.politician_name,
      politicianSlug: event.politician_slug,
      party: event.politician_party,
      state: event.politician_state,
      chamber: event.politician_chamber,
      bioguideId: event.politician_bioguide_id,
      big_money_alignment: event.big_money_alignment ?? null,
      big_money_share: event.big_money_share ?? null,
      big_money_amount: event.big_money_amount ?? null,
      recorded_money_total: event.recorded_money_total ?? null,
      big_money_scored_votes: event.big_money_scored_votes ?? null,
      small_donor_alignment: event.small_donor_alignment ?? null,
      small_donor_basis: event.small_donor_basis ?? null,
      small_dollar_share: event.small_dollar_share ?? null,
      small_donor_percentile: event.small_donor_percentile ?? null,
      billName: event.short_title || event.bill_title || event.bill_name,
      billTitle: event.bill_title || event.bill_name,
      shortTitle: event.short_title || null,
      bill_id: event.bill_id || null,
      officialTitle: event.bill_title || event.bill_name,
      voteQuestion: event.vote_question,
      policyArea: event.policy_area,
      voteDate: event.vote_date,
      howVoted: event.how_voted,
      donorInterestVote: event.donor_interest_vote || null,
      donorInterestSide: event.donor_interest_side || null,
      donorInterestRule: event.donor_interest_rule || null,
      issues: event.issue_tags || [],
      days_between: event.days_between ?? null,
      industry: event.industry || null,
      donorShare: event.donor_share ?? null,
      detailHref: event.id ? `/receipt/${event.id}` : null,
      billUrl: event.bill_link || null,
      voteUrl: event.source_url || null,
      donors: [{
        pacId: event.donor_pac_id,
        name: event.donor_name,
        amount: event.donation_amount,
        date: event.donation_date,
        donationKind: event.donation_kind || "pac",
        causeLabel: event.cause_label || null,
        industry: event.industry || null,
        organizationType: event.organization_type || null,
        connectedOrganization: event.connected_organization || null,
      }],
    }));

    return res.status(200).json({
      stories: rankThroughlineStories(stories, follows).slice(0, 30),
      empty: false,
    });
  } catch (err) {
    console.error("Personalized feed error:", err.message);
    return res.status(200).json({ stories: [], empty: false, fallback: true });
  }
}

export { topicsFromProfile };
