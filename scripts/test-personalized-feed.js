"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

async function main() {
  const { groupThroughlineStories, rankThroughlineStories, followMatchCount, hasAnyFollows } = await import("../lib/throughlineStories.js");
  const { landingThroughlines } = require("../data/landingThroughlines");
  const { repsFromLookup, normalizeZip } = await import("../lib/savedZip.js");

  const stories = groupThroughlineStories([
    {
      id: "1",
      politician_id: "p1",
      politicians: { id: "p1", name: "Member A", slug: "member-a" },
      donor_name: "C00000001",
      donor_pac_name: "EXAMPLE PAC",
      donation_amount: 5000,
      donation_date: "2024-01-01",
      bill_name: "H.R. 1",
      vote_date: "2026-01-02",
      how_voted: "Yea",
      issue_tags: ["healthcare"],
      source_url: "https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00001.xml",
      bill_link: "https://www.congress.gov/bill/119th-congress/house-bill/1",
    },
    {
      id: "2",
      politician_id: "p1",
      politicians: { id: "p1", name: "Member A", slug: "member-a" },
      donor_name: "C00000002",
      donor_pac_name: "SECOND PAC",
      donation_amount: 2000,
      donation_date: "2024-02-01",
      bill_name: "H.R. 1",
      vote_date: "2026-01-02",
      how_voted: "Yea",
      issue_tags: ["healthcare"],
      source_url: "https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00001.xml",
      bill_link: "https://www.congress.gov/bill/119th-congress/house-bill/1",
    },
  ]);

  assert.strictEqual(stories.length, 1);
  assert.strictEqual(stories[0].donors.length, 2);
  assert.strictEqual(followMatchCount(stories[0], { politicians: ["p1"], topics: ["healthcare"] }), 2);

  const ranked = rankThroughlineStories([
    { ...stories[0], kind: "receipt", voteDate: "2026-02-01", politicianId: "p2", issues: ["economic"], donors: [] },
    stories[0],
  ], { politicians: ["p1"], topics: ["healthcare"] });
  assert.strictEqual(ranked[0].kind, "throughline");
  assert.strictEqual(hasAnyFollows({}), false);
  assert.strictEqual(normalizeZip("40202"), "40202");
  assert.deepStrictEqual(repsFromLookup({ senators: [{ name: "A" }], rep: { name: "B" } }).map((r) => r.name), ["A", "B"]);

  assert.ok(landingThroughlines.length >= 4);
  assert.ok(landingThroughlines.some((story) => story.kind === "contrast"));
  const ids = landingThroughlines.map((story) => story.id);
  for (const dropped of ["hawley-insider-trading", "warren-cms-sjres-197", "fetterman-farm-bill", "cruz-iran-sjres-185"]) {
    assert.ok(!ids.includes(dropped), `${dropped} should not be a landing example`);
  }
  assert.ok(landingThroughlines.some((story) => story.party === "D" && story.kind === "throughline"));
  assert.ok(landingThroughlines.some((story) => story.party === "R" && story.kind === "throughline"));
  const contrast = landingThroughlines.find((story) => story.kind === "contrast");
  assert.ok(contrast.contrastText.includes("$117,612"));
  assert.ok(contrast.contrastText.includes("labor unions"));
  assert.ok(contrast.contrastText.includes("Courage to Change"));
  assert.ok(contrast.contrastText.includes("AKSM Urology PAC"));
  assert.ok(contrast.contrastText.includes("End Citizens United"));
  assert.ok(!contrast.contrastText.toLowerCase().includes("largest non-union"));
  assert.ok(!contrast.contrastText.toLowerCase().includes("far smaller"));
  assert.ok(landingThroughlines.some((story) => story.id === "gallego-sjres-3"));
  assert.ok(!landingThroughlines.some((story) => story.id === "wicker-ndaa-2027"));
  for (const story of landingThroughlines) {
    assert.ok(story.voteUrl);
    assert.ok(story.donors.every((donor) => donor.fecUrl && donor.name && donor.amount != null));
    const narrative = [story.billName, story.contrastText || "", story.statement?.quote || "", story.kind].join(" ").toLowerCase();
    for (const banned of ["corrupt", "grifter", "progressive", "liberal", "democrat", "republican", "paid by israel"]) {
      assert.ok(!narrative.includes(banned), `${story.id} contains ${banned}`);
    }
  }

  const index = read("pages/index.jsx");
  assert.ok(index.includes("Example throughlines"));
  assert.ok(index.includes("Follow a few people"));
  assert.ok(index.includes("user && savedZip"));
  const call = read("pages/call.jsx");
  assert.ok(call.includes("resolveSavedZip"));
  assert.ok(call.includes("repsFromLookup"));

  console.log("personalized feed checks passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
