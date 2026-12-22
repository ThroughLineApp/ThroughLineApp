// Guardrails for the commentator directory copy and helpers.
"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/media/seed.json"), "utf8"));
const banned = /\b(progressive|conservative|liberal|democrat|republican|left-leaning|right-leaning|centrist|corrupt|grifter)\b/i;

assert.strictEqual(seed.people.length, 142);
assert.strictEqual(seed.people.filter((row) => row.assessment_status === "assessed").length, 18);
assert.ok(seed.shows.some((row) => row.id === "show-the-five"));
assert.ok(seed.memberships.filter((row) => row.show_id === "show-the-five").length === 6);

const pool = seed.assessments.find((row) => row.subject_id === "tim-pool");
assert.strictEqual(pool.transparency_label, "Undisclosed Funding");
assert.strictEqual(pool.influence_label, "Documented Conflict");
assert.ok(seed.receipts.some((row) => row.subject_id === "tim-pool" && /justice\.gov/.test(row.url)));

const unassessed = seed.people.find((row) => row.id === "anderson-cooper");
assert.strictEqual(unassessed.assessment_status, "unassessed");
assert.ok(!seed.assessments.some((row) => row.subject_id === "anderson-cooper"));

function walk(value) {
  if (typeof value === "string") {
    assert.ok(!banned.test(value), `Banned public term in seed: ${value}`);
  } else if (Array.isArray(value)) value.forEach(walk);
  else if (value && typeof value === "object") Object.values(value).forEach(walk);
}
walk(seed.people.map((row) => row.bio));
walk(seed.assessments.map((row) => row.transparency_label));
walk(seed.assessments.map((row) => row.influence_label));

const files = [
  "pages/explore.jsx",
  "components/media/MediaExplore.jsx",
  "components/media/ProfileShell.jsx",
  "pages/commentators/submit.jsx",
  "pages/commentators/submissions/[id].jsx",
];
for (const file of files) {
  const text = fs.readFileSync(path.join(__dirname, "..", file), "utf8");
  assert.ok(!banned.test(text), `Banned public term in ${file}`);
  assert.ok(!/>\s*(Red|Yellow|Green)\s*</.test(text), `Color badge label in ${file}`);
}

console.log("media directory checks passed");
