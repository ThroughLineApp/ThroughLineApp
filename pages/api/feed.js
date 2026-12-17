import supabase from "../../lib/supabase";
import { prepareFeed, selectFeedForFollows } from "../../lib/feedUtils";

const PAGE_SIZE = 10;
const PAGE_SIZE_MAX = 30;
const POOL = 800;
const TOPIC_POOL = 1600;
const BATCH = 400;

const EVENT_COLUMNS = [
  "id", "politician_id", "donor_name", "donor_industry", "donor_pac_name",
  "donation_amount", "donation_date", "bill_name", "bill_name_enriched",
  "bill_link", "vote_date", "how_voted", "days_between", "vote_impact",
  "dimension", "corruption_contribution",
];
const POLITICIAN_COLUMNS = "politicians!inner(name, party, state, chamber, bioguide_id, slug, donor_alignment_score, das_scored_votes, prominence_score)";

function feedSelect(includeTags) {
  const columns = includeTags ? [...EVENT_COLUMNS, "issue_tags"] : EVENT_COLUMNS;
  return [...columns, POLITICIAN_COLUMNS].join(", ");
}

function missingIssueTags(error) {
  const message = `${error?.message || ""} ${error?.code || ""}`;
  return /issue_tags/i.test(message) && /column|schema cache|does not exist|could not find/i.test(message);
}

