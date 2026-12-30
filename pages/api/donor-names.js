import supabase from "../../lib/supabase";
import displayNames from "../../lib/donorDisplayNames";

const { formatDonorNames } = displayNames;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const names = Array.isArray(req.body?.names) ? req.body.names : [];
  const unique = [...new Set(names.map((name) => String(name || "").trim()).filter(Boolean))].slice(0, 200);
  try {
    const formatted = await formatDonorNames(supabase, unique);
    return res.status(200).json({ formatted });
  } catch (err) {
    return res.status(200).json({ formatted: {}, fallback: true, error: err.message });
  }
}
