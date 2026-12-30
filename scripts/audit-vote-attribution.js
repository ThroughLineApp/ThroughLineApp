// Audit stored votes against Senate LIS ids and House Clerk bioguides.
// Writes /tmp/vote-attribution-audit.json. Does not write to the database.

"use strict";

const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env.local") });
const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

function xmlTag(block, tag) {
  const match = String(block || "").match(new RegExp(`<${tag}>([^<]*)</${tag}>`, "i"));
  return match ? match[1].trim() : "";
}

async function fetchAll(table, columns) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function fetchText(url) {
  let last = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; Throughline/1.0; +https://throughline.app)",
        Accept: "application/xml,text/xml,*/*",
      },
    });
    if (response.ok) return response.text();
    last = new Error(`HTTP ${response.status} ${url}`);
    await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
  }
  throw last;
}

function lisMap() {
  const current = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "legislators-current.json"), "utf8"));
  const historical = JSON.parse(fs.readFileSync("/tmp/legislators-historical.json", "utf8"));
  const byLis = new Map();
  const byBioguide = new Map();
  for (const row of [...historical, ...current]) {
    const bioguide = row?.id?.bioguide;
    const lis = row?.id?.lis;
    if (bioguide) byBioguide.set(bioguide, row);
    if (lis && bioguide) byLis.set(String(lis).toUpperCase(), bioguide);
  }
  return { byLis, byBioguide };
}

function termsOf(row) {
  return (row?.terms || []).map((term) => ({
    chamber: term.type === "sen" ? "Senate" : "House",
    start: term.start,
    end: term.end,
    state: term.state,
    district: term.district ?? null,
  }));
}

function served(terms, day, chamber) {
  return (terms || []).some((term) => {
    if (chamber && term.chamber !== chamber) return false;
    if (term.start && day < term.start) return false;
    if (term.end && day > term.end) return false;
    return true;
  });
}

async function main() {
  const { byLis, byBioguide } = lisMap();
  const politicians = await fetchAll("politicians", "id, name, bioguide_id, chamber, slug");
  const byId = new Map(politicians.map((row) => [row.id, row]));
  const votes = await fetchAll("bill_votes", "id, politician_id, bioguide_id, vote_position, how_voted, voted_at, source_url, govtrack_vote_id");
  const senateUrls = [...new Set(votes.map((row) => row.source_url).filter((url) => /senate\.gov\/legislative\/LIS\/roll_call_votes/.test(url || "")))];
  const senateRolls = new Map();
  const fetchErrors = [];
  for (const url of senateUrls) {
    let xml;
    try {
      xml = await fetchText(url);
    } catch (err) {
      fetchErrors.push(err.message);
      continue;
    }
    const members = [];
    for (const block of xml.split(/<member>/i).slice(1)) {
      const lis = xmlTag(block, "lis_member_id").toUpperCase();
      const bioguide = byLis.get(lis) || null;
      members.push({ lis, bioguide, position: xmlTag(block, "vote_cast") });
    }
    senateRolls.set(url, members);
  }

  const mismatches = [];
  const outsideService = [];
  for (const vote of votes) {
    const politician = byId.get(vote.politician_id);
    const day = String(vote.voted_at || "").slice(0, 10);
    const roster = byBioguide.get(politician?.bioguide_id || vote.bioguide_id);
    const chamber = /senate\.gov|senate/i.test(vote.source_url || vote.govtrack_vote_id || "") ? "Senate" : "House";
    if (roster && day && !served(termsOf(roster), day, chamber)) {
      outsideService.push({
        vote_id: vote.id,
        name: politician?.name,
        bioguide: politician?.bioguide_id,
        day,
        source_url: vote.source_url,
      });
    }
    if (!senateRolls.has(vote.source_url)) continue;
    const members = senateRolls.get(vote.source_url);
    const caster = members.find((member) => member.bioguide === politician?.bioguide_id);
    if (caster) continue;
    const samePosition = members.filter((member) => member.position === (vote.vote_position || vote.how_voted));
    mismatches.push({
      vote_id: vote.id,
      stored_name: politician?.name,
      stored_bioguide: politician?.bioguide_id,
      day,
      source_url: vote.source_url,
      position: vote.vote_position || vote.how_voted,
      candidates: samePosition.map((member) => member.bioguide).filter(Boolean),
    });
  }

  const summary = {};
  for (const row of outsideService) {
    const key = `${row.name}|${row.bioguide}`;
    summary[key] = (summary[key] || 0) + 1;
  }
  const out = {
    senateRollCalls: senateUrls.length,
    fetchErrors,
    votes: votes.length,
    outsideService: outsideService.length,
    outsideByMember: summary,
    senateMismatches: mismatches.length,
    mismatchSample: mismatches.slice(0, 20),
    outsideSample: outsideService.slice(0, 20),
  };
  fs.writeFileSync("/tmp/vote-attribution-audit.json", JSON.stringify({ out, outsideService, mismatches }, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
