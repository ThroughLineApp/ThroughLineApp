// Shared vote refresh for the daily cron and the manual backfill script.
//
// House: Congress.gov house-vote API. Each member row includes a bioguide id.
// Senate: Congress.gov does not publish Senate roll calls. The job reads the
// Senate LIS XML feed (name, state, party) and matches politicians already in
// the database. LegiScan is only called if that feed fails.
//
// Rows are written to throughline_events, which is what the live feed reads.
// bill_votes is still updated so the donor-alignment job can see positions,
// but it is not the start-date watermark. The watermark is the latest
// throughline_events.vote_date at or after 2026-05-01.
//
// Donor names come from pac_donors. Issue tags are looked up once per bill
// and cached. The optional LLM fallback runs only when the rules find no
// tag and the bill_issue_tags table can store the result.

"use strict";

const { classifyDonation } = require("./donorIndustries");
const { canonicalBillKey, tagBills, supabaseBillTagCache } = require("./billTags");
const { plainStoredShortTitle, splitVoteTitle } = require("./voteTitle");
const { normalizeCongressBillUrl } = require("./billLinks");

const HOUSE_LIST = "https://api.congress.gov/v3/house-vote";
const SENATE_MENU = "https://www.senate.gov/legislative/LIS/roll_call_lists";
const SENATE_VOTES = "https://www.senate.gov/legislative/LIS/roll_call_votes";
const LEGISCAN = "https://api.legiscan.com/";

const VOTE_FLOOR = "2026-05-01";
const VOTE_LOOKBACK_DAYS = 14;
const DEFAULT_DONORS_PER_POLITICIAN = 5;
// Leave this much of the cron budget for Congress.gov bill tagging.
// Tagging used to be skipped when fewer than 8 seconds remained, and a
// skipped lookup was not written to bill_issue_tags. The roll was still
// marked imported, so the next run never tagged that bill.
const TAG_RESERVE_MS = 15000;
const TAG_CATCHUP_BILLS = 4;
const COMMITTEE_ID = /^C\d{8}$/i;

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const BILL_SLUGS = {
  HR: "house-bill",
  S: "senate-bill",
  HRES: "house-resolution",
  SRES: "senate-resolution",
  HJRES: "house-joint-resolution",
  SJRES: "senate-joint-resolution",
  HCONRES: "house-concurrent-resolution",
  SCONRES: "senate-concurrent-resolution",
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function congressForDate(date) {
  const year = date.getUTCFullYear();
  return {
    congress: Math.floor((year - 1789) / 2) + 1,
    session: year % 2 === 1 ? 1 : 2,
    year,
  };
}

function yearForSession(congress, session) {
  const startYear = 1789 + (Number(congress) - 1) * 2;
  return Number(session) === 1 ? startYear : startYear + 1;
}

function sessionsToScan(since, now) {
  const start = congressForDate(since);
  const end = congressForDate(now);
  const out = [];
  for (let congress = start.congress; congress <= end.congress; congress++) {
    const first = congress === start.congress ? start.session : 1;
    const last = congress === end.congress ? end.session : 2;
    for (let session = first; session <= last; session++) out.push({ congress, session });
  }
  return out;
}

function floorDate() {
  return new Date(`${VOTE_FLOOR}T00:00:00Z`);
}

function lookbackDate(latestEventDate) {
  if (!latestEventDate) return null;
  const parsed = latestEventDate instanceof Date
    ? latestEventDate
    : new Date(`${String(latestEventDate).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getTime() - VOTE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
}

function floorRefreshSince(explicitSince, latestEventDate) {
  const floor = floorDate();
  let candidate = null;
  if (explicitSince instanceof Date && !Number.isNaN(explicitSince.getTime())) {
    candidate = explicitSince;
  } else if (latestEventDate instanceof Date && !Number.isNaN(latestEventDate.getTime())) {
    candidate = latestEventDate;
  } else if (latestEventDate) {
    const parsed = new Date(`${String(latestEventDate).slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) candidate = parsed;
  }
  if (!candidate || candidate < floor) return floor;
  return candidate;
}

function parseLooseDate(value, yearHint) {
  if (!value) return null;
  const trimmed = String(value).trim();
  const short = trimmed.match(/^(\d{1,2})-([A-Za-z]{3})$/);
  if (short) {
    const month = MONTHS[short[2].toLowerCase()];
    const year = Number(yearHint);
    if (month == null || !year) return null;
    return new Date(Date.UTC(year, month, Number(short[1])));
  }
  const direct = new Date(trimmed);
  if (!Number.isNaN(direct.getTime())) return direct;
  const cleaned = trimmed.replace(/,/g, " ").replace(/\s+/g, " ");
  const again = new Date(cleaned);
  return Number.isNaN(again.getTime()) ? null : again;
}

function dateOnly(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const text = String(value || "").trim();
  const iso = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : null;
}

// House legislative dates are America/New_York calendar dates. A UTC timestamp
// after 7pm Eastern falls on the next UTC day, so vote_date must not use UTC.
function legislativeDate(value) {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const clerk = String(value || "").trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (clerk) {
    const month = MONTHS[clerk[2].toLowerCase()];
    if (month == null) return null;
    return `${clerk[3]}-${String(month + 1).padStart(2, "0")}-${String(Number(clerk[1])).padStart(2, "0")}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return dateOnly(value);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function legislativeNoon(day) {
  return day ? `${day}T16:00:00.000Z` : null;
}

function legislationCodeOnly(value) {
  return /^(HR|S|HRES|SRES|HJRES|SJRES|HCONRES|SCONRES)\s+\d+$/i.test(String(value || "").trim());
}

function daysBetweenDates(donationDate, voteDate) {
  const start = Date.parse(`${donationDate}T00:00:00Z`);
  const end = Date.parse(`${voteDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.round((end - start) / 86400000);
}

function safeUrl(url) {
  return String(url || "").split("?")[0];
}

function isCommitteeId(value) {
  return COMMITTEE_ID.test(String(value || "").trim());
}

function realPacName(pacName) {
  const name = String(pacName || "").replace(/\s+/g, " ").trim();
  if (!name || isCommitteeId(name)) return null;
  return name;
}

function normalizeHowVoted(position) {
  const value = String(position || "").trim().toLowerCase();
  if (value === "yea" || value === "aye" || value === "yes" || value === "y") return "Yea";
  if (value === "nay" || value === "no" || value === "n") return "Nay";
  return null;
}

function houseVoteId(congress, session, number) {
  return `congressgov-house-${congress}-${session}-${number}`;
}

// Older House imports stored Voteview roll-call IDs such as RH1190373.
// Congress and roll number identify the vote; the session is not in that ID,
// and House roll numbers do not repeat inside one Congress.
function rollCallIdAliases(id) {
  const raw = String(id || "").trim();
  const aliases = [];
  const voteview = raw.match(/^(?:voteview[-:]?)?R([HS])(\d{3})(\d{3,4})$/i);
  if (voteview) {
    const congress = Number(voteview[2]);
    const number = Number(voteview[3]);
    const prefix = voteview[1].toUpperCase() === "H" ? "congressgov-house" : "senate-lis";
    aliases.push(`${prefix}-${congress}-1-${number}`, `${prefix}-${congress}-2-${number}`);
  }
  const govtrack = raw.match(/^(\d+)-(house|senate)-(\d+)$/i);
  if (govtrack) {
    const prefix = govtrack[2].toLowerCase() === "house" ? "congressgov-house" : "senate-lis";
    aliases.push(`${prefix}-${govtrack[1]}-1-${govtrack[3]}`, `${prefix}-${govtrack[1]}-2-${govtrack[3]}`);
  }
  return aliases;
}

function rememberImportedRollCall(seenIds, id) {
  if (!id || !(seenIds instanceof Set)) return;
  seenIds.add(id);
  for (const alias of rollCallIdAliases(id)) seenIds.add(alias);
}

function houseListPageState(voteCount, page) {
  const hitPageCap = page === 15 && voteCount === 250;
  return {
    hitPageCap,
    done: voteCount < 250 || page === 15,
  };
}

function senateVoteId(congress, session, number) {
  return `senate-lis-${congress}-${session}-${number}`;
}

function contributionScore(amount, daysBetween) {
  const dollars = Number(amount);
  if (!Number.isFinite(dollars) || dollars <= 0) return null;
  const age = Number.isFinite(Number(daysBetween)) ? Math.max(0, Number(daysBetween)) : 0;
  const score = Math.log10(dollars + 1) * 0.55 - age / 900;
  return Math.max(0.1, Math.round(score * 10) / 10);
}

function legislationParts(value) {
  const text = String(value || "")
    .toUpperCase()
    .replace(/\./g, " ")
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bH\s+CON\s+RES\b/g, "HCONRES")
    .replace(/\bS\s+CON\s+RES\b/g, "SCONRES")
    .replace(/\bH\s+J\s+RES\b/g, "HJRES")
    .replace(/\bS\s+J\s+RES\b/g, "SJRES")
    .replace(/\bH\s+RES\b/g, "HRES")
    .replace(/\bS\s+RES\b/g, "SRES")
    .replace(/\bH\s+R\b/g, "HR");
  const match = text.match(/\b(HCONRES|SCONRES|HJRES|SJRES|HRES|SRES|HR|S)\s*(\d+)\b/);
  if (!match) return null;
  return { type: match[1], number: String(Number(match[2])) };
}

function ordinal(n) {
  const value = Number(n);
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  const mod10 = value % 10;
  if (mod10 === 1) return `${value}st`;
  if (mod10 === 2) return `${value}nd`;
  if (mod10 === 3) return `${value}rd`;
  return `${value}th`;
}

function billFields({ congress, legislation, issue, sourceUrl }) {
  const parsed = legislationParts(legislation) || legislationParts(issue);
  const fallbackId = String(issue || legislation || "").trim() || null;
  const fallbackLink = normalizeCongressBillUrl(sourceUrl) || null;
  if (!parsed || !congress || !BILL_SLUGS[parsed.type]) {
    return { bill_id: fallbackId, bill_link: fallbackLink };
  }
  const built = `https://www.congress.gov/bill/${ordinal(congress)}-congress/${BILL_SLUGS[parsed.type]}/${parsed.number}`;
  return {
    bill_id: `${parsed.type} ${parsed.number}`,
    bill_link: normalizeCongressBillUrl(built),
  };
}

function preferDonationDate(current, incoming) {
  const a = dateOnly(current);
  const b = dateOnly(incoming);
  if (!a) return b ? incoming : current;
  if (!b) return current;
  return b > a ? incoming : current;
}

function collapseDonorRows(rows) {
  const byKey = new Map();
  for (const row of rows || []) {
    const politicianId = row?.politician_id;
    const pacId = String(row?.pac_id || "").trim().toUpperCase();
    if (!politicianId || !pacId) continue;
    const key = `${politicianId}|${pacId}`;
    const name = realPacName(row.pac_name);
    const amount = Number(row.total_amount);
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        politician_id: politicianId,
        pac_id: pacId,
        pac_name: name,
        total_amount: safeAmount,
        latest_date: row.latest_date || null,
        dimension: row.dimension || null,
        catcode: row.catcode || null,
        org_type: row.org_type || null,
      });
      continue;
    }
    existing.pac_name = existing.pac_name || name;
    existing.total_amount = Math.max(existing.total_amount, safeAmount);
    existing.latest_date = preferDonationDate(existing.latest_date, row.latest_date);
    existing.dimension = existing.dimension || row.dimension || null;
    existing.catcode = existing.catcode || row.catcode || null;
    existing.org_type = existing.org_type || row.org_type || null;
  }
  return [...byKey.values()];
}

