import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";
import refreshVotesMod from "../../../lib/refreshVotes";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { refreshLegislatorsCache } = require("../../../scripts/refresh-legislators");

const { refreshVotes } = refreshVotesMod;

export const config = {
  maxDuration: 60,
};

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
  if (!authorized(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return res.status(500).json({ error: "SUPABASE_SERVICE_ROLE_KEY is not configured" });
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    try {
      const legislators = await refreshLegislatorsCache(supabase);
      console.log("[refresh-votes] legislators", JSON.stringify(legislators));
    } catch (err) {
      console.error("[refresh-votes] legislator refresh skipped:", err.message);
    }
    const summary = await refreshVotes({
      supabase,
      congressApiKey: process.env.CONGRESS_API_KEY,
      legiscanApiKey: process.env.LEGISCAN_API_KEY,
      maxHouse: 8,
      maxSenate: 4,
      maxDonorsPerPolitician: 5,
      budgetMs: 30000,
      allowSkip: true,
      anthropicApiKey: process.env.ANTHROPIC_API_KEY,
      log: (line) => console.log(`[refresh-votes] ${line}`),
    });
    const errorCount = summary.errors.length + summary.house.errors.length + summary.senate.errors.length;
    console.log("[refresh-votes] summary", JSON.stringify({
      since: summary.since,
      eventsUpserted: summary.eventsUpserted,
      upserted: summary.upserted,
      house: summary.house.rollCalls,
      senate: summary.senate.rollCalls,
      source: { house: summary.house.source, senate: summary.senate.source },
      errors: errorCount,
    }));
    const failed = (summary.eventsUpserted + summary.upserted) === 0 && errorCount > 0;
    return res.status(failed ? 500 : 200).json(summary);
  } catch (err) {
    console.error("[refresh-votes]", err.message);
    return res.status(500).json({ error: err.message });
  }
}
