// node scripts/test-bill-tags.js
// Bill keys, Congress.gov mapping, cache reuse, and feed topic matching.
// No database and no network.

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

const {
  ISSUE_TAXONOMY,
  TAG_KEYS,
  canonicalBillKey,
  mapBillMetadata,
  metadataFromCongress,
  tagBills,
  classifyWithLlm,
} = require("../lib/billTags");

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    headers: { get: () => null },
  };
}

function memoryCache() {
  const rows = new Map();
  return {
    rows,
    async readCache(keys) {
      const found = new Map();
      for (const key of keys || []) {
        if (rows.has(key)) found.set(key, rows.get(key));
      }
      return found;
    },
    async writeCache(row) {
      rows.set(row.bill_key, row);
    },
  };
}

function keyChecks() {
  assert.strictEqual(canonicalBillKey({
    congress: 119,
    legislation: "H.R. 7567",
  }), "119:hr:7567");
  assert.strictEqual(canonicalBillKey({
    bill_link: "https://www.congress.gov/bill/119th-congress/house-bill/7567?q=1",
  }), "119:hr:7567");
  assert.strictEqual(canonicalBillKey({
    bill_link: "https://www.congress.gov/bill/118/hr/7567",
  }), "118:hr:7567");
  assert.strictEqual(canonicalBillKey({
    congress: 119,
    bill_id: "S. 0012",
  }), "119:s:12");
  assert.strictEqual(canonicalBillKey({
    congress: 119,
    bill_id: "S CON RES 33",
  }), "119:sconres:33");
  assert.strictEqual(canonicalBillKey({
    bill_link: "https://www.congress.gov/bill/119th-congress/senate-bill/12",
  }), "119:s:12");
  assert.strictEqual(
    canonicalBillKey({ congress: 118, legislation: "HR 5378", politician_id: "a" }),
    canonicalBillKey({ bill_link: "https://www.congress.gov/bill/118th-congress/house-bill/5378", politician_id: "b" }),
  );
  assert.strictEqual(canonicalBillKey({ congress: 119, legislation: "PN 1234" }), null);
  assert.strictEqual(canonicalBillKey({ legislation: "HR 1" }), null);
  assert.strictEqual(canonicalBillKey({
    congress: 118,
    type: "house-joint-resolution",
    number: "7",
  }), "118:hjres:7");
}

