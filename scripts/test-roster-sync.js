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
assert.strictEqual(plan.updates[0].is_current, true);
assert.strictEqual(plan.updates[0].served_until, "2033-01-03");
assert.strictEqual(plan.departures[0].bioguide_id, "G000585");
assert.strictEqual(isFormerMember({ is_current: true, served_until: "2027-01-03" }), false);
assert.strictEqual(servedOn({
  is_current: true,
  served_from: "2026-11-30",
  served_until: "2027-01-03",
  service_terms: [{ chamber: "Senate", start: "2026-11-30", end: "2027-01-03" }],
}, "2027-01-04", "senate"), true);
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

console.log("roster sync tests passed");
