import supabase from "../../lib/supabase";
import displayNames from "../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const { politician_id, limit = 4 } = req.query;
  if (!politician_id) return res.status(400).json({ error: "politician_id required" });

  const { data, error } = await supabase
    .from("pac_donors")
    .select("pac_id, pac_name, total_amount, dimension")
    .eq("politician_id", politician_id)
    .order("total_amount", { ascending: false })
    .limit(Number(limit));

  if (error) return res.status(500).json({ error: error.message });

  const displayMap = await loadDisplayNameMap(supabase);
  const donors = (data || []).map((row) => ({ ...row, pac_name: formatDonorName(row.pac_name, displayMap) }));
  return res.status(200).json({ donors });
}
