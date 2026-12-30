const assert = require("assert");
const { splitMemberMoney } = require("../lib/memberMoney");

const kinds = new Map([
  ["C00000001", "pac"],
  ["C00000002", "super_pac"],
  ["C00000003", "undisclosed"],
  ["C00000004", "pac"],
]);

const split = splitMemberMoney([
  { pac_id: "C00000001", total_amount: 1000, contribution_count: 10 },
  { pac_id: "C00000004", total_amount: 5000, contribution_count: 1 },
  { pac_id: "C00000002", total_amount: 250, contribution_count: 5 },
  { pac_id: "C00000003", total_amount: 2000, contribution_count: 1 },
  { pac_id: "C00000009", total_amount: 400, contribution_count: 1 },
], kinds);

assert.strictEqual(split.smallDollar, 1000);
assert.strictEqual(split.pac, 5000);
assert.strictEqual(split.outside, 250);
assert.strictEqual(split.undisclosed, 2000);
assert.strictEqual(split.unclassified, 400);
assert.strictEqual(split.total, 8650);
console.log("member money tests passed");
