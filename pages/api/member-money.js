import supabase from "../../lib/supabase";
import memberMoney from "../../lib/memberMoney";

const { splitMemberMoney } = memberMoney;

async function loadRows(politicianId) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("pac_donors")
      .select("pac_id, total_amount, contribution_count, outside_amount, party_amount, direct_amount, recipient_fec_candidate_id")
      .eq("politician_id", politicianId)
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function loadKinds(rows) {
  const ids = [...new Set(rows.map((row) => String(row.pac_id || "").toUpperCase()).filter((id) => /^C\d{8}$/.test(id)))];
  const kinds = new Map();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase
      .from("pac_attributions")
      .select("committee_id, donation_kind")
      .in("committee_id", ids.slice(i, i + 200));
    if (error) throw error;
    for (const row of data || []) kinds.set(String(row.committee_id).toUpperCase(), row.donation_kind || null);
  }
  return kinds;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const politicianId = String(req.query.politician_id || "");
  if (!/^[0-9a-f-]{36}$/i.test(politicianId)) return res.status(400).json({ error: "politician_id required" });
  try {
    const { data: member, error: memberError } = await supabase
      .from("politicians")
      .select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids")
      .eq("id", politicianId)
      .maybeSingle();
    if (memberError) throw memberError;
    const { donorVerifiedForMember } = require("../../lib/donorAttribution");
    const rows = (await loadRows(politicianId)).filter((row) => donorVerifiedForMember(row, member));
    const kinds = await loadKinds(rows);
    return res.status(200).json({ split: splitMemberMoney(rows, kinds) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
