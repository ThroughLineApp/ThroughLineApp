// Emit batched INSERT SQL for data/media/seed.json.
"use strict";

const fs = require("fs");
const path = require("path");

const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/media/seed.json"), "utf8"));
const outDir = path.join(__dirname, "../data/media/sql");
fs.mkdirSync(outDir, { recursive: true });

function lit(value) {
  if (value == null) return "NULL";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL";
  if (typeof value === "object") return `'${JSON.stringify(value).replace(/'/g, "''")}'::jsonb`;
  return `'${String(value).replace(/'/g, "''")}'`;
}

function insert(table, rows, columns, conflict) {
  if (!rows.length) return "";
  const values = rows.map((row) => `(${columns.map((col) => lit(row[col])).join(", ")})`).join(",\n");
  return `INSERT INTO public.${table} (${columns.join(", ")})\nVALUES\n${values}\nON CONFLICT ${conflict} DO UPDATE SET\n${columns.filter((col) => !conflict.includes(col)).map((col) => `${col} = EXCLUDED.${col}`).join(",\n")};\n`;
}

const files = [];

function write(name, sql) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, sql);
  files.push({ name, bytes: Buffer.byteLength(sql) });
}

write("01_shows.sql", insert(
  "commentator_shows",
  seed.shows,
  ["id", "slug", "name", "media_category", "network_or_outlet", "parent_or_funding_model", "bio", "photo_url", "image_kind", "monogram", "links", "assessment_status", "thumbprint_note", "published", "editorial_status"],
  "(id)"
));

write("02_people.sql", insert(
  "commentators",
  seed.people,
  ["id", "slug", "name", "role", "media_category", "show_name", "network_or_outlet", "parent_or_funding_model", "verified_status_note", "bio", "photo_url", "initials", "links", "assessment_status", "published", "editorial_status"],
  "(id)"
));

write("03_memberships.sql", insert(
  "commentator_memberships",
  seed.memberships,
  ["show_id", "commentator_id", "role", "sort_order"],
  "(show_id, commentator_id)"
));

write("04_assessments.sql", insert(
  "commentator_funding_assessments",
  seed.assessments,
  ["subject_type", "subject_id", "transparency_level", "transparency_label", "influence_level", "influence_label", "parent_or_model", "funding_summary", "assessed"],
  "(subject_type, subject_id)"
));

write("05_pillars.sql", insert(
  "commentator_pillar_scores",
  seed.pillarScores,
  ["subject_type", "subject_id", "pillar", "score", "role_kind", "note", "caveat"],
  "(subject_type, subject_id, pillar)"
));

// Receipts use generated ids; replace the seeded set so re-runs stay idempotent.
const receiptDeletes = `DELETE FROM public.commentator_receipts WHERE subject_id IN (${[...new Set(seed.receipts.map((row) => row.subject_id))].map(lit).join(", ")});\n`;
const receiptInsert = seed.receipts.map((row) => (
  `INSERT INTO public.commentator_receipts (subject_type, subject_id, kind, pillar, flag, label, detail, url, outlet, source_date, subject_response, subject_response_url, sort_order) VALUES (${[
    row.subject_type, row.subject_id, row.kind, row.pillar, row.flag, row.label, row.detail, row.url, row.outlet, row.source_date, row.subject_response, row.subject_response_url, row.sort_order,
  ].map(lit).join(", ")});`
)).join("\n");
write("06_receipts.sql", receiptDeletes + receiptInsert + "\n");

console.log(files);
