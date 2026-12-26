// node scripts/test-feed-alignment.js
// Alignment color is pure. No database.

const assert = require("assert");

if (!process.execArgv.includes("--disable-warning=MODULE_TYPELESS_PACKAGE_JSON")) {
  const { spawnSync } = require("child_process");
  const result = spawnSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", __filename],
    { stdio: "inherit" }
  );
  process.exit(result.status ?? 1);
}

function event(overrides = {}) {
  return {
    id: "e1",
    politician_id: "pol-a",
    how_voted: "Yea",
    dimension: "climate",
    issue_tags: ["climate"],
    prominence_score: 99,
    donor_alignment_score: 100,
    ...overrides,
  };
}

async function main() {
  const { feedCardAlignment, stanceAlignment, alignmentNote, expectedSide, viewerVoteAlignment } = await import("../lib/feedAlignment.js");
  const { cardMatchesTopic } = await import("../lib/feedUtils.js");

  const progressive = { climate: 80, guns: 20, healthcare: 50, economic: 61 };
  const conservative = { climate: 15, guns: 90, healthcare: 40 };
  const polProgressive = { climate: 88, guns: 12, healthcare: 55 };
  const followsClimate = { topics: ["climate"], politicians: [], userScores: progressive };
  const followsPol = {
    topics: [],
    politicians: ["pol-a"],
    userScores: null,
  };

  // ── Stance cutoffs match the receipt card ──────────────────────────────
  assert.strictEqual(expectedSide(61), "yea");
  assert.strictEqual(expectedSide(60), null);
  assert.strictEqual(expectedSide(40), null);
  assert.strictEqual(expectedSide(39), "nay");
  assert.strictEqual(expectedSide(null), null);
  assert.strictEqual(expectedSide(""), null);
  assert.strictEqual(expectedSide("nope"), null);
  assert.strictEqual(stanceAlignment("Yea", 80), "aligned");
  assert.strictEqual(stanceAlignment("Yea", 20), "conflict");
  assert.strictEqual(stanceAlignment("Nay", 80), "conflict");
  assert.strictEqual(stanceAlignment("Nay", 20), "aligned");
  assert.strictEqual(stanceAlignment("Yea", 50), "neutral");
  assert.strictEqual(stanceAlignment("Present", 90), "neutral");
  assert.strictEqual(stanceAlignment(null, 90), "neutral");

  // ── Green: followed topic, vote matches the user's stance ──────────────
  const yeaForClimate = feedCardAlignment(event(), followsClimate);
  assert.strictEqual(yeaForClimate.tone, "aligned");
  assert.strictEqual(yeaForClimate.label, "Aligned");
  assert.strictEqual(yeaForClimate.decidedBy, "topic");
  assert.strictEqual(yeaForClimate.issue, "climate");
  assert.strictEqual(yeaForClimate.topicSignal, "aligned");
  assert.strictEqual(alignmentNote(yeaForClimate), "Lines up with a topic you follow");

  // Score columns on the profile row are the same scores.
  const fromColumns = feedCardAlignment(event(), {
    topics: ["climate"],
    userScores: { score_climate: 92 },
  });
  assert.strictEqual(fromColumns.tone, "aligned");

  // A conservative user agrees with a Nay on that topic.
  const nayForConservative = feedCardAlignment(event({ how_voted: "Nay" }), {
    topics: ["climate"],
    userScores: conservative,
  });
  assert.strictEqual(nayForConservative.tone, "aligned");

  // Yes / Aye count as Yea. No counts as Nay.
  assert.strictEqual(feedCardAlignment(event({ how_voted: "Yes" }), followsClimate).tone, "aligned");
  assert.strictEqual(feedCardAlignment(event({ how_voted: "aye" }), followsClimate).tone, "aligned");
  assert.strictEqual(
    feedCardAlignment(event({ how_voted: "no" }), { topics: ["climate"], userScores: conservative }).tone,
    "aligned"
  );

  // Just over the line is a stance. 61 expects Yea.
  assert.strictEqual(
    feedCardAlignment(event({ issue_tags: ["economic"], dimension: "economic" }), {
      topics: ["economic"],
      userScores: progressive,
    }).tone,
    "aligned"
  );

  // ── Red: followed topic, vote goes against the user's stance ───────────
  const yeaAgainst = feedCardAlignment(event(), {
    topics: ["climate"],
    userScores: conservative,
  });
  assert.strictEqual(yeaAgainst.tone, "misaligned");
  assert.strictEqual(yeaAgainst.label, "Misaligned");
  assert.strictEqual(yeaAgainst.decidedBy, "topic");
  assert.strictEqual(alignmentNote(yeaAgainst), "Goes against a topic you follow");

  const nayAgainst = feedCardAlignment(event({ how_voted: "Nay" }), followsClimate);
  assert.strictEqual(nayAgainst.tone, "misaligned");
  assert.strictEqual(nayAgainst.topicSignal, "conflict");

  // One conflicting followed tag is enough, even if another tag agrees.
  const mixedTags = feedCardAlignment(event({ issue_tags: ["climate", "guns"] }), {
    topics: ["climate", "guns"],
    userScores: progressive,
  });
  assert.strictEqual(mixedTags.tone, "misaligned");
  assert.strictEqual(mixedTags.issue, "guns");

  // ── Neutral: no clear stance, or the topic is not followed ─────────────
  assert.strictEqual(feedCardAlignment(event(), {
    topics: ["climate"],
    userScores: { climate: 50 },
  }).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event(), {
    topics: ["climate"],
    userScores: { climate: 60 },
  }).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event(), {
    topics: ["climate"],
    userScores: { climate: 40 },
  }).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event(), {
    topics: ["climate"],
    userScores: {},
  }).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event(), {
    topics: [],
    userScores: progressive,
  }).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event(), {
    topics: ["healthcare"],
    userScores: { healthcare: 90, climate: 90 },
  }).tone, "neutral");

  // A strong score on an unfollowed dimension does not color the card.
  assert.strictEqual(feedCardAlignment(event({
    issue_tags: ["guns"],
    dimension: "climate",
  }), {
    topics: ["climate"],
    userScores: progressive,
  }).tone, "neutral");

  // Empty tags fall back to dimension. Missing tags do too.
  assert.strictEqual(feedCardAlignment(event({ issue_tags: [] }), followsClimate).tone, "aligned");
  assert.strictEqual(feedCardAlignment(event({ issue_tags: undefined }), followsClimate).tone, "aligned");
  assert.strictEqual(feedCardAlignment(event({ issue_tags: ["", "  "] }), followsClimate).tone, "aligned");

  // Non-empty tags win over dimension, same as the feed filter.
  const tagsWin = event({ issue_tags: ["guns"], dimension: "healthcare" });
  assert.strictEqual(cardMatchesTopic(tagsWin, ["healthcare"]), false);
  assert.strictEqual(feedCardAlignment(tagsWin, {
    topics: ["healthcare"],
    userScores: { healthcare: 90, guns: 90 },
  }).topicSignal, null);
  assert.strictEqual(cardMatchesTopic(tagsWin, ["guns"]), true);
  assert.strictEqual(feedCardAlignment(tagsWin, {
    topics: ["guns"],
    userScores: { guns: 10 },
  }).tone, "misaligned");

  // Legacy row: no tags, dimension is the topic.
  const legacy = event({ issue_tags: [], dimension: "healthcare" });
  assert.strictEqual(cardMatchesTopic(legacy, ["healthcare"]), true);
  assert.strictEqual(feedCardAlignment(legacy, {
    topics: ["Healthcare"],
    userScores: { healthcare: 85 },
  }).tone, "aligned");

  // Present, Not Voting, and a missing vote are not a direction.
  for (const how of ["Present", "Not Voting", "", null]) {
    assert.strictEqual(feedCardAlignment(event({ how_voted: how }), followsClimate).tone, "neutral");
  }

  assert.strictEqual(feedCardAlignment(null, followsClimate).tone, "neutral");
  assert.strictEqual(alignmentNote(feedCardAlignment(event(), { topics: [] })), "");
  assert.strictEqual(alignmentNote({ tone: "neutral" }), "");

  // prominence and donor alignment never change the color.
  const loud = feedCardAlignment(event({ prominence_score: 100, donor_alignment_score: 0 }), {
    topics: [],
    politicians: [],
    userScores: progressive,
  });
  const quiet = feedCardAlignment(event({ prominence_score: 0, donor_alignment_score: 100 }), {
    topics: [],
    politicians: [],
    userScores: progressive,
  });
  assert.strictEqual(loud.tone, "neutral");
  assert.deepStrictEqual(loud, quiet);

  // ── Green / red from a followed politician's usual pattern ─────────────
  const onPattern = feedCardAlignment(event({ politician_scores: polProgressive }), followsPol);
  assert.strictEqual(onPattern.tone, "aligned");
  assert.strictEqual(onPattern.decidedBy, "politician");
  assert.strictEqual(onPattern.politicianSignal, "aligned");
  assert.strictEqual(onPattern.topicSignal, null);
  assert.strictEqual(alignmentNote(onPattern), "Matches their usual pattern");

  const breaksPattern = feedCardAlignment(event({
    how_voted: "Nay",
    politician_scores: polProgressive,
  }), followsPol);
  assert.strictEqual(breaksPattern.tone, "misaligned");
  assert.strictEqual(breaksPattern.decidedBy, "politician");
  assert.strictEqual(alignmentNote(breaksPattern), "Breaks from their usual pattern");

  // A low pattern score expects Nay.
  assert.strictEqual(feedCardAlignment(event({
    how_voted: "Nay",
    issue_tags: ["guns"],
    politician_scores: polProgressive,
  }), followsPol).tone, "aligned");
  assert.strictEqual(feedCardAlignment(event({
    how_voted: "Yea",
    issue_tags: ["guns"],
    politician_scores: polProgressive,
  }), followsPol).tone, "misaligned");

  // Nested politicians.score_* columns, and string ids, count.
  assert.strictEqual(feedCardAlignment(event({
    politician_id: 42,
    politician_scores: undefined,
    politicians: { score_climate: "91" },
  }), {
    politicians: [42],
  }).tone, "aligned");

  // A score in the middle is not a reliable baseline.
  assert.strictEqual(feedCardAlignment(event({
    politician_scores: { climate: 50 },
  }), followsPol).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event({
    politician_scores: { climate: 60 },
  }), followsPol).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event({
    politician_scores: { climate: null },
  }), followsPol).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event({
    politician_scores: {},
  }), followsPol).tone, "neutral");

  // A score on a different issue is not this bill's pattern.
  assert.strictEqual(feedCardAlignment(event({
    issue_tags: ["climate"],
    politician_scores: { guns: 10 },
  }), followsPol).tone, "neutral");

  // Someone the user does not follow does not lend their pattern.
  assert.strictEqual(feedCardAlignment(event({
    politician_id: "pol-b",
    politician_scores: polProgressive,
  }), followsPol).tone, "neutral");
  assert.strictEqual(feedCardAlignment(event({
    politician_scores: polProgressive,
  }), {
    politicians: [],
    topics: [],
  }).tone, "neutral");

  // Pattern uses tags, not a leftover dimension, when tags are present.
  assert.strictEqual(feedCardAlignment(event({
    issue_tags: ["guns"],
    dimension: "climate",
    politician_scores: { climate: 95, guns: 8 },
  }), followsPol).tone, "misaligned");

  // Several pattern issues: one break is a misalignment.
  assert.strictEqual(feedCardAlignment(event({
    issue_tags: ["climate", "guns"],
    politician_scores: polProgressive,
  }), followsPol).tone, "misaligned");

  // ── Stance wins when the politician pattern disagrees ──────────────────
  // The user supports the Yea. The politician usually votes Nay. Green.
  const supportBeatsPattern = feedCardAlignment(event({
    politician_scores: { climate: 10 },
  }), {
    topics: ["climate"],
    politicians: ["pol-a"],
    userScores: progressive,
  });
  assert.strictEqual(supportBeatsPattern.tone, "aligned");
  assert.strictEqual(supportBeatsPattern.decidedBy, "topic");
  assert.strictEqual(supportBeatsPattern.politicianSignal, "conflict");

  // The user opposes the Yea. The politician usually votes Yea. Red.
  const opposeBeatsPattern = feedCardAlignment(event({
    politician_scores: polProgressive,
  }), {
    topics: ["climate"],
    politicians: ["pol-a"],
    userScores: conservative,
  });
  assert.strictEqual(opposeBeatsPattern.tone, "misaligned");
  assert.strictEqual(opposeBeatsPattern.decidedBy, "topic");
  assert.strictEqual(opposeBeatsPattern.politicianSignal, "aligned");

  // Both agree.
  const bothGreen = feedCardAlignment(event({ politician_scores: polProgressive }), {
    topics: ["climate"],
    politicians: ["pol-a"],
    userScores: progressive,
  });
  assert.strictEqual(bothGreen.tone, "aligned");
  assert.strictEqual(bothGreen.topicSignal, "aligned");
  assert.strictEqual(bothGreen.politicianSignal, "aligned");

  const bothRed = feedCardAlignment(event({
    how_voted: "Nay",
    politician_scores: polProgressive,
  }), {
    topics: ["climate"],
    politicians: ["pol-a"],
    userScores: progressive,
  });
  assert.strictEqual(bothRed.tone, "misaligned");
  assert.strictEqual(bothRed.topicSignal, "conflict");
  assert.strictEqual(bothRed.politicianSignal, "conflict");

  // Followed topic with no score falls through to the politician pattern.
  const fallThrough = feedCardAlignment(event({ politician_scores: polProgressive }), {
    topics: ["climate"],
    politicians: ["pol-a"],
    userScores: { climate: 45 },
  });
  assert.strictEqual(fallThrough.tone, "aligned");
  assert.strictEqual(fallThrough.decidedBy, "politician");
  assert.strictEqual(fallThrough.topicSignal, null);

  // Followed topic the card does not match, plus a followed politician.
  assert.strictEqual(feedCardAlignment(event({
    issue_tags: ["guns"],
    politician_scores: { guns: 15 },
  }), {
    topics: ["climate"],
    politicians: ["pol-a"],
    userScores: progressive,
  }).tone, "misaligned");

  // Blank politician id is not a follow, even if the list is messy.
  assert.strictEqual(feedCardAlignment(event({
    politician_id: "  ",
    politician_scores: polProgressive,
  }), {
    politicians: ["", "  "],
  }).tone, "neutral");

  const wary = viewerVoteAlignment("Nay", ["economic"], { economic: 20 });
  assert.strictEqual(wary.tone, "with");
  assert.strictEqual(wary.label, "Voted Nay · with your views");
  const against = viewerVoteAlignment("Yea", ["economic"], { economic: 20 });
  assert.strictEqual(against.tone, "against");
  assert.strictEqual(against.label, "Voted Yea · against your views");
  const noQuiz = viewerVoteAlignment("Nay", ["economic"], null);
  assert.strictEqual(noQuiz.tone, "neutral");
  assert.ok(noQuiz.hint.includes("optional quiz"));
  assert.ok(!/red|yellow|green/i.test(`${wary.label} ${against.label} ${noQuiz.hint}`));

  console.log("feed alignment tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
