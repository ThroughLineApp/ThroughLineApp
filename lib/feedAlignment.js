// Color for a feed card, from scores the app already stores.
//
// User scores and politician scores share one scale (beliefScoring):
// 0 is the most conservative, 100 is the most progressive.
// The receipt card already treats a score above 60 as expecting a Yea
// and a score below 40 as expecting a Nay. 40 through 60 is not a
// clear stance, and it is not a reliable pattern.
//
// A Yea is the progressive side of the bill's issue. A Nay is the
// conservative side. That is the same comparison the receipt card uses.
//
// Two signals, in this order:
// 1. Followed topic. The card's issues are its issue_tags. An empty tag
//    list falls back to dimension, which is the same rule as the feed
//    filter. A matching topic counts only when the user has a clear
//    score there. One followed topic in conflict is enough to call the
//    vote a misalignment.
// 2. Followed politician. Used only when no followed topic has a clear
//    score. The baseline is that politician's score on the bill's issue.
//    A vote that matches the baseline is aligned. A vote that breaks it
//    is misaligned.
//
// The user's stance wins when both exist. A vote they support stays
// green even if it breaks a followed politician's usual pattern. A vote
// against something they support stays red even if it matches that pattern.
// Neither signal, or a vote that is not a Yea or a Nay, stays neutral.
// prominence_score and donor_alignment_score are not inputs.

export const STANCE_YEA_ABOVE = 60;
export const STANCE_NAY_BELOW = 40;

const YEA = new Set(["yea", "aye", "yes", "y"]);
const NAY = new Set(["nay", "no", "n"]);

