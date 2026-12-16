// Looks up a committee name with the server-side FEC key.
// The browser must not receive FEC_API_KEY.

const PAC_ID = /^C\d{8}$/i;

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();

  const pacId = typeof req.query.pac_id === "string" ? req.query.pac_id.trim() : "";
  if (!PAC_ID.test(pacId)) {
    return res.status(400).json({ error: "A committee id like C00xxxxxx is required" });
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
    return res.status(200).json({ name });
  } catch (err) {
    console.error("fec-committee error:", err.message);
    return res.status(502).json({ error: "FEC lookup failed" });
  }
}
