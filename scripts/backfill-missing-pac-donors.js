// Insert FEC PAC gifts for sitting House and Senate members who have no
// pac_donors rows. Existing donor rows are left unchanged.
// Run: node scripts/backfill-missing-pac-donors.js --json-out /tmp/missing-pac-donors.json

"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { classifyDonation } = require("../lib/donorIndustries");
const { causeFromCommittee } = require("../lib/pacAttribution");

const INDUSTRY_DIMENSION = {
  healthcare: "healthcare",
  labor: "economic",
  finance: "economic",
  oil_gas: "climate",
};

const NICKNAMES = {
  johnny: ["john", "johnny"],
  john: ["john", "johnny"],
  bob: ["robert", "bob", "rob"],
  rob: ["robert", "rob", "bob"],
  robert: ["robert", "rob", "bob"],
  herb: ["herbert", "herb"],
  herbert: ["herbert", "herb"],
  mike: ["mike", "michael", "james"],
  michael: ["michael", "mike"],
  bill: ["bill", "william"],
  katie: ["katie", "katherine", "kathy"],
  matt: ["matt", "matthew"],
  don: ["don", "donald"],
  donald: ["donald", "don"],
  tony: ["tony", "anthony"],
  chuck: ["chuck", "charles"],
  jim: ["jim", "james"],
  james: ["james", "jim", "mike"],
};

function norm(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SUFFIX = new Set(["jr", "sr", "ii", "iii", "iv", "mr", "mrs", "ms", "dr"]);

function tokens(value) {
  return norm(value).split(" ").filter((token) => token && !SUFFIX.has(token));
}

function firstNamesMatch(memberTokens, fecFirstTokens) {
  if (!fecFirstTokens.length) return false;
  if (fecFirstTokens.some((token) => memberTokens.includes(token))) return true;
  return memberTokens.some((token) => (NICKNAMES[token] || []).some((alias) => fecFirstTokens.includes(alias)));
}

function unzipText(zipPath) {
  const listing = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).trim().split("\n");
  return execFileSync("unzip", ["-p", zipPath, listing[0]], { encoding: "latin1", maxBuffer: 200 * 1024 * 1024 });
}

function loadCandidates(zipPaths) {
  const byId = new Map();
  for (const zipPath of zipPaths) {
    if (!fs.existsSync(zipPath)) continue;
    for (const line of unzipText(zipPath).split(/\r?\n/)) {
      const row = line.split("|");
      if (row.length < 6) continue;
      const office = row[5].trim();
      if (office !== "H" && office !== "S") continue;
      const id = row[0].trim();
      if (!byId.has(id)) byId.set(id, { id, name: row[1].trim(), state: row[4].trim(), office });
    }
  }
  return [...byId.values()];
}

function loadCommittees(zipPaths) {
  const byId = new Map();
  for (const zipPath of zipPaths) {
    if (!fs.existsSync(zipPath)) continue;
    for (const line of unzipText(zipPath).split(/\r?\n/)) {
      const row = line.split("|");
      if (row.length < 2) continue;
      const id = row[0].trim().toUpperCase();
      if (!id || byId.has(id)) continue;
      byId.set(id, {
        name: row[1].trim(),
        orgType: (row[12] || "").trim(),
        connected: (row[13] || "").trim(),
      });
    }
  }
  return byId;
}

function officeFor(member) {
  if (member.chamber === "Senate" && member.senate_votes) return "S";
  if (member.chamber === "House") return "H";
  if (member.senate_votes) return "S";
  if (member.other_votes && !member.senate_votes) return "H";
  return member.chamber === "Senate" ? "S" : "H";
}

