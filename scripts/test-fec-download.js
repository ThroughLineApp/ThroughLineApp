// node scripts/test-fec-download.js
// A failed FEC summary download must not look like a missing candidate match,
// and a fresh bulk download must not reuse a stale per-member cache.

const assert = require("assert");
const fs = require("fs");
const {
  loadBulkSummaries,
  loadSmallDollarTotals,
  resetBulkSummaries,
  setBulkFetch,
  fecCycles,
  cycleNotYetPublished,
} = require("../lib/fecTotals");
const { recalculateAlignment } = require("./recalculate-alignment");

const CACHE_PATH = "/tmp/fec-small-dollar-cache.json";

function cycleReceipts(url) {
  const match = String(url).match(/candidate_summary_(\d+)/);
  return match ? Number(match[1]) : 100;
}

function summaryCsv(receipts, small) {
  return `Cand_Id,Cand_Name,Total_Receipt,Individual_Unitemized_Contribution\nH8NJ03073,PALLONE,${receipts},${small}\n`;
}

function stubSupabase(politician, extras = {}) {
  const empty = { data: [], error: null };
  return {
    from(table) {
      const result = table === "politicians"
        ? { data: [politician], error: null }
        : { data: extras[table] || [], error: null };
      const query = {
        select() { return query; },
        range() { return Promise.resolve(result); },
        order() { return query; },
        limit() { return query; },
        gt() { return query; },
        eq() { return query; },
        in() { return Promise.resolve(result); },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
      };
      return query;
    },
  };
}

