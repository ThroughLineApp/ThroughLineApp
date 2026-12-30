import supabase from "../../lib/supabase";
import { billHref } from "../../lib/billLinks";
import { feedFollowQueries, politicianId, prepareFeed, selectFeedByFollows } from "../../lib/feedUtils";
import { enrichFeedEvents } from "../../lib/enrichFeed";
import { matchedReceipts, donorInterestRecord, storedDonorInterest } from "../../lib/donorBillMatch";
import { DONOR_BILL_MATCH } from "../../data/donorBillMatch";
import { attachAlignment } from "../../lib/attachAlignment";
import displayNames from "../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;

const BILL_ID_CODES = {
  hr: "HR",
  s: "S",
  hjres: "HJRES",
  sjres: "SJRES",
  hconres: "HCONRES",
  sconres: "SCONRES",
  hres: "HRES",
  sres: "SRES",
};

function billIdsForKey(billKey) {
  const [, type, number] = String(billKey || "").split(":");
  const code = BILL_ID_CODES[type];
  if (!code || !number) return [];
  return [`${code} ${number}`];
}

async function loadPolicyMatchedRows(includeTags, narrativeColumns) {
  const areas = new Set(Object.values(DONOR_BILL_MATCH).flatMap((rule) => rule.policyAreas));
  const { data: bills, error: billError } = await supabase
    .from("bill_issue_tags")
    .select("bill_key, policy_area");
  if (billError) return [];
  const ids = [...new Set((bills || [])
    .filter((bill) => areas.has(String(bill.policy_area || "").trim().toLowerCase()))
    .flatMap((bill) => billIdsForKey(bill.bill_key)))];
  if (!ids.length) return [];
  const rows = [];
  for (let i = 0; i < ids.length; i += 16) {
    const chunk = ids.slice(i, i + 16);
    const pages = await Promise.all(chunk.map(async (billId) => {
      const { data, error } = await supabase
        .from("throughline_events")
        .select(feedSelect(includeTags, true, narrativeColumns))
        .eq("bill_id", billId)
        .not("donation_date", "is", null)
        .not("vote_date", "is", null)
        .order("vote_date", { ascending: false })
        .limit(36);
      if (error) return [];
      return data || [];
    }));
    for (const page of pages) rows.push(...page);
  }
  return rows;
}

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
const POLITICIAN_SCORE_COLUMNS = [
  "score_economic", "score_healthcare", "score_climate", "score_criminal",
  "score_immigration", "score_foreign", "score_education", "score_freedom",
  "score_guns", "score_housing", "score_tech", "score_voting",
];
const POLITICIAN_COLUMNS = `politicians!inner(name, party, state, chamber, bioguide_id, slug, donor_alignment_score, das_scored_votes, prominence_score, is_current, served_until, ${POLITICIAN_SCORE_COLUMNS.join(", ")})`;

const NARRATIVE_COLUMNS = [
  "bill_id",
  "donor_goal",
  "vote_type",
  "throughline_summary",
  "relevant_excerpt",
];

function feedSelect(includeTags, includeSourceUrl, narrativeColumns = []) {
  const columns = [...EVENT_COLUMNS, ...narrativeColumns];
  if (includeTags) columns.push("issue_tags");
  if (includeSourceUrl) columns.push("source_url");
  return [...columns, POLITICIAN_COLUMNS].join(", ");
}

function missingColumn(error, column) {
  const message = `${error?.message || ""} ${error?.code || ""}`;
  const name = new RegExp(column, "i");
  return name.test(message) && /column|schema cache|does not exist|could not find/i.test(message);
}

function applyTopicQuery(query, topics, includeTags) {
  const list = topics.map((topic) => String(topic).trim()).filter(Boolean);
  if (!list.length) return query;
  const safe = list.every((topic) => /^[A-Za-z0-9_-]+$/.test(topic));
  if (!safe) return query;
  if (!includeTags) return query.in("dimension", list);
  // Overlap is the tag match. Dimension stays in the query so legacy rows
  // with an empty issue_tags array are still fetched. selectFeedByFollows
  // drops a row whose tags are non-empty and do not overlap.
  const joined = list.join(",");
  return query.or(`issue_tags.ov.{${joined}},dimension.in.(${joined})`);
}

function isTimeout(error) {
  const message = `${error?.message || ""} ${error?.code || ""}`;
  return /timeout|57014/i.test(message);
}

