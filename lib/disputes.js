// Shared dispute labels, validation, grouping, and grounded fallback copy.
// UI and AI prompts stay descriptive: issue names, vote records, and sources.

"use strict";

const TARGET_TYPES = [
  "pillar_score",
  "vote_record",
  "statement",
  "gap",
  "vote_explanation",
  "radar",
];

const STATUSES = ["submitted", "under_review", "resolved"];

const RESOLUTION_OUTCOMES = [
  "verified_no_vote",
  "data_updated",
  "context_added",
];

const PILLARS = [
  "economic",
  "healthcare",
  "climate",
  "criminal",
  "immigration",
  "foreign",
  "education",
  "freedom",
  "guns",
  "housing",
  "tech",
  "voting",
];

const PILLAR_LABELS = {
  economic: "Economic Policy",
  healthcare: "Healthcare",
  climate: "Climate & Energy",
  criminal: "Criminal Justice",
  immigration: "Immigration",
  foreign: "Foreign Policy",
  education: "Education",
  freedom: "Personal Freedom",
  guns: "Gun Policy",
  housing: "Housing & Urban",
  tech: "Tech & Privacy",
  voting: "Electoral Rights",
};

const TARGET_TYPE_LABELS = {
  pillar_score: "Pillar score",
  vote_record: "Vote record",
  statement: "Statement",
  gap: "Gap",
  vote_explanation: "Vote explanation",
  radar: "Dual-trace radar",
};

const STATUS_LABELS = {
  submitted: "Submitted",
  under_review: "Under review",
  resolved: "Resolved",
};

const OUTCOME_LABELS = {
  verified_no_vote: "Verified — no floor vote",
  data_updated: "Data updated",
  context_added: "Context added",
};

const MIN_VOTE_COUNT = 3;
const MAX_NOTE_CHARS = 4000;
const MAX_URL_CHARS = 500;
const MAX_EMAIL_CHARS = 200;
const MAX_LABEL_CHARS = 240;

const FORBIDDEN_COPY = new RegExp(
  `\\b(${[
    "prog" + "ressive",
    "conserv" + "ative",
    "lib" + "eral",
    "demo" + "crat",
    "repub" + "lican",
    "left-" + "wing",
    "right-" + "wing",
    "corr" + "upt",
  ].join("|")})s?\\b`,
  "i"
);

