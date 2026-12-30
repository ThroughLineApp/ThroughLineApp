const assert = require("assert");
const { voteItem, newsItem, videoItem, interleaveFeed } = require("../lib/mixedFeed");

const vote = voteItem({
  id: "1",
  bill_title: "A joint resolution to direct the removal of United States Armed Forces from hostilities within or against the Islamic Republic of Iran that have not been authorized by Congress.",
  bill_id: "SJRES 163",
  vote_position: "Nay",
  vote_date: "2026-05-13",
  source_url: "https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00100.xml",
  politicians: { name: "Lindsey Graham" },
});
assert.strictEqual(vote.howVoted, "Nay");
assert.strictEqual(vote.title, "Remove U.S. forces from hostilities with Iran");
assert.strictEqual(voteItem({ id: "2", vote_position: "Not Voting", source_url: "https://example.com" }), null);
assert.strictEqual(voteItem({ id: "5", vote_position: "Gingrich", source_url: "https://example.com", bill_title: "ELECTION OF SPEAKER" }), null);

const news = newsItem({
  id: "3",
  quote: "A sourced sentence.",
  source_url: "https://www.warren.senate.gov/newsroom/",
  politicians: { name: "Elizabeth Warren" },
});
assert.ok(news.sourceUrl.startsWith("https://"));

const video = videoItem({ id: "4", slug: "show-cbs-evening-news", name: "CBS Evening News", photo_url: "/media/shows/show-cbs-evening-news.webp" });
assert.strictEqual(video.href, "/media/show/show-cbs-evening-news");

const mixed = interleaveFeed([{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], {
  votes: [vote],
  news: [news],
  videos: [video],
});
assert.deepStrictEqual(mixed.map((row) => row.kind), ["receipt", "receipt", "vote", "receipt", "news", "receipt", "video"]);

const withQuiz = interleaveFeed([
  { type: "receipt", event: { id: "a" } },
  { type: "receipt", event: { id: "b" } },
  { type: "optional_quiz" },
  { type: "receipt", event: { id: "c" } },
  { type: "receipt", event: { id: "d" } },
], {
  votes: [vote],
  news: [news],
  videos: [video],
});
assert.deepStrictEqual(
  withQuiz.map((row) => row.kind),
  ["receipt", "receipt", "vote", "optional_quiz", "receipt", "news", "receipt", "video"]
);
assert.strictEqual(withQuiz[2].item.id, "vote-1");
assert.strictEqual(withQuiz.find((row) => row.kind === "receipt" && row.item.id === "c").item.id, "c");
console.log("mixed feed tests passed");
