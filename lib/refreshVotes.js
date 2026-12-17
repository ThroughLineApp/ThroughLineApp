// Shared vote refresh for the daily cron and the manual catch-up script.
//
// House: Congress.gov house-vote API. Each member row includes a bioguide id.
// Senate: Congress.gov does not publish Senate roll calls. The daily job reads
// the Senate LIS XML feed (name, state, party) and matches politicians already
// in the database. LegiScan is only called if that feed fails: it has no
// "votes since date" list, and its roll calls use an internal people id.

"use strict";

const HOUSE_LIST = "https://api.congress.gov/v3/house-vote";
const SENATE_MENU = "https://www.senate.gov/legislative/LIS/roll_call_lists";
const SENATE_VOTES = "https://www.senate.gov/legislative/LIS/roll_call_votes";
const LEGISCAN = "https://api.legiscan.com/";

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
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

function safeUrl(url) {
  return String(url || "").split("?")[0];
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
  // Senate menu dates are midnight. Keep that calendar day in range until
  // the stored watermark moves past it, then skip roll calls already saved.
  return voteDate.getTime() + 24 * 60 * 60 * 1000 > since.getTime();
}

async function recentVoteIds(supabase, since) {
  const from = new Date(since.getTime() - 36 * 60 * 60 * 1000);
  const ids = new Set();
  for (let offset = 0; offset < 20000; offset += 1000) {
    const { data, error } = await supabase
      .from("bill_votes")
      .select("govtrack_vote_id")
      .gte("voted_at", from.toISOString())
      .range(offset, offset + 999);
    if (error) throw new Error(`bill_votes read failed: ${error.message}`);
    for (const row of data || []) {
      if (row.govtrack_vote_id) ids.add(row.govtrack_vote_id);
    }
    if (!data || data.length < 1000) break;
  }
  return ids;
}

async function latestVoteDate(supabase) {
  const { data, error } = await supabase
    .from("bill_votes")
    .select("voted_at")
    .not("voted_at", "is", null)
    .order("voted_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`bill_votes read failed: ${error.message}`);
  const raw = data?.[0]?.voted_at;
  return raw ? new Date(raw) : null;
}

async function loadPoliticians(supabase) {
  const { data, error } = await supabase
    .from("politicians")
    .select("id, bioguide_id, name, state, party, chamber");
  if (error) throw new Error(`politicians read failed: ${error.message}`);
  const byBioguide = new Map();
  const senators = [];
  for (const row of data || []) {
    if (row.bioguide_id && row.bioguide_id !== "NONE") {
      byBioguide.set(String(row.bioguide_id).toUpperCase(), row);
    }
    if (String(row.chamber || "").toLowerCase().includes("senate")) senators.push(row);
  }
  return { byBioguide, senators };
}

function lastNameMatches(fullName, lastName) {
  const name = String(fullName || "").toLowerCase().replace(/\./g, "").trim();
  const last = String(lastName || "").toLowerCase().replace(/\./g, "").trim();
  return Boolean(name && last && (name === last || name.endsWith(` ${last}`)));
}

function partyMatches(rowParty, memberParty) {
  const a = String(rowParty || "").toUpperCase();
  const b = String(memberParty || "").toUpperCase();
  if (!a || !b) return true;
  return a[0] === b[0];
}

function senatorMatch(senators, member) {
  const state = String(member.state || "").toUpperCase();
  const hits = senators.filter((row) => (
    lastNameMatches(row.name, member.lastName) &&
    String(row.state || "").toUpperCase() === state
  ));
  if (hits.length === 1) return hits[0];
  return hits.find((row) => partyMatches(row.party, member.party)) || null;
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
  })).filter((vote) => vote.number && vote.date);
}

function parseSenateMembers(xml) {
  const votedAt = parseLooseDate(xmlTag(xml, "vote_date"));
  const title = xmlTag(xml, "vote_title") || xmlTag(xml, "question") || null;
  return {
    votedAt,
    title,
    members: xmlBlocks(xml, "member").map((block) => ({
      lastName: xmlTag(block, "last_name"),
      state: xmlTag(block, "state"),
      party: xmlTag(block, "party"),
      position: xmlTag(block, "vote_cast"),
    })).filter((member) => member.lastName && member.state && member.position),
  };
}