function scoreCandidate(member, candidate) {
  const memberTokens = tokens(member.name);
  const [last, first] = candidate.name.includes(",")
    ? candidate.name.split(",", 2)
    : [candidate.name, ""];
  const lastTokens = tokens(last);
  const firstTokens = tokens(first);
  if (!memberTokens.length || !lastTokens.length) return 0;
  const lastOk = lastTokens.every((token) => memberTokens.includes(token));
  const firstOk = firstNamesMatch(memberTokens, firstTokens);
  const fecTokens = lastTokens.concat(firstTokens);
  const surname = memberTokens[memberTokens.length - 1];
  const surnameOk = lastOk
    || fecTokens.includes(surname)
    || (NICKNAMES[surname] || []).some((alias) => fecTokens.includes(alias));
  if (!surnameOk || !firstOk) return 0;
  let score = 3;
  if (lastOk) score += 2;
  if (firstOk) score += 3;
  return score;
}

const CROSSWALK = require("../data/fecCandidateIds.json");

function verifiedCandidateIds(member) {
  const { allVerifiedCandidateIds } = require("../lib/fecTotals");
  return allVerifiedCandidateIds(member);
}

function matchMember(member, candidates) {
  const candidateIds = verifiedCandidateIds(member);
  if (!candidateIds.length) return null;
  return candidateIds.map((candidateId) => candidates.find((candidate) => candidate.id === candidateId) || { id: candidateId, name: member.name });
}

async function downloadIfMissing(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) throw new Error(`FEC download failed ${response.status} for ${url}`);
  fs.writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
}

async function ensureFecFiles() {
  const files = [
    ["https://www.fec.gov/files/bulk-downloads/2024/cn24.zip", "/tmp/fec/cn24.zip"],
    ["https://www.fec.gov/files/bulk-downloads/2026/cn26.zip", "/tmp/fec/cn26.zip"],
    ["https://www.fec.gov/files/bulk-downloads/2024/cm24.zip", "/tmp/fec/cm24.zip"],
    ["https://www.fec.gov/files/bulk-downloads/2026/cm26.zip", "/tmp/fec/cm26.zip"],
    ["https://www.fec.gov/files/bulk-downloads/2024/pas224.zip", "/tmp/fec/pas224.zip"],
    ["https://www.fec.gov/files/bulk-downloads/2026/pas226.zip", "/tmp/fec/pas226.zip"],
  ];
  for (const [url, dest] of files) await downloadIfMissing(url, dest);
}

function dimensionFor(committee) {
  const inferred = causeFromCommittee({
    committeeName: committee?.name,
    connectedOrganization: committee?.connected,
  });
  return classifyDonation({
    org_type: committee?.orgType,
    dimension: INDUSTRY_DIMENSION[inferred.industry] || null,
  });
}

function loadGifts(zipPath, cycle, wanted) {
  const gifts = [];
  if (!fs.existsSync(zipPath)) return gifts;
  for (const line of unzipText(zipPath).split(/\r?\n/)) {
    const row = line.split("|");
    if (row.length < 17) continue;
    const { includePas2Row, signedAmount } = require("../lib/pacDonorTotals");
    if (!includePas2Row(row)) continue;
    const rawDate = row[13].trim();
    const { receiptDateFromImage, independentExpenditureCycle } = require("../lib/donorAttribution");
    const receipt = receiptDateFromImage(row[4]);
    const latest = rawDate.length === 8
      ? `${rawDate.slice(4, 8)}-${rawDate.slice(0, 2)}-${rawDate.slice(2, 4)}`
      : (row[5].trim() === "24E" ? receipt : null);
    if (!rawDate && row[5].trim() !== "24E") continue;
    const { electionCycle } = require("../lib/pacDonorTotals");
    const rowCycle = electionCycle(row[3], cycle) || (rawDate ? cycle : (independentExpenditureCycle(row[3], receipt) || cycle));
    let candidateId = row[16].trim().toUpperCase();
    if (!candidateId) {
      const owner = require("../lib/fecTotals").convertedCommitteeOwner(row[15], latest);
      if (!owner) continue;
      candidateId = owner.candidate_id;
    }
    const politicianId = wanted.get(candidateId);
    if (!politicianId) continue;
    const amount = signedAmount(row[5], row[14]);
    if (amount == null || amount === 0) continue;
    gifts.push({
      politician_id: politicianId,
      pac_id: row[0].trim().toUpperCase(),
      amount,
      latest_date: latest,
      cycle: rowCycle,
      kind: row[5].trim(),
      recipient_fec_candidate_id: candidateId,
      fec_transaction_id: row[17] ? row[17].trim() : null,
      fec_sub_id: row[21] ? row[21].trim() : null,
    });
  }
  return gifts;
}

