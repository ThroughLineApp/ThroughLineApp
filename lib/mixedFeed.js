// Mix receipt stories with sourced votes, statements, and shows.

"use strict";

const { splitVoteTitle } = require("./voteTitle");

function voteLabel(value) {
  const text = String(value || "").trim();
  if (/^(yea|aye|yes)$/i.test(text)) return "Yea";
  if (/^(nay|no)$/i.test(text)) return "Nay";
  return text || null;
}

function voteItem(row) {
  const position = voteLabel(row.vote_position || row.how_voted);
  const source = row.source_url || row.propublica_source_url || null;
  if (!position || !/^(Yea|Nay)$/.test(position) || !source) return null;
  const titles = splitVoteTitle({
    rawName: row.bill_title,
    billTitle: row.bill_title,
    billId: row.bill_id,
  });
  const rawTitle = String(row.bill_title || "").replace(/\s+/g, " ").trim()
    .replace(/^Motion to Invoke Cloture:\s*/i, "Cloture on ");
  const title = titles.shortTitle !== "Recorded vote" ? titles.shortTitle : (rawTitle || "Recorded vote");
  return {
    kind: "vote",
    id: `vote-${row.id}`,
    politicianName: row.politicians?.name || row.politician_name || "Member of Congress",
    voteDate: row.vote_date || row.voted_at,
    howVoted: position,
    title,
    sourceUrl: source,
  };
}

function newsItem(row) {
  if (!row?.source_url || !row.quote) return null;
  return {
    kind: "news",
    id: `news-${row.id}`,
    politicianName: row.politicians?.name || null,
    title: row.politicians?.name ? `${row.politicians.name} statement` : "Sourced statement",
    quote: String(row.quote).replace(/\s+/g, " ").trim(),
    topic: row.pillar || null,
    publishedAt: row.published_at,
    sourceUrl: row.source_url,
  };
}

function videoItem(row) {
  if (!row?.slug || !row.name) return null;
  return {
    kind: "video",
    id: `video-${row.id}`,
    title: row.name,
    outlet: row.network_or_outlet || row.media_category || "Show",
    photoUrl: row.photo_url || null,
    href: `/media/show/${row.slug}`,
    sourceUrl: row.image_source_url || null,
  };
}

function asFeedEntry(item) {
  if (item && item.type === "optional_quiz") return { kind: "optional_quiz", item };
  if (item && item.type === "receipt") return { kind: "receipt", item: item.event };
  return { kind: "receipt", item };
}

function interleaveFeed(receipts, extras) {
  const base = (receipts || []).map(asFeedEntry);
  const votes = (extras?.votes || []).filter(Boolean);
  const news = (extras?.news || []).filter(Boolean);
  const videos = (extras?.videos || []).filter(Boolean);
  const mixed = [];
  let v = 0;
  let n = 0;
  let s = 0;
  let receiptIndex = 0;
  for (const entry of base) {
    mixed.push(entry);
    if (entry.kind !== "receipt") continue;
    const i = receiptIndex;
    receiptIndex += 1;
    if (i % 2 === 1 && v < votes.length) mixed.push({ kind: "vote", item: votes[v++] });
    if (i % 3 === 2 && n < news.length) mixed.push({ kind: "news", item: news[n++] });
    if (i % 4 === 3 && s < videos.length) mixed.push({ kind: "video", item: videos[s++] });
  }
  while (v < votes.length) mixed.push({ kind: "vote", item: votes[v++] });
  while (n < news.length) mixed.push({ kind: "news", item: news[n++] });
  while (s < videos.length) mixed.push({ kind: "video", item: videos[s++] });
  return mixed;
}

module.exports = { voteItem, newsItem, videoItem, interleaveFeed, voteLabel };