function mappingChecks() {
  const keys = new Set(TAG_KEYS);
  assert.strictEqual(ISSUE_TAXONOMY.length, 12);
  for (const item of ISSUE_TAXONOMY) {
    assert.ok(keys.has(item.key));
    assert.ok(item.label);
    assert.ok(item.covers);
  }

  const health = metadataFromCongress({
    bill: {
      title: "Lower Costs, More Transparency Act",
      policyArea: { name: "Health" },
      sponsors: [{ fullName: "Rep. Example", party: "R", state: "TX" }],
    },
    subjects: {
      subjects: {
        policyArea: { name: "Health" },
        legislativeSubjects: [{ name: "Medicare" }, { name: "Prescription drugs" }],
      },
    },
    summaries: {
      summaries: [{
        updateDate: "2023-12-01",
        text: "<p>This bill limits <strong>prescription drug</strong> prices under Medicare.</p>",
      }],
    },
    committees: { committees: [{ name: "Energy and Commerce Committee" }] },
  });
  const healthTags = mapBillMetadata(health);
  assert.deepStrictEqual(healthTags.issue_tags, ["healthcare"]);
  assert.strictEqual(healthTags.source, "congress_gov");
  assert.strictEqual(healthTags.policy_area, "Health");
  assert.ok(!health.summary.includes("<p>"));

  assert.deepStrictEqual(mapBillMetadata({
    title: "National Defense Authorization Act for Fiscal Year 2026",
    policyArea: "Armed Forces and National Security",
    subjects: ["Defense spending", "Military operations and strategy"],
    summary: "This bill authorizes appropriations for the Department of Defense.",
    committees: ["Armed Services Committee"],
  }).issue_tags, ["foreign"]);

  assert.deepStrictEqual(mapBillMetadata({
    title: "Secure the Border Act",
    policyArea: "Immigration",
    subjects: ["Border security and unlawful immigration"],
  }).issue_tags, ["immigration"]);

  assert.deepStrictEqual(mapBillMetadata({
    title: "Clean Electricity and Transmission Acceleration Act",
    policyArea: "Energy",
    subjects: ["Climate change and greenhouse gases", "Renewable energy sources"],
  }).issue_tags, ["climate"]);

  const guns = mapBillMetadata({
    title: "Bipartisan Safer Communities Act",
    policyArea: "Crime and Law Enforcement",
    subjects: ["Firearms and explosives"],
    summary: "background checks for firearm purchases",
  });
  assert.deepStrictEqual(guns.issue_tags, ["criminal", "guns"]);
  assert.strictEqual(guns.source, "congress_gov");

  const voting = mapBillMetadata({
    title: "Freedom to Vote Act",
    policyArea: "Government Operations and Politics",
    subjects: ["Voting rights", "Elections, voting, political campaign regulation"],
  });
  assert.deepStrictEqual(voting.issue_tags, ["voting"]);
  assert.strictEqual(voting.source, "congress_gov");

  const both = mapBillMetadata({
    title: "Inflation Reduction Act",
    policyArea: "Health",
    subjects: ["Prescription drugs", "Climate change and greenhouse gases"],
  });
  assert.deepStrictEqual(both.issue_tags, ["healthcare", "climate"]);

  const loans = mapBillMetadata({
    title: "College Student Loan Relief Act",
    summary: "This bill forgives federal student loan debt and expands Pell Grants.",
  });
  assert.deepStrictEqual(loans.issue_tags, ["education"]);
  assert.strictEqual(loans.source, "rules");

  const assault = mapBillMetadata({
    title: "Assault Weapons Ban of 2026",
    summary: "prohibits the sale of certain semiautomatic firearms",
  });
  assert.deepStrictEqual(assault.issue_tags, ["guns"]);
  assert.strictEqual(assault.source, "rules");

  assert.deepStrictEqual(mapBillMetadata({
    title: "CHIPS and Science Act",
    policyArea: "Science, Technology, Communications",
    subjects: ["Semiconductors", "Artificial intelligence"],
  }).issue_tags, ["tech"]);

  assert.deepStrictEqual(mapBillMetadata({
    title: "Tax Relief for American Families Act",
    policyArea: "Taxation",
    summary: "cuts income taxes",
  }).issue_tags, ["economic"]);

  assert.deepStrictEqual(mapBillMetadata({
    title: "Housing for All Act",
    policyArea: "Housing and Community Development",
    subjects: ["Public housing"],
  }).issue_tags, ["housing"]);

  assert.deepStrictEqual(mapBillMetadata({
    title: "Women's Health Protection Act",
    policyArea: "Health",
    subjects: ["Abortion"],
  }).issue_tags, ["healthcare", "freedom"]);

  const ceremonial = mapBillMetadata({
    title: "To designate the facility of the United States Postal Service located at 1 Main Street as the Jane Doe Post Office",
    policyArea: "Government Operations and Politics",
  });
  assert.deepStrictEqual(ceremonial.issue_tags, []);
  assert.strictEqual(ceremonial.source, "rules");

  const visa = mapBillMetadata({
    title: "Credit Card Competition Act",
    policyArea: "Finance and Financial Sector",
    summary: "This bill limits fees charged by Visa and Mastercard.",
  });
  assert.deepStrictEqual(visa.issue_tags, ["economic"]);

  const committee = mapBillMetadata({
    title: "A bill to reauthorize committee operations",
    committees: ["Senate Armed Services Committee"],
  });
  assert.deepStrictEqual(committee.issue_tags, ["foreign"]);
  assert.strictEqual(committee.source, "rules");
}

