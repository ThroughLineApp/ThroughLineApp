import supabase from "../../lib/supabase";
import displayNames from "../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const { politician_id, limit = 4 } = req.query;
  if (!politician_id) return res.status(400).json({ error: "politician_id required" });

  const [{ data: member }, { data, error }] = await Promise.all([
    supabase.from("politicians").select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids").eq("id", politician_id).maybeSingle(),
    supabase
      .from("pac_donors")
      .select("pac_id, pac_name, total_amount, dimension, recipient_fec_candidate_id")
      .eq("politician_id", politician_id)
      .order("total_amount", { ascending: false })
      .limit(Math.max(Number(limit) * 4, 20)),
  ]);

  if (error) return res.status(500).json({ error: error.message });

  const { donorVerifiedForMember } = require("../../lib/donorAttribution");
  const displayMap = await loadDisplayNameMap(supabase);
  const donors = (data || [])
    .filter((row) => donorVerifiedForMember(row, member))
    .slice(0, Number(limit))
    .map((row) => ({ ...row, pac_name: formatDonorName(row.pac_name, displayMap) }));
  return res.status(200).json({ donors });
}