function topDonorsByPolitician(rows, limit = DEFAULT_DONORS_PER_POLITICIAN) {
  const grouped = new Map();
  for (const row of collapseDonorRows(rows)) {
    if (!grouped.has(row.politician_id)) grouped.set(row.politician_id, []);
    grouped.get(row.politician_id).push(row);
  }
  const cap = Number(limit);
  const unlimited = !Number.isFinite(cap) || cap <= 0;
  const out = new Map();
  for (const [politicianId, list] of grouped) {
    list.sort((a, b) => {
      const classified = (classifyDonation(b) ? 1 : 0) - (classifyDonation(a) ? 1 : 0);
      if (classified) return classified;
      const name = (b.pac_name ? 1 : 0) - (a.pac_name ? 1 : 0);
      if (name) return name;
      const dated = (dateOnly(b.latest_date) ? 1 : 0) - (dateOnly(a.latest_date) ? 1 : 0);
      if (dated) return dated;
      const amount = (Number(b.total_amount) || 0) - (Number(a.total_amount) || 0);
      if (amount) return amount;
      return String(a.pac_id).localeCompare(String(b.pac_id));
    });
    out.set(politicianId, unlimited ? list : list.slice(0, cap));
  }
  return out;
}

function eventKey(row) {
  return `${row.politician_id}|${row.donor_name}|${row.source_url}`;
}

function dedupeEventRows(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows || []) {
    if (!row?.politician_id || !row?.donor_name || !row?.source_url) continue;
    const key = eventKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function pairVotesWithDonors(votes, donorsByPolitician) {
  const donors = donorsByPolitician instanceof Map ? donorsByPolitician : new Map();
  const rows = [];
  for (const vote of votes || []) {
    const howVoted = normalizeHowVoted(vote?.vote_position || vote?.how_voted);
    const voteDate = legislativeDate(vote?.voted_at || vote?.vote_date);
    if (!howVoted || !vote?.politician_id || !vote?.source_url || !voteDate) continue;
    const sourceUrl = normalizeCongressBillUrl(vote.source_url) || vote.source_url;
    const bills = billFields({
      congress: vote.congress,
      legislation: vote.legislation || vote.bill_id,
      issue: vote.issue,
      sourceUrl,
    });
    for (const donor of donors.get(vote.politician_id) || []) {
      const pacId = String(donor.pac_id || "").trim().toUpperCase();
      if (!pacId) continue;
      const donationDate = dateOnly(donor.latest_date);
      const days = donationDate ? daysBetweenDates(donationDate, voteDate) : null;
      const dimension = classifyDonation(donor);
      rows.push({
        politician_id: vote.politician_id,
        donor_name: pacId,
        donor_pac_name: realPacName(donor.pac_name),
        donor_industry: dimension,
        donation_amount: Number.isFinite(Number(donor.total_amount)) ? Number(donor.total_amount) : null,
        donation_date: donationDate,
        bill_name: String(vote.bill_title || "Roll call vote").slice(0, 500),
        bill_id: bills.bill_id,
        bill_link: bills.bill_link,
        vote_date: voteDate,
        days_between: days,
        days_before_vote: days != null && days >= 0 ? days : null,
        how_voted: howVoted,
        dimension,
        issue_tags: Array.isArray(vote.issue_tags) ? vote.issue_tags.filter(Boolean) : [],
        corruption_contribution: contributionScore(donor.total_amount, days),
        source_votes: vote.source_votes || null,
        source_donations: "fec",
        source_url: sourceUrl,
        data_quality: "verified",
        confidence_score: 75,
        vote_type: "roll_call",
      });
    }
  }
  return dedupeEventRows(rows);
}

function selectRollCalls(votes, { maxHouse = 8, maxSenate = 4, seenIds = new Set() } = {}) {
  const seen = new Set();
  const pending = (votes || [])
    .filter((vote) => vote && vote.id && vote.date instanceof Date && !Number.isNaN(vote.date.getTime()))
    .filter((vote) => {
      if (seenIds.has(vote.id) || seen.has(vote.id)) return false;
      seen.add(vote.id);
      return true;
    })
    .sort((a, b) => a.date - b.date || String(a.chamber).localeCompare(String(b.chamber)) || (Number(a.number) || 0) - (Number(b.number) || 0));
  const selected = [];
  let house = 0;
  let senate = 0;
  let moreRemaining = false;
  for (const vote of pending) {
    const chamber = vote.chamber === "senate" ? "senate" : "house";
    if (chamber === "house" && house >= maxHouse) {
      moreRemaining = true;
      break;
    }
    if (chamber === "senate" && senate >= maxSenate) {
      moreRemaining = true;
      break;
    }
    selected.push(vote);
    if (chamber === "house") house += 1;
    else senate += 1;
  }
  if (selected.length < pending.length) moreRemaining = true;
  return { selected, moreRemaining };
}

async function fetchJson(url, { pauseMs = 0, retries = 1 } = {}) {
  if (pauseMs) await sleep(pauseMs);
  let lastError = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const response = await fetch(url, { headers: { "User-Agent": "Throughline/1.0" } });
    if (response.status === 429 && attempt < retries) {
      const retryAfter = Number(response.headers.get("retry-after")) || 2;
      await sleep(Math.min(retryAfter, 5) * 1000);
      continue;
    }
    if (!response.ok) {
      lastError = new Error(`HTTP ${response.status} for ${safeUrl(url)}`);
      if (attempt < retries && response.status >= 500) {
        await sleep(1000);
        continue;
      }
      throw lastError;
    }
    return response.json();
  }
  throw lastError || new Error("request failed");
}