async function cacheChecks() {
  const cache = memoryCache();
  let fetches = 0;
  let llmCalls = 0;
  const options = {
    congressApiKey: "test-key",
    anthropicApiKey: "test-llm",
    pauseMs: 0,
    readCache: cache.readCache,
    writeCache: cache.writeCache,
    fetchMetadata: async () => {
      fetches += 1;
      return {
        fromCongress: true,
        title: "A bill to adjust an enactment date",
        policyArea: null,
        subjects: [],
        summary: "This measure changes the effective date of a clerical amendment.",
        committees: [],
        sponsors: [],
      };
    },
    classifyWithLlm: async () => {
      llmCalls += 1;
      return ["economic", "not-a-topic"];
    },
  };
  const bills = [
    { congress: 119, legislation: "HR 1", politician_id: "pelosi" },
    { bill_link: "https://www.congress.gov/bill/119th-congress/house-bill/1", politician_id: "schumer" },
  ];
  const first = await tagBills(bills, options);
  assert.strictEqual(first.stats.unique, 1);
  assert.strictEqual(fetches, 1);
  assert.strictEqual(llmCalls, 1);
  assert.deepStrictEqual(first.byKey.get("119:hr:1").issue_tags, ["economic"]);
  assert.strictEqual(first.byKey.get("119:hr:1").source, "llm");
  assert.ok(first.byKey.get("119:hr:1").short_title);
  assert.ok(first.byKey.get("119:hr:1").short_title.length <= 90);
  assert.ok(!first.byKey.get("119:hr:1").short_title.includes("…"));

  const skippedLookup = memoryCache();
  const uncached = await tagBills(bills, {
    ...options,
    congressApiKey: null,
    readCache: skippedLookup.readCache,
    writeCache: skippedLookup.writeCache,
  });
  assert.strictEqual(skippedLookup.rows.size, 0);
  assert.strictEqual(uncached.byKey.get("119:hr:1").cached, false);

  const second = await tagBills(bills, options);
  assert.strictEqual(fetches, 1);
  assert.strictEqual(llmCalls, 1);
  assert.strictEqual(second.stats.cacheHits, 1);
  assert.strictEqual(second.byKey.get("119:hr:1").cached, true);
  assert.strictEqual(second.byKey.get("119:hr:1").short_title, first.byKey.get("119:hr:1").short_title);

  const bare = memoryCache();
  bare.rows.set("119:s:4395", {
    bill_key: "119:s:4395",
    issue_tags: ["economic"],
    policy_area: "Finance and Financial Sector",
    bill_title: "Terrorism Risk Insurance Program Reauthorization Act of 2026",
    short_title: null,
    subjects: [],
    source: "congress_gov",
  });
  let titleFetches = 0;
  const filled = await tagBills([{ congress: 119, legislation: "S 4395" }], {
    congressApiKey: "test-key",
    pauseMs: 0,
    readCache: bare.readCache,
    writeCache: bare.writeCache,
    fetchMetadata: async () => {
      titleFetches += 1;
      return {
        fromCongress: true,
        title: "Terrorism Risk Insurance Program Reauthorization Act of 2026",
        titles: [
          { title: "Terrorism Risk Insurance Program Reauthorization Act of 2026", titleType: "Short Title(s) as Passed Senate", updateDate: "2026-09-29" },
        ],
        policyArea: "Finance and Financial Sector",
        subjects: [],
        summary: "",
        committees: [],
        sponsors: [],
      };
    },
  });
  assert.strictEqual(titleFetches, 1);
  assert.strictEqual(filled.byKey.get("119:s:4395").short_title, "Terrorism Risk Insurance Program Reauthorization Act of 2026");
  assert.strictEqual(bare.rows.get("119:s:4395").short_title, "Terrorism Risk Insurance Program Reauthorization Act of 2026");
  assert.deepStrictEqual(bare.rows.get("119:s:4395").issue_tags, ["economic"]);

  const health = await tagBills([{
    congress: 118,
    legislation: "HR 5378",
    metadata: {
      fromCongress: true,
      title: "Lower Costs, More Transparency Act",
      policyArea: "Health",
      subjects: ["Medicare"],
      summary: "Medicare drug prices",
    },
  }], options);
  assert.strictEqual(fetches, 1);
  assert.strictEqual(llmCalls, 1);
  assert.deepStrictEqual(health.byKey.get("118:hr:5378").issue_tags, ["healthcare"]);
  assert.strictEqual(health.byKey.get("118:hr:5378").source, "congress_gov");

  let ceremonialLlm = 0;
  await tagBills([{
    congress: 118,
    legislation: "HR 9",
    metadata: {
      fromCongress: true,
      title: "To designate the facility of the United States Postal Service located at 1 Main Street as the Jane Doe Post Office",
      policyArea: "Government Operations and Politics",
    },
  }], {
    ...options,
    classifyWithLlm: async () => {
      ceremonialLlm += 1;
      return ["economic"];
    },
  });
  assert.strictEqual(ceremonialLlm, 0);
  assert.deepStrictEqual(cache.rows.get("118:hr:9").issue_tags, []);

  const urls = [];
  const postal = await tagBills([{ bill_link: "https://www.congress.gov/bill/117th-congress/house-bill/3076" }], {
    congressApiKey: "test-key",
    anthropicApiKey: "should-not-be-used",
    pauseMs: 0,
    readCache: async () => new Map(),
    writeCache: async () => {},
    classifyWithLlm: async () => {
      throw new Error("llm should not run");
    },
    fetchImpl: async (url) => {
      const path = String(url).split("?")[0];
      urls.push(path);
      if (path.endsWith("/subjects")) {
        return jsonResponse({
          subjects: {
            policyArea: { name: "Government Operations and Politics" },
            legislativeSubjects: [{ name: "Postal service" }, { name: "Government employee health insurance" }],
          },
        });
      }
      if (path.endsWith("/summaries")) {
        return jsonResponse({ summaries: [{ text: "<p>Postal Service health benefits.</p>", updateDate: "2022-01-01" }] });
      }
      if (path.endsWith("/committees")) {
        return jsonResponse({ committees: [{ name: "House Oversight and Reform Committee" }] });
      }
      if (path.endsWith("/titles")) {
        return jsonResponse({
          titles: [
            { title: "Postal Service Reform Act of 2022", titleType: "Short Title(s) as Introduced", updateDate: "2021-05-11" },
          ],
        });
      }
      return jsonResponse({
        bill: {
          title: "Postal Service Reform Act of 2022",
          policyArea: { name: "Government Operations and Politics" },
          sponsors: [{ fullName: "Rep. Carolyn Maloney", party: "D", state: "NY" }],
        },
      });
    },
  });
  assert.strictEqual(urls.length, 5);
  assert.ok(urls.some((url) => url.endsWith("/117/hr/3076")));
  assert.ok(urls.some((url) => url.endsWith("/subjects")));
  assert.ok(urls.some((url) => url.endsWith("/summaries")));
  assert.ok(urls.some((url) => url.endsWith("/committees")));
  assert.ok(urls.some((url) => url.endsWith("/titles")));
  assert.deepStrictEqual(postal.byKey.get("117:hr:3076").issue_tags, ["economic", "healthcare"]);
  assert.strictEqual(postal.byKey.get("117:hr:3076").source, "congress_gov");
  assert.strictEqual(postal.byKey.get("117:hr:3076").short_title, "Postal Service Reform Act of 2022");

  const parsed = await classifyWithLlm({ title: "ignored" }, {
    apiKey: "test",
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.strictEqual(body.model, "claude-haiku-5-5");
      assert.strictEqual(body.output_config.effort, "low");
      return jsonResponse({ content: [{ text: "```json\n{\"issue_tags\":[\"Healthcare\",\"made-up\"]}\n```" }] });
    },
  });
  assert.deepStrictEqual(parsed, ["healthcare"]);
}

