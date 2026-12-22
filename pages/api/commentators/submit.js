import commentatorSubmit from "../../../lib/commentatorSubmit";

const {
  adminClient,
  clientIp,
  hashIp,
  withinMemoryLimit,
  validateSubmitInput,
  findExistingCommentator,
  countRecentByIp,
  findRecentSubmission,
  processSubmission,
  ANON_LIMIT,
} = commentatorSubmit;

export const config = {
  api: { bodyParser: { sizeLimit: "16kb" } },
  maxDuration: 60,
};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const parsed = validateSubmitInput(req.body || {});
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const client = adminClient();
  if (!client) return res.status(503).json({ error: "Submissions are temporarily unavailable." });

  const ipHash = hashIp(clientIp(req));
  if (!withinMemoryLimit(ipHash, ANON_LIMIT)) {
    return res.status(429).json({ error: "Please wait before sending another submission." });
  }

  try {
    const existing = await findExistingCommentator(client, parsed.value.slug, parsed.value.name);
    if (existing) {
      return res.status(200).json({
        cached: true,
        matchedCommentatorId: existing.id,
        profileUrl: `/media/person/${existing.slug}`,
        status: "completed",
        message: "This commentator is already in the directory.",
      });
    }

    const recent = await findRecentSubmission(client, parsed.value.slug);
    if (recent) {
      return res.status(200).json({
        cached: true,
        submissionId: recent.id,
        status: recent.status,
        pollUrl: `/api/commentators/submissions/${recent.id}`,
        message: "This name is already queued for review.",
      });
    }

    const recentCount = await countRecentByIp(client, ipHash);
    if (recentCount >= ANON_LIMIT) {
      return res.status(429).json({ error: "Please wait before sending another submission." });
    }

    const { data, error } = await client
      .from("commentator_submissions")
      .insert({
        submitter_ip_hash: ipHash,
        input_name: parsed.value.name,
        input_url: parsed.value.url,
        normalized_slug: parsed.value.slug,
        status: "queued",
        progress_pct: 0,
        provisional: true,
      })
      .select("*")
      .single();
    if (error) throw error;

    const processed = await processSubmission(client, data);
    return res.status(202).json({
      submissionId: processed.id,
      status: processed.status,
      estimatedSeconds: 20,
      pollUrl: `/api/commentators/submissions/${processed.id}`,
      message: "Your submission is queued for review.",
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Could not save this submission." });
  }
}
