const assert = require("assert");
const { formerMemberLabel, isFormerMember } = require("../lib/serviceLabel");

assert.strictEqual(isFormerMember({ is_current: false, chamber: "Senate", served_until: "2026-07-11" }), true);
assert.strictEqual(
  formerMemberLabel({ is_current: false, chamber: "Senate", served_until: "2026-07-11" }),
  "Former senator. Served until July 2026",
);
assert.strictEqual(formerMemberLabel({ is_current: true, chamber: "House" }), null);
assert.strictEqual(isFormerMember({ is_current: true, served_until: "2027-01-03" }), false);
assert.strictEqual(
  formerMemberLabel({ is_current: false, chamber: "Senate", served_until: "2027-01-03" }),
  "Former senator",
);
assert.strictEqual(
  formerMemberLabel({ is_current: false, chamber: "Senate", served_until: "2026-07-11", served_until_provisional: true }),
  "Former senator. Served until about July 2026",
);
console.log("service label tests passed");
