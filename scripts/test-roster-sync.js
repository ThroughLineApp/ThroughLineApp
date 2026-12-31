const assert = require("assert");
const { planPoliticianSync } = require("../lib/syncLegislators");
const { servedOn } = require("../lib/refreshVotes");
const { isFormerMember } = require("../lib/serviceLabel");
const { matchCandidate } = require("../lib/fecCandidateMatch");

const roster = [{
  id: { bioguide: "H001082", lis: "S442" },
  name: { first: "Kevin", last: "Hern", official_full: "Kevin Hern" },
  terms: [{ type: "sen", start: "2027-01-03", end: "2033-01-03", state: "OK", party: "Republican" }],
}];

const plan = planPoliticianSync(roster, [
  { id: "hern", bioguide_id: "H001082", is_current: true },
  { id: "gone", bioguide_id: "G000585", is_current: true },
]);
assert.strictEqual(plan.updates[0].served_until, "2033-01-03");
assert.strictEqual(planPoliticianSync(roster, [
  { id: "hern", bioguide_id: "H001082", is_current: true, party: "D", chamber: "Senate", state: "OK" },
]).updates[0].party, "R");
assert.strictEqual(planPoliticianSync(roster, [
  { id: "other", bioguide_id: "X000000", name: "Kevin Hern", is_current: true, party: "R" },
]).inserts[0].bioguide_id, "H001082");
assert.strictEqual(plan.updates[0].is_current, undefined);
assert.strictEqual(plan.departures[0].bioguide_id, "G000585");
assert.strictEqual(isFormerMember({ is_current: true, served_until: "2027-01-03" }), false);
assert.strictEqual(servedOn({
  is_current: true,
  served_from: "2026-11-30",
  served_until: "2027-01-03",
  service_terms: [{ chamber: "Senate", start: "2026-11-30", end: "2027-01-03" }],
}, "2027-01-04", "senate"), true);
assert.strictEqual(servedOn({
  is_current: true,
  service_terms: [
    { chamber: "House", start: "2025-01-03", end: "2026-11-27" },
    { chamber: "Senate", start: "2026-11-30", end: "2027-01-03" },
  ],
}, "2026-12-01", "house"), false);
assert.strictEqual(plan.departures[0].served_until_provisional, true);
assert.ok(plan.departures[0].served_until <= new Date().toISOString().slice(0, 10));
assert.strictEqual(planPoliticianSync(roster, [
  { id: "gone", bioguide_id: "G000585", is_current: true, served_until: "2028-01-03" },
], { historical: [{ id: { bioguide: "G000585" }, terms: [{ end: "2026-07-11" }] }], today: "2026-12-30" }).departures[0].served_until, "2026-07-11");
assert.strictEqual(servedOn({
  is_current: false,
  service_terms: [{ chamber: "Senate", start: "2021-01-03", end: "2026-07-11" }],
}, "2026-07-20", "senate"), false);

assert.strictEqual(matchCandidate(
  { name: "Darline Graham", chamber: "Senate", state: "SC" },
  [{ id: "S6SC04437", name: "GRAHAM, DARLINE", office: "S", state: "SC", district: "00" }],
), "S6SC04437");
assert.strictEqual(matchCandidate(
  { name: "Darline Graham", chamber: "Senate", state: "SC" },
  [
    { id: "S6SC04437", name: "GRAHAM, DARLINE", office: "S", state: "SC", district: "00" },
    { id: "S6SC09999", name: "GRAHAM, DARLINE", office: "S", state: "SC", district: "00" },
  ],
), null);
assert.strictEqual(matchCandidate(
  { name: "Darline Graham", chamber: "Senate", state: "SC" },
  [{ id: "H6SC00001", name: "GRAHAM, DARLINE", office: "H", state: "SC", district: "01" }],
), null);