async function fetchText(url) {
  const response = await fetch(url, { headers: { "User-Agent": "Throughline/1.0" } });
  if (response.status === 429) {
    await sleep(2000);
    const again = await fetch(url, { headers: { "User-Agent": "Throughline/1.0" } });
    if (!again.ok) throw new Error(`HTTP ${again.status} for ${safeUrl(url)}`);
    return again.text();
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${safeUrl(url)}`);
  return response.text();
}

function xmlTag(block, name) {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!match) return "";
  return match[1]
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function xmlBlocks(xml, tagName) {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)</${tagName}>`, "gi");
  const blocks = [];
  let match;
  while ((match = re.exec(xml))) blocks.push(match[1]);
  return blocks;
}

function asList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (Array.isArray(value.results)) return value.results;
  if (Array.isArray(value.members)) return value.members;
  if (typeof value === "object") return Object.values(value);
  return [];
}

function coversSince(voteDate, since) {
  return voteDate.getTime() + 24 * 60 * 60 * 1000 > since.getTime();
}

function houseVotesFromList(json) {
  const raw = json?.houseRollCallVotes
    || json?.houseRollCallVote
    || (Array.isArray(json?.houseVote) ? json.houseVote : null)
    || json?.votes
    || [];
  return asList(raw).map((item) => ({
    congress: Number(item.congress),
    session: Number(item.sessionNumber ?? item.session),
    number: Number(item.rollCallNumber ?? item.voteNumber ?? item.number),
    date: parseLooseDate(item.startDate || item.date || item.updateDate),
    legislation: [item.legislationType, item.legislationNumber].filter(Boolean).join(" ") || null,
  })).filter((item) => item.congress && item.session && item.number && item.date);
}

function houseMembersFromPayload(json) {
  const container = json?.houseRollCallVoteMemberVotes || json || {};
  return {
    question: container.voteQuestion || null,
    date: parseLooseDate(container.startDate),
    members: asList(container.results || container.members).map((member) => ({
      bioguide: String(member.bioguideID || member.bioguideId || member.bioguide || "").toUpperCase(),
      position: member.voteCast || member.vote || null,
    })).filter((member) => member.bioguide && member.position),
  };
}

function parseSenateMenu(xml, yearHint) {
  const year = xmlTag(xml, "congress_year") || yearHint;
  return xmlBlocks(xml, "vote").map((block) => ({
    number: Number(xmlTag(block, "vote_number")),
    date: parseLooseDate(xmlTag(block, "vote_date"), year),
    question: xmlTag(block, "question") || null,
    title: xmlTag(block, "title") || null,
    issue: xmlTag(block, "issue") || null,
  })).filter((vote) => vote.number && vote.date);
}

function parseSenateMembers(xml) {
  const votedAt = parseLooseDate(xmlTag(xml, "vote_date"));
  const title = xmlTag(xml, "vote_title") || xmlTag(xml, "question") || null;
  return {
    votedAt,
    title,
    members: xmlBlocks(xml, "member").map((block) => ({
      lis: String(xmlTag(block, "lis_member_id") || "").toUpperCase(),
      bioguide: String(xmlTag(block, "bioguide_id") || "").toUpperCase(),
      position: xmlTag(block, "vote_cast"),
    })).filter((member) => (member.lis || member.bioguide) && member.position),
  };
}

function parseHouseClerkMembers(xml) {
  const members = [];
  const blocks = String(xml || "").split(/<recorded-vote>/i).slice(1);
  for (const block of blocks) {
    const id = (block.match(/name-id="([A-Z]\d{6})"/i) || [])[1];
    const vote = (block.match(/<vote>([^<]+)<\/vote>/i) || [])[1];
    if (id && vote) members.push({ bioguide: id.toUpperCase(), position: vote.trim() });
  }
  return members;
}

function parseHouseClerkMeta(xml) {
  const text = String(xml || "");
  const tag = (name) => {
    const match = text.match(new RegExp(`<${name}[^>]*>([^<]+)</${name}>`, "i"));
    return match ? match[1].trim() : null;
  };
  return {
    members: parseHouseClerkMembers(text),
    actionDate: legislativeDate(tag("action-date")),
    question: tag("vote-question"),
    legislation: tag("legis-num"),
    description: tag("vote-desc"),
  };
}

function titleDay(row) {
  return legislativeDate(row?.date || row?.updateDate) || null;
}

// A later Senate substitute can replace the bill text. Use the latest title
// whose date is on or before the House vote, not a title published afterward.
function titleOnOrBeforeVote(titles, voteDate) {
  const day = legislativeDate(voteDate);
  if (!day) return null;
  const eligible = (titles || [])
    .map((row) => ({ title: String(row?.title || "").trim(), day: titleDay(row), type: String(row?.titleType || "") }))
    .filter((row) => row.title && row.day && row.day <= day && !legislationCodeOnly(row.title) && !/portion/i.test(row.type));
  if (!eligible.length) return null;
  eligible.sort((a, b) => a.day.localeCompare(b.day));
  const latest = eligible[eligible.length - 1].day;
  const sameDay = eligible.filter((row) => row.day === latest);
  const short = sameDay.find((row) => /short title/i.test(row.type));
  return (short || sameDay[sameDay.length - 1]).title;
}

function chooseHouseVoteTitle({ clerkDescription, titles, currentTitle, voteDate } = {}) {
  const clerk = String(clerkDescription || "").trim();
  if (clerk && !legislationCodeOnly(clerk)) return clerk;
  const dated = titleOnOrBeforeVote(titles, voteDate);
  if (dated) return dated;
  const current = String(currentTitle || "").trim();
  return current || null;
}