async function feedChecks() {
  const { selectFeedByFollows, selectFeedByTopics } = await import("../lib/feedUtils.js");
  const events = [
    { id: "followed-guns", politician_id: "A", dimension: "guns", issue_tags: ["guns"], prominence_score: 1, vote_date: "2026-06-03" },
    { id: "other-health", politician_id: "B", dimension: "economic", issue_tags: ["healthcare"], prominence_score: 9, vote_date: "2026-06-02" },
    { id: "legacy-health", politician_id: "C", dimension: "healthcare", issue_tags: [], prominence_score: 8, vote_date: "2026-06-01" },
    { id: "missing-tags", politician_id: "E", dimension: "healthcare", prominence_score: 7, vote_date: "2026-05-31" },
    { id: "tags-win", politician_id: "F", dimension: "healthcare", issue_tags: ["guns"], prominence_score: 6, vote_date: "2026-05-30" },
    { id: "other-guns", politician_id: "D", dimension: "guns", issue_tags: ["guns"], prominence_score: 5, vote_date: "2026-05-01" },
  ];
  const matched = selectFeedByFollows(events, {
    politicians: ["A"],
    topics: ["healthcare"],
    mode: "following",
  });
  assert.deepStrictEqual(matched.map((row) => row.id), ["followed-guns", "other-health", "legacy-health", "missing-tags"]);

  const ordered = selectFeedByFollows([
    { id: "new-obscure", politician_id: "x", prominence_score: 0, issue_tags: ["healthcare"], vote_date: "2026-06-02" },
    { id: "old-famous", politician_id: "y", prominence_score: 99, issue_tags: ["healthcare"], vote_date: "2020-01-01" },
  ], { topics: ["healthcare"], mode: "following" });
  assert.deepStrictEqual(ordered.map((row) => row.id), ["new-obscure", "old-famous"]);

  const followsOnly = selectFeedByFollows(events, {
    politicians: ["A"],
    topics: ["healthcare"],
    mode: "all",
  });
  assert.deepStrictEqual(followsOnly.map((row) => row.id), ["followed-guns"]);

  const topicsOnly = selectFeedByTopics(events, { topics: ["healthcare"], mode: "following" });
  assert.deepStrictEqual(topicsOnly.map((row) => row.id), ["other-health", "legacy-health", "missing-tags"]);
}

async function main() {
  keyChecks();
  mappingChecks();
  await cacheChecks();
  await feedChecks();
  console.log("bill tag tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