function cleanList(values) {
  if (!Array.isArray(values)) return [];
  const seen = new Set();
  const out = [];
  for (const value of values) {
    if (value == null) continue;
    const text = String(value).trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out;
}

function voteSide(howVoted) {
  const value = String(howVoted || "").trim().toLowerCase();
  if (YEA.has(value)) return "yea";
  if (NAY.has(value)) return "nay";
  return null;
}

function scoreNumber(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n;
}

function readScore(bag, dimension) {
  if (!bag || !dimension) return null;
  if (Object.prototype.hasOwnProperty.call(bag, dimension)) {
    const direct = scoreNumber(bag[dimension]);
    if (direct != null) return direct;
  }
  return scoreNumber(bag[`score_${dimension}`]);
}

// Above 60 expects Yea. Below 40 expects Nay. Anything else is unclear.
export function expectedSide(score) {
  const n = scoreNumber(score);
  if (n == null) return null;
  if (n > STANCE_YEA_ABOVE) return "yea";
  if (n < STANCE_NAY_BELOW) return "nay";
  return null;
}

// "aligned" | "conflict" | "neutral"
// Same cutoffs as the receipt card. Present, missing, and mid scores
// are neutral because the direction is not clear.
export function stanceAlignment(howVoted, score) {
  const vote = voteSide(howVoted);
  const expected = expectedSide(score);
  if (!vote || !expected) return "neutral";
  return vote === expected ? "aligned" : "conflict";
}

function cardIssues(event) {
  const tags = Array.isArray(event?.issue_tags)
    ? event.issue_tags
      .map((tag) => String(tag || "").trim().toLowerCase())
      .filter(Boolean)
    : [];
  if (tags.length) return [...new Set(tags)];
  const dimension = String(event?.dimension || "").trim().toLowerCase();
  return dimension ? [dimension] : [];
}

function politicianBag(event) {
  if (!event) return null;
  if (event.politician_scores && typeof event.politician_scores === "object") {
    return event.politician_scores;
  }
  if (event.politicians && typeof event.politicians === "object") {
    return event.politicians;
  }
  return null;
}

function foldSignals(pairs) {
  if (pairs.some((pair) => pair.signal === "conflict")) return "conflict";
  if (pairs.some((pair) => pair.signal === "aligned")) return "aligned";
  return null;
}

function issueFor(pairs, signal) {
  const hit = pairs.find((pair) => pair.signal === signal);
  return hit ? hit.issue : null;
}

function resultFor(tone, decidedBy, issue, topicSignal, politicianSignal) {
  return {
    tone,
    label: tone === "aligned" ? "Aligned" : tone === "misaligned" ? "Misaligned" : "",
    decidedBy,
    issue,
    topicSignal,
    politicianSignal,
  };
}

const NEUTRAL = resultFor("neutral", null, null, null, null);

export function feedCardAlignment(event, {
  topics = [],
  politicians = [],
  userScores = null,
} = {}) {
  if (!event) return { ...NEUTRAL };
  const vote = voteSide(event.how_voted);
  if (!vote) return { ...NEUTRAL };

  const issues = cardIssues(event);
  const followed = new Set(cleanList(topics).map((topic) => topic.toLowerCase()));
  const topicPairs = [];
  for (const issue of issues) {
    if (!followed.has(issue)) continue;
    const signal = stanceAlignment(event.how_voted, readScore(userScores, issue));
    if (signal === "neutral") continue;
    topicPairs.push({ issue, signal });
  }
  const topicSignal = foldSignals(topicPairs);

  const polId = event.politician_id != null ? String(event.politician_id).trim() : "";
  const followedPols = new Set(cleanList(politicians));
  const politicianFollowed = polId !== "" && followedPols.has(polId);
  const polBag = politicianBag(event);
  const politicianPairs = [];
  if (politicianFollowed && polBag) {
    for (const issue of issues) {
      const signal = stanceAlignment(event.how_voted, readScore(polBag, issue));
      if (signal === "neutral") continue;
      politicianPairs.push({ issue, signal });
    }
  }
  const politicianSignal = foldSignals(politicianPairs);

  if (topicSignal) {
    const tone = topicSignal === "aligned" ? "aligned" : "misaligned";
    const issue = issueFor(topicPairs, topicSignal) || topicPairs[0].issue;
    return resultFor(tone, "topic", issue, topicSignal, politicianSignal);
  }

  if (politicianSignal) {
    const tone = politicianSignal === "aligned" ? "aligned" : "misaligned";
    const issue = issueFor(politicianPairs, politicianSignal) || politicianPairs[0].issue;
    return resultFor(tone, "politician", issue, null, politicianSignal);
  }

  return { ...NEUTRAL };
}

// Pill alignment uses the viewer's quiz scores on the bill's issues.
// A followed topic is not required. Mid scores, missing quiz data, and
// unmapped issues stay neutral.
export function viewerVoteAlignment(howVoted, issues, userScores) {
  const vote = voteSide(howVoted);
  const voteWord = vote === "yea" ? "Yea" : vote === "nay" ? "Nay" : String(howVoted || "vote");
  const neutral = {
    tone: "neutral",
    label: vote ? `Voted ${voteWord}` : "Vote not recorded",
    hint: "Take the optional quiz to see how this lines up with you",
  };
  if (!vote || !userScores) return neutral;

  const mapped = (Array.isArray(issues) ? issues : [])
    .map((issue) => String(issue || "").trim().toLowerCase())
    .filter(Boolean);
  if (!mapped.length) return neutral;

  const signals = [];
  for (const issue of mapped) {
    const signal = stanceAlignment(howVoted, readScore(userScores, issue));
    if (signal !== "neutral") signals.push(signal);
  }
  if (!signals.length) return neutral;
  const tone = signals.includes("conflict") ? "against" : "with";
  return {
    tone,
    label: tone === "with" ? `Voted ${voteWord} · with your views` : `Voted ${voteWord} · against your views`,
    hint: "",
  };
}

export function alignmentNote(result) {
  if (!result || result.tone === "neutral") return "";
  if (result.decidedBy === "politician") {
    return result.tone === "aligned"
      ? "Matches their usual pattern"
      : "Breaks from their usual pattern";
  }
  return result.tone === "aligned"
    ? "Lines up with a topic you follow"
    : "Goes against a topic you follow";
}
