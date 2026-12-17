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
    selectFeedByFollows,
    feedFollowQueries,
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

  // Recency beats prominence. A high score cannot lead an older vote.
  const ranked = rankFeedCards([
    card({ id: "old-famous", politician_id: "schumer", prominence_score: 100, vote_date: "2025-01-01", bill_name: "Older bill" }),
    card({ id: "new-obscure", politician_id: "mccormick", prominence_score: 0, vote_date: "2026-06-01", bill_name: "New bill" }),
    card({ id: "newer-famous", politician_id: "pelosi", prominence_score: 100, vote_date: "2026-05-20", bill_name: "Newer famous" }),
    card({ id: "mid", politician_id: "jeffries", prominence_score: 80, vote_date: "2026-05-01", bill_name: "Mid" }),
  ], { now: NOW });
  assert.deepStrictEqual(ranked.map((row) => row.id), ["new-obscure", "newer-famous", "mid", "old-famous"]);

  // Swapping prominence scores does not change recency order.
  const prominenceIgnored = rankFeedCards([
    card({ id: "older", politician_id: "schumer", prominence_score: 0, vote_date: "2026-05-01", bill_name: "Older" }),
    card({ id: "newer", politician_id: "mccormick", prominence_score: 100, vote_date: "2026-06-01", bill_name: "Newer" }),
  ], { now: NOW });
  assert.deepStrictEqual(prominenceIgnored.map((row) => row.id), ["newer", "older"]);

  // Same day and no state: prominence does not reorder. Id is only a stable tie-break.
  const sameDay = rankFeedCards([
    card({ id: "schumer", politician_id: "schumer", prominence_score: 99, vote_date: "2026-06-01", bill_name: "S" }),
    card({ id: "rose", politician_id: "rose", prominence_score: 1, vote_date: "2026-06-01", bill_name: "R" }),
  ], { now: NOW });
  assert.deepStrictEqual(sameDay.map((row) => row.id), ["rose", "schumer"]);

  // State boost lifts the user's delegation ahead of a same-day higher-prominence member.
  // A much older home-state card still loses to a new vote.
  const withState = rankFeedCards([
    card({ id: "home", politician_id: "ossoff", state: "GA", prominence_score: 0, vote_date: "2026-06-01", bill_name: "Home" }),
    card({ id: "recent-home", politician_id: "warnock", state: "GA", prominence_score: 1, vote_date: "2026-05-01", bill_name: "Recent home" }),
    card({ id: "famous", politician_id: "schumer", state: "NY", prominence_score: 100, vote_date: "2026-06-01", bill_name: "Famous" }),
    card({ id: "ancient-home", politician_id: "pelosi", state: "GA", prominence_score: 100, vote_date: "2025-01-01", bill_name: "Ancient home" }),
  ], { state: "ga", now: NOW });
  assert.deepStrictEqual(withState.map((row) => row.id), ["home", "recent-home", "famous", "ancient-home"]);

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

  // prepareFeed ranks by recency. A new low-prominence card leads an old high-prominence one,
  // even when the old card is in the boosted state.
  const recencyPage = prepareFeed([
    card({ id: "old-star", politician_id: "star", bill_name: "H.R. 9", vote_date: "2025-01-01", prominence_score: 99, state: "NY" }),
    card({ id: "new-local", politician_id: "local", bill_name: "H.R. 8", vote_date: "2026-06-01", prominence_score: 0, state: "GA" }),
  ], { page: 0, pageSize: 10, state: "NY", now: NOW });
  assert.strictEqual(recencyPage.rows[0].id, "new-local");

  const followRows = [
    { id: "followed-pol-other-topic", politician_id: "pol-a", dimension: "guns" },
    { id: "other-pol-followed-topic", politician_id: "pol-b", dimension: "climate" },
    { id: "both", politician_id: "pol-a", dimension: "climate" },
    { id: "neither", politician_id: "pol-c", dimension: "guns" },
  ];
  const ids = (rows) => rows.map((row) => row.id);

  // Politicians only.
  assert.deepStrictEqual(
    ids(selectFeedByFollows(followRows, { politicians: ["pol-a"], topics: [], mode: "all" })),
    ["followed-pol-other-topic", "both"]
  );

  // Topics only, Following mode. Includes a politician the user does not follow.
  assert.deepStrictEqual(
    ids(selectFeedByFollows(followRows, { politicians: [], topics: ["climate"], mode: "following" })),
    ["other-pol-followed-topic", "both"]
  );

  // Both, Following mode: union, not intersection.
  assert.deepStrictEqual(
    ids(selectFeedByFollows(followRows, { politicians: ["pol-a"], topics: ["climate"], mode: "following" })),
    ["followed-pol-other-topic", "other-pol-followed-topic", "both"]
  );

  // All mode keeps politician follows and ignores topics, including a topic the card does not match.
  assert.deepStrictEqual(
    ids(selectFeedByFollows(followRows, { politicians: ["pol-a"], topics: ["climate"], mode: "all" })),
    ["followed-pol-other-topic", "both"]
  );

  // Logged out, or following nobody: the full list.
  assert.deepStrictEqual(
    ids(selectFeedByFollows(followRows, { politicians: [], topics: [], mode: "all" })),
    followRows.map((row) => row.id)
  );
  assert.deepStrictEqual(
    ids(selectFeedByFollows(followRows, { politicians: [], topics: ["climate"], mode: "all" })),
    followRows.map((row) => row.id)
  );

  // The topic query is never also restricted to followed politicians.
  const unionQueries = feedFollowQueries({
    politicians: ["pol-a"],
    topics: ["climate"],
    mode: "following",
  });
  assert.deepStrictEqual(unionQueries, [
    { politicians: ["pol-a"], topics: [] },
    { politicians: [], topics: ["climate"] },
  ]);
  for (const source of unionQueries) {
    assert.ok(!(source.politicians.length > 0 && source.topics.length > 0));
  }
  assert.deepStrictEqual(
    feedFollowQueries({ politicians: ["pol-a"], topics: [], mode: "all" }),
    [{ politicians: ["pol-a"], topics: [] }]
  );
  assert.deepStrictEqual(
    feedFollowQueries({ politicians: [], topics: ["climate"], mode: "following" }),
    [{ politicians: [], topics: ["climate"] }]
  );
  assert.deepStrictEqual(
    feedFollowQueries({ politicians: ["pol-a"], topics: ["climate"], mode: "all" }),
    [{ politicians: ["pol-a"], topics: [] }]
  );
  assert.deepStrictEqual(
    feedFollowQueries({ politicians: [], topics: [], mode: "all" }),
    [{ politicians: [], topics: [] }]
  );

  console.log("feed tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
