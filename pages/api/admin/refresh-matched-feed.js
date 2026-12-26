import { isAdminRequest } from "../../../lib/adminAuth";
import { refreshMatchedFeed } from "../../../lib/refreshMatchedFeed";

export const config = { maxDuration: 300 };

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  const auth = isAdminRequest(req);
  if (!auth.ok) return res.status(401).json({ error: "Unauthorized" });
  try {
    const result = await refreshMatchedFeed();
    return res.status(200).json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