function latestCongressShortTitle(titles) {
  const rows = (titles || [])
    .map((row) => ({
      title: String(row?.title || "").trim(),
      day: titleDay(row) || "",
      type: String(row?.titleType || ""),
    }))
    .filter((row) => (
      row.title
      && /short title|popular title/i.test(row.type)
      && !/portion/i.test(row.type)
      && !legislationCodeOnly(row.title)
    ));
  if (!rows.length) return null;
  rows.sort((a, b) => a.day.localeCompare(b.day));
  return rows[rows.length - 1].title;
}

function cardShortTitleFrom(value, billId) {
  const stored = plainStoredShortTitle(value);
  if (stored) return stored;
  const split = splitVoteTitle({ billTitle: value, rawName: value, billId });
  return plainStoredShortTitle(split.shortTitle);
}

// Card headings stay plain and follow the same vote-time order as the official
// title: clerk description, then the Congress.gov short title dated on or
// before the vote, then the current short title.
function chooseCardShortTitle({
  clerkDescription,
  titles,
  currentTitle,
  currentShortTitle,
  voteDate,
  billId,
} = {}) {
  const clerk = String(clerkDescription || "").trim();
  if (clerk && !legislationCodeOnly(clerk)) {
    const plain = cardShortTitleFrom(clerk, billId);
    if (plain) return plain;
  }
  const dated = titleOnOrBeforeVote(titles, voteDate);
  if (dated) {
    const plain = cardShortTitleFrom(dated, billId);
    if (plain) return plain;
  }
  const currentShort = String(currentShortTitle || latestCongressShortTitle(titles) || "").trim();
  if (currentShort) {
    const plain = cardShortTitleFrom(currentShort, billId);
    if (plain) return plain;
  }
  const current = String(currentTitle || "").trim();
  if (current) {
    const plain = cardShortTitleFrom(current, billId);
    if (plain) return plain;
  }
  return cardShortTitleFrom(billId, billId) || "Recorded vote";
}

function billRecordShortTitle({ titles, currentTitle, billId } = {}) {
  const latest = latestCongressShortTitle(titles);
  return chooseCardShortTitle({
    titles,
    currentShortTitle: latest,
    currentTitle,
    billId,
  });
}

async function fetchCongressBillTitle(congress, legislation, apiKey, voteDate) {
  if (!apiKey || !congress || !legislation) return null;
  const { parseBill } = require("./billTags");
  const parsed = parseBill({ congress, legislation });
  if (!parsed) return null;
  const key = encodeURIComponent(apiKey);
  const root = `https://api.congress.gov/v3/bill/${parsed.congress}/${parsed.type}/${parsed.number}`;
  let titles = [];
  try {
    const listed = await fetchJson(`${root}/titles?format=json&limit=250&api_key=${key}`, { pauseMs: 120 });
    titles = Array.isArray(listed?.titles) ? listed.titles : [];
  } catch (_) {
    titles = [];
  }
  const dated = titleOnOrBeforeVote(titles, voteDate);
  if (dated) return dated;
  const json = await fetchJson(`${root}?format=json&api_key=${key}`, { pauseMs: 120 });
  const title = String(json?.bill?.title || "").trim();
  return title || null;
}

async function resolveHouseVoteTitle({ clerkDescription, congress, legislation, voteDate, apiKey }) {
  const clerk = String(clerkDescription || "").trim();
  if (clerk && !legislationCodeOnly(clerk)) return clerk;
  try {
    return await fetchCongressBillTitle(congress, legislation, apiKey, voteDate);
  } catch (_) {
    return null;
  }
}

function servedOn(politician, votedAt, chamber) {
  const day = dateOnly(votedAt instanceof Date ? votedAt : new Date(votedAt));
  if (!day) return false;
  const terms = Array.isArray(politician?.service_terms) ? politician.service_terms : [];
  if (!terms.length) {
    const start = dateOnly(politician?.served_from);
    const end = dateOnly(politician?.served_until);
    if (start && day < start) return false;
    if (end && day > end && politician?.is_current !== true) return false;
    return true;
  }
  const want = String(chamber || "").toLowerCase();
  const latest = terms[terms.length - 1];
  return terms.some((term) => {
    const termChamber = String(term.chamber || "").toLowerCase();
    if (want && termChamber && !termChamber.startsWith(want.slice(0, 3)) && termChamber !== want) return false;
    const start = dateOnly(term.start);
    const end = dateOnly(term.end);
    if (start && day < start) return false;
    if (end && day > end) {
      const latestTerm = term === latest;
      if (!(latestTerm && politician?.is_current === true)) return false;
    }
    return true;
  });
}

async function listHouse(apiKey, since, log) {
  const summary = { votes: [], errors: [], moreRemaining: false };
  if (!apiKey) {
    summary.errors.push("CONGRESS_API_KEY is not set");
    return summary;
  }
  const sessions = sessionsToScan(since, new Date());
  for (const { congress, session } of sessions) {
    let offset = 0;
    for (let page = 0; page < 16; page++) {
      const url = `${HOUSE_LIST}/${congress}/${session}?format=json&limit=250&offset=${offset}&api_key=${encodeURIComponent(apiKey)}`;
      let json;
      try {
        json = await fetchJson(url, { pauseMs: page === 0 ? 0 : 150 });
      } catch (err) {
        summary.errors.push(`house list ${congress}/${session}: ${err.message}`);
        log(`house list ${congress}/${session} failed: ${err.message}`);
        break;
      }
      const votes = houseVotesFromList(json);
      if (!votes.length) {
        const count = json?.pagination?.count;
        if (count) {
          summary.errors.push(`house list ${congress}/${session}: unrecognized JSON keys ${Object.keys(json).join(",")}`);
        }
        break;
      }
      for (const vote of votes) {
        if (!coversSince(vote.date, since)) continue;
        summary.votes.push({
          id: houseVoteId(vote.congress, vote.session, vote.number),
          chamber: "house",
          date: vote.date,
          number: vote.number,
          congress: vote.congress,
          session: vote.session,
          legislation: vote.legislation,
        });
      }
      // Congress.gov returns House roll calls oldest first. A page whose oldest
      // vote is before `since` can still have later votes on the next page.
      // coversSince already drops votes before `since`.
      const pageState = houseListPageState(votes.length, page);
      if (pageState.hitPageCap) summary.moreRemaining = true;
      if (pageState.done) break;
      offset += 250;
    }
  }
  return summary;
}

async function fetchHouseVote(vote, apiKey) {
  const members = [];
  let question = null;
  let votedAt = vote.date;
  const year = yearForSession(vote.congress, vote.session);
  const clerkUrls = [
    `https://clerk.house.gov/evs/${year}/roll${String(vote.number).padStart(3, "0")}.xml`,
    `https://clerk.house.gov/evs/${year}/roll${vote.number}.xml`,
  ];
  let clerkDate = null;
  let clerkLegislation = null;
  let clerkDescription = null;
  for (const clerkUrl of clerkUrls) {
    try {
      const xml = await fetchText(clerkUrl);
      const clerk = parseHouseClerkMeta(xml);
      if (clerk.members.length) {
        members.push(...clerk.members);
        if (clerk.question) question = clerk.question;
        if (clerk.actionDate) clerkDate = clerk.actionDate;
        if (clerk.legislation) clerkLegislation = clerk.legislation;
        if (clerk.description) clerkDescription = clerk.description;
        break;
      }
    } catch (_) {
      // Fall through to the Congress.gov member list, which also carries bioguide ids.
    }
  }
  if (!members.length) {
    for (let offset = 0; offset < 1000; offset += 250) {
      const url = `${HOUSE_LIST}/${vote.congress}/${vote.session}/${vote.number}/members?format=json&limit=250&offset=${offset}&api_key=${encodeURIComponent(apiKey)}`;
      const json = await fetchJson(url, { pauseMs: 150 });
      const parsed = houseMembersFromPayload(json);
      if (parsed.question) question = parsed.question;
      if (parsed.date) votedAt = parsed.date;
      members.push(...parsed.members);
      if (parsed.members.length < 250) break;
    }
  }
  if (!members.length) throw new Error("no member votes returned");
  const legislation = vote.legislation || clerkLegislation;
  const voteDay = clerkDate || legislativeDate(votedAt);
  const resolved = await resolveHouseVoteTitle({
    clerkDescription,
    congress: vote.congress,
    legislation,
    voteDate: voteDay,
    apiKey,
  });
  const title = (resolved || question || legislation || `House vote ${vote.number}`).slice(0, 500);
  const sourceUrl = `https://www.congress.gov/votes/house/${vote.congress}/${vote.session}/${vote.number}`;
  return members.map((member) => ({
    bioguide_id: member.bioguide,
    govtrack_vote_id: vote.id,
    bill_title: title,
    vote_position: member.position,
    voted_at: legislativeNoon(voteDay) || votedAt.toISOString(),
    source_url: sourceUrl,
    congress: vote.congress,
    legislation,
    issue: null,
    source_votes: "congress.gov",
  }));
}

