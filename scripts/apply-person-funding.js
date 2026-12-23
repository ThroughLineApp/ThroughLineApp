// Merge sourced person funding assessments into data/media/seed.json.
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const seedPath = path.join(ROOT, "data/media/seed.json");
const sourcePath = path.join(ROOT, "data/media/person-funding-assessments.json");

const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));

const existingAssessed = new Set(
  seed.assessments.filter((row) => row.subject_type === "person").map((row) => row.subject_id)
);

for (const show of seed.shows) {
  if (typeof show.bio === "string") {
    show.bio = show.bio.replace(" is a independent program ", " is an independent program ");
  }
}

for (const receipt of seed.receipts) {
  if (receipt.subject_id === "tim-pool" && typeof receipt.subject_response === "string") {
    receipt.subject_response = receipt.subject_response.replace(/\)+\.?$/, ".");
  }
}

const peopleById = new Map(seed.people.map((row) => [row.id, row]));

for (const item of source.assessments) {
  if (existingAssessed.has(item.id)) {
    continue;
  }
  const person = peopleById.get(item.id);
  if (!person) throw new Error(`Unknown person ${item.id}`);
  if (person.assessment_status === "assessed") {
    throw new Error(`Person already assessed: ${item.id}`);
  }
  person.assessment_status = "assessed";
  if (item.parent_or_model) person.parent_or_funding_model = item.parent_or_model;

  seed.assessments.push({
    subject_type: "person",
    subject_id: item.id,
    transparency_level: item.transparency_level,
    transparency_label: item.transparency_label,
    influence_level: item.influence_level,
    influence_label: item.influence_label,
    parent_or_model: item.parent_or_model,
    funding_summary: item.funding_summary,
    assessed: true,
  });

  item.receipts.forEach((receipt, index) => {
    seed.receipts.push({
      subject_type: "person",
      subject_id: item.id,
      kind: "funding",
      pillar: null,
      flag: "funding",
      label: receipt.label,
      detail: receipt.detail,
      url: receipt.url,
      outlet: receipt.outlet,
      source_date: receipt.source_date || null,
      subject_response: receipt.subject_response || null,
      subject_response_url: receipt.subject_response_url || null,
      sort_order: index,
    });
  });
}

seed.counts.assessments = seed.assessments.length;
seed.counts.fundingReceipts = seed.receipts.filter((row) => row.kind === "funding").length;
seed.counts.assessedPeople = seed.people.filter((row) => row.assessment_status === "assessed").length;
seed.generatedAt = new Date().toISOString();

fs.writeFileSync(seedPath, `${JSON.stringify(seed, null, 2)}\n`);
console.log(`assessed people: ${seed.counts.assessedPeople}`);
console.log(`assessments: ${seed.counts.assessments}`);
console.log(`funding receipts: ${seed.counts.fundingReceipts}`);
