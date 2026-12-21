import disputesLib from "../../lib/disputes";
import disputeStore from "../../lib/disputeStore";
import { createClient } from "@supabase/supabase-js";

const {
  validateDisputeInput,
  buildTargetLabel,
  buildGroundingSnapshot,
  buildFallbackResponse,
  buildGroundingPrompt,
  sanitizeModelText,
} = disputesLib;

const {
  loadPolitician,
  loadGroundingRows,
  insertDispute,
  countDisputesForItem,
} = disputeStore;

const WINDOW_MS = 10 * 60 * 1000;
const MAX_CALLS = 8;
const recentCalls = new Map();
const LLM_MODEL = process.env.DISPUTE_MODEL || "claude-haiku-5-5";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "32kb",
    },
  },
};

function clientKey(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

function withinRateLimit(key) {
  const now = Date.now();
  const recent = (recentCalls.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_CALLS) {
    recentCalls.set(key, recent);
    return false;
  }
  recent.push(now);
  recentCalls.set(key, recent);
  return true;
}

async function userFromRequest(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

async function generateGroundedResponse(snapshot, input, fallback) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fallback;
  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: LLM_MODEL,
        max_tokens: 400,
        messages: [{
          role: "user",
          content: buildGroundingPrompt(snapshot, input),
        }],
      }),
    });
    const data = await response.json();
    const text = data?.content?.[0]?.text;
    return sanitizeModelText(text, fallback);
  } catch {
    return fallback;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  if (!withinRateLimit(clientKey(req))) {
    return res.status(429).json({ error: "Too many disputes. Try again in a few minutes." });
  }

  const parsed = validateDisputeInput(req.body || {});
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  const input = parsed.value;

  try {
    const politician = await loadPolitician(input.politicianId, input.politicianSlug);
    if (!politician) return res.status(404).json({ error: "Politician not found." });

    const rows = await loadGroundingRows(politician.id, input.targetPillar);
    const snapshot = buildGroundingSnapshot({
      politician,
      targetType: input.targetType,
      targetPillar: input.targetPillar,
      targetRefId: input.targetRefId,
      ...rows,
    });
    const targetLabel = buildTargetLabel({
      politicianName: politician.name,
      targetType: input.targetType,
      targetPillar: input.targetPillar,
      targetLabel: input.targetLabel,
    });
    const fallback = buildFallbackResponse(snapshot, targetLabel);
    const aiInitialResponse = await generateGroundedResponse(snapshot, { ...input, targetLabel }, fallback);
    const user = await userFromRequest(req);

    const saved = await insertDispute({
      politician_id: politician.id,
      target_type: input.targetType,
      target_pillar: input.targetPillar,
      target_ref_id: input.targetRefId,
      target_label: targetLabel,
      user_id: user?.id || null,
      contact_email: input.contactEmail,
      user_note: input.userNote,
      suggested_source_url: input.suggestedSourceUrl,
      ai_initial_response: aiInitialResponse,
      status: "submitted",
      admin_source_urls: [],
      publish_public_note: false,
    });

    const disputeCount = await countDisputesForItem({
      politicianId: politician.id,
      targetType: input.targetType,
      targetPillar: input.targetPillar,
    });

    return res.status(200).json({
      id: saved.id,
      status: saved.status || "submitted",
      aiInitialResponse: saved.ai_initial_response || aiInitialResponse,
      disputeCount,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Could not save this dispute." });
  }
}
