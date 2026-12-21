// Server-side dispute persistence. Uses the service role when configured.
// Local preview can fall back to a file store so layout screenshots still work
// when the service role is not present on this machine.

"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

const LOCAL_PATH = path.join(process.cwd(), ".data", "disputes-local.json");

function hasServiceRole() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function adminClient() {
  if (!hasServiceRole()) return null;
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

function publicClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
}

function localAllowed() {
  return process.env.NODE_ENV !== "production" || process.env.ADMIN_PREVIEW === "1";
}

function readLocal() {
  try {
    const raw = fs.readFileSync(LOCAL_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.rows) ? parsed.rows : [];
  } catch {
    return [];
  }
}

function writeLocal(rows) {
  fs.mkdirSync(path.dirname(LOCAL_PATH), { recursive: true });
  fs.writeFileSync(LOCAL_PATH, JSON.stringify({ rows }, null, 2));
}

async function loadPolitician(id, slug) {
  const client = adminClient() || publicClient();
  if (!client) return null;
  let query = client.from("politicians").select("id, name, slug, state, chamber");
  if (id) query = query.eq("id", id);
  else if (slug) query = query.eq("slug", slug);
  else return null;
  const { data, error } = await query.maybeSingle();
  if (error || !data) return null;
  return data;
}

async function loadGroundingRows(politicianId, pillar) {
  const client = adminClient() || publicClient();
  if (!client || !politicianId) {
    return { pillarRows: [], statements: [], explanations: [], events: [] };
  }

  const pillarQuery = client
    .from("politician_pillar_scores")
    .select("politician_id, pillar, rhetoric_score, rhetoric_count, vote_score, vote_count, gap_score")
    .eq("politician_id", politicianId);
  const statementQuery = client
    .from("politician_statements")
    .select("id, politician_id, pillar, quote, source_url, published_at")
    .eq("politician_id", politicianId)
    .order("published_at", { ascending: false });
  const explanationQuery = client
    .from("vote_explanations")
    .select("id, politician_id, bill_vote_id, bill_title, vote_cast, vote_date, pillar, stated_reason_summary, reason_category, source_url")
    .eq("politician_id", politicianId)
    .order("vote_date", { ascending: false });
  const eventQuery = client
    .from("throughline_events")
    .select("id, bill_name, bill_id, vote_date, how_voted, dimension, issue_tags")
    .eq("politician_id", politicianId)
    .order("vote_date", { ascending: false })
    .limit(80);

  const [scores, statements, explanations, events] = await Promise.all([
    pillar ? pillarQuery.eq("pillar", pillar) : pillarQuery,
    pillar ? statementQuery.eq("pillar", pillar) : statementQuery,
    pillar ? explanationQuery.eq("pillar", pillar) : explanationQuery,
    eventQuery,
  ]);

  const eventRows = events.error ? [] : (events.data || []);
  const filteredEvents = pillar
    ? eventRows.filter((row) => row.dimension === pillar || (Array.isArray(row.issue_tags) && row.issue_tags.includes(pillar)))
    : eventRows;

  return {
    pillarRows: scores.error ? [] : (scores.data || []),
    statements: statements.error ? [] : (statements.data || []),
    explanations: explanations.error ? [] : (explanations.data || []),
    events: filteredEvents,
  };
}

async function insertDispute(row) {
  const client = adminClient();
  if (client) {
    const { data, error } = await client.from("data_disputes").insert(row).select("id, status, ai_initial_response").single();
    if (error) throw new Error(error.message);
    return data;
  }
  if (!localAllowed()) throw new Error("Dispute storage is not configured.");
  const stored = {
    ...row,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
    admin_source_urls: row.admin_source_urls || [],
    publish_public_note: false,
    status: "submitted",
  };
  const rows = readLocal();
  rows.push(stored);
  writeLocal(rows);
  return stored;
}

async function countDisputesForItem({ politicianId, targetType, targetPillar }) {
  const client = adminClient();
  if (client) {
    let query = client
      .from("data_disputes")
      .select("id", { count: "exact", head: true })
      .eq("politician_id", politicianId)
      .eq("target_type", targetType);
    query = targetPillar ? query.eq("target_pillar", targetPillar) : query.is("target_pillar", null);
    const { count, error } = await query;
    if (error) return 0;
    return count || 0;
  }
  return readLocal().filter((row) => (
    row.politician_id === politicianId
    && row.target_type === targetType
    && (row.target_pillar || null) === (targetPillar || null)
  )).length;
}

async function listDisputes() {
  const client = adminClient();
  if (client) {
    const { data, error } = await client
      .from("data_disputes")
      .select("id, politician_id, target_type, target_pillar, target_ref_id, target_label, user_id, contact_email, user_note, suggested_source_url, ai_initial_response, status, admin_resolution_note, admin_source_urls, resolution_outcome, publish_public_note, created_at, resolved_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error(error.message);
    return data || [];
  }
  if (!localAllowed()) throw new Error("Dispute storage is not configured.");
  return readLocal().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

async function loadPoliticiansById(ids) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  if (!unique.length) return {};
  const client = adminClient() || publicClient();
  if (!client) return {};
  const { data, error } = await client.from("politicians").select("id, name, slug").in("id", unique);
  if (error) return {};
  return Object.fromEntries((data || []).map((row) => [row.id, row]));
}

async function updateDispute(id, patch) {
  const client = adminClient();
  if (client) {
    const { data, error } = await client
      .from("data_disputes")
      .update(patch)
      .eq("id", id)
      .select("id, politician_id, target_type, target_pillar, target_ref_id, target_label, user_id, contact_email, user_note, suggested_source_url, ai_initial_response, status, admin_resolution_note, admin_source_urls, resolution_outcome, publish_public_note, created_at, resolved_at")
      .single();
    if (error) throw new Error(error.message);
    return data;
  }
  if (!localAllowed()) throw new Error("Dispute storage is not configured.");
  const rows = readLocal();
  const index = rows.findIndex((row) => row.id === id);
  if (index < 0) throw new Error("Dispute not found.");
  rows[index] = { ...rows[index], ...patch };
  writeLocal(rows);
  return rows[index];
}

async function loadPublicVerifiedNotes(politicianId) {
  const client = publicClient() || adminClient();
  if (client && politicianId) {
    const { data, error } = await client
      .from("public_verified_notes")
      .select("id, politician_id, target_type, target_pillar, target_ref_id, admin_resolution_note, admin_source_urls, resolution_outcome, resolved_at")
      .eq("politician_id", politicianId)
      .order("resolved_at", { ascending: false });
    if (!error) return data || [];
  }
  if (!localAllowed()) return [];
  return readLocal()
    .filter((row) => (
      row.politician_id === politicianId
      && row.status === "resolved"
      && row.publish_public_note
      && row.admin_resolution_note
    ))
    .map((row) => ({
      id: row.id,
      politician_id: row.politician_id,
      target_type: row.target_type,
      target_pillar: row.target_pillar,
      target_ref_id: row.target_ref_id,
      admin_resolution_note: row.admin_resolution_note,
      admin_source_urls: row.admin_source_urls || [],
      resolution_outcome: row.resolution_outcome,
      resolved_at: row.resolved_at,
    }));
}

module.exports = {
  hasServiceRole,
  loadPolitician,
  loadGroundingRows,
  insertDispute,
  countDisputesForItem,
  listDisputes,
  loadPoliticiansById,
  updateDispute,
  loadPublicVerifiedNotes,
};
