const assert = require("assert");
const fs = require("fs");
const path = require("path");

const page = fs.readFileSync(path.join(__dirname, "..", "pages/issue/[slug].jsx"), "utf8");
const index = fs.readFileSync(path.join(__dirname, "..", "pages/issues.jsx"), "utf8");
const api = fs.readFileSync(path.join(__dirname, "..", "pages/api/issue/[slug].js"), "utf8");
const card = fs.readFileSync(path.join(__dirname, "..", "components/ThroughlineStoryCard.jsx"), "utf8");
assert.ok(page.includes("Follow this issue"));
assert.ok(page.includes("Get alerts"));
assert.ok(page.includes("followIssue"));
assert.ok(page.includes("ThroughlineStoryCard"));
assert.ok(api.includes("disambiguateShortTitles"));
assert.ok(card.includes("Donor interest unclear"));
assert.ok(!card.includes('donorVote.tone === "neutral" ? `Voted ${story.howVoted}`'));
assert.ok(index.includes("/issue/"));
assert.ok(!/democrat|republican|corrupt|grifter|\bred\b|\byellow\b|\bgreen\b/i.test(page + index + card));
console.log("issue page checks passed");
