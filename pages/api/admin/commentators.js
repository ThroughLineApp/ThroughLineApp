import adminAuth from "../../../lib/adminAuth";
import commentatorSubmit from "../../../lib/commentatorSubmit";

const { isAdminRequest } = adminAuth;
const { adminClient } = commentatorSubmit;

export default async function handler(req, res) {
  const auth = isAdminRequest(req);
  if (!auth.ok) return res.status(401).json({ error: "Admin access required." });

  const client = adminClient();
  if (!client) return res.status(503).json({ error: "Admin store is unavailable." });

  if (req.method === "GET") {
    const { data, error } = await client
      .from("commentator_submissions")
      .select("id, input_name, input_url, normalized_slug, status, progress_pct, result_payload, error_message, matched_commentator_id, provisional, created_at, completed_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) return res.status(500).json({ error: error.message || "Could not load the queue." });
    return res.status(200).json({ preview: auth.preview, submissions: data || [] });
  }

  if (req.method === "PATCH") {
    const id = String(req.body?.id || "");
    const status = String(req.body?.status || "");
    if (!id || !["needs_review", "completed", "failed"].includes(status)) {
      return res.status(400).json({ error: "Choose a valid review status." });
    }
    const { data, error } = await client
      .from("commentator_submissions")
      .update({ status, completed_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) return res.status(500).json({ error: error.message || "Could not update this submission." });
    return res.status(200).json({ submission: data });
  }

  return res.status(405).json({ error: "Method not allowed" });
}