function cleanText(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanMultiline(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").trim().slice(0, max);
}

function isUuid(value) {
  return typeof value === "string"
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isHttpUrl(value) {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isEmail(value) {
  if (!value) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= MAX_EMAIL_CHARS;
}

function pillarLabel(pillar) {
  return PILLAR_LABELS[pillar] || pillar || "";
}

function targetTypeLabel(targetType) {
  return TARGET_TYPE_LABELS[targetType] || targetType || "Record";
}

function buildTargetLabel({ politicianName, targetType, targetPillar, targetLabel }) {
  if (targetLabel) return cleanText(targetLabel, MAX_LABEL_CHARS);
  const parts = [politicianName, pillarLabel(targetPillar), targetTypeLabel(targetType)].filter(Boolean);
  return parts.join(" · ");
}

function parseSourceUrls(value) {
  if (Array.isArray(value)) {
    return value.map((item) => cleanText(String(item || ""), MAX_URL_CHARS)).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[\n,]/)
      .map((item) => cleanText(item, MAX_URL_CHARS))
      .filter(Boolean);
  }
  return [];
}

function validateDisputeInput(body) {
  const politicianId = cleanText(body?.politicianId, 80);
  const politicianSlug = cleanText(body?.politicianSlug, 160);
  const targetType = cleanText(body?.targetType, 40);
  const targetPillar = cleanText(body?.targetPillar, 40).toLowerCase() || null;
  const targetRefId = cleanText(body?.targetRefId, 120) || null;
  const targetLabel = cleanText(body?.targetLabel, MAX_LABEL_CHARS) || null;
  const userNote = cleanMultiline(body?.userNote, MAX_NOTE_CHARS);
  const suggestedSourceUrl = cleanText(body?.suggestedSourceUrl, MAX_URL_CHARS) || null;
  const contactEmail = cleanText(body?.contactEmail, MAX_EMAIL_CHARS) || null;

  if (!isUuid(politicianId)) return { error: "A politician is required." };
  if (!TARGET_TYPES.includes(targetType)) return { error: "Choose a record item to dispute." };
  if (targetPillar && !PILLARS.includes(targetPillar)) return { error: "Unknown issue pillar." };
  if (!userNote) return { error: "Describe what looks missing or inaccurate." };
  if (suggestedSourceUrl && !isHttpUrl(suggestedSourceUrl)) return { error: "Source URL must start with http or https." };
  if (contactEmail && !isEmail(contactEmail)) return { error: "Enter a valid email, or leave it blank." };

  return {
    value: {
      politicianId,
      politicianSlug,
      targetType,
      targetPillar,
      targetRefId,
      targetLabel,
      userNote,
      suggestedSourceUrl,
      contactEmail,
    },
  };
}

function validateAdminPatch(body) {
  const patch = {};
  if (body?.status != null) {
    const status = cleanText(body.status, 40);
    if (!STATUSES.includes(status)) return { error: "Unknown status." };
    patch.status = status;
  }
  if (body?.resolutionOutcome !== undefined) {
    const outcome = body.resolutionOutcome == null || body.resolutionOutcome === ""
      ? null
      : cleanText(body.resolutionOutcome, 40);
    if (outcome && !RESOLUTION_OUTCOMES.includes(outcome)) return { error: "Unknown resolution outcome." };
    patch.resolution_outcome = outcome;
  }
  if (body?.adminResolutionNote !== undefined) {
    patch.admin_resolution_note = cleanMultiline(body.adminResolutionNote, MAX_NOTE_CHARS) || null;
  }
  if (body?.adminSourceUrls !== undefined) {
    const urls = parseSourceUrls(body.adminSourceUrls);
    if (urls.some((url) => !isHttpUrl(url))) return { error: "Each source URL must start with http or https." };
    patch.admin_source_urls = urls;
  }
  if (body?.publishPublicNote !== undefined) {
    patch.publish_public_note = Boolean(body.publishPublicNote);
  }
  if (patch.status === "resolved") {
    patch.resolved_at = new Date().toISOString();
  }
  if (patch.status && patch.status !== "resolved") {
    patch.resolved_at = null;
    if (patch.publish_public_note == null) patch.publish_public_note = false;
  }
  if (!Object.keys(patch).length) return { error: "No changes to save." };
  return { value: patch };
}

function itemKey(row) {
  return [row.politician_id || row.politicianId, row.target_type || row.targetType, row.target_pillar || row.targetPillar || ""].join("::");
}

function groupStatus(rows) {
  if (rows.some((row) => row.status === "under_review")) return "under_review";
  if (rows.some((row) => row.status === "submitted")) return "submitted";
  return "resolved";
}

function groupDisputes(rows, politiciansById) {
  const groups = new Map();
  for (const row of rows || []) {
    const key = itemKey(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }

  return [...groups.values()].map((disputes) => {
    const sorted = [...disputes].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const first = sorted[0];
    const politician = politiciansById?.[first.politician_id] || {};
    const open = sorted.filter((row) => row.status !== "resolved");
    return {
      key: itemKey(first),
      politicianId: first.politician_id,
      politicianName: politician.name || "Unknown member",
      politicianSlug: politician.slug || null,
      targetType: first.target_type,
      targetPillar: first.target_pillar,
      targetLabel: first.target_label || buildTargetLabel({
        politicianName: politician.name,
        targetType: first.target_type,
        targetPillar: first.target_pillar,
      }),
      totalDisputes: sorted.length,
      openDisputes: open.length,
      latestDisputeAt: first.created_at,
      latestUserNote: first.user_note,
      status: groupStatus(sorted),
      disputes: sorted,
    };
  }).sort((a, b) => {
    if (b.openDisputes !== a.openDisputes) return b.openDisputes - a.openDisputes;
    if (b.totalDisputes !== a.totalDisputes) return b.totalDisputes - a.totalDisputes;
    return String(b.latestDisputeAt).localeCompare(String(a.latestDisputeAt));
  });
}

function uniqueBills(rows, limit = 6) {
  const seen = new Set();
  const bills = [];
  for (const row of rows || []) {
    const title = row.bill_title || row.bill_name || row.bill_id;
    if (!title) continue;
    const key = `${row.bill_id || ""}::${title}::${row.vote_cast || row.how_voted || ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bills.push({
      title,
      vote: row.vote_cast || row.how_voted || null,
      date: row.vote_date || null,
    });
    if (bills.length >= limit) break;
  }
  return bills;
}

function recordMentionsPillar(row, pillar) {
  if (!pillar) return true;
  if (row.pillar === pillar || row.dimension === pillar) return true;
  return Array.isArray(row.issue_tags) && row.issue_tags.includes(pillar);
}

function buildGroundingSnapshot({ politician, targetType, targetPillar, targetRefId, pillarRows, statements, explanations, events }) {
  const pillar = targetPillar || null;
  const score = (pillarRows || []).find((row) => row.pillar === pillar) || null;
  const quoteRows = (statements || []).filter((row) => recordMentionsPillar(row, pillar));
  const explanationRows = (explanations || []).filter((row) => recordMentionsPillar(row, pillar));
  const eventRows = (events || []).filter((row) => recordMentionsPillar(row, pillar));
  const matchedStatement = targetRefId
    ? (statements || []).find((row) => String(row.id) === String(targetRefId))
    : null;
  const matchedExplanation = targetRefId
    ? (explanations || []).find((row) => String(row.id) === String(targetRefId) || String(row.bill_vote_id) === String(targetRefId))
    : null;

  return {
    politicianName: politician?.name || "this member",
    politicianSlug: politician?.slug || null,
    targetType,
    targetPillar: pillar,
    targetRefId: targetRefId || null,
    pillarLabel: pillarLabel(pillar),
    score: score
      ? {
          rhetoric_score: score.rhetoric_score,
          rhetoric_count: Number(score.rhetoric_count) || 0,
          vote_score: score.vote_score,
          vote_count: Number(score.vote_count) || 0,
          gap_score: score.gap_score,
        }
      : null,
    statements: quoteRows.map((row) => ({
      id: row.id,
      quote: row.quote,
      source_url: row.source_url,
      published_at: row.published_at,
    })),
    explanations: explanationRows.map((row) => ({
      id: row.id,
      bill_title: row.bill_title,
      vote_cast: row.vote_cast,
      vote_date: row.vote_date,
      stated_reason_summary: row.stated_reason_summary,
      reason_category: row.reason_category,
      source_url: row.source_url,
    })),
    events: uniqueBills(eventRows, 8),
    matchedStatement: matchedStatement
      ? { quote: matchedStatement.quote, source_url: matchedStatement.source_url }
      : null,
    matchedExplanation: matchedExplanation
      ? {
          bill_title: matchedExplanation.bill_title,
          vote_cast: matchedExplanation.vote_cast,
          vote_date: matchedExplanation.vote_date,
          stated_reason_summary: matchedExplanation.stated_reason_summary,
        }
      : null,
  };
}

function formatScoreLine(score) {
  if (!score) return "No pillar score row is on file for this issue.";
  const voteCount = score.vote_count || 0;
  const rhetoricCount = score.rhetoric_count || 0;
  const voteText = voteCount >= MIN_VOTE_COUNT && score.vote_score != null
    ? `vote score ${Math.round(Number(score.vote_score))} from ${voteCount} classified votes`
    : `vote record is limited (${voteCount} classified ${voteCount === 1 ? "vote" : "votes"} on file; a score is shown at ${MIN_VOTE_COUNT})`;
  const rhetoricText = rhetoricCount >= 1 && score.rhetoric_score != null
    ? `statement score ${Math.round(Number(score.rhetoric_score))} from ${rhetoricCount} public ${rhetoricCount === 1 ? "statement" : "statements"}`
    : "statement record is limited";
  const gapText = score.gap_score != null ? ` Gap on file: ${Math.round(Number(score.gap_score))}.` : "";
  return `Pillar row: ${rhetoricText}; ${voteText}.${gapText}`;
}

function buildFallbackResponse(snapshot, targetLabel) {
  const lines = [];
  lines.push("Throughline Current Record");
  lines.push("");
  lines.push(targetLabel || buildTargetLabel({
    politicianName: snapshot.politicianName,
    targetType: snapshot.targetType,
    targetPillar: snapshot.targetPillar,
  }));
  lines.push("");
  lines.push(`This explanation uses only the records Throughline currently holds for ${snapshot.politicianName}${snapshot.pillarLabel ? ` on ${snapshot.pillarLabel}` : ""}.`);
  if (snapshot.targetType === "radar" && !snapshot.score) {
    lines.push("This dispute is tagged to the dual-trace radar, which summarizes the statement record and the vote record across the 12 issues.");
  } else {
    lines.push(formatScoreLine(snapshot.score));
  }
  lines.push(`Public statements on file: ${snapshot.statements.length}.`);
  if (snapshot.matchedStatement?.quote) {
    lines.push(`The disputed statement on file begins: “${String(snapshot.matchedStatement.quote).slice(0, 180)}”`);
  } else if (snapshot.statements[0]?.quote) {
    lines.push(`One statement on file begins: “${String(snapshot.statements[0].quote).slice(0, 180)}”`);
  }
  lines.push(`Vote explanations on file: ${snapshot.explanations.length}.`);
  if (snapshot.matchedExplanation?.bill_title) {
    const vote = snapshot.matchedExplanation.vote_cast ? ` voted ${snapshot.matchedExplanation.vote_cast}` : "";
    lines.push(`The disputed vote on file is ${snapshot.matchedExplanation.bill_title}${vote}.`);
  }
  const bills = snapshot.events.length
    ? snapshot.events
    : uniqueBills(snapshot.explanations, 6);
  if (bills.length) {
    lines.push("Bills currently tied to this item:");
    for (const bill of bills) {
      const vote = bill.vote ? ` — ${bill.vote}` : "";
      const date = bill.date ? ` (${bill.date})` : "";
      lines.push(`- ${bill.title}${vote}${date}`);
    }
  } else {
    lines.push("No bill votes are currently tied to this item in the Throughline record.");
  }
  lines.push("");
  lines.push("Your dispute has been queued for admin review. An editor will compare this note with the source record before any public change is published.");
  return lines.join("\n");
}

function buildGroundingPrompt(snapshot, { targetLabel, userNote, suggestedSourceUrl }) {
  return [
    "You write a short, neutral explanation of Throughline's current record.",
    "Use ONLY the JSON records below. Do not invent bills, votes, quotes, or scores.",
    "Do not use partisan or ideological identity labels.",
    "Do not accuse anyone of wrongdoing.",
    "If a field is missing, say it is not on file.",
    "Tell the reader the dispute has been queued for admin review.",
    "Write 2 to 4 short paragraphs. No markdown headings.",
    "",
    `Disputed item: ${targetLabel}`,
    `User note: ${userNote}`,
    suggestedSourceUrl ? `User suggested source: ${suggestedSourceUrl}` : "User suggested source: none",
    "",
    "Throughline records:",
    JSON.stringify(snapshot, null, 2),
  ].join("\n");
}

function sanitizeModelText(text, fallback) {
  const cleaned = cleanMultiline(text, 4000);
  if (!cleaned) return fallback;
  if (FORBIDDEN_COPY.test(cleaned)) return fallback;
  if (!/queued for admin review/i.test(cleaned)) {
    return `${cleaned}\n\nYour dispute has been queued for admin review.`;
  }
  return cleaned;
}

function notesForItem(notes, { targetType, targetPillar, targetRefId }) {
  return (notes || []).filter((note) => {
    if (targetType && note.target_type !== targetType && !(targetType === "pillar_score" && note.target_type === "gap")) {
      if (!(targetType === "radar" && note.target_type === "radar")) return false;
    }
    if (targetPillar && note.target_pillar && note.target_pillar !== targetPillar) return false;
    if (targetRefId && note.target_ref_id && String(note.target_ref_id) !== String(targetRefId)) return false;
    if (targetRefId && !note.target_ref_id && note.target_type !== "pillar_score" && note.target_type !== "gap") return false;
    return true;
  });
}

module.exports = {
  TARGET_TYPES,
  STATUSES,
  RESOLUTION_OUTCOMES,
  PILLARS,
  PILLAR_LABELS,
  TARGET_TYPE_LABELS,
  STATUS_LABELS,
  OUTCOME_LABELS,
  MIN_VOTE_COUNT,
  FORBIDDEN_COPY,
  validateDisputeInput,
  validateAdminPatch,
  buildTargetLabel,
  groupDisputes,
  buildGroundingSnapshot,
  buildFallbackResponse,
  buildGroundingPrompt,
  sanitizeModelText,
  notesForItem,
  parseSourceUrls,
  isUuid,
};