async function listSenate(since, log) {
  const summary = { votes: [], errors: [], menuOk: false, moreRemaining: false };
  const sessions = sessionsToScan(since, new Date());
  for (const { congress, session } of sessions) {
    const menuUrl = `${SENATE_MENU}/vote_menu_${congress}_${session}.xml`;
    try {
      const xml = await fetchText(menuUrl);
      const year = yearForSession(congress, session);
      const votes = parseSenateMenu(xml, year);
      for (const vote of votes) {
        if (!coversSince(vote.date, since)) continue;
        summary.votes.push({
          id: senateVoteId(congress, session, vote.number),
          chamber: "senate",
          date: vote.date,
          number: vote.number,
          congress,
          session,
          question: vote.question,
          title: vote.title,
          issue: vote.issue,
        });
      }
      summary.menuOk = true;
    } catch (err) {
      summary.errors.push(`senate menu ${congress}/${session}: ${err.message}`);
      log(`senate menu ${congress}/${session} failed: ${err.message}`);
    }
  }
  return summary;
}

async function fetchSenateVote(vote) {
  const padded = String(vote.number).padStart(5, "0");
  const sourceUrl = `${SENATE_VOTES}/vote${vote.congress}${vote.session}/vote_${vote.congress}_${vote.session}_${padded}.xml`;
  const xml = await fetchText(sourceUrl);
  const parsed = parseSenateMembers(xml);
  if (!parsed.members.length) throw new Error("no member votes returned");
  const title = (parsed.title || vote.title || vote.question || `Senate vote ${vote.number}`).slice(0, 500);
  const votedAt = (parsed.votedAt || vote.date).toISOString();
  await sleep(100);
  return parsed.members.map((member) => ({
    lis: member.lis || null,
    bioguide_id: member.bioguide || null,
    govtrack_vote_id: vote.id,
    bill_title: title,
    vote_position: member.position,
    voted_at: votedAt,
    source_url: sourceUrl,
    congress: vote.congress,
    legislation: vote.issue,
    issue: vote.issue,
    source_votes: "senate_lis",
  }));
}

async function legiscan(apiKey, op, params) {
  const query = new URLSearchParams({ key: apiKey, op, ...params });
  const json = await fetchJson(`${LEGISCAN}?${query.toString()}`, { pauseMs: 1100, retries: 1 });
  if (json?.status && json.status !== "OK") {
    throw new Error(`LegiScan ${op} returned ${json.status}`);
  }
  return json;
}

function legiscanState(person) {
  const district = String(person.district || "");
  const match = district.match(/^([A-Za-z]{2})(?:\b|-|$)/);
  return match ? match[1].toUpperCase() : "";
}

async function fetchSenateLegiscan(apiKey, since, maxVotes, seenIds, log) {
  const summary = {
    source: "legiscan",
    reason: "Senate LIS feed failed; LegiScan fallback",
    listed: 0,
    fetched: 0,
    rows: [],
    errors: [],
    voteIds: [],
  };
  if (!apiKey) {
    summary.errors.push("LEGISCAN_API_KEY is not set");
    return summary;
  }
  try {
    const sessionList = await legiscan(apiKey, "getSessionList", { state: "US" });
    const sessions = asList(sessionList.sessions).filter((session) => {
      const start = Number(session.year_start);
      const end = Number(session.year_end || session.year_start);
      return end >= since.getUTCFullYear() && start <= new Date().getUTCFullYear();
    });
    const session = sessions.sort((a, b) => Number(b.year_end) - Number(a.year_end))[0];
    if (!session?.session_id) throw new Error("no current US session");

    const peopleJson = await legiscan(apiKey, "getSessionPeople", { id: String(session.session_id) });
    const people = new Map();
    for (const person of asList(peopleJson.sessionpeople || peopleJson.people)) {
      if (!person.people_id) continue;
      people.set(Number(person.people_id), {
        bioguide: String(person.bioguide_id || person.bioguide || "").toUpperCase(),
        lis: String(person.lis_id || person.lis || "").toUpperCase(),
        role: person.role,
      });
    }

    const master = await legiscan(apiKey, "getMasterList", { id: String(session.session_id) });
    const sinceDay = since.toISOString().slice(0, 10);
    const bills = asList(master.masterlist)
      .filter((bill) => bill.bill_id && String(bill.status_date || bill.last_action_date || "") >= sinceDay)
      .sort((a, b) => String(a.status_date).localeCompare(String(b.status_date)))
      .slice(0, 4);

    const rollCalls = [];
    for (const bill of bills) {
      const detail = await legiscan(apiKey, "getBill", { id: String(bill.bill_id) });
      const votes = asList(detail?.bill?.votes).filter((vote) => {
        const chamber = String(vote.chamber || "").toUpperCase();
        const date = parseLooseDate(vote.date);
        return (chamber === "S" || chamber.includes("SENATE")) && date && date >= since;
      });
      for (const vote of votes) {
        rollCalls.push({
          id: vote.roll_call_id,
          date: parseLooseDate(vote.date),
          title: vote.desc || bill.title || bill.number,
          legislation: bill.number || null,
        });
      }
    }
    const selected = rollCalls
      .filter((vote) => vote.id && vote.date && !seenIds.has(`legiscan-senate-${vote.id}`))
      .sort((a, b) => a.date - b.date)
      .slice(0, Math.min(maxVotes, 4));
    summary.listed = selected.length;

    for (const vote of selected) {
      const detail = await legiscan(apiKey, "getRollcall", { id: String(vote.id) });
      const cast = asList(detail?.roll_call?.votes);
      if (!cast.length) throw new Error(`roll call ${vote.id} had no votes`);
      const voteId = `legiscan-senate-${vote.id}`;
      const sourceUrl = `https://legiscan.com/US/rollcall/${vote.id}`;
      for (const item of cast) {
        const person = people.get(Number(item.people_id));
        if (!person || String(person.role || "").toLowerCase().startsWith("rep")) continue;
        summary.rows.push({
          bioguide_id: person.bioguide || null,
          lis: person.lis || null,
          govtrack_vote_id: voteId,
          bill_title: String(vote.title || `Senate vote ${vote.id}`).slice(0, 500),
          vote_position: item.vote_text || null,
          voted_at: vote.date.toISOString(),
          source_url: sourceUrl,
          congress: null,
          legislation: vote.legislation,
          issue: vote.legislation,
          source_votes: "legiscan",
        });
      }
      summary.voteIds.push(voteId);
      summary.fetched += 1;
    }
  } catch (err) {
    summary.errors.push(`legiscan: ${err.message}`);
    log(`legiscan fallback failed: ${err.message}`);
  }
  return summary;
}

