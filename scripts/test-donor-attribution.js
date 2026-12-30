const assert = require("assert");
const { convertedCommitteeOwner } = require("../lib/fecTotals");

assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-07-16").candidate_id, "H6GA13062");
assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-09-14").bioguide_id, "B001328");
assert.strictEqual(convertedCommitteeOwner("C00901157", "2026-09-15"), null);
assert.strictEqual(convertedCommitteeOwner("C00000000", "2026-07-16"), null);

console.log("donor attribution tests passed");