function sourceQuery(table, source, includeTags, includeSourceUrl, narrativeColumns) {
  let query = supabase
    .from(table)
    .select(feedSelect(includeTags, includeSourceUrl, narrativeColumns))
    .not("donation_date", "is", null)
    .not("vote_date", "is", null);

  if (source.topics.length > 0) {
    // Topic matches from any politician. Do not also filter politician_id.
    query = applyTopicQuery(query, source.topics, includeTags);
  } else if (source.politicians.length > 0) {
    query = query.in("politician_id", source.politicians);
  }

  return query.order("vote_date", { ascending: false });
}

async function fetchSource(source, includeTags, includeSourceUrl, narrativeColumns, poolOverride) {
  const pool = poolOverride || (source.topics.length > 0 ? TOPIC_POOL : POOL);
  try {
    let rows = [];
    let offset = 0;
    while (offset < pool) {
      const end = Math.min(offset + BATCH, pool) - 1;
      const { data, error } = await sourceQuery(
        "feed_events_deduped",
        source,
        includeTags,
        includeSourceUrl,
        narrativeColumns
      ).range(offset, end);
      if (error) throw error;

      const chunk = data || [];
      rows = rows.concat(chunk);
      if (chunk.length < (end - offset + 1)) break;
      offset += BATCH;
    }
    return rows;
  } catch (err) {
    // The deduped view can exceed the database statement timeout.
    // A recent slice of the same events still goes through prepareFeed,
    // so ranking and the follow union stay the same.
    if (!isTimeout(err)) throw err;
    const { data, error } = await sourceQuery(
      "throughline_events",
      source,
      includeTags,
      includeSourceUrl,
      narrativeColumns
    ).limit(800);
    if (error) throw error;
    return data || [];
  }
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

function dedupeById(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    if (!row) continue;
    const key = row.id != null && row.id !== "" ? String(row.id) : "";
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(row);
  }
  return out;
}

function politicianScores(pol) {
  const scores = {};
  if (!pol) return scores;
  for (const column of POLITICIAN_SCORE_COLUMNS) {
    const value = pol[column];
    if (value == null || value === "") continue;
    scores[column.slice("score_".length)] = value;
  }
  return scores;
}

function shapeRow(row) {
  return {
    id:                      row.id,
    politician_id:           row.politician_id,
    politician_name:         row.politicians.name,
    politician_party:        row.politicians.party,
    politician_state:        row.politicians.state,
    politician_chamber:      row.politicians.chamber,
    politician_is_current:   row.politicians.is_current,
    politician_served_until: row.politicians.served_until,
    politician_slug:         row.politicians.slug,
    politician_bioguide_id:  row.politicians.bioguide_id,
    prominence_score:        row.politicians.prominence_score ?? null,
    donor_alignment_score:   row.politicians.donor_alignment_score,
    das_scored_votes:        row.politicians.das_scored_votes,
    politician_scores:       politicianScores(row.politicians),
    donor_pac_id: isRawPacId(row.donor_name) ? String(row.donor_name).toUpperCase() : null,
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
    vote_question:           row.bill_name || null,
    bill_name_enriched:      row.bill_name_enriched || null,
    bill_id:                 row.bill_id || null,
    bill_link:               billHref(row.bill_link, row.source_url),
    donor_goal:              row.donor_goal || null,
    vote_type:               row.vote_type || null,
    throughline_summary:     row.throughline_summary || null,
    relevant_excerpt:        row.relevant_excerpt || null,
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

    const politicianIds = followsArray.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    const topicIds = topicMode === "following"
      ? topics.filter((topic) => /^[A-Za-z0-9_-]+$/.test(topic))
      : [];
    const { data, error } = await supabase.rpc("read_matched_feed", {
      p_page: page,
      p_page_size: pageSize,
      p_state: state,
      p_politicians: politicianIds.length ? politicianIds : null,
      p_topics: topicIds.length ? topicIds : null,
    });
    if (error) throw error;
    const scored = await attachAlignment(supabase, data?.events || []);
    const displayMap = await loadDisplayNameMap(supabase);
    const events = scored.map((event) => {
      const named = {
        ...event,
        donor_name: formatDonorName(event.donor_name, displayMap),
        donor_pac_name: event.donor_pac_name ? formatDonorName(event.donor_pac_name, displayMap) : event.donor_pac_name,
      };
      const stored = storedDonorInterest(named.donor_interest_vote);
      if (stored && named.donor_interest_rule) return named;
      return { ...named, ...donorInterestRecord(named) };
    });
    return res.status(200).json({
      events,
      hasMore: Boolean(data?.hasMore),
      page,
      fallback: false,
    });
  } catch (err) {
    console.error("Feed API error:", err.message);
    return res.status(200).json({ events: [], hasMore: false, fallback: true });
  }
}
