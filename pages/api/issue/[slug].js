import supabase from "../../../lib/supabase";
import issueLabels from "../../../lib/issueLabels";

const { DIMENSION_LABELS } = issueLabels;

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

  const receipts = (data || []).map((row) => {
    const payload = row.payload || {};
    return {
      id: payload.id,
      politicianName: payload.politician_name,
      politicianSlug: payload.politician_slug,
      donorName: payload.donor_name,
      amount: payload.donation_amount,
      donationDate: payload.donation_date,
      howVoted: payload.how_voted,
      voteDate: payload.vote_date,
      shortTitle: payload.short_title || payload.bill_title || payload.bill_name,
      billId: payload.bill_id,
      receiptHref: payload.id ? `/receipt/${payload.id}` : null,
      voteUrl: payload.source_url || null,
      fecUrl: payload.donor_pac_id ? `https://www.fec.gov/data/committee/${payload.donor_pac_id}/` : null,
    };
  });

  return res.status(200).json({
    slug,
    label: DIMENSION_LABELS[slug],
    receipts,
  });
}