const fs = require("fs");
const path = require("path");
const rosterRows = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "legislators-current.json"), "utf8"));
let switched = 0;
for (const row of rosterRows) {
  const terms = row.terms || [];
  if (terms.length < 2) continue;
  const latest = terms[terms.length - 1];
  const previous = [...terms].reverse().find((term) => term.type !== latest.type);
  if (!previous?.end) continue;
  switched += 1;
  const politician = {
    is_current: true,
    service_terms: terms.map((term) => ({
      chamber: term.type === "sen" ? "Senate" : "House",
      start: term.start,
      end: term.end,
    })),
  };
  const day = new Date(`${previous.end}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  const chamber = previous.type === "sen" ? "senate" : "house";
  assert.strictEqual(servedOn(politician, day.toISOString().slice(0, 10), chamber), false, row.id.bioguide);
}
assert.ok(switched >= 45, `expected at least 45 chamber changes, found ${switched}`);

const { mergeMemberUpdates } = require("../lib/syncLegislators");
const { convertedCommitteeOwner, allVerifiedCandidateIds } = require("../lib/fecTotals");
const first = mergeMemberUpdates([
  { id: "m", chamber: "House" },
  { id: "m", fec_candidate_id: "H0VA07133", fec_candidate_ids: ["H0VA07133", "H2VA07196"] },
]);
const second = mergeMemberUpdates([
  ...first,
  { id: "m", fec_candidate_ids: ["H0VA07133"] },
]);
assert.deepStrictEqual(second[0].fec_candidate_ids.sort(), ["H0VA07133", "H2VA07196"]);
assert.strictEqual(second[0].fec_candidate_id, "H0VA07133");
assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-09-14").bioguide_id, "B001328");
assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-09-15"), null);
assert.ok(allVerifiedCandidateIds({ bioguide_id: "B001328", chamber: "House", fec_candidate_id: "H6GA13062" }).includes("H6GA13062"));

async function twoSyncs() {
  const { syncPoliticiansFromRoster } = require("../lib/syncLegislators");
  const roster = require("../public/legislators-current.json");
  const politicians = roster.map((row, index) => {
    const term = (row.terms || [])[row.terms.length - 1] || {};
    return {
      id: `p${index}`,
      bioguide_id: row.id.bioguide,
      name: row.name.official_full || row.name.last,
      is_current: true,
      chamber: term.type === "sen" ? "Senate" : "House",
      state: term.state,
      district: term.district ?? null,
      served_from: row.terms[0]?.start || null,
      served_until: term.end || null,
      served_until_provisional: false,
      service_terms: [],
      lis_id: row.id.lis || null,
      fec_candidate_id: (row.id.fec || [])[0] || null,
      fec_candidate_ids: [...(row.id.fec || [])],
      url: term.url || null,
    };
  });
  const hern = politicians.find((row) => row.bioguide_id === "H001082");
  hern.fec_candidate_ids = [...new Set([...(hern.fec_candidate_ids || []), "H2VA07196"])];
  const supabase = {
    from(table) {
      const state = { filters: [] };
      const query = {
        select() { return query; },
        range(from, to) {
          const rows = table === "politicians" ? politicians.slice(from, to + 1) : [];
          return Promise.resolve({ data: rows, error: null });
        },
        order() { return query; },
        limit() { return Promise.resolve({ data: [], error: null }); },
        eq(column, value) { state.filters.push([column, value]); return query; },
        update(patch) {
          const filters = [];
          const chain = {
            eq(column, value) {
              filters.push([column, value]);
              return chain;
            },
            then(resolve) {
              const row = politicians.find((item) => filters.every(([column, value]) => item[column] === value));
              if (row) Object.assign(row, patch);
              return Promise.resolve({ error: null }).then(resolve);
            },
          };
          return chain;
        },
        insert() { return Promise.resolve({ error: null }); },
      };
      return query;
    },
  };
  await syncPoliticiansFromRoster(supabase, roster, []);
  const afterFirst = [...(hern.fec_candidate_ids || [])].sort();
  await syncPoliticiansFromRoster(supabase, roster, []);
  assert.deepStrictEqual([...(hern.fec_candidate_ids || [])].sort(), afterFirst);
  assert.ok(hern.fec_candidate_ids.includes("H2VA07196"));
}

twoSyncs().then(() => {
  console.log("roster sync tests passed");
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
