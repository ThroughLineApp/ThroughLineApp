import supabase from "../../../lib/supabase";
import { topicsFromProfile } from "../../../lib/feedUtils";
import storyLib from "../../../lib/throughlineStories";
import { enrichStories } from "../../../lib/enrichFeed";
import { donorMatchesBill } from "../../../lib/donorBillMatch";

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
    let query = supabase
      .from("throughline_events")
      .select(`${EVENT_COLUMNS}, ${POLITICIAN_COLUMNS}`)
      .not("vote_date", "is", null)
      .not("donation_date", "is", null)
      .order("vote_date", { ascending: false })
      .limit(400);

    const filters = [];
    if (follows.politicians.length) filters.push(`politician_id.in.(${follows.politicians.join(",")})`);
    if (follows.donors.length) filters.push(`donor_name.in.(${follows.donors.join(",")})`);
    if (follows.topics.length) {
      const topics = follows.topics.filter((topic) => /^[A-Za-z0-9_-]+$/.test(topic));
      if (topics.length) filters.push(`issue_tags.ov.{${topics.join(",")}}`, `dimension.in.(${topics.join(",")})`);
    }
    if (filters.length) query = query.or(filters.join(","));

    const { data, error } = await query;
    if (error) throw error;

    const politicianIds = [...new Set((data || []).map((row) => row.politician_id).filter(Boolean))];
    let statements = [];
    if (politicianIds.length) {
      const statementQuery = await supabase
        .from("politician_statements")
        .select("politician_id, pillar, quote, source_url, published_at")
        .in("politician_id", politicianIds);
      statements = statementQuery.data || [];
    }

    const stories = groupThroughlineStories(data || []).map((story) => {
      const match = statements.find((row) => row.politician_id === story.politicianId && story.issues.includes(row.pillar));
      return match
        ? { ...story, statement: { quote: match.quote, sourceUrl: match.source_url, publishedAt: match.published_at } }
        : story;
    });

    return res.status(200).json({
      stories: (await enrichStories(rankThroughlineStories(stories, follows))).filter((story) => donorMatchesBill({
        industry: story.industry || story.donors?.[0]?.industry,
        causeLabel: story.causeLabel || story.donors?.[0]?.causeLabel,
        name: story.donors?.[0]?.name,
        connectedOrganization: story.donors?.[0]?.connectedOrganization,
      }, {
        policyArea: story.policyArea,
        billTitle: story.billTitle || story.billName,
        issues: story.issues,
        dimension: story.dimension,
      })).slice(0, 30),
      empty: false,
    });
  } catch (err) {
    console.error("Personalized feed error:", err.message);
    return res.status(200).json({ stories: [], empty: false, fallback: true });
  }
}

export { topicsFromProfile };
