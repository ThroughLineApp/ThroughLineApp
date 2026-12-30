import supabase from "../../../lib/supabase";
import issueLabels from "../../../lib/issueLabels";
import billTitleView from "../../../lib/billTitleView";
import { attachAlignment } from "../../../lib/attachAlignment";

const { DIMENSION_LABELS } = issueLabels;
const { disambiguateShortTitles } = billTitleView;

function storyFromPayload(payload) {
  const pacId = payload.donor_pac_id || (/^C\d{8}$/i.test(payload.donor_name || "") ? String(payload.donor_name).toUpperCase() : null);
  return {
    id: payload.id,
    kind: "throughline",
    politicianId: payload.politician_id || null,
    politicianName: payload.politician_name,
    politicianSlug: payload.politician_slug,
    bioguideId: payload.politician_bioguide_id || payload.bioguide_id || null,
    state: payload.politician_state || payload.state || null,
    billName: payload.short_title || payload.bill_title || payload.bill_name,
    shortTitle: payload.short_title || payload.bill_title || payload.bill_name,
    officialTitle: payload.bill_title || payload.bill_name_enriched || null,
    proceduralStep: payload.procedural_step || null,
    voteQuestion: payload.vote_question || payload.bill_name,
    bill_id: payload.bill_id || null,
    voteDate: payload.vote_date,
    howVoted: payload.how_voted,
    donorInterestVote: payload.donor_interest_vote || null,
    donorInterestSide: payload.donor_interest_side || null,
    issues: payload.issue_tags || [],
    donors: [{
      pacId,
      name: payload.donor_name,
      amount: payload.donation_amount,
      date: payload.donation_date,
      fecUrl: pacId ? `https://www.fec.gov/data/committee/${pacId}/` : null,
      donationKind: payload.donation_kind || "pac",
      causeLabel: payload.cause_label || payload.donor_industry || null,
      industry: payload.industry || null,
    }],
    donorShare: payload.donor_share ?? null,
    detailHref: payload.id ? `/receipt/${payload.id}` : null,
    voteUrl: payload.source_url || null,
    billUrl: payload.bill_link || null,
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const slug = String(req.query.slug || "").toLowerCase();
  if (!DIMENSION_LABELS[slug]) return res.status(404).json({ error: "Unknown issue" });

  const { data, error } = await supabase
    .from("matched_feed_cards")
    .select("payload, vote_date, issue_tags")
    .contains("issue_tags", [slug])
    .order("vote_date", { ascending: false })
    .limit(30);
  if (error) return res.status(500).json({ error: error.message });

  const shaped = (data || []).map((row) => {
    const payload = row.payload || {};
    const story = storyFromPayload(payload);
    return {
      ...story,
      politician_id: story.politicianId,
      shortTitle: story.shortTitle,
      billId: story.bill_id,
      politicianName: story.politicianName,
      donorName: story.donors[0].name,
      amount: story.donors[0].amount,
      donationDate: story.donors[0].date,
      howVoted: story.howVoted,
      voteDate: story.voteDate,
      receiptHref: story.detailHref,
      fecUrl: story.donors[0].fecUrl,
    };
  });
  const receipts = disambiguateShortTitles(await attachAlignment(supabase, shaped));

  return res.status(200).json({
    slug,
    label: DIMENSION_LABELS[slug],
    receipts,
  });
}
