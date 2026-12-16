// Looks up a committee name with the server-side FEC key.
// The browser must not receive FEC_API_KEY.

const PAC_ID = /^C\d{8}$/i;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const CACHE_MS = 60 * 60 * 1000;
const recentByIp = new Map();
const nameCache = new Map();

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (raw || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
}

function withinRateLimit(ip) {
  const now = Date.now();
  const recent = (recentByIp.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    recentByIp.set(ip, recent);
    return false;
  }
  recent.push(now);
  recentByIp.set(ip, recent);
  return true;
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const pacId = typeof req.query.pac_id === "string" ? req.query.pac_id.trim().toUpperCase() : "";
  if (!PAC_ID.test(pacId)) {
    return res.status(400).json({ error: "A committee id like C00xxxxxx is required" });
  }
  if (!withinRateLimit(clientIp(req))) {
    return res.status(429).json({ error: "Too many committee lookups. Try again in a few minutes." });
  }

  const cached = nameCache.get(pacId);
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return res.status(200).json({ name: cached.name });
  }

  const apiKey = process.env.FEC_API_KEY;
  if (!apiKey) {
    console.error("FEC_API_KEY is not set");
    return res.status(500).json({ error: "FEC_API_KEY is not configured" });
  }

  try {
    const url = `https://api.open.fec.gov/v1/committee/${encodeURIComponent(pacId)}/?api_key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url);
    if (!response.ok) {
      return res.status(502).json({ error: "FEC lookup failed" });
    }
    const json = await response.json();
    const name = json?.results?.[0]?.name || json?.name || null;
    nameCache.set(pacId, { name, at: Date.now() });
    return res.status(200).json({ name });
  } catch (err) {
    console.error("fec-committee error:", err.message);
    return res.status(502).json({ error: "FEC lookup failed" });
  }
}
