import { donorDisplayName } from "./donorDisplay.js";
import { matchQuality } from "./feedQuality.js";

function fecUrl(pacId) {
  if (!pacId || !/^C\d{8}$/i.test(String(pacId))) return null;
  return `https://www.fec.gov/data/committee/${String(pacId).toUpperCase()}/`;
}

function voteKey(event) {
  return [
    event.politician_id || event.politicians?.id || "",
    event.vote_date || "",
    event.bill_name || "",
    event.how_voted || "",
  ].join("|");
}

function uniqueDonors(events) {
  const seen = new Set();
  const donors = [];
  for (const event of events) {
    const id = String(event.donor_name || "").toUpperCase();
    const key = id || donorDisplayName(event);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    donors.push({
      pacId: /^C\d{8}$/i.test(id) ? id : null,
      name: donorDisplayName(event),
      amount: event.donation_amount,
      date: event.donation_date,
      fecUrl: fecUrl(id),
      donationKind: event.donation_kind || null,
      causeLabel: event.cause_label || event.donor_industry || null,
      connectedOrganization: event.connected_organization || null,
      whoTheyAre: event.who_they_are || null,
      logoUrl: event.logo_url || null,
    });
  }
  return donors.sort((a, b) => (b.amount || 0) - (a.amount || 0));
}

function groupThroughlineStories(events) {
  const groups = new Map();
  for (const event of events || []) {
    const key = voteKey(event);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(event);
  }

  return [...groups.values()].map((rows) => {
    const event = rows[0];
    const pol = event.politicians || {};
    const issues = [...new Set(rows.flatMap((row) => (Array.isArray(row.issue_tags) ? row.issue_tags : [])))];
    const donors = uniqueDonors(rows);
    const voteUrl = event.source_url || event.bill_link || null;
    const billUrl = event.bill_link || null;
    return {
      id: event.id,
      kind: "throughline",
      politicianId: event.politician_id || pol.id || null,
      politicianName: pol.name || event.politician_name || "Member of Congress",
      politicianSlug: pol.slug || null,
      party: pol.party || null,
      state: pol.state || null,
      chamber: pol.chamber || null,
      billName: event.bill_name_enriched || event.bill_name || "Recorded vote",
      bill_name: event.bill_name,
      bill_name_enriched: event.bill_name_enriched,
      dimension: event.dimension || null,
      donor_industry: donors[0]?.causeLabel || event.donor_industry || null,
      donation_date: donors[0]?.date || event.donation_date,
      days_between: event.days_between ?? null,
      voteDate: event.vote_date,
      howVoted: event.how_voted,
      issues,
      donors,
      bioguideId: pol.bioguide_id || null,
      big_money_alignment: event.big_money_alignment ?? pol.big_money_alignment ?? null,
      big_money_share: event.big_money_share ?? pol.big_money_share ?? null,
      big_money_amount: event.big_money_amount ?? pol.big_money_amount ?? null,
      recorded_money_total: event.recorded_money_total ?? pol.recorded_money_total ?? null,
      big_money_scored_votes: event.big_money_scored_votes ?? pol.big_money_scored_votes ?? null,
      small_donor_alignment: event.small_donor_alignment ?? pol.small_donor_alignment ?? null,
      small_donor_basis: event.small_donor_basis ?? pol.small_donor_basis ?? null,
      small_dollar_share: event.small_dollar_share ?? pol.small_dollar_share ?? null,
      small_donor_percentile: event.small_donor_percentile ?? pol.small_donor_percentile ?? null,
      detailHref: event.id ? `/receipt/${event.id}` : null,
      billSummary: event.throughline_summary || null,
      voteUrl,
      billUrl,
      statement: event.statement || null,
    };
  });
}

function followMatchCount(story, follows = {}) {
  const politicians = new Set((follows.politicians || []).map(String));
  const topics = new Set((follows.topics || []).map((topic) => String(topic).toLowerCase()));
  const donors = new Set((follows.donors || []).map((id) => String(id).toUpperCase()));
  let matches = 0;
  if (story.politicianId && politicians.has(String(story.politicianId))) matches += 1;
  if ((story.issues || []).some((issue) => topics.has(String(issue).toLowerCase()))) matches += 1;
  if ((story.donors || []).some((donor) => donor.pacId && donors.has(donor.pacId))) matches += 1;
  return matches;
}

function rankThroughlineStories(stories, follows = {}) {
  return [...(stories || [])].sort((a, b) => {
    const aThrough = a.kind === "throughline" ? 1 : 0;
    const bThrough = b.kind === "throughline" ? 1 : 0;
    if (aThrough !== bThrough) return bThrough - aThrough;
    const aMatch = followMatchCount(a, follows);
    const bMatch = followMatchCount(b, follows);
    if (aMatch !== bMatch) return bMatch - aMatch;
    const gapA = Number(a.days_between ?? a.daysBetween);
    const gapB = Number(b.days_between ?? b.daysBetween);
    if (Number.isFinite(gapA) && Number.isFinite(gapB) && gapA !== gapB) return gapA - gapB;
    const quality = matchQuality(b) - matchQuality(a);
    if (quality) return quality;
    return String(b.voteDate || "").localeCompare(String(a.voteDate || ""));
  });
}

function hasAnyFollows(follows = {}) {
  return Boolean(
    (follows.politicians || []).length ||
    (follows.topics || []).length ||
    (follows.donors || []).length
  );
}

export {
  groupThroughlineStories,
  followMatchCount,
  rankThroughlineStories,
  hasAnyFollows,
};

export default {
  groupThroughlineStories,
  followMatchCount,
  rankThroughlineStories,
  hasAnyFollows,
};
