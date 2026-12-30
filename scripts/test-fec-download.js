// node scripts/test-fec-download.js
// A failed FEC summary download must not look like a missing candidate match.

const assert = require("assert");
const {
  loadBulkSummaries,
  loadSmallDollarTotals,
  resetBulkSummaries,
  setBulkFetch,
} = require("../lib/fecTotals");

async function run() {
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
    return {
      ok: true,
      status: 200,
      text: async () => "Cand_Id,Cand_Name,Total_Receipt,Individual_Unitemized_Contribution\nH8NJ03073,PALLONE,100,10\n",
    };
  });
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
  setBulkFetch(null);
  console.log("fec download tests passed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
