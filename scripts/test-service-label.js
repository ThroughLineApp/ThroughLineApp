const assert = require("assert");
const { formerMemberLabel, isFormerMember } = require("../lib/serviceLabel");

assert.strictEqual(isFormerMember({ is_current: false, chamber: "Senate", served_until: "2026-07-11" }), true);
assert.strictEqual(
  formerMemberLabel({ is_current: false, chamber: "Senate", served_until: "2026-07-11" }),
  "Former senator. Served until July 2026",
);
assert.strictEqual(formerMemberLabel({ is_current: true, chamber: "House" }), null);
console.log("service label tests passed");
