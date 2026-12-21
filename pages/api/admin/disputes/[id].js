import adminAuth from "../../../../lib/adminAuth";
import disputesLib from "../../../../lib/disputes";
import disputeStore from "../../../../lib/disputeStore";

const { isAdminRequest } = adminAuth;
const { validateAdminPatch, isUuid } = disputesLib;
const { updateDispute } = disputeStore;

export default async function handler(req, res) {
  if (req.method !== "PATCH") return res.status(405).json({ error: "Method not allowed" });

  const auth = isAdminRequest(req);
  if (!auth.ok) return res.status(401).json({ error: "Admin access required." });

  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!isUuid(id)) return res.status(400).json({ error: "Invalid dispute id." });

  const parsed = validateAdminPatch(req.body || {});
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  if (parsed.value.publish_public_note && parsed.value.status && parsed.value.status !== "resolved") {
    return res.status(400).json({ error: "Publish a verified note only after the dispute is resolved." });
  }
  if (parsed.value.publish_public_note && !parsed.value.admin_resolution_note && parsed.value.admin_resolution_note !== undefined) {
    return res.status(400).json({ error: "Add a resolution note before publishing." });
  }

  try {
    const saved = await updateDispute(id, parsed.value);
    if (saved.publish_public_note && saved.status !== "resolved") {
      return res.status(400).json({ error: "Publish a verified note only after the dispute is resolved." });
    }
    if (saved.publish_public_note && !saved.admin_resolution_note) {
      return res.status(400).json({ error: "Add a resolution note before publishing." });
    }
    return res.status(200).json({ dispute: saved, preview: auth.preview });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Could not update this dispute." });
  }
}
