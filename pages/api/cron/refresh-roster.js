import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { refreshLegislatorsCache } = require("../../../scripts/refresh-legislators");

export const config = { maxDuration: 60 };

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (!authorized(req)) return res.status(401).json({ error: "Unauthorized" });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(500).json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured" });
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const started = Date.now();
    const result = await refreshLegislatorsCache(supabase);
    return res.status(200).json({
      ok: true,
      ms: Date.now() - started,
      ...result,
      fecDownloadFailed: Boolean(result?.sync?.fecDownloadFailed),
      fecDownloadErrors: result?.sync?.fecDownloadErrors || [],
      moreRemaining: Boolean(result?.sync?.moreRemaining),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
