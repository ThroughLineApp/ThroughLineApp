const assert = require("assert");
const { convertedCommitteeOwner } = require("../lib/fecTotals");

assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-07-16").candidate_id, "H6GA13062");
assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-09-14").bioguide_id, "B001328");
assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-09-15"), null);
assert.strictEqual(convertedCommitteeOwner("C00000000", "2026-07-16"), null);
assert.strictEqual(convertedCommitteeOwner("C00901157", null), null);
assert.strictEqual(convertedCommitteeOwner("C00901157", ""), null);

const { donorVerifiedForMember } = require("../lib/donorAttribution");
const shontel = { bioguide_id: "B001313", chamber: "House", fec_candidate_id: "H2OH11169", fec_candidate_ids: ["H2OH11169"] };
assert.strictEqual(donorVerifiedForMember({ recipient_fec_candidate_id: "H2OH11169" }, shontel), true);
assert.strictEqual(donorVerifiedForMember({ recipient_fec_candidate_id: "S6OH00163" }, shontel), false);
assert.strictEqual(donorVerifiedForMember({ recipient_fec_candidate_id: null }, shontel), false);

const { aggregate } = require("./backfill-missing-pac-donors");
const split = aggregate([
  { politician_id: "m", pac_id: "C00000001", amount: 1000, latest_date: "2024-01-01", cycle: "2024", kind: "24K", recipient_fec_candidate_id: "H2OH11169" },
  { politician_id: "m", pac_id: "C00000001", amount: 2000, latest_date: "2024-02-01", cycle: "2024", kind: "24K", recipient_fec_candidate_id: "S6OH00163" },
], new Map());
assert.strictEqual(split.length, 2);

console.log("donor attribution tests passed");
