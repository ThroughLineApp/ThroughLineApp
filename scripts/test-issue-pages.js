const assert = require("assert");
const fs = require("fs");
const path = require("path");

const page = fs.readFileSync(path.join(__dirname, "..", "pages/issue/[slug].jsx"), "utf8");
const index = fs.readFileSync(path.join(__dirname, "..", "pages/issues.jsx"), "utf8");
assert.ok(page.includes("Follow this issue"));
assert.ok(page.includes("Get alerts"));
assert.ok(page.includes("followIssue"));
assert.ok(index.includes("/issue/"));
assert.ok(!/democrat|republican|corrupt|grifter|\bred\b|\byellow\b|\bgreen\b/i.test(page + index));
console.log("issue page checks passed");