async function latestVoteDate(supabase) {
  const { data, error } = await supabase
    .from("throughline_events")
    .select("vote_date")
    .gte("vote_date", VOTE_FLOOR)
    .not("vote_date", "is", null)
    .order("vote_date", { ascending: false })
    .limit(1);
  if (error) throw new Error(`throughline_events read failed: ${error.message}`);
  const raw = data?.[0]?.vote_date;
  if (!raw) return null;
  const parsed = new Date(`${String(raw).slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function fillSeenIds(supabase, since, seenIds) {
  const from = dateOnly(new Date(since.getTime() - 36 * 60 * 60 * 1000));
  for (let offset = 0; offset < 20000; offset += 1000) {
    const { data, error } = await supabase
      .from("roll_call_imports")
      .select("govtrack_vote_id")
      .gte("vote_date", from)
      .range(offset, offset + 999);
    if (error) {
      throw new Error(`roll_call_imports read failed: ${error.message}. Run supabase/throughline_events_vote_refresh.sql in the Supabase SQL editor.`);
    }
    for (const row of data || []) {
      rememberImportedRollCall(seenIds, row.govtrack_vote_id);
    }
    if (!data || data.length < 1000) break;
  }
  seenIds.seeded = true;
  return seenIds;
}

async function ensureSeenIds(supabase, since, seenIds) {
  if (seenIds instanceof Set && seenIds.seeded) return seenIds;
  const ids = seenIds instanceof Set ? seenIds : new Set();
  return fillSeenIds(supabase, since, ids);
}

async function loadPoliticians(supabase) {
  const { data, error } = await supabase
    .from("politicians")
    .select("id, bioguide_id, name, state, party, chamber, lis_id, served_from, served_until, service_terms, is_current");
  if (error) throw new Error(`politicians read failed: ${error.message}`);
  const byBioguide = new Map();
  const byLis = new Map();
  for (const row of data || []) {
    if (row.bioguide_id && row.bioguide_id !== "NONE") {
      byBioguide.set(String(row.bioguide_id).toUpperCase(), row);
    }
    if (row.lis_id) byLis.set(String(row.lis_id).toUpperCase(), row);
  }
  return { byBioguide, byLis };
}

async function loadPacDonors(supabase) {
  const pageSize = 1000;
  const rows = [];
  for (let offset = 0; offset < 250000; offset += pageSize * 6) {
    const batch = [];
    for (let i = 0; i < 6; i++) {
      const from = offset + i * pageSize;
      batch.push(
        supabase
          .from("pac_donors")
          .select("politician_id, pac_id, pac_name, total_amount, latest_date, dimension, catcode, org_type, recipient_fec_candidate_id")
          .range(from, from + pageSize - 1),
      );
    }
    const results = await Promise.all(batch);
    let short = false;
    for (const result of results) {
      if (result.error) throw new Error(`pac_donors read failed: ${result.error.message}`);
      rows.push(...(result.data || []));
      if (!result.data || result.data.length < pageSize) short = true;
    }
    if (short) break;
  }
  return rows;
}

function senatorMatch(indexes, member, votedAt) {
  const byLis = indexes?.byLis || new Map();
  const byBioguide = indexes?.byBioguide || new Map();
  const lis = String(member?.lis || "").toUpperCase();
  const bioguide = String(member?.bioguide || member?.bioguide_id || "").toUpperCase();
  const row = (lis && byLis.get(lis)) || (bioguide && byBioguide.get(bioguide)) || null;
  if (!row) return null;
  if (!servedOn(row, votedAt, "senate")) return null;
  return row;
}

function billVoteRow(row) {
  return {
    politician_id: row.politician_id,
    bioguide_id: row.bioguide_id,
    govtrack_vote_id: row.govtrack_vote_id,
    bill_title: row.bill_title,
    vote_position: row.vote_position,
    voted_at: row.voted_at,
    source_url: row.source_url,
  };
}

function congressFromVoteDate(voteDate) {
  const year = Number(String(voteDate || "").slice(0, 4));
  if (!Number.isInteger(year) || year < 1789) return null;
  return Math.floor((year - 1789) / 2) + 1;
}

// Bill identity stored on the roll marker, derived the same way event rows get it.
function rollBillColumns(row, congress) {
  if (!row) return { bill_id: null, bill_link: null, bill_name: null };
  const bills = billFields({
    congress: row.congress || congress,
    legislation: row.legislation || row.bill_id,
    issue: row.issue,
    sourceUrl: row.source_url,
  });
  return {
    bill_id: bills.bill_id || null,
    bill_link: bills.bill_link || null,
    bill_name: row.bill_title || row.bill_name || null,
  };
}

async function loadRollImports(supabase, from) {
  const rows = [];
  for (let offset = 0; offset < 20000; offset += 500) {
    const { data, error } = await supabase
      .from("roll_call_imports")
      .select("govtrack_vote_id, vote_date, source_url, bill_id, bill_link, bill_name")
      .gte("vote_date", from)
      .order("vote_date", { ascending: true })
      .order("govtrack_vote_id", { ascending: true })
      .range(offset, offset + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return rows;
}

// Rolls imported before bill columns existed have no stored bill. Resolve them
// one vote date at a time through the vote_date index, and save the result on
// the roll so later runs do not read throughline_events again.
async function fillMissingRollBills(supabase, rolls, log) {
  // A roll whose events carry no bill id is marked with bill_name only, so it is not looked up again.
  const missing = (rolls || []).filter((roll) => roll && roll.source_url && !roll.bill_id && !roll.bill_name);
  if (!missing.length) return 0;
  const byDate = new Map();
  for (const roll of missing) {
    const day = dateOnly(roll.vote_date);
    if (!day) continue;
    if (!byDate.has(day)) byDate.set(day, []);
    byDate.get(day).push(roll);
  }
  let filled = 0;
  for (const [day, dayRolls] of byDate) {
    const byUrl = new Map();
    // Senate events can carry the next calendar day as vote_date.
    const nextDay = new Date(`${day}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const days = [day, nextDay.toISOString().slice(0, 10)];
    for (const eventDay of days) {
      for (let offset = 0; offset < 100000; offset += 1000) {
        const { data, error } = await supabase
          .from("throughline_events")
          .select("source_url, bill_id, bill_link, bill_name")
          .eq("vote_date", eventDay)
          .order("id", { ascending: true })
          .range(offset, offset + 999);
        if (error) throw new Error(error.message);
        for (const row of data || []) {
          if (row.source_url && !byUrl.has(row.source_url)) byUrl.set(row.source_url, row);
        }
        if (!data || data.length < 1000) break;
        if (dayRolls.every((roll) => byUrl.has(roll.source_url))) break;
      }
      if (dayRolls.every((roll) => byUrl.has(roll.source_url))) break;
    }
    for (const roll of dayRolls) {
      const bill = byUrl.get(roll.source_url);
      if (!bill) continue;
      roll.bill_id = bill.bill_id || null;
      roll.bill_link = bill.bill_link || null;
      roll.bill_name = bill.bill_name || (bill.bill_id ? null : "Roll call vote");
      if (bill.bill_id) filled += 1;
      const saved = await supabase
        .from("roll_call_imports")
        .update({ bill_id: roll.bill_id, bill_link: roll.bill_link, bill_name: roll.bill_name })
        .eq("govtrack_vote_id", roll.govtrack_vote_id);
      if (saved.error) log(`could not store bill for ${roll.govtrack_vote_id}: ${saved.error.message}`);
    }
  }
  return filled;
}

