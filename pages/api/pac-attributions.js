import supabase from "../../lib/supabase";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const ids = String(req.query.ids || "")
    .split(",")
    .map((id) => id.trim().toUpperCase())
    .filter((id) => /^C\d{8}$/.test(id))
    .slice(0, 200);
  if (!ids.length) return res.status(200).json({ attributions: {} });
  const { data, error } = await supabase
    .from("pac_attributions")
    .select("committee_id, committee_name, connected_organization, designation, committee_type, organization_type, industry, cause, cause_label, who_they_are, donation_kind, logo_url")
    .in("committee_id", ids);
  if (error) return res.status(200).json({ attributions: {}, fallback: true });
  const attributions = {};
  for (const row of data || []) attributions[row.committee_id] = row;
  return res.status(200).json({ attributions });
}
