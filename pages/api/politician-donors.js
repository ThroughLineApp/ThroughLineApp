import supabase from "../../lib/supabase";
import displayNames from "../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;

async function loadDonorRows(politicianId) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("pac_donors")
      .select("pac_id, pac_name, total_amount, dimension, recipient_fec_candidate_id")
      .eq("politician_id", politicianId)
      .order("pac_id", { ascending: true })
      .order("cycle", { ascending: true, nullsFirst: true })
      .order("recipient_fec_candidate_id", { ascending: true, nullsFirst: true })
      .range(from, from + 999);
    if (error) return { data: [], error };
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { data: rows, error: null };
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const { politician_id, limit = 4 } = req.query;
  if (!politician_id) return res.status(400).json({ error: "politician_id required" });

  const [{ data: member }, { data, error }] = await Promise.all([
    supabase.from("politicians").select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids").eq("id", politician_id).maybeSingle(),
    loadDonorRows(politician_id),
  ]);

  if (error) return res.status(500).json({ error: error.message });

  const { sumVerifiedDonorRows } = require("../../lib/donorAttribution");
  const displayMap = await loadDisplayNameMap(supabase);
  const donors = sumVerifiedDonorRows(data, member)
    .sort((a, b) => b.total_amount - a.total_amount)
    .slice(0, Number(limit))
    .map((row) => ({ ...row, pac_name: formatDonorName(row.pac_name, displayMap) }));
  return res.status(200).json({ donors });
}
