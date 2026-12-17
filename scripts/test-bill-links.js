// node scripts/test-bill-links.js
// Congress.gov bill URLs only. No database.

const assert = require("assert");
const {
  normalizeCongressBillUrl,
  isCanonicalCongressBillUrl,
  billHref,
} = require("../lib/billLinks");

const CANONICAL = {
  "house-bill": "https://www.congress.gov/bill/119th-congress/house-bill/7567",
  "senate-bill": "https://www.congress.gov/bill/119th-congress/senate-bill/4465",
  "house-joint-resolution": "https://www.congress.gov/bill/119th-congress/house-joint-resolution/12",
  "senate-joint-resolution": "https://www.congress.gov/bill/119th-congress/senate-joint-resolution/5",
  "house-concurrent-resolution": "https://www.congress.gov/bill/119th-congress/house-concurrent-resolution/3",
  "senate-concurrent-resolution": "https://www.congress.gov/bill/119th-congress/senate-concurrent-resolution/4",
  "house-resolution": "https://www.congress.gov/bill/119th-congress/house-resolution/9",
  "senate-resolution": "https://www.congress.gov/bill/119th-congress/senate-resolution/8",
};

function checks() {
  const cases = [
    ["https://www.congress.gov/bill/119th-congress/house-bill/H R 7567", CANONICAL["house-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/HR7567", CANONICAL["house-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/H.R. 7567", CANONICAL["house-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/7567", CANONICAL["house-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/7567/text", CANONICAL["house-bill"]],
    ["https://congress.gov/bill/119th-congress/house-bill/7567", CANONICAL["house-bill"]],
    ["https://www.congress.gov/bill/119/hr/7567?q=1", CANONICAL["house-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/S 4465", CANONICAL["senate-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/S.4465", CANONICAL["senate-bill"]],
    ["https://www.congress.gov/bill/119th-congress/senate-bill/4465", CANONICAL["senate-bill"]],
    ["https://www.congress.gov/bill/119th-congress/house-joint-resolution/H J RES 12", CANONICAL["house-joint-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/HJRES 12", CANONICAL["house-joint-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/senate-joint-resolution/S J RES 5", CANONICAL["senate-joint-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/senate-bill/SJRES5", CANONICAL["senate-joint-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/house-concurrent-resolution/H CON RES 3", CANONICAL["house-concurrent-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/HCONRES 3", CANONICAL["house-concurrent-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/senate-concurrent-resolution/S CON RES 4", CANONICAL["senate-concurrent-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/senate-bill/SCONRES4", CANONICAL["senate-concurrent-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/house-resolution/H RES 9", CANONICAL["house-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/house-bill/HRES 9", CANONICAL["house-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/senate-resolution/S RES 8", CANONICAL["senate-resolution"]],
    ["https://www.congress.gov/bill/119th-congress/senate-bill/SRES 8", CANONICAL["senate-resolution"]],
  ];

  for (const [input, expected] of cases) {
    const got = normalizeCongressBillUrl(input);
    assert.strictEqual(got, expected, input);
    assert.strictEqual(isCanonicalCongressBillUrl(got), true, input);
  }

  const senate = "https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00180.xml";
  assert.strictEqual(normalizeCongressBillUrl(senate), senate);
  const houseVote = "https://www.congress.gov/votes/house/119/2/180";
  assert.strictEqual(normalizeCongressBillUrl(houseVote), houseVote);
  const fec = "https://www.fec.gov/data/committee/C00000001/";
  assert.strictEqual(normalizeCongressBillUrl(fec), fec);
  assert.strictEqual(normalizeCongressBillUrl("not a url"), "not a url");
  assert.strictEqual(normalizeCongressBillUrl(""), "");
  assert.strictEqual(normalizeCongressBillUrl(null), null);

  const encoded = normalizeCongressBillUrl(
    "https://www.congress.gov/bill/119th-congress/house-bill/H%20R%207567"
  );
  assert.strictEqual(encoded, CANONICAL["house-bill"]);

  assert.strictEqual(
    billHref("https://www.congress.gov/bill/119th-congress/house-bill/H R 7567"),
    CANONICAL["house-bill"]
  );
  assert.strictEqual(
    billHref(null, "https://www.congress.gov/bill/119th-congress/house-bill/S 4465"),
    CANONICAL["senate-bill"]
  );
  assert.strictEqual(billHref(null, senate), null);
  assert.strictEqual(billHref(senate, houseVote), senate);
}

checks();
console.log("bill link tests passed");