async function fetchHouse(apiKey, since, maxVotes, seenIds, log) {
  const summary = { source: "congress.gov", listed: 0, fetched: 0, rows: [], errors: [] };
  if (!apiKey) {
    summary.errors.push("CONGRESS_API_KEY is not set");
    return summary;
  }
  const sessions = sessionsToScan(since, new Date());
  const found = [];
  for (const { congress, session } of sessions) {
    let offset = 0;
    for (let page = 0; page < 8; page++) {
      const url = `${HOUSE_LIST}/${congress}/${session}?format=json&limit=250&offset=${offset}&api_key=${encodeURIComponent(apiKey)}`;
      let json;
      try {
        json = await fetchJson(url, { pauseMs: page === 0 ? 0 : 150 });
      } catch (err) {
        summary.errors.push(`house list ${congress}/${session}: ${err.message}`);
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
      found.push(...votes);
      const oldest = votes.reduce((min, vote) => (vote.date < min ? vote.date : min), votes[0].date);
      if (votes.length < 250 || oldest < since) break;
      offset += 250;
    }
  }

  const selected = found
    .filter((vote) => coversSince(vote.date, since))
    .sort((a, b) => a.date - b.date || a.number - b.number)
    .filter((vote) => !seenIds.has(`congressgov-house-${vote.congress}-${vote.session}-${vote.number}`))
    .slice(0, maxVotes);
  summary.listed = selected.length;

  for (const vote of selected) {
    try {
      const members = [];
      let question = null;
      let votedAt = vote.date;
      for (let offset = 0; offset < 1000; offset += 250) {
        const url = `${HOUSE_LIST}/${vote.congress}/${vote.session}/${vote.number}/members?format=json&limit=250&offset=${offset}&api_key=${encodeURIComponent(apiKey)}`;
        const json = await fetchJson(url, { pauseMs: 150 });
        const parsed = houseMembersFromPayload(json);
        if (parsed.question) question = parsed.question;
        if (parsed.date) votedAt = parsed.date;
        members.push(...parsed.members);
        if (parsed.members.length < 250) break;
      }
      if (!members.length) throw new Error("no member votes returned");
      const voteId = `congressgov-house-${vote.congress}-${vote.session}-${vote.number}`;
      const title = (question || vote.legislation || `House vote ${vote.number}`).slice(0, 500);
      for (const member of members) {
        summary.rows.push({
          bioguide_id: member.bioguide,
          govtrack_vote_id: voteId,
          bill_title: title,
          vote_position: member.position,
          voted_at: votedAt.toISOString(),
          source_url: `https://www.congress.gov/votes/house/${vote.congress}/${vote.session}/${vote.number}`,
        });
      }
      summary.fetched += 1;
    } catch (err) {
      summary.errors.push(`house ${vote.congress}/${vote.session}/${vote.number}: ${err.message}`);
      log(`house vote ${vote.number} failed: ${err.message}`);
      break;
    }
  }
  return summary;
}

async function fetchSenateLis(since, maxVotes, seenIds, log) {
  const summary = {
    source: "senate.gov LIS XML",
    reason: "Congress.gov has no Senate roll-call endpoint",
    listed: 0,
    fetched: 0,
    rows: [],
    errors: [],
    menuOk: false,
  };
  const sessions = sessionsToScan(since, new Date());
  const found = [];
  for (const { congress, session } of sessions) {
    const menuUrl = `${SENATE_MENU}/vote_menu_${congress}_${session}.xml`;
    try {
      const xml = await fetchText(menuUrl);
      const year = congressForDate(since).year;
      found.push(...parseSenateMenu(xml, year).map((vote) => ({ ...vote, congress, session })));
      summary.menuOk = true;
    } catch (err) {
      summary.errors.push(`senate menu ${congress}/${session}: ${err.message}`);
      log(`senate menu ${congress}/${session} failed: ${err.message}`);
    }
  }
  if (!summary.menuOk) return summary;

  const selected = found
    .filter((vote) => coversSince(vote.date, since))
    .sort((a, b) => a.date - b.date || a.number - b.number)
    .filter((vote) => !seenIds.has(`senate-lis-${vote.congress}-${vote.session}-${vote.number}`))
    .slice(0, maxVotes);
  summary.listed = selected.length;

  for (const vote of selected) {
    const padded = String(vote.number).padStart(5, "0");
    const url = `${SENATE_VOTES}/vote${vote.congress}${vote.session}/vote_${vote.congress}_${vote.session}_${padded}.xml`;
    try {
      const xml = await fetchText(url);
      const parsed = parseSenateMembers(xml);
      if (!parsed.members.length) throw new Error("no member votes returned");
      const voteId = `senate-lis-${vote.congress}-${vote.session}-${vote.number}`;
      const title = (parsed.title || vote.title || vote.question || `Senate vote ${vote.number}`).slice(0, 500);
      const votedAt = (parsed.votedAt || vote.date).toISOString();
      for (const member of parsed.members) {
        summary.rows.push({
          match: member,
          govtrack_vote_id: voteId,
          bill_title: title,
          vote_position: member.position,
          voted_at: votedAt,
          source_url: url,
        });
      }
      summary.fetched += 1;
      await sleep(100);
    } catch (err) {
      summary.errors.push(`senate ${vote.congress}/${vote.session}/${vote.number}: ${err.message}`);
      log(`senate vote ${vote.number} failed: ${err.message}`);
      break;
    }
  }
  return summary;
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

async function fetchSenateLegiscan(apiKey, since, maxVotes, log) {
  const summary = {
    source: "legiscan",
    reason: "Senate LIS feed failed; LegiScan fallback",
    listed: 0,
    fetched: 0,
    rows: [],
    errors: [],
    menuOk: false,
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
        lastName: person.last_name || person.name,
        state: legiscanState(person),
        party: person.party,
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
        });
      }
    }
    const selected = rollCalls
      .filter((vote) => vote.id && vote.date)
      .sort((a, b) => a.date - b.date)
      .slice(0, Math.min(maxVotes, 4));
    summary.listed = selected.length;

    for (const vote of selected) {
      const detail = await legiscan(apiKey, "getRollcall", { id: String(vote.id) });
      const cast = asList(detail?.roll_call?.votes);
      if (!cast.length) throw new Error(`roll call ${vote.id} had no votes`);
      const voteId = `legiscan-senate-${vote.id}`;
      for (const item of cast) {
        const person = people.get(Number(item.people_id));
        if (!person || String(person.role || "").toLowerCase().startsWith("rep")) continue;
        summary.rows.push({
          match: person,
          govtrack_vote_id: voteId,
          bill_title: String(vote.title || `Senate vote ${vote.id}`).slice(0, 500),
          vote_position: item.vote_text || null,
          voted_at: vote.date.toISOString(),
          source_url: `https://legiscan.com/US/rollcall/${vote.id}`,
        });
      }
      summary.fetched += 1;
    }
    summary.menuOk = summary.fetched > 0;
  } catch (err) {
    summary.errors.push(`legiscan: ${err.message}`);
    log(`legiscan fallback failed: ${err.message}`);
  }
  return summary;
}