async function run() {
  assert.deepStrictEqual(fecCycles(new Date("2026-12-31T12:00:00Z")).slice(0, 2), [2026, 2024]);
  assert.deepStrictEqual(fecCycles(new Date("2027-01-01T12:00:00Z")).slice(0, 2), [2028, 2026]);
  assert.strictEqual(cycleNotYetPublished(2028, new Date("2027-01-01T12:00:00Z")), true);
  assert.strictEqual(cycleNotYetPublished(2026, new Date("2027-01-01T12:00:00Z")), false);
  assert.strictEqual(cycleNotYetPublished(2028, new Date("2028-01-01T12:00:00Z")), false);

  for (const cycle of [2018, 2020, 2022, 2024, 2026, 2028]) {
    try { fs.unlinkSync(`/tmp/fec/candidate_summary_${cycle}.csv`); } catch (_) { /* no cache */ }
  }
  resetBulkSummaries();
  const requested = [];
  setBulkFetch(async (url) => {
    requested.push(String(url));
    if (String(url).includes("candidate_summary_2028")) {
      return { ok: false, status: 404, text: async () => "" };
    }
    return { ok: true, status: 200, text: async () => summaryCsv(cycleReceipts(url), 40) };
  });
  const yearBoundary = await loadBulkSummaries({ refresh: true, now: new Date("2027-01-01T12:00:00Z") });
  assert.ok(requested.some((url) => url.includes("candidate_summary_2028")));
  assert.ok(requested.some((url) => url.includes("candidate_summary_2026")));
  assert.ok(yearBoundary.some((row) => row.cycle === 2026));
  assert.ok(!yearBoundary.some((row) => row.cycle === 2028));

  resetBulkSummaries();
  setBulkFetch(async (url) => {
    if (String(url).includes("candidate_summary_2028")) {
      return { ok: false, status: 500, text: async () => "" };
    }
    return { ok: true, status: 200, text: async () => summaryCsv(100, 10) };
  });
  let upcomingServerError = null;
  try {
    await loadBulkSummaries({ refresh: true, now: new Date("2027-01-01T12:00:00Z") });
  } catch (err) {
    upcomingServerError = err;
  }
  assert.ok(upcomingServerError?.fecDownloadFailed, "a 500 on the upcoming cycle must not be treated as unpublished");

  resetBulkSummaries();
  try { fs.unlinkSync("/tmp/fec/candidate_summary_2026.csv"); } catch (_) { /* no cache */ }
  setBulkFetch(async (url) => {
    if (String(url).includes("candidate_summary_2026")) {
      return { ok: false, status: 404, text: async () => "" };
    }
    if (String(url).includes("candidate_summary_2028")) {
      return { ok: false, status: 404, text: async () => "" };
    }
    return { ok: true, status: 200, text: async () => summaryCsv(100, 10) };
  });
  let requiredMissing = null;
  try {
    await loadBulkSummaries({ refresh: true, now: new Date("2027-01-01T12:00:00Z") });
  } catch (err) {
    requiredMissing = err;
  }
  assert.ok(requiredMissing?.fecDownloadFailed, "a 404 on an already published cycle must fail the refresh");

  for (const cycle of [2018, 2020, 2022, 2024, 2026]) {
    try { fs.unlinkSync(`/tmp/fec/candidate_summary_${cycle}.csv`); } catch (_) { /* no cache */ }
  }
  resetBulkSummaries();
  let calls = 0;
  setBulkFetch(async () => {
    calls += 1;
    return { ok: false, status: 503, text: async () => "" };
  });
  let failed = null;
  try {
    await loadBulkSummaries({ refresh: true });
  } catch (err) {
    failed = err;
  }
  assert.ok(failed, "a failed download must throw");
  assert.strictEqual(failed.fecDownloadFailed, true);
  assert.ok(calls >= 3, "the download should retry before failing");
  assert.match(failed.message, /2026|2018|failed after/);

  resetBulkSummaries();
  setBulkFetch(async (url) => {
    if (String(url).includes("candidate_summary_2026")) {
      return { ok: false, status: 500, text: async () => "" };
    }
    return { ok: true, status: 200, text: async () => summaryCsv(100, 10) };
  });
  for (const cycle of [2018, 2020, 2022, 2024, 2026]) {
    try { fs.unlinkSync(`/tmp/fec/candidate_summary_${cycle}.csv`); } catch (_) { /* no cache */ }
  }
  let partial = null;
  try {
    await loadSmallDollarTotals(
      { bioguide_id: "P000034", chamber: "House", name: "Frank Pallone, Jr." },
      { refresh: true },
    );
  } catch (err) {
    partial = err;
  }
  assert.ok(partial?.fecDownloadFailed, "a missing cycle must not fall back to another cycle");

  resetBulkSummaries();
  try { fs.unlinkSync("/tmp/fec/candidate_summary_2028.csv"); } catch (_) { /* no cache */ }
  fs.mkdirSync("/tmp/fec", { recursive: true });
  fs.writeFileSync("/tmp/fec/candidate_summary_2026.csv", summaryCsv(7000, 300));
  setBulkFetch(async (url) => {
    if (String(url).includes("candidate_summary_2028")) {
      return { ok: false, status: 404, text: async () => "" };
    }
    if (String(url).includes("candidate_summary_2026")) {
      return { ok: false, status: 500, text: async () => "" };
    }
    return { ok: true, status: 200, text: async () => summaryCsv(100, 10) };
  });
  const cachedCycle = await loadSmallDollarTotals(
    { bioguide_id: "P000034", chamber: "House", name: "Frank Pallone, Jr." },
    { refresh: true },
  );
  assert.strictEqual(cachedCycle.fec_receipts, 7000);
  assert.strictEqual(cachedCycle.fec_cycle, 2026);

  resetBulkSummaries();
  try { fs.unlinkSync("/tmp/fec/candidate_summary_2028.csv"); } catch (_) { /* no cache */ }
  fs.writeFileSync("/tmp/fec/candidate_summary_2026.csv", summaryCsv(7100, 310));
  setBulkFetch(async (url) => {
    if (String(url).includes("candidate_summary_2028")) {
      return { ok: false, status: 404, text: async () => "" };
    }
    if (String(url).includes("candidate_summary_2026")) {
      const err = new Error("The operation was aborted due to timeout");
      err.name = "TimeoutError";
      throw err;
    }
    return { ok: true, status: 200, text: async () => summaryCsv(100, 10) };
  });
  const timedOut = await loadSmallDollarTotals(
    { bioguide_id: "P000034", chamber: "House", name: "Frank Pallone, Jr." },
    { refresh: true },
  );
  assert.strictEqual(timedOut.fec_receipts, 7100);

  const stored = {
    id: "pallone",
    name: "Frank Pallone, Jr.",
    slug: "frank-pallone-jr",
    state: "NJ",
    chamber: "House",
    bioguide_id: "P000034",
    fec_candidate_id: "H8NJ03073",
    fec_cycle: 2026,
    fec_receipts: 6407861.5,
    small_dollar_amount: 300560.04,
    das_scored_votes: 141,
    donor_alignment_score: 40,
    das_classified_pct: 11.5,
  };
  for (const cycle of [2018, 2020, 2022, 2024, 2026, 2028]) {
    try { fs.unlinkSync(`/tmp/fec/candidate_summary_${cycle}.csv`); } catch (_) { /* no cache */ }
  }
  resetBulkSummaries();
  setBulkFetch(async () => ({ ok: false, status: 503, text: async () => "" }));
  const votes = Array.from({ length: 10 }, (_, index) => ({
    politician_id: stored.id,
    govtrack_vote_id: `house-${index}`,
    bill_title: "H.R. 1: Medicare drug price negotiation",
    vote_position: "Yea",
    voted_at: "2026-06-01",
  }));
  const bills = [{
    bill_key: "119:hr:1",
    bill_title: "Medicare drug price negotiation",
    policy_area: "Health",
    subjects: ["Medicare"],
    issue_tags: ["healthcare"],
  }];
  const collected = [];
  const result = await recalculateAlignment(stubSupabase(stored, { bill_votes: votes, bill_issue_tags: bills }), {
    fetchFec: true,
    write: false,
    collected,
  });
  assert.strictEqual(result.fecDownloadFailed, true);
  assert.strictEqual(collected.length, 1);
  assert.strictEqual(Number(collected[0].fec_receipts), stored.fec_receipts);
  assert.strictEqual(Number(collected[0].small_dollar_amount), stored.small_dollar_amount);
  assert.strictEqual(collected[0].fec_candidate_id, stored.fec_candidate_id);
  assert.strictEqual(collected[0].fec_cycle, stored.fec_cycle);
  assert.notStrictEqual(collected[0].small_donor_basis, "no FEC match");
  assert.strictEqual(Number(collected[0].fec_receipts), 6407861.5);
  assert.strictEqual(Number(collected[0].small_dollar_amount), 300560.04);
  assert.strictEqual(collected[0].fec_candidate_id, "H8NJ03073");

  resetBulkSummaries();
  fs.writeFileSync(CACHE_PATH, JSON.stringify({
    P000034: {
      fec_candidate_id: "H8NJ03073",
      fec_cycle: 2024,
      fec_receipts: 1,
      small_dollar_amount: 1,
    },
  }));
  setBulkFetch(async (url) => {
    if (String(url).includes("candidate_summary_2028")) {
      return { ok: false, status: 404, text: async () => "" };
    }
    return { ok: true, status: 200, text: async () => summaryCsv(5000, 250) };
  });
  await loadBulkSummaries({ refresh: true });
  const fresh = await loadSmallDollarTotals(
    { bioguide_id: "P000034", chamber: "House", name: "Frank Pallone, Jr." },
    { refresh: false },
  );
  assert.strictEqual(fresh.fec_receipts, 5000);
  assert.strictEqual(fresh.small_dollar_amount, 250);
  assert.strictEqual(fresh.fec_cycle, 2026);

  resetBulkSummaries();
  setBulkFetch(null);
  console.log("fec download tests passed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