function mergeRows(primary, extra) {
  const seen = new Set();
  const out = [];
  for (const row of [...(primary || []), ...(extra || [])]) {
    if (!row) continue;
    const key = row.id != null && row.id !== ""
      ? `id:${row.id}`
      : `row:${row.politician_id}|${row.bill_link}|${row.donor_name}|${row.vote_date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

async function loadPool({ follows = [], pool = POOL, includeTags = true } = {}) {
  const select = feedSelect(includeTags);
  let rows = [];
  let offset = 0;
  while (offset < pool) {
    let query = supabase
      .from("feed_events_deduped")
      .select(select)
      .not("donation_date", "is", null)
      .not("vote_date", "is", null);
    if (follows.length > 0) query = query.in("politician_id", follows);
    const end = Math.min(offset + BATCH, pool) - 1;
    const { data, error } = await query
      .order("vote_date", { ascending: false })
      .range(offset, end);
    if (error) throw error;
    const chunk = data || [];
    rows = rows.concat(chunk);
    if (chunk.length < (end - offset + 1)) break;
    offset += BATCH;
  }
  return rows;
}

function isRawPacId(str) {
  return /^C\d{8}$/.test(str ?? "");
}

function cleanBillName(enriched, raw, dimension) {
  if (enriched && enriched.length > 0) return enriched;
  if (!raw) return "Federal Legislation";
  const cleaned = raw
    .replace(/^On Motion to Suspend the Rules and (Pass|Agree)/i, "Vote on")
    .replace(/^On Motion to Recommit/i, "Motion to Recommit")
    .replace(/^On Passage/i, "Final Passage Vote")
    .replace(/^On Agreeing to the Amendment/i, "Amendment Vote")
    .replace(/^On the Resolution/i, "Resolution Vote")
    .replace(/^On the Conference Report/i, "Conference Report Vote")
    .replace(/^On Cloture/i, "Cloture Vote")
    .replace(/^On the Nomination/i, "Nomination Vote")
    .replace(/^On the Joint Resolution/i, "Joint Resolution Vote");
  if (cleaned !== raw) {
    const dimLabel = {
      economic:    "Economic Policy",
      healthcare:  "Healthcare",
      climate:     "Climate & Energy",
      criminal:    "Criminal Justice",
      immigration: "Immigration",
      foreign:     "Foreign Policy",
      education:   "Education",
      freedom:     "Personal Freedom",
      guns:        "Gun Policy",
      housing:     "Housing & Urban",
      tech:        "Tech & Privacy",
      voting:      "Electoral Rights",
    }[dimension] || dimension;
    return dimLabel ? `${cleaned} — ${dimLabel}` : cleaned;
  }
  return cleaned;
}

function buildFallbackImpact(row) {
  const voted = row.how_voted === "Yea" ? "voted in favor" : "voted against";
  const bill = cleanBillName(row.bill_name_enriched, row.bill_name, row.dimension);
  const days = row.days_between ? `${row.days_between} days` : "shortly";
  const amount = row.donation_amount
    ? `$${Number(row.donation_amount).toLocaleString()}`
    : "a significant donation";
  return `This politician ${voted} on ${bill}, ${days} after receiving ${amount} from this donor.`;
}

function pageSizeFrom(value) {
  const n = parseInt(value, 10);
  if (!Number.isFinite(n) || n <= 0) return PAGE_SIZE;
  return Math.min(n, PAGE_SIZE_MAX);
}

function shapeRow(row) {
  return {
    id:                      row.id,
    politician_id:           row.politician_id,
    politician_name:         row.politicians.name,
    politician_party:        row.politicians.party,
    politician_state:        row.politicians.state,
    politician_chamber:      row.politicians.chamber,
    politician_slug:         row.politicians.slug,
    politician_bioguide_id:  row.politicians.bioguide_id,
    prominence_score:        row.politicians.prominence_score ?? null,
    donor_alignment_score:   row.politicians.donor_alignment_score,
    das_scored_votes:        row.politicians.das_scored_votes,
    donor_name: (() => {
      const name = row.donor_pac_name || row.donor_name;
      if (isRawPacId(name)) {
        return row.donor_industry
          ? row.donor_industry.charAt(0).toUpperCase() + row.donor_industry.slice(1) + " Industry PAC"
          : "PAC Donor";
      }
      return name;
    })(),
    donor_industry:          row.donor_industry,
    donation_amount:         row.donation_amount,
    donation_date:           row.donation_date,
    bill_name:               cleanBillName(row.bill_name_enriched, row.bill_name, row.dimension),
    bill_link:               row.bill_link,
    vote_date:               row.vote_date,
    how_voted:               row.how_voted,
    days_between:            row.days_between,
    vote_impact:             row.vote_impact || buildFallbackImpact(row),
    dimension:               row.dimension,
    issue_tags:              Array.isArray(row.issue_tags) ? row.issue_tags : [],
    corruption_contribution: row.corruption_contribution,
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { state: stateParam, follows, page: pageParam = "0" } = req.query;
    const page = Math.max(0, parseInt(pageParam, 10) || 0);
    const pageSize = pageSizeFrom(req.query.pageSize);
    const state = typeof stateParam === "string" && /^[A-Za-z]{2}$/.test(stateParam)
      ? stateParam.toUpperCase()
      : null;

    const followsArray = follows
      ? follows.split(",").map(s => s.trim()).filter(Boolean)
      : [];

    const topicMode = req.query.topicMode === "following" ? "following" : "all";
    const topics = typeof req.query.topics === "string"
      ? req.query.topics.split(",").map(s => s.trim()).filter(Boolean)
      : [];
    const filteringTopics = topicMode === "following" && topics.length > 0;
    const pool = filteringTopics ? TOPIC_POOL : POOL;

    // Recent rows stay ordered by vote_date. Ranking after that is unchanged.
    // When topics are on, politician follows are not applied in SQL: a card
    // from someone the user does not follow still qualifies if its issue tags
    // match. The two lists are a union.
    async function load(includeTags) {
      if (!filteringTopics) {
        return loadPool({ follows: followsArray, pool, includeTags });
      }
      const recent = await loadPool({ follows: [], pool, includeTags });
      if (!followsArray.length) return recent;
      const followed = await loadPool({ follows: followsArray, pool: POOL, includeTags });
      return mergeRows(recent, followed);
    }

    let rows;
    try {
      rows = await load(true);
    } catch (err) {
      if (!missingIssueTags(err)) throw err;
      rows = await load(false);
    }

    const filtered = selectFeedForFollows(rows, {
      follows: followsArray,
      topics,
      mode: topicMode,
    });
    const prepared = prepareFeed(filtered, { state, page, pageSize });

    return res.status(200).json({
      events:   prepared.rows.map(shapeRow),
      hasMore:  prepared.hasMore,
      page,
      fallback: false,
    });

  } catch (err) {
    console.error("Feed API error:", err.message);
    return res.status(200).json({ events: [], hasMore: false, fallback: true });
  }
}
