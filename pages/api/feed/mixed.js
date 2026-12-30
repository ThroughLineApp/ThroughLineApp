import supabase from "../../../lib/supabase";
import mixedFeed from "../../../lib/mixedFeed";

const { voteItem, newsItem, videoItem } = mixedFeed;

function listParam(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const politicians = listParam(req.query.follows).filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const topics = listParam(req.query.topics).filter((topic) => /^[A-Za-z0-9_-]+$/.test(topic));

  let voteQuery = supabase
    .from("bill_votes")
    .select("id, politician_id, bill_id, bill_title, vote_date, voted_at, vote_position, how_voted, source_url, propublica_source_url, politicians(name)")
    .not("source_url", "is", null)
    .not("vote_date", "is", null)
    .in("vote_position", ["Yea", "Nay", "Aye", "No", "Yes"])
    .order("vote_date", { ascending: false, nullsFirst: false })
    .limit(24);
  if (politicians.length) voteQuery = voteQuery.in("politician_id", politicians);

  let newsQuery = supabase
    .from("politician_statements")
    .select("id, politician_id, pillar, quote, source_url, published_at, politicians(name)")
    .not("source_url", "is", null)
    .order("published_at", { ascending: false })
    .limit(12);
  if (politicians.length) newsQuery = newsQuery.in("politician_id", politicians);
  else if (topics.length) newsQuery = newsQuery.in("pillar", topics);

  const showQuery = supabase
    .from("commentator_shows")
    .select("id, slug, name, network_or_outlet, media_category, photo_url, image_source_url")
    .eq("published", true)
    .not("photo_url", "is", null)
    .order("name")
    .limit(8);

  const [votes, news, shows] = await Promise.all([voteQuery, newsQuery, showQuery]);
  return res.status(200).json({
    votes: (votes.data || []).map(voteItem).filter(Boolean).slice(0, 8),
    news: (news.data || []).map(newsItem).filter(Boolean).slice(0, 6),
    videos: (shows.data || []).map(videoItem).filter(Boolean).slice(0, 6),
  });
}