// One bill sample per imported roll, using the bill stored on the roll.
function billSamplesFromRolls(rolls) {
  const samples = [];
  const seen = new Set();
  for (const roll of rolls || []) {
    if (!roll?.bill_id) continue;
    const congress = congressFromVoteDate(roll.vote_date);
    const key = canonicalBillKey({
      congress,
      bill_id: roll.bill_id,
      bill_link: roll.bill_link,
      bill_name: roll.bill_name,
    });
    if (!key || seen.has(key)) continue;
    seen.add(key);
    samples.push({
      congress,
      bill_id: roll.bill_id,
      bill_link: roll.bill_link,
      bill_name: roll.bill_name,
    });
  }
  return samples;
}

async function tagMissingRecentBills(supabase, cache, { congressApiKey, anthropicApiKey, log, limit }) {
  if (!congressApiKey || cache.state.disabled) return { checked: 0, tagged: 0 };
  // Scan every imported roll from the vote floor, not the refresh lookback.
  // The lookback is about 14 days, so an older bill that failed tagging would
  // otherwise never be checked again.
  const from = VOTE_FLOOR;
  let rolls;
  try {
    rolls = await loadRollImports(supabase, from);
    await fillMissingRollBills(supabase, rolls, log);
  } catch (err) {
    log(`untagged bill catch-up skipped: ${err.message}`);
    return { checked: 0, tagged: 0 };
  }
  const samples = billSamplesFromRolls(rolls);
  const seen = new Set(samples.map((sample) => canonicalBillKey(sample)).filter(Boolean));
  const known = await cache.readCache([...seen]);
  const missing = samples.filter((sample) => {
    const row = known.get(canonicalBillKey(sample));
    return !row || !plainStoredShortTitle(row.short_title);
  }).slice(0, limit || TAG_CATCHUP_BILLS);
  if (!missing.length) return { checked: seen.size, tagged: 0 };
  const tagged = await tagBills(missing, {
    readCache: (keys) => cache.readCache(keys),
    writeCache: (row) => cache.writeCache(row),
    congressApiKey,
    llmEnabled: () => (cache.state.disabled ? null : (anthropicApiKey || null)),
    pauseMs: 120,
    log,
  });
  return { checked: seen.size, tagged: tagged.stats.fetched };
}

function issueTagColumnMissing(message) {
  return /issue_tags/i.test(message || "") && /column|schema cache|does not exist|could not find/i.test(message || "");
}

function withoutIssueTags(rows) {
  return (rows || []).map((row) => {
    const copy = { ...row };
    delete copy.issue_tags;
    return copy;
  });
}

async function upsertRows(supabase, table, rows, onConflict) {
  let upserted = 0;
  const errors = [];
  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) {
      const hint = /no unique|on conflict|roll_call_imports|schema cache/i.test(error.message)
        ? " Run supabase/throughline_events_vote_refresh.sql in the Supabase SQL editor, then run this again."
        : "";
      errors.push(`${error.message}${hint}`);
    } else {
      upserted += chunk.length;
    }
  }
  return { upserted, errors };
}

