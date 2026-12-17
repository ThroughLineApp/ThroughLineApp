// node scripts/test-feed.js
// Ranking and dedup are pure. No database.

const assert = require("assert");

if (!process.execArgv.includes("--disable-warning=MODULE_TYPELESS_PACKAGE_JSON")) {
  const { spawnSync } = require("child_process");
  const result = spawnSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", __filename],
    { stdio: "inherit" }
  );
  process.exit(result.status ?? 1);
}

const NOW = Date.parse("2026-06-01T00:00:00Z");

function card(overrides) {
  return {
    id: overrides.id,
    politician_id: overrides.politician_id,
    donor_name: overrides.donor_name || "Real Donor PAC",
    bill_name: overrides.bill_name || "",
    bill_link: overrides.bill_link || "",
    vote_date: overrides.vote_date,
    prominence_score: overrides.prominence_score ?? 1,
    state: overrides.state || "TX",
    politicians: overrides.politicians,
  };
}

async function main() {
  const {
    collapseDuplicateBills,
    rankFeedCards,
    diversifyFeed,
    prepareFeed,
    mergeFeedPages,
    politicianId,
    billKey,
  } = await import("../lib/feedUtils.js");

  // Same politician, same bill written two ways, two donors → one card.
  const collapsed = collapseDuplicateBills([
    card({ id: "a", politician_id: "mccormick", bill_name: "H.R. 7567", vote_date: "2026-05-01", donor_name: "C00123456" }),
    card({ id: "b", politician_id: "mccormick", bill_name: "H R 7567", vote_date: "2026-05-20", donor_name: "Tech Industry PAC" }),
    card({ id: "c", politician_id: "mccormick", bill_name: "H.R. 7567", vote_date: "2026-05-20", donor_name: "Alphabet Inc PAC" }),
    card({ id: "d", politician_id: "pelosi", bill_name: "H.R. 7567", vote_date: "2026-05-20", donor_name: "Alphabet Inc PAC" }),
  ]);
  assert.strictEqual(collapsed.length, 2);
  const mccormick = collapsed.find((row) => row.politician_id === "mccormick");
  assert.strictEqual(mccormick.donor_name, "Alphabet Inc PAC");
  assert.ok(collapsed.some((row) => row.politician_id === "pelosi"));

  // Same politician, same bill link, different display names → one card.
  const byLink = collapseDuplicateBills([
    card({ id: "1", politician_id: "rose", bill_name: "Infrastructure", bill_link: "https://www.congress.gov/bill/118/hr/7567", vote_date: "2026-04-01" }),
    card({ id: "2", politician_id: "rose", bill_name: "H.R. 7567", bill_link: "https://www.congress.gov/bill/118/hr/7567?q=1", vote_date: "2026-04-02" }),
  ]);
  assert.strictEqual(byLink.length, 1);
  assert.strictEqual(byLink[0].id, "2");

  // Equal dates: the higher prominence score leads. Equal prominence: the newer vote leads.
  const ranked = rankFeedCards([
    card({ id: "old-famous", politician_id: "schumer", prominence_score: 5, vote_date: "2025-01-01", bill_name: "Older bill" }),
    card({ id: "new-obscure", politician_id: "mccormick", prominence_score: 1, vote_date: "2026-06-01", bill_name: "New bill" }),
    card({ id: "new-famous", politician_id: "pelosi", prominence_score: 5, vote_date: "2026-06-01", bill_name: "New famous" }),
    card({ id: "mid", politician_id: "jeffries", prominence_score: 4, vote_date: "2026-05-01", bill_name: "Mid" }),
  ], { now: NOW });
  assert.deepStrictEqual(ranked.map((row) => row.id), ["new-famous", "mid", "new-obscure", "old-famous"]);

  // A user's state is boosted, and a nationally prominent member can still lead.
  const withState = rankFeedCards([
    card({ id: "home", politician_id: "ossoff", state: "GA", prominence_score: 2, vote_date: "2026-06-01", bill_name: "Home" }),
    card({ id: "neighbor", politician_id: "rose", state: "TN", prominence_score: 2, vote_date: "2026-06-01", bill_name: "Neighbor" }),
    card({ id: "leader", politician_id: "schumer", state: "NY", prominence_score: 5, vote_date: "2026-06-01", bill_name: "Leader" }),
  ], { state: "ga", now: NOW });
  assert.deepStrictEqual(withState.map((row) => row.id), ["leader", "home", "neighbor"]);

  // One politician per page, and the same bill is not repeated back-to-back
  // while a different bill is available.
  const diverse = diversifyFeed([
    card({ id: "p1a", politician_id: "p1", bill_name: "H.R. 1", prominence_score: 9, vote_date: "2026-06-01" }),
    card({ id: "p1b", politician_id: "p1", bill_name: "H.R. 2", prominence_score: 8, vote_date: "2026-05-01" }),
    card({ id: "p2a", politician_id: "p2", bill_name: "H.R. 1", prominence_score: 7, vote_date: "2026-06-01" }),
    card({ id: "p3b", politician_id: "p3", bill_name: "H.R. 2", prominence_score: 6, vote_date: "2026-06-01" }),
  ], { pageSize: 2 });
  assert.deepStrictEqual(diverse.map((row) => row.id), ["p1a", "p3b", "p2a", "p1b"]);
  const pageOne = diverse.slice(0, 2).map(politicianId);
  assert.strictEqual(new Set(pageOne).size, 2);

  // When every remaining card is the same bill, keep them rather than dropping the page.
  const onlyOneBill = diversifyFeed([
    card({ id: "a", politician_id: "p1", bill_name: "H.R. 7567" }),
    card({ id: "b", politician_id: "p2", bill_name: "H R 7567" }),
    card({ id: "c", politician_id: "p3", bill_name: "HR7567" }),
  ], { pageSize: 3 });
  assert.strictEqual(onlyOneBill.length, 3);

  const page0 = prepareFeed([
    card({ id: "1", politician_id: "p1", bill_name: "H.R. 1", vote_date: "2026-06-02", prominence_score: 5 }),
    card({ id: "1b", politician_id: "p1", bill_name: "H.R. 1", vote_date: "2026-06-01", prominence_score: 5, donor_name: "C00999999" }),
    card({ id: "2", politician_id: "p2", bill_name: "H.R. 2", vote_date: "2026-06-02", prominence_score: 4 }),
    card({ id: "3", politician_id: "p3", bill_name: "H.R. 1", vote_date: "2026-06-02", prominence_score: 3 }),
    card({ id: "4", politician_id: "p1", bill_name: "H.R. 3", vote_date: "2026-05-01", prominence_score: 5 }),
  ], { page: 0, pageSize: 2, now: NOW });
  const page1 = prepareFeed([
    card({ id: "1", politician_id: "p1", bill_name: "H.R. 1", vote_date: "2026-06-02", prominence_score: 5 }),
    card({ id: "1b", politician_id: "p1", bill_name: "H.R. 1", vote_date: "2026-06-01", prominence_score: 5, donor_name: "C00999999" }),
    card({ id: "2", politician_id: "p2", bill_name: "H.R. 2", vote_date: "2026-06-02", prominence_score: 4 }),
    card({ id: "3", politician_id: "p3", bill_name: "H.R. 1", vote_date: "2026-06-02", prominence_score: 3 }),
    card({ id: "4", politician_id: "p1", bill_name: "H.R. 3", vote_date: "2026-05-01", prominence_score: 5 }),
  ], { page: 1, pageSize: 2, now: NOW });
  assert.strictEqual(page0.rows.length, 2);
  assert.strictEqual(page0.hasMore, true);
  const seen = new Set(page0.rows.map((row) => `${politicianId(row)}|${billKey(row)}`));
  for (const row of page1.rows) {
    assert.ok(!seen.has(`${politicianId(row)}|${billKey(row)}`));
  }
  assert.strictEqual(new Set(page0.rows.map(politicianId)).size, page0.rows.length);

  const merged = mergeFeedPages(page0.rows, [...page0.rows, ...page1.rows]);
  assert.strictEqual(merged.length, page0.rows.length + page1.rows.length);

  console.log("feed tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
