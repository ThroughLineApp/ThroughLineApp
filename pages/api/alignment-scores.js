import supabase from "../../lib/supabase";
import scoreFields from "../../lib/alignmentScoreFields";

const { SCORE_COLUMNS, scorePatch } = scoreFields;

function listParam(value, pattern) {
  if (typeof value !== "string" || !value.trim()) return [];
  return [...new Set(value.split(",").map((item) => item.trim()).filter((item) => pattern.test(item)))].slice(0, 80);
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const ids = listParam(req.query.ids, /^[0-9a-f-]{36}$/i);
  const slugs = listParam(req.query.slugs, /^[a-z0-9-]+$/i);
  if (!ids.length && !slugs.length) return res.status(200).json({ scores: {} });

  const rows = [];
  if (ids.length) {
    const { data, error } = await supabase.from("politicians").select(SCORE_COLUMNS).in("id", ids);
    if (error) return res.status(200).json({ scores: {}, fallback: true });
    rows.push(...(data || []));
  }
  if (slugs.length) {
    const { data, error } = await supabase.from("politicians").select(SCORE_COLUMNS).in("slug", slugs);
    if (error) return res.status(200).json({ scores: {}, fallback: true });
    rows.push(...(data || []));
  }

  const scores = {};
  for (const row of rows) {
    const patch = scorePatch(row);
    if (row.id) scores[row.id] = patch;
    if (row.slug) scores[row.slug] = patch;
  }
  return res.status(200).json({ scores });
}