async function refreshVotes({
  supabase,
  congressApiKey,
  legiscanApiKey,
  since = null,
  seenIds = null,
  donorsByPolitician = null,
  maxDonorsPerPolitician = DEFAULT_DONORS_PER_POLITICIAN,
  maxHouse = 8,
  maxSenate = 4,
  budgetMs = 0,
  allowSkip = false,
  anthropicApiKey = process.env.ANTHROPIC_API_KEY || null,
  log = () => {},
} = {}) {
  if (!supabase) throw new Error("supabase client is required");
  const explicit = since instanceof Date && !Number.isNaN(since.getTime()) ? since : null;
  const stored = explicit ? null : await latestVoteDate(supabase);
  const start = explicit
    ? floorRefreshSince(explicit, null)
    : floorRefreshSince(null, lookbackDate(stored));
  const ids = await ensureSeenIds(supabase, start, seenIds);
  const deadline = budgetMs > 0 ? Date.now() + budgetMs : 0;
  log(`refreshing votes since ${start.toISOString().slice(0, 10)} (floor ${VOTE_FLOOR}, house cap ${maxHouse}, senate cap ${maxSenate}, donors per member ${maxDonorsPerPolitician > 0 ? maxDonorsPerPolitician : "all"})`);

  const { byBioguide, byLis } = await loadPoliticians(supabase);
  const houseList = await listHouse(congressApiKey, start, log);
  const senateList = await listSenate(start, log);
  let legiscanSummary = null;
  if (!senateList.menuOk) {
    log("Senate LIS feed failed; trying LegiScan");
    legiscanSummary = await fetchSenateLegiscan(legiscanApiKey, start, maxSenate, ids, log);
  }

  const { selected, moreRemaining: capped } = selectRollCalls(
    [...houseList.votes, ...senateList.votes],
    { maxHouse, maxSenate, seenIds: ids },
  );
  let moreRemaining = capped || houseList.moreRemaining || senateList.moreRemaining;
  const houseErrors = houseList.errors.slice();
  const senateErrors = senateList.errors.concat(legiscanSummary?.errors || []);
  const memberRows = legiscanSummary?.rows ? legiscanSummary.rows.slice() : [];
  const completed = [];
  for (const voteId of legiscanSummary?.voteIds || []) {
    const sample = (legiscanSummary?.rows || []).find((row) => row.govtrack_vote_id === voteId);
    if (!sample) continue;
    completed.push({
      govtrack_vote_id: voteId,
      vote_date: legislativeDate(sample.voted_at),
      source_url: sample.source_url,
      ...rollBillColumns(sample, sample.congress),
    });
  }
  const skipped = [];
  let houseFetched = 0;
  let senateFetched = legiscanSummary?.fetched || 0;

  for (const vote of selected) {
    if (deadline && Date.now() > deadline - TAG_RESERVE_MS) {
      moreRemaining = true;
      log("stopping roll-call fetches so newly imported bills can still be tagged");
      break;
    }
    try {
      const detailed = vote.chamber === "senate"
        ? await fetchSenateVote(vote)
        : await fetchHouseVote(vote, congressApiKey);
      memberRows.push(...detailed);
      completed.push({
        govtrack_vote_id: vote.id,
        vote_date: legislativeDate(vote.date),
        source_url: detailed[0]?.source_url || null,
        ...rollBillColumns(detailed[0], vote.congress),
        bill_key: canonicalBillKey({
          congress: vote.congress,
          legislation: detailed[0]?.legislation || vote.legislation || vote.issue,
          issue: detailed[0]?.issue || vote.issue,
        }),
      });
      if (vote.chamber === "senate") senateFetched += 1;
      else houseFetched += 1;
    } catch (err) {
      const message = `${vote.chamber} ${vote.congress}/${vote.session}/${vote.number}: ${err.message}`;
      if (vote.chamber === "senate") senateErrors.push(message);
      else houseErrors.push(message);
      log(message);
      if (allowSkip) {
        ids.add(vote.id);
        skipped.push(vote.id);
        continue;
      }
      moreRemaining = true;
      break;
    }
  }

  const matched = [];
  let unmatched = 0;
  for (const row of memberRows) {
    const chamber = String(row.govtrack_vote_id || "").includes("senate") || row.lis ? "senate" : "house";
    const politician = row.bioguide_id
      ? byBioguide.get(String(row.bioguide_id).toUpperCase())
      : senatorMatch({ byLis, byBioguide }, { lis: row.lis, bioguide: row.bioguide_id }, row.voted_at);
    if (!politician?.id || !politician.bioguide_id || politician.bioguide_id === "NONE" || !servedOn(politician, row.voted_at, chamber)) {
      unmatched += 1;
      continue;
    }
    matched.push({
      ...row,
      politician_id: politician.id,
      bioguide_id: politician.bioguide_id,
    });
  }

  const seenMembers = new Set();
  const uniqueVotes = [];
  for (const row of matched) {
    const key = `${row.govtrack_vote_id}|${row.bioguide_id}`;
    if (seenMembers.has(key)) continue;
    seenMembers.add(key);
    uniqueVotes.push(row);
  }

  let donorIndex = donorsByPolitician instanceof Map ? donorsByPolitician : null;
  let donorError = null;
  const donorPromise = !donorIndex && uniqueVotes.length
    ? loadPacDonors(supabase)
      .then(async (rows) => {
        const { data: members } = await supabase.from("politicians").select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids");
        const byId = new Map((members || []).map((member) => [member.id, member]));
        const { donorVerifiedForMember } = require("./donorAttribution");
        return topDonorsByPolitician(rows.filter((row) => donorVerifiedForMember(row, byId.get(row.politician_id))), maxDonorsPerPolitician);
      })
      .catch((err) => {
        donorError = err;
        return null;
      })
    : null;
  let billTagStats = { unique: 0, unkeyed: 0, cacheHits: 0, fetched: 0, llmCalls: 0, failed: 0 };
  const taggedKeys = new Set();
  let tagCacheReady = false;
  if (uniqueVotes.length) {
    try {
      const cache = supabaseBillTagCache(supabase);
      // Always look up an uncached bill. A title-only tag is not written to
      // bill_issue_tags, and the matched feed joins that table.
      const tagged = await tagBills(uniqueVotes, {
        readCache: (keys) => cache.readCache(keys),
        writeCache: (row) => cache.writeCache(row),
        congressApiKey: congressApiKey || null,
        llmEnabled: () => (cache.state.disabled ? null : (anthropicApiKey || null)),
        pauseMs: 120,
        log,
      });
      billTagStats = tagged.stats;
      if (cache.state.disabled) {
        log("bill_issue_tags is missing; tags are not cached and the LLM fallback is off. Run supabase/bill_issue_tags.sql.");
      } else {
        tagCacheReady = true;
      }
      const stored = cache.state.disabled ? new Map() : await cache.readCache([...tagged.byKey.keys()]);
      for (const vote of uniqueVotes) {
        const key = canonicalBillKey(vote);
        vote.issue_tags = key ? (tagged.byKey.get(key)?.issue_tags || []) : [];
        if (key && stored.has(key)) taggedKeys.add(key);
      }
      const catchup = await tagMissingRecentBills(supabase, cache, {
        since: start,
        congressApiKey,
        anthropicApiKey,
        log,
        limit: TAG_CATCHUP_BILLS,
      });
      billTagStats.catchup = catchup;
    } catch (err) {
      log(`bill tagging skipped: ${err.message}`);
    }
  }
  if (donorPromise) donorIndex = await donorPromise;
  if (donorError) throw donorError;
  const eventRows = pairVotesWithDonors(uniqueVotes, donorIndex || new Map());
  const billRows = uniqueVotes.map(billVoteRow);

  let eventWrite = { upserted: 0, errors: [] };
  let billWrite = { upserted: 0, errors: [] };
  if (eventRows.length) {
    eventWrite = await upsertRows(
      supabase,
      "throughline_events",
      eventRows,
      "politician_id,donor_name,source_url",
    );
    if (eventWrite.errors.some(issueTagColumnMissing)) {
      log("throughline_events.issue_tags is missing; wrote votes without tags. Run supabase/bill_issue_tags.sql.");
      eventWrite = await upsertRows(
        supabase,
        "throughline_events",
        withoutIssueTags(eventRows),
        "politician_id,donor_name,source_url",
      );
    }
  }
  if (!eventWrite.errors.length && billRows.length) {
    billWrite = await upsertRows(
      supabase,
      "bill_votes",
      billRows,
      "govtrack_vote_id,bioguide_id",
    );
  }
  // Do not mark a roll imported until its bill is in bill_issue_tags.
  // Otherwise the next refresh skips the roll and the bill stays untagged.
  const markers = completed.filter((row) => {
    if (!row.govtrack_vote_id || !row.vote_date) return false;
    if (!row.bill_key || !congressApiKey || !tagCacheReady) return true;
    return taggedKeys.has(row.bill_key);
  });
  if (markers.length < completed.filter((row) => row.govtrack_vote_id && row.vote_date).length) {
    moreRemaining = true;
    log("left untagged roll calls unmarked so the next refresh can tag them");
  }
  let markerWrite = { upserted: 0, errors: [] };
  if (!eventWrite.errors.length && !billWrite.errors.length && markers.length) {
    // bill_key is only used above to decide whether the roll is tagged.
    const markerRows = markers.map(({ bill_key, ...row }) => row);
    markerWrite = await upsertRows(supabase, "roll_call_imports", markerRows, "govtrack_vote_id");
  }
  if (!eventWrite.errors.length && !billWrite.errors.length && !markerWrite.errors.length) {
    for (const row of markers) rememberImportedRollCall(ids, row.govtrack_vote_id);
  }

  const summary = {
    since: start.toISOString(),
    floor: VOTE_FLOOR,
    donorsPerPolitician: maxDonorsPerPolitician > 0 ? maxDonorsPerPolitician : null,
    moreRemaining,
    skipped,
    house: {
      source: "congress.gov",
      listed: houseList.votes.length,
      rollCalls: houseFetched,
      errors: houseErrors,
    },
    senate: {
      source: senateList.menuOk ? "senate.gov LIS XML" : (legiscanSummary?.source || "senate.gov LIS XML"),
      reason: senateList.menuOk ? "Congress.gov has no Senate roll-call endpoint" : legiscanSummary?.reason,
      listed: senateList.votes.length + (legiscanSummary?.listed || 0),
      rollCalls: senateFetched,
      errors: senateErrors,
    },
    unmatchedMembers: unmatched,
    billTags: billTagStats,
    upserted: billWrite.upserted,
    eventsUpserted: eventWrite.upserted,
    errors: eventWrite.errors.concat(billWrite.errors, markerWrite.errors),
  };
  log(`upserted ${eventWrite.upserted} throughline_events and ${billWrite.upserted} bill_votes; house roll calls ${houseFetched}; senate roll calls ${senateFetched}`);
  return summary;
}

module.exports = {
  VOTE_FLOOR,
  VOTE_LOOKBACK_DAYS,
  DEFAULT_DONORS_PER_POLITICIAN,
  refreshVotes,
  latestVoteDate,
  loadPacDonors,
  sessionsToScan,
  yearForSession,
  floorRefreshSince,
  lookbackDate,
  houseVoteId,
  rollCallIdAliases,
  rememberImportedRollCall,
  houseListPageState,
  parseSenateMenu,
  parseSenateMembers,
  parseHouseClerkMembers,
  parseHouseClerkMeta,
  legislativeDate,
  legislationCodeOnly,
  fetchCongressBillTitle,
  chooseHouseVoteTitle,
  chooseCardShortTitle,
  billRecordShortTitle,
  titleOnOrBeforeVote,
  resolveHouseVoteTitle,
  houseVotesFromList,
  houseMembersFromPayload,
  senatorMatch,
  servedOn,
  normalizeHowVoted,
  realPacName,
  collapseDonorRows,
  topDonorsByPolitician,
  pairVotesWithDonors,
  dedupeEventRows,
  selectRollCalls,
  billFields,
  congressFromVoteDate,
  billSamplesFromRolls,
  fillMissingRollBills,
  TAG_RESERVE_MS,
};