function aggregate(gifts, committees) {
  const byKey = new Map();
  for (const gift of gifts) {
    const key = `${gift.politician_id}|${gift.pac_id}|${gift.cycle}|${gift.recipient_fec_candidate_id}`;
    const committee = committees.get(gift.pac_id) || {};
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        politician_id: gift.politician_id,
        pac_id: gift.pac_id,
        pac_name: committee.name || null,
        org_type: committee.orgType || null,
        total_amount: gift.amount,
        contribution_count: gift.amount > 0 ? 1 : 0,
        latest_date: gift.latest_date,
        cycle: gift.cycle,
        dimension: dimensionFor(committee),
        outside_amount: gift.kind === "24E" ? gift.amount : 0,
        party_amount: gift.kind === "24C" ? gift.amount : 0,
        direct_amount: gift.kind === "24K" || gift.kind === "24Z" || gift.kind === "22Z" ? gift.amount : 0,
        recipient_fec_candidate_id: gift.recipient_fec_candidate_id,
        fec_transaction_id: gift.fec_transaction_id,
        fec_sub_id: gift.fec_sub_id,
      });
      continue;
    }
    existing.total_amount += gift.amount;
    if (gift.kind === "24E") existing.outside_amount += gift.amount;
    else if (gift.kind === "24C") existing.party_amount += gift.amount;
    else existing.direct_amount += gift.amount;
    if (gift.amount > 0) existing.contribution_count += 1;
    if (gift.latest_date && (!existing.latest_date || gift.latest_date > existing.latest_date)) {
      existing.latest_date = gift.latest_date;
    }
  }
  const { floorAmount } = require("../lib/pacDonorTotals");
  return [...byKey.values()].map((row) => ({
    ...row,
    total_amount: floorAmount(row.total_amount),
    outside_amount: floorAmount(row.outside_amount),
    direct_amount: floorAmount(row.direct_amount),
    party_amount: floorAmount(row.party_amount),
  }));
}

async function main() {
  await ensureFecFiles();
  const members = JSON.parse(fs.readFileSync(process.argv.includes("--members")
    ? process.argv[process.argv.indexOf("--members") + 1]
    : "/tmp/missing-donor-members.json", "utf8"));
  const candidates = loadCandidates(["/tmp/fec/cn24.zip", "/tmp/fec/cn26.zip"]);
  const committees = loadCommittees(["/tmp/fec/cm24.zip", "/tmp/fec/cm26.zip"]);
  const matched = [];
  const unmatched = [];
  const wanted = new Map();
  for (const member of members) {
    const matchedCandidates = matchMember(member, candidates);
    if (!matchedCandidates) {
      unmatched.push({ name: member.name, reason: "no FEC candidate match" });
      continue;
    }
    for (const candidate of matchedCandidates) {
      matched.push({ name: member.name, politician_id: member.id, fec_candidate_id: candidate.id, fec_name: candidate.name });
      wanted.set(candidate.id, member.id);
    }
  }
  const gifts = [
    ...loadGifts("/tmp/fec/pas224.zip", "2024", wanted),
    ...loadGifts("/tmp/fec/pas226.zip", "2026", wanted),
  ];
  const rows = aggregate(gifts, committees);
  const out = process.argv.includes("--json-out")
    ? process.argv[process.argv.indexOf("--json-out") + 1]
    : "/tmp/missing-pac-donors.json";
  fs.writeFileSync(out, JSON.stringify({ matched, unmatched, rows }, null, 2));
  console.log(JSON.stringify({ matched: matched.length, unmatched: unmatched.length, rows: rows.length, out }, null, 2));
  if (unmatched.length) console.log(JSON.stringify(unmatched, null, 2));
}

if (/backfill-missing-pac-donors/.test(process.argv[1] || "")) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { matchMember, scoreCandidate, officeFor, aggregate };
