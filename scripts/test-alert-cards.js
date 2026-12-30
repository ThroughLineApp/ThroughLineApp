const assert = require("assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "pages/alerts.jsx"), "utf8");
assert.ok(src.includes("ThroughlineStoryCard"));
assert.ok(fs.readFileSync(path.join(__dirname, "..", "components/ThroughlineStoryCard.jsx"), "utf8").includes("Donor interest unclear"));
assert.ok(fs.readFileSync(path.join(__dirname, "..", "components/Nav.jsx"), "utf8").includes("padding-bottom: calc(56px"));
assert.ok(src.includes("alertStory"));
assert.ok(!src.includes("<AlertCard"));
assert.ok(!/corrupt|grifter|\bYES\b|\bNO\b/.test(src));
console.log("alert card checks passed");
