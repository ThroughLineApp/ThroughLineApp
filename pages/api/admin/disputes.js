import adminAuth from "../../../lib/adminAuth";
import disputesLib from "../../../lib/disputes";
import disputeStore from "../../../lib/disputeStore";

const { isAdminRequest } = adminAuth;
const { groupDisputes } = disputesLib;
const { listDisputes, loadPoliticiansById } = disputeStore;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });

  const auth = isAdminRequest(req);
  if (!auth.ok) return res.status(401).json({ error: "Admin access required." });

  try {
    const rows = await listDisputes();
    const politicians = await loadPoliticiansById(rows.map((row) => row.politician_id));
    return res.status(200).json({
      preview: auth.preview,
      groups: groupDisputes(rows, politicians),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Could not load disputes." });
  }
}
