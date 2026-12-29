import { billBrief } from "../../lib/billBrief";
import { billBriefStore } from "../../lib/billBriefStore";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const billLink = typeof req.query.url === "string" ? req.query.url : "";
  const policyArea = typeof req.query.policy_area === "string" ? req.query.policy_area : "";
  const voteDate = typeof req.query.vote_date === "string" ? req.query.vote_date : "";
  const officialTitle = typeof req.query.title === "string" ? req.query.title : "";
  if (!billLink && !policyArea) return res.status(400).json({ error: "url or policy_area is required" });
  try {
    // Detail pages read the cached brief. Congress.gov is fetched by the backfill job.
    const brief = await billBrief({ billLink, policyArea, voteDate, officialTitle, cacheOnly: true }, billBriefStore());
    return res.status(200).json(brief);
  } catch (err) {
    console.error("bill-brief failed:", err.message);
    return res.status(200).json({ summary: null, latestAction: null, policyArea: policyArea || null });
  }
}
