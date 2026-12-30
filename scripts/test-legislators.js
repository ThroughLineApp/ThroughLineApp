// node scripts/test-legislators.js

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const rows = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "legislators-current.json"), "utf8"));
const { assertRoster } = require("../lib/legislatorRoster");
const { seatOf } = require("./refresh-legislators");
assertRoster(rows);

const byId = new Map(rows.map((row) => [row.id.bioguide, seatOf(row)]));
assert.strictEqual(byId.get("H001082").url, "https://www.hern.senate.gov");
assert.strictEqual(byId.get("T000493").district, 1);
assert.ok(!byId.has("A000383"), "Alan Armstrong should not be a current senator");
assert.ok(!rows.some((row) => seatOf(row).chamber === "House" && seatOf(row).state === "OK" && seatOf(row).district === 1 && row.id.bioguide === "H001082"));

const parties = require("../data/officialParties");
assert.strictEqual(parties.H001082, "Republican");
assert.strictEqual(parties.T000493, "Republican");
console.log("legislator roster tests passed");
