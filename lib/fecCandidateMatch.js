// Supplement roster FEC IDs with an exact candidate-file match.
// A match requires the same office, state, and district, plus the same last
// name and a matching first name. Ambiguous or partial matches are rejected.

"use strict";

function officeLetter(chamber) {
  const value = String(chamber || "").toLowerCase();
  if (value.startsWith("sen")) return "S";
  if (value.startsWith("house") || value.startsWith("rep")) return "H";
  return null;
}

function tokens(value) {
  return String(value || "").toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter(Boolean);
}

function candidateNameParts(name) {
  const text = String(name || "");
  if (text.includes(",")) {
    const [last, first] = text.split(",");
    return { last: tokens(last), first: tokens(first) };
  }
  const parts = tokens(text);
  return { last: parts.slice(-1), first: parts.slice(0, -1) };
}

function namesMatch(memberName, candidateName) {
  const member = tokens(memberName);
  const candidate = candidateNameParts(candidateName);
  if (!member.length || !candidate.last.length || !candidate.first.length) return false;
  const last = member[member.length - 1];
  const first = member[0];
  return candidate.last.length === 1 && candidate.last[0] === last && candidate.first[0] === first;
}

function districtKey(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "00";
  return digits.padStart(2, "0");
}

function matchCandidate(member, candidates) {
  const office = officeLetter(member.chamber);
  const state = String(member.state || "").toUpperCase();
  const district = office === "S" ? "00" : districtKey(member.district);
  if (!office || !state || !member.name) return null;
  const hits = (candidates || []).filter((candidate) => (
    String(candidate.office || "").toUpperCase() === office
    && String(candidate.state || "").toUpperCase() === state
    && districtKey(candidate.district) === district
    && namesMatch(member.name, candidate.name)
  ));
  const ids = [...new Set(hits.map((candidate) => candidate.id).filter(Boolean))];
  return ids.length === 1 ? ids[0] : null;
}

function parseCandidateMaster(text) {
  const rows = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const cols = line.split("|");
    if (cols.length < 7 || !/^[HSP][0-9A-Z]{8}$/.test(cols[0])) continue;
    rows.push({
      id: cols[0],
      name: cols[1],
      office: cols[5],
      state: cols[4],
      district: cols[6],
    });
  }
  return rows;
}

module.exports = { matchCandidate, parseCandidateMaster, namesMatch };