async function fetchSenate(since, maxVotes, legiscanKey, seenIds, log) {
  const lis = await fetchSenateLis(since, maxVotes, seenIds, log);
  if (lis.menuOk || lis.fetched > 0) return lis;
  log("Senate LIS feed failed; trying LegiScan");
  const fallback = await fetchSenateLegiscan(legiscanKey, since, maxVotes, log);
  fallback.errors = lis.errors.concat(fallback.errors);
  return fallback;
}

async function upsertRows(supabase, rows) {
  let upserted = 0;
  const errors = [];
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const { error } = await supabase
      .from("bill_votes")
      .upsert(chunk, { onConflict: "govtrack_vote_id,bioguide_id" });
    if (error) errors.push(error.message);
    else upserted += chunk.length;
  }
  return { upserted, errors };
}

async function refreshVotes({
  supabase,
  congressApiKey,
  legiscanApiKey,
  since = null,
  backfillDays = 21,
  maxHouse = 8,
  maxSenate = 4,
  log = () => {},
} = {}) {
  if (!supabase) throw new Error("supabase client is required");
  const stored = since || await latestVoteDate(supabase);
  const start = stored || new Date(Date.now() - backfillDays * 24 * 60 * 60 * 1000);
  if (Number.isNaN(start.getTime())) throw new Error("since date is invalid");
  log(`refreshing votes since ${start.toISOString()} (house cap ${maxHouse}, senate cap ${maxSenate})`);

  const seenIds = await recentVoteIds(supabase, start);
  const { byBioguide, senators } = await loadPoliticians(supabase);
  const house = await fetchHouse(congressApiKey, start, maxHouse, seenIds, log);
  const senate = await fetchSenate(start, maxSenate, legiscanApiKey, seenIds, log);

  const rows = [];
  let unmatched = 0;
  for (const row of house.rows) {
    const politician = byBioguide.get(row.bioguide_id);
    if (!politician) {
      unmatched += 1;
      continue;
    }
    rows.push({
      politician_id: politician.id,
      bioguide_id: row.bioguide_id,
      govtrack_vote_id: row.govtrack_vote_id,
      bill_title: row.bill_title,
      vote_position: row.vote_position,
      voted_at: row.voted_at,
      source_url: row.source_url,
    });
  }
  for (const row of senate.rows) {
    const politician = senatorMatch(senators, row.match);
    if (!politician?.bioguide_id || politician.bioguide_id === "NONE") {
      unmatched += 1;
      continue;
    }
    rows.push({
      politician_id: politician.id,
      bioguide_id: politician.bioguide_id,
      govtrack_vote_id: row.govtrack_vote_id,
      bill_title: row.bill_title,
      vote_position: row.vote_position,
      voted_at: row.voted_at,
      source_url: row.source_url,
    });
  }

  const seen = new Set();
  const unique = [];
  for (const row of rows) {
    const key = `${row.govtrack_vote_id}|${row.bioguide_id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(row);
  }

  const write = unique.length ? await upsertRows(supabase, unique) : { upserted: 0, errors: [] };
  const summary = {
    since: start.toISOString(),
    house: {
      source: house.source,
      rollCalls: house.fetched,
      memberRows: house.rows.length,
      errors: house.errors,
    },
    senate: {
      source: senate.source,
      reason: senate.reason,
      rollCalls: senate.fetched,
      memberRows: senate.rows.length,
      errors: senate.errors,
    },
    unmatchedMembers: unmatched,
    upserted: write.upserted,
    errors: write.errors,
  };
  log(`upserted ${write.upserted} bill_votes rows; house roll calls ${house.fetched}; senate roll calls ${senate.fetched}`);
  return summary;
}

module.exports = {
  refreshVotes,
  latestVoteDate,
  sessionsToScan,
  parseSenateMenu,
  parseSenateMembers,
  houseVotesFromList,
  houseMembersFromPayload,
  senatorMatch,
};
