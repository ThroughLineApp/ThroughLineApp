// ── feedUtils.js ──────────────────────────────────────────────────────────────
// Helper functions for the Throughline feed system.
// Imported by pages/feed.jsx and pages/api/feed.js

/**
 * Format a dollar amount for display.
 * $1,234 → "$1.2K" | $1,234,567 → "$1.2M"
 */
export function formatAmount(n) {
  if (!n && n !== 0) return "$—";
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${(abs / 1_000).toFixed(0)}K`;
  return `$${abs.toLocaleString()}`;
}

/**
 * Format a dollar amount with more precision for cards.
 * 142000 → "$142,000"
 */
export function formatAmountFull(n) {
  if (!n && n !== 0) return "$—";
  return `$${Math.abs(n).toLocaleString()}`;
}

/**
 * Extract top 3 dimension names from quiz results object.
 * quizResults shape: { economic: 12, healthcare: -4, climate: 8, ... }
 * Returns the 3 dimensions with the highest absolute scores.
 */
export function getTopIssues(quizResults) {
  if (!quizResults || typeof quizResults !== "object") return [];
  return Object.entries(quizResults)
    .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
    .slice(0, 3)
    .map(([dim]) => dim);
}

/**
 * Static zip-to-state lookup (two-digit prefix heuristic).
 * Full lookup table for all US state prefixes.
 * Returns state abbreviation or null if unknown.
 */
export function zipToState(zip) {
  if (!zip || zip.length < 3) return null;
  const prefix = parseInt(zip.slice(0, 3), 10);

  const ranges = [
    [[0, 0], null],
    [[1, 99], "MA"],
    [[100, 149], "NY"],
    [[150, 196], "PA"],
    [[197, 199], "DE"],
    [[200, 205], "DC"],
    [[206, 212], "MD"],
    [[214, 219], "MD"],
    [[220, 246], "VA"],
    [[247, 268], "WV"],
    [[270, 289], "NC"],
    [[290, 299], "SC"],
    [[300, 319], "GA"],
    [[320, 339], "FL"],
    [[340, 340], "AA"], // Military
    [[350, 369], "AL"],
    [[370, 385], "TN"],
    [[386, 397], "MS"],
    [[398, 399], "GA"],
    [[400, 418], "KY"],
    [[420, 427], "KY"],
    [[430, 458], "OH"],
    [[460, 479], "IN"],
    [[480, 499], "MI"],
    [[500, 528], "IA"],
    [[530, 549], "WI"],
    [[550, 567], "MN"],
    [[570, 577], "SD"],
    [[580, 588], "ND"],
    [[590, 599], "MT"],
    [[600, 629], "IL"],
    [[630, 658], "MO"],
    [[660, 679], "KS"],
    [[680, 693], "NE"],
    [[700, 714], "LA"],
    [[716, 729], "AR"],
    [[730, 749], "OK"],
    [[750, 799], "TX"],
    [[800, 816], "CO"],
    [[820, 831], "WY"],
    [[832, 838], "ID"],
    [[840, 847], "UT"],
    [[850, 865], "AZ"],
    [[870, 884], "NM"],
    [[889, 898], "NV"],
    [[900, 961], "CA"],
    [[970, 979], "OR"],
    [[980, 994], "WA"],
    [[995, 999], "AK"],
    [[967, 968], "HI"],
  ];

  for (const [[lo, hi], state] of ranges) {
    if (prefix >= lo && prefix <= hi) return state;
  }
  return null;
}

/**
 * Dimension display labels.
 */
export const DIMENSION_LABELS = {
  economic: "Economy",
  healthcare: "Healthcare",
  climate: "Climate",
  criminal: "Criminal Justice",
  immigration: "Immigration",
  foreign: "Foreign Policy",
  education: "Education",
  freedom: "Civil Liberties",
  guns: "Gun Policy",
  housing: "Housing",
  tech: "Tech & Privacy",
  voting: "Voting Rights",
};

/**
 * Dimension color map.
 */
export const DIMENSION_COLORS = {
  economic: "#C9A84C",
  healthcare: "#E05C4B",
  climate: "#4CAF7D",
  criminal: "#5B9CF6",
  immigration: "#9B8FF5",
  foreign: "#7C4CC9",
  education: "#C98E4C",
  freedom: "#2DD4BF",
  guns: "#E05C4B",
  housing: "#78C94C",
  tech: "#4C8EC9",
  voting: "#C94C9E",
};

/**
 * Map a party abbreviation to a display color.
 */
export function partyColor(party) {
  if (!party) return "#9A9488";
  const p = party.toUpperCase();
  if (p === "D" || p === "DEM" || p === "DEMOCRAT") return "#5B9CF6";
  if (p === "R" || p === "REP" || p === "REPUBLICAN") return "#E05C4B";
  return "#9B8FF5";
}

/**
 * DAS score → color
 */
export function dasColor(score) {
  if (score === null || score === undefined) return "#9A9488";
  return "#C9A84C";
}

/**
 * Topics the user follows.
 * followed_dimensions is the source of truth once it has been set.
 * followed_issues is only a fallback for accounts that have never written
 * followed_dimensions. An empty array is a real "following nothing" value
 * and does not fall back.
 */
export function topicsFromProfile(profile) {
  if (!profile) return [];
  if (Array.isArray(profile.followed_dimensions)) {
    return profile.followed_dimensions.filter(Boolean);
  }
  if (Array.isArray(profile.followed_issues)) {
    return profile.followed_issues.filter(Boolean);
  }
  return [];
}

function topicSet(topics) {
  return new Set(
    (Array.isArray(topics) ? topics : [])
      .map((topic) => String(topic || "").trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * A card matches a followed topic when one of its issue tags does.
 * Older rows leave issue_tags empty, and those fall back to dimension.
 * A non-empty tag list does not also consult dimension.
 */
export function cardMatchesTopic(event, topics) {
  const wanted = topics instanceof Set ? topics : topicSet(topics);
  if (!wanted.size || !event) return false;
  const tags = Array.isArray(event.issue_tags)
    ? event.issue_tags.map((tag) => String(tag || "").trim().toLowerCase()).filter(Boolean)
    : [];
  if (tags.length) return tags.some((tag) => wanted.has(tag));
  const dimension = String(event.dimension || "").trim().toLowerCase();
  return Boolean(dimension) && wanted.has(dimension);
}

/**
 * Politician follows and topic follows are a union.
 * A card stays when its politician is followed, or when it matches a followed
 * topic. Topic mode "all" does not apply topics. This does not rank: the
 * caller keeps recency order, and prominence is not added here.
 */
export function selectFeedForFollows(events, { follows = [], topics = [], mode = "all" } = {}) {
  const rows = Array.isArray(events) ? events : [];
  const followSet = new Set(
    (Array.isArray(follows) ? follows : [])
      .map((id) => String(id || "").trim())
      .filter(Boolean),
  );
  const topicOn = mode === "following" && topicSet(topics).size > 0;
  const wanted = topicSet(topics);
  if (!followSet.size && !topicOn) return rows;
  return rows.filter((event) => {
    if (!event) return false;
    const followed = followSet.has(String(event.politician_id ?? "").trim());
    if (!topicOn) return followed;
    const topical = cardMatchesTopic(event, wanted);
    if (!followSet.size) return topical;
    return followed || topical;
  });
}

/**
 * Topic half of the feed filter. Politician follows are a separate union,
 * applied by selectFeedForFollows.
 */
export function selectFeedByTopics(events, { topics = [], mode = "all" } = {}) {
  return selectFeedForFollows(events, { topics, mode, follows: [] });
}

// One prominence point is worth about 40 days of recency, so a well-known
// member leads same-week votes without burying a new receipt under a year-old one.
const PROMINENCE_WEIGHT = 40;
// Knowing the user's state is worth about two prominence points.
const STATE_BOOST = 80;
const UNKNOWN_AGE_DAYS = 3650;

export function politicianId(row) {
  const id = row?.politician_id ?? row?.politicians?.id ?? row?.politician_slug ?? row?.politician_bioguide_id;
  if (id != null && String(id) !== "") return String(id);
  return `anon:${row?.id ?? ""}`;
}

export function normalizeBillName(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function normalizeBillLink(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    url.hash = "";
    url.search = "";
    return url.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return raw.replace(/\/$/, "").toLowerCase();
  }
}

export function billKey(row) {
  const link = normalizeBillLink(row?.bill_link);
  const name = normalizeBillName(row?.bill_name_enriched || row?.bill_name);
  if (link && name) return `both:${link}|${name}`;
  if (link) return `link:${link}`;
  if (name) return `name:${name}`;
  return `id:${row?.id ?? ""}`;
}

export function sameBill(a, b) {
  if (!a || !b) return false;
  const linkA = normalizeBillLink(a.bill_link);
  const linkB = normalizeBillLink(b.bill_link);
  if (linkA && linkB && linkA === linkB) return true;
  const nameA = normalizeBillName(a.bill_name_enriched || a.bill_name);
  const nameB = normalizeBillName(b.bill_name_enriched || b.bill_name);
  if (nameA && nameB && nameA === nameB) return true;
  if (!linkA && !linkB && !nameA && !nameB) return String(a.id ?? "") === String(b.id ?? "");
  return false;
}

function billNameKey(row) {
  return normalizeBillName(row?.bill_name_enriched || row?.bill_name);
}

function billLinkKey(row) {
  return normalizeBillLink(row?.bill_link);
}

export function prominenceOf(row) {
  const raw = row?.prominence_score ?? row?.politicians?.prominence_score ?? 0;
  const score = Number(raw);
  return Number.isFinite(score) ? score : 0;
}

export function stateOf(row) {
  const raw = row?.politician_state ?? row?.state ?? row?.politicians?.state ?? "";
  return String(raw).trim().toUpperCase();
}

function isGenericDonor(row) {
  const name = String(row?.donor_pac_name || row?.donor_name || "").trim();
  if (!name) return true;
  if (/^C\d{8}$/i.test(name)) return true;
  if (/industry pac$/i.test(name)) return true;
  if (name.toLowerCase() === "pac donor") return true;
  return false;
}

function find(parent, i) {
  while (parent[i] !== i) {
    parent[i] = parent[parent[i]];
    i = parent[i];
  }
  return i;
}

function preferRow(a, b) {
  const date = String(b?.vote_date || "").localeCompare(String(a?.vote_date || ""));
  if (date) return date;
  return (isGenericDonor(a) ? 1 : 0) - (isGenericDonor(b) ? 1 : 0);
}

/**
 * Collapse rows that repeat the same politician and the same bill.
 * A bill matches on normalized bill_name or bill_link.
 * The kept row is the newest vote, preferring a real donor name on a tie.
 */
export function collapseDuplicateBills(rows) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  const parent = list.map((_, i) => i);
  const byName = new Map();
  const byLink = new Map();

  list.forEach((row, i) => {
    const pol = politicianId(row);
    const name = billNameKey(row);
    const link = billLinkKey(row);
    if (name) {
      const key = `${pol}|n|${name}`;
      if (byName.has(key)) {
        const root = find(parent, byName.get(key));
        parent[find(parent, i)] = root;
      } else {
        byName.set(key, i);
      }
    }
    if (link) {
      const key = `${pol}|l|${link}`;
      if (byLink.has(key)) {
        const root = find(parent, byLink.get(key));
        parent[find(parent, i)] = root;
      } else {
        byLink.set(key, i);
      }
    }
  });

  const groups = new Map();
  list.forEach((row, i) => {
    const root = find(parent, i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(row);
  });

  return Array.from(groups.values()).map((group) => group.slice().sort(preferRow)[0]);
}

function ageDays(voteDate, now) {
  const t = Date.parse(voteDate || "");
  if (!Number.isFinite(t)) return UNKNOWN_AGE_DAYS;
  return Math.max(0, (now - t) / 86400000);
}

export function feedRankScore(row, { state = null, now = Date.now() } = {}) {
  const wanted = state ? String(state).trim().toUpperCase() : "";
  const boost = wanted && stateOf(row) === wanted ? STATE_BOOST : 0;
  return prominenceOf(row) * PROMINENCE_WEIGHT - ageDays(row?.vote_date, now) + boost;
}

/**
 * Recency and prominence together, with the user's state boosted when provided.
 * Higher score sorts first.
 */
export function rankFeedCards(rows, options = {}) {
  const now = options.now ?? Date.now();
  const state = options.state ?? null;
  return (Array.isArray(rows) ? rows : []).filter(Boolean).slice().sort((a, b) => {
    const score = feedRankScore(b, { state, now }) - feedRankScore(a, { state, now });
    if (score) return score;
    const date = String(b?.vote_date || "").localeCompare(String(a?.vote_date || ""));
    if (date) return date;
    return politicianId(a).localeCompare(politicianId(b));
  });
}

/**
 * One card per politician inside each page, and no identical bill back-to-back
 * while another bill is still available. Pages continue so a politician can
 * return later with a different bill.
 */
export function diversifyFeed(ranked, { pageSize = 10 } = {}) {
  const list = Array.isArray(ranked) ? ranked.filter(Boolean) : [];
  const size = Math.max(1, Number(pageSize) || 10);
  const result = [];
  const used = new Set();

  while (used.size < list.length) {
    const pagePols = new Set();
    let lastRow = result.length ? result[result.length - 1] : null;

    while (pagePols.size < size) {
      let chosen = -1;
      let fallback = -1;
      for (let i = 0; i < list.length; i++) {
        if (used.has(i)) continue;
        const row = list[i];
        if (pagePols.has(politicianId(row))) continue;
        if (lastRow && sameBill(lastRow, row)) {
          if (fallback < 0) fallback = i;
          continue;
        }
        chosen = i;
        break;
      }
      if (chosen < 0) chosen = fallback;
      if (chosen < 0) break;
      used.add(chosen);
      const row = list[chosen];
      pagePols.add(politicianId(row));
      result.push(row);
      lastRow = row;
    }

    if (pagePols.size === 0) break;
  }

  return result;
}

export function prepareFeed(rows, { state = null, page = 0, pageSize = 10, now = Date.now() } = {}) {
  const size = Math.max(1, Number(pageSize) || 10);
  const pageNum = Math.max(0, Number(page) || 0);
  const collapsed = collapseDuplicateBills(rows);
  const ranked = rankFeedCards(collapsed, { state, now });
  const ordered = diversifyFeed(ranked, { pageSize: size });
  const start = pageNum * size;
  return {
    rows: ordered.slice(start, start + size),
    hasMore: ordered.length > start + size,
  };
}

/**
 * Append a loaded page without repeating a card already on screen.
 * Identity is the event id and the politician+bill pair.
 */
export function mergeFeedPages(existing, incoming) {
  const out = [];
  for (const row of [...(existing || []), ...(incoming || [])]) {
    if (!row) continue;
    const duplicate = out.some((prev) => {
      if (row.id != null && row.id !== "" && prev.id === row.id) return true;
      return politicianId(prev) === politicianId(row) && sameBill(prev, row);
    });
    if (duplicate) continue;
    out.push(row);
  }
  return out;
}
