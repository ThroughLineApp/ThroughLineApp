// node scripts/test-pac-donor-totals.js
// Netting, memo exclusion, and many small reversals. No database.

const assert = require("assert");
const { mergeBucket } = require("./recompute-pac-donor-totals");
const {
  signedAmount,
  includePas2Row,
  emptyBucket,
  addGift,
  finalizedBucket,
  electionCycle,
} = require("../lib/pacDonorTotals");
const { diffRows, ingestPas2 } = require("./recompute-pac-donor-totals");

function row({ type = "24K", amount = "100", memo = "", pac = "C00000001", cand = "H6OK04133", election = "G2024" } = {}) {
  const fields = new Array(22).fill("");
  fields[0] = pac;
  fields[3] = election;
  fields[5] = type;
  fields[13] = "01152024";
  fields[14] = String(amount);
  fields[16] = cand;
  fields[19] = memo;
  return fields;
}

function line(fields) {
  return fields.join("|");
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
  ], new Map([["C00000001|H6OK04133|2024", { total: 650, count: 1, outside: 0, direct: 650, party: 0, latest: "2024-01-15" }]]), new Set(["C00000001|H6OK04133|2024"]));
  assert.strictEqual(changes.length, 1);
  assert.strictEqual(changes[0].next.total_amount, 650);

  const blair = diffRows([
    {
      id: "blair",
      politician_id: "blair",
      pac_id: "C00000099",
      cycle: "2026",
      recipient_fec_candidate_id: "H6GA13062",
      total_amount: 2500,
      direct_amount: 2500,
      outside_amount: 0,
      party_amount: 0,
      contribution_count: 2,
    },
  ], new Map(), new Set());
  assert.strictEqual(blair.length, 1);
  assert.strictEqual(blair[0].skip, "key absent from FEC bulk files");
  assert.strictEqual(blair[0].next, null);

  const memoOnly = ingestPas2([
    line(row({ memo: "X", amount: "5000", election: "P2026", cand: "H6GA13062" })),
  ], "2026");
  assert.ok(memoOnly.present.has("C00000001|H6GA13062|2026"));
  assert.strictEqual(memoOnly.totals.size, 0);

  assert.strictEqual(electionCycle("G2024", "2026"), "2024");
  assert.strictEqual(electionCycle("", "2026"), "2026");
  const refund2025 = ingestPas2([
    line(row({ amount: "1000", election: "G2024" })),
    line(row({ amount: "-200", election: "G2024" })),
  ], "2026");
  assert.strictEqual(finalizedBucket(refund2025.totals.get("C00000001|H6OK04133|2024")).total_amount, 800);
  assert.strictEqual(refund2025.totals.has("C00000001|H6OK04133|2026"), false);

  const split = emptyBucket();
  addGift(split, "24E", 100, "2024-01-15");
  addGift(split, "24K", -40, "2024-02-01");
  const floored = finalizedBucket(split);
  assert.strictEqual(floored.outside_amount, 100);
  assert.strictEqual(floored.direct_amount, 0);
  assert.strictEqual(floored.total_amount, 100);
  assert.strictEqual(floored.total_amount, floored.direct_amount + floored.outside_amount + floored.party_amount);

  const earlier = emptyBucket();
  addGift(earlier, "24E", 6831950, "2024-11-03");
  const later = emptyBucket();
  addGift(later, "24K", 3300, "2025-04-09");
  const combined = mergeBucket(earlier, later);
  assert.strictEqual(finalizedBucket(combined).outside_amount, 6831950);
  assert.strictEqual(finalizedBucket(combined).direct_amount, 3300);
  assert.strictEqual(finalizedBucket(combined).total_amount, 6835250);

  console.log("pac donor total tests passed");
}

main();
