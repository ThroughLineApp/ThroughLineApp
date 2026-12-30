// node scripts/test-pac-donor-totals.js
// Netting, memo exclusion, and many small reversals. No database.

const assert = require("assert");
const {
  signedAmount,
  includePas2Row,
  emptyBucket,
  addGift,
  finalizedBucket,
} = require("../lib/pacDonorTotals");
const { diffRows } = require("./recompute-pac-donor-totals");

function row({ type = "24K", amount = "100", memo = "", pac = "C00000001", cand = "H6OK04133" } = {}) {
  const fields = new Array(22).fill("");
  fields[0] = pac;
  fields[5] = type;
  fields[13] = "01152024";
  fields[14] = String(amount);
  fields[16] = cand;
  fields[19] = memo;
  return fields;
}

function net(rows) {
  const bucket = emptyBucket();
  for (const item of rows) {
    if (!includePas2Row(item)) continue;
    addGift(bucket, item[5], signedAmount(item[5], item[14]), "2024-01-15");
  }
  return finalizedBucket(bucket);
}

function main() {
  assert.strictEqual(includePas2Row(row({ memo: "X", amount: "5000" })), false);
  assert.strictEqual(includePas2Row(row({ amount: "-250" })), true);
  assert.strictEqual(signedAmount("22Z", "400"), -400);
  assert.strictEqual(signedAmount("24K", "-400"), -400);

  const refunded = net([
    row({ amount: "1000" }),
    row({ amount: "-250" }),
    row({ type: "22Z", amount: "100" }),
    row({ memo: "X", amount: "9000" }),
  ]);
  assert.strictEqual(refunded.total_amount, 650);
  assert.strictEqual(refunded.direct_amount, 650);
  assert.strictEqual(refunded.contribution_count, 1);

  const reversed = net([
    row({ amount: "80" }),
    row({ amount: "-80" }),
  ]);
  assert.strictEqual(reversed.total_amount, 0);
  assert.strictEqual(reversed.contribution_count, 1);

  const winred = [];
  for (let i = 0; i < 40; i += 1) winred.push(row({ amount: "25" }));
  for (let i = 0; i < 40; i += 1) winred.push(row({ amount: "-5" }));
  for (let i = 0; i < 10; i += 1) winred.push(row({ memo: "X", amount: "25" }));
  const conduit = net(winred);
  assert.strictEqual(conduit.total_amount, 800);
  assert.strictEqual(conduit.contribution_count, 40);

  const changes = diffRows([
    {
      id: "1",
      politician_id: "hern",
      pac_id: "C00000001",
      cycle: "2024",
      recipient_fec_candidate_id: "H6OK04133",
      total_amount: 1000,
      direct_amount: 1000,
      outside_amount: 0,
      party_amount: 0,
      contribution_count: 1,
    },
  ], new Map([["C00000001|H6OK04133|2024", { total: 650, count: 1, outside: 0, direct: 650, party: 0, latest: "2024-01-15" }]]));
  assert.strictEqual(changes.length, 1);
  assert.strictEqual(changes[0].next.total_amount, 650);

  console.log("pac donor total tests passed");
}

main();
