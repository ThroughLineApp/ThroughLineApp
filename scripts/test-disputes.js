// node scripts/test-disputes.js
// Dispute validation, grouping, grounded fallback copy, and neutrality checks.

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const disputes = require("../lib/disputes");
const adminAuth = require("../lib/adminAuth");

const root = path.join(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

const FILES = [
  "lib/disputes.js",
  "lib/adminAuth.js",
  "lib/disputeStore.js",
  "pages/api/disputes.js",
  "pages/api/admin/disputes.js",
  "pages/api/admin/disputes/[id].js",
  "pages/admin/disputes.jsx",
  "components/DisputeThis.jsx",
  "components/DualTracePanel.jsx",
  "supabase/migrations/20261221180000_data_disputes.sql",
];

const FORBIDDEN = [
  /\bprogressives?\b/i,
  /\bconservatives?\b/i,
  /\bliberals?\b/i,
  /\bdemocrats?\b/i,
  /\brepublicans?\b/i,
  /\bleft-wing\b/i,
  /\bright-wing\b/i,
  /\bcorrupt\b/i,
];

function neutralityChecks() {
  for (const file of FILES) {
    const text = read(file);
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(text, pattern, `${file} contains forbidden copy ${pattern}`);
    }
  }
}

function validationChecks() {
  const bad = disputes.validateDisputeInput({});
  assert.ok(bad.error);

  const good = disputes.validateDisputeInput({
    politicianId: "bee54db9-19de-4fe3-b7de-e4aa980a583c",
    politicianSlug: "alexandria-ocasio-cortez",
    targetType: "gap",
    targetPillar: "healthcare",
    targetLabel: "Alexandria Ocasio-Cortez · Healthcare · Limited record",
    userNote: "A floor vote on this issue looks missing.",
    suggestedSourceUrl: "https://www.congress.gov/",
    contactEmail: "editor@example.com",
  });
  assert.ok(good.value);
  assert.strictEqual(good.value.targetType, "gap");

  const patch = disputes.validateAdminPatch({
    status: "resolved",
    resolutionOutcome: "verified_no_vote",
    adminResolutionNote: "No floor vote occurred on this bill.",
    adminSourceUrls: "https://www.congress.gov/\nhttps://clerk.house.gov/",
    publishPublicNote: true,
  });
  assert.strictEqual(patch.value.status, "resolved");
  assert.strictEqual(patch.value.admin_source_urls.length, 2);
}

function groupingChecks() {
  const rows = [
    {
      id: "1",
      politician_id: "p1",
      target_type: "gap",
      target_pillar: "healthcare",
      target_label: "Healthcare · Limited record",
      user_note: "First note",
      status: "submitted",
      created_at: "2026-12-20T00:00:00Z",
    },
    {
      id: "2",
      politician_id: "p1",
      target_type: "gap",
      target_pillar: "healthcare",
      target_label: "Healthcare · Limited record",
      user_note: "Second note",
      status: "under_review",
      created_at: "2026-12-21T00:00:00Z",
    },
    {
      id: "3",
      politician_id: "p2",
      target_type: "radar",
      target_pillar: null,
      target_label: "Radar",
      user_note: "Radar note",
      status: "resolved",
      created_at: "2026-12-19T00:00:00Z",
    },
  ];
  const groups = disputes.groupDisputes(rows, {
    p1: { name: "Member One", slug: "member-one" },
    p2: { name: "Member Two", slug: "member-two" },
  });
  assert.strictEqual(groups[0].politicianName, "Member One");
  assert.strictEqual(groups[0].totalDisputes, 2);
  assert.strictEqual(groups[0].openDisputes, 2);
  assert.strictEqual(groups[0].status, "under_review");
  assert.strictEqual(groups[0].latestUserNote, "Second note");
}

function fallbackChecks() {
  const snapshot = disputes.buildGroundingSnapshot({
    politician: { name: "Member One", slug: "member-one" },
    targetType: "gap",
    targetPillar: "healthcare",
    targetRefId: null,
    pillarRows: [{ pillar: "healthcare", rhetoric_score: 92, rhetoric_count: 1, vote_score: null, vote_count: 0, gap_score: null }],
    statements: [{ id: "s1", pillar: "healthcare", quote: "Healthcare should be a human right.", source_url: "https://example.com" }],
    explanations: [],
    events: [],
  });
  const text = disputes.buildFallbackResponse(snapshot, "Member One · Healthcare · Limited record");
  assert.match(text, /Throughline Current Record/);
  assert.match(text, /queued for admin review/);
  assert.match(text, /vote record is limited/);
  assert.match(text, /Public statements on file: 1/);
  assert.doesNotMatch(text, disputes.FORBIDDEN_COPY);

  const prompt = disputes.buildGroundingPrompt(snapshot, {
    targetLabel: "Member One · Healthcare · Limited record",
    userNote: "A vote looks missing.",
    suggestedSourceUrl: null,
  });
  assert.match(prompt, /Use ONLY the JSON records/);
  assert.doesNotMatch(prompt, disputes.FORBIDDEN_COPY);

  const sanitized = disputes.sanitizeModelText("The record is thin.", text);
  assert.match(sanitized, /queued for admin review/);
}

function schemaChecks() {
  const sql = read("supabase/migrations/20261221180000_data_disputes.sql");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public.data_disputes/);
  assert.match(sql, /dispute_counts_by_item/);
  assert.match(sql, /public_verified_notes/);
  assert.match(sql, /publish_public_note = true/);
  assert.match(sql, /contact_email/);
  assert.doesNotMatch(sql, /GRANT SELECT ON TABLE public.data_disputes TO anon/);
}

function uiChecks() {
  const panel = read("components/DualTracePanel.jsx");
  assert.match(panel, /Dispute this|DisputeThisButton/);
  assert.match(panel, /VerifiedNote/);
  const page = read("pages/politician/[slug].jsx");
  assert.match(page, /verifiedNotes/);
  const modal = read("components/DisputeThis.jsx");
  assert.match(modal, /THROUGHLINE CURRENT RECORD/);
  assert.match(modal, /queued for admin review/);
}

function adminGateChecks() {
  const denied = adminAuth.isAdminRequest({ headers: {}, query: {} });
  assert.strictEqual(denied.ok, false);
}

function main() {
  neutralityChecks();
  validationChecks();
  groupingChecks();
  fallbackChecks();
  schemaChecks();
  uiChecks();
  adminGateChecks();
  console.log("test-disputes: ok");
}

main();
