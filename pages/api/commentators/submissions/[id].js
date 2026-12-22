import commentatorSubmit from "../../../../lib/commentatorSubmit";

const { adminClient } = commentatorSubmit;

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!isUuid(id)) return res.status(400).json({ error: "Invalid submission id." });

  const client = adminClient();
  if (!client) return res.status(503).json({ error: "Submissions are temporarily unavailable." });

  const { data, error } = await client
    .from("commentator_submissions")
    .select("id, status, progress_pct, result_payload, error_message, matched_commentator_id, provisional, created_at, completed_at, input_name")
    .eq("id", id)
    .maybeSingle();
  if (error) return res.status(500).json({ error: "Could not load this submission." });
  if (!data) return res.status(404).json({ error: "Submission not found." });

  const result = data.result_payload || null;
  if (result && result.influenceLabel === "Documented Conflict" && !result.publicConflict) {
    result.influenceLabel = "Corporate / Backer Ties";
  }

  return res.status(200).json({
    submissionId: data.id,
    status: data.status,
    progressPct: data.progress_pct,
    provisional: true,
    inputName: data.input_name,
    result,
    error: data.error_message,
  });
}
