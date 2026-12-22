// Submit-a-commentator validation, rate limits, and provisional assessment.
// Automated results stay provisional and never publish a Documented Conflict
// flag without a verified primary legal or government source.

"use strict";

const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");
const BANNED_PUBLIC_TERMS = [
  "progressive", "conservative", "liberal", "democrat", "republican",
  "left-leaning", "right-leaning", "centrist", "corrupt", "grifter",
  "shill", "propagandist", "left-wing", "right-wing",
];

function containsBannedPublicTerm(text) {
  const hay = String(text || "").toLowerCase();
  return BANNED_PUBLIC_TERMS.some((term) => hay.includes(term));
}

function isPrimaryLegalUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return (
      host === "justice.gov" || host.endsWith(".justice.gov")
      || host === "courtlistener.com" || host.endsWith(".courtlistener.com")
      || host === "ftc.gov" || host.endsWith(".ftc.gov")
      || host === "sec.gov" || host.endsWith(".sec.gov")
      || host === "fec.gov" || host.endsWith(".fec.gov")
      || host === "uscourts.gov" || host.endsWith(".uscourts.gov")
    );
  } catch {
    return false;
  }
}

const WINDOW_MS = 60 * 60 * 1000;
const ANON_LIMIT = 3;
const USER_LIMIT = 10;
const recentCalls = new Map();

function adminClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}

function hashIp(ip) {
  const salt = process.env.ADMIN_SECRET || "throughline-submit";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

function normalizeSlug(name) {
  return String(name || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function withinMemoryLimit(key, max) {
  const now = Date.now();
  const recent = (recentCalls.get(key) || []).filter((stamp) => now - stamp < WINDOW_MS);
  if (recent.length >= max) {
    recentCalls.set(key, recent);
    return false;
  }
  recent.push(now);
  recentCalls.set(key, recent);
  return true;
}

function validateSubmitInput(body) {
  const name = String(body?.name || "").trim();
  const url = String(body?.url || "").trim();
  if (name.length < 2 || name.length > 160) return { error: "Enter a commentator or show name." };
  if (containsBannedPublicTerm(name)) return { error: "Please submit a name or show without identity labels." };
  if (url) {
    try {
      const parsed = new URL(url);
      if (!/^https?:$/.test(parsed.protocol)) return { error: "Use an http or https link." };
    } catch {
      return { error: "Enter a valid channel or website URL." };
    }
  }
  return { value: { name, url: url || null, slug: normalizeSlug(name) } };
}

async function findExistingCommentator(client, slug, name) {
  const { data } = await client
    .from("commentators")
    .select("id, slug, name, assessment_status")
    .eq("published", true)
    .eq("editorial_status", "approved");
  const rows = data || [];
  const needle = String(name || "").trim().toLowerCase();
  return rows.find((row) => row.slug === slug || String(row.name || "").toLowerCase() === needle) || null;
}

async function countRecentByIp(client, ipHash) {
  const since = new Date(Date.now() - WINDOW_MS).toISOString();
  const { count } = await client
    .from("commentator_submissions")
    .select("id", { count: "exact", head: true })
    .eq("submitter_ip_hash", ipHash)
    .gte("created_at", since);
  return count || 0;
}

async function findRecentSubmission(client, slug) {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data } = await client
    .from("commentator_submissions")
    .select("*")
    .eq("normalized_slug", slug)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data || null;
}

async function verifyUrl(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(url, { method: "GET", redirect: "follow", signal: controller.signal });
    clearTimeout(timer);
    return response.ok;
  } catch {
    return false;
  }
}

function sanitizeText(value) {
  const text = String(value || "").trim();
  if (!text || containsBannedPublicTerm(text)) return null;
  return text;
}

async function runProvisionalAssessment(submission) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return {
      status: "needs_review",
      progress_pct: 100,
      result_payload: {
        provisional: true,
        automated: false,
        name: submission.input_name,
        note: "Queued for editorial review. Automated assessment is not available.",
      },
    };
  }

  const prompt = `You are helping a funding-transparency directory. Return ONLY JSON with keys:
name, role, mediaCategory, showName, parentOrFundingModel, bio, transparencyLabel, influenceLabel, receipts, subjectResponseNote.
mediaCategory must be Independent or Mainstream.
transparencyLabel must be one of: Clean & Transparent, Publicly Owned, Partially Transparent, Undisclosed Funding.
influenceLabel must be one of: No Documented Conflict, Corporate / Backer Ties, Mixed Influence Risk, Documented Conflict.
receipts is an array of {label, detail, url, outlet}.
Use only publicly documented ownership facts. Do not use partisan identity labels. Do not use the words corrupt or grifter.
If you cannot cite a primary legal or government URL, do not use Documented Conflict.
Input name: ${submission.input_name}
Input URL: ${submission.input_url || "none"}`;

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.COMMENTATOR_MODEL || "claude-haiku-5-5",
      max_tokens: 900,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!response.ok) {
    return {
      status: "needs_review",
      progress_pct: 100,
      error_message: "Automated check could not finish. The submission is queued for editorial review.",
      result_payload: {
        provisional: true,
        automated: false,
        name: submission.input_name,
        note: "Queued for editorial review.",
      },
    };
  }

  const payload = await response.json();
  const text = payload?.content?.map((part) => part.text || "").join("\n") || "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  let parsed = null;
  try {
    parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
  } catch {
    parsed = null;
  }

  if (!parsed) {
    return {
      status: "needs_review",
      progress_pct: 100,
      result_payload: {
        provisional: true,
        automated: false,
        name: submission.input_name,
        note: "Queued for editorial review.",
      },
    };
  }

  const receipts = [];
  for (const receipt of Array.isArray(parsed.receipts) ? parsed.receipts.slice(0, 6) : []) {
    const url = String(receipt.url || "").trim();
    const label = sanitizeText(receipt.label);
    const detail = sanitizeText(receipt.detail);
    const outlet = sanitizeText(receipt.outlet) || "Source";
    if (!url || !label || !detail) continue;
    const ok = await verifyUrl(url);
    if (!ok) continue;
    receipts.push({ label, detail, url, outlet });
  }

  let influenceLabel = sanitizeText(parsed.influenceLabel) || "Corporate / Backer Ties";
  const hasPrimary = receipts.some((receipt) => isPrimaryLegalUrl(receipt.url));
  if (influenceLabel === "Documented Conflict" && !hasPrimary) {
    influenceLabel = "Corporate / Backer Ties";
  }

  const result = {
    provisional: true,
    automated: true,
    badge: "Provisional Automated Check — Pending Editorial Review",
    name: sanitizeText(parsed.name) || submission.input_name,
    role: sanitizeText(parsed.role) || "Host",
    mediaCategory: parsed.mediaCategory === "Mainstream" ? "Mainstream" : "Independent",
    showName: sanitizeText(parsed.showName) || submission.input_name,
    parentOrFundingModel: sanitizeText(parsed.parentOrFundingModel),
    bio: sanitizeText(parsed.bio),
    transparencyLabel: sanitizeText(parsed.transparencyLabel),
    influenceLabel,
    receipts,
    subjectResponseNote: sanitizeText(parsed.subjectResponseNote),
    publicConflict: influenceLabel === "Documented Conflict" && hasPrimary,
  };

  return {
    status: "needs_review",
    progress_pct: 100,
    result_payload: result,
  };
}

async function processSubmission(client, submission) {
  await client.from("commentator_submissions").update({
    status: "resolving_entity",
    progress_pct: 25,
  }).eq("id", submission.id);

  const assessed = await runProvisionalAssessment(submission);
  const { data, error } = await client
    .from("commentator_submissions")
    .update({
      status: assessed.status,
      progress_pct: assessed.progress_pct,
      result_payload: assessed.result_payload,
      error_message: assessed.error_message || null,
      completed_at: new Date().toISOString(),
      provisional: true,
    })
    .eq("id", submission.id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

module.exports = {
  adminClient,
  clientIp,
  hashIp,
  normalizeSlug,
  withinMemoryLimit,
  validateSubmitInput,
  findExistingCommentator,
  countRecentByIp,
  findRecentSubmission,
  processSubmission,
  ANON_LIMIT,
  USER_LIMIT,
};
