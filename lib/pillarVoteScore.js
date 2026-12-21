// Live 12-pillar vote scores from recorded roll calls.
//
// A vote is scored only when:
//   1. the position is Yea or Nay,
//   2. the bill maps to one of the 12 pillars,
//   3. the bill text shows which end of that pillar's scale a Yea supports.
//
// Passage and suspension votes count. Motions to recommit, previous
// question, and other procedural votes are skipped because a Yea there
// does not mean support for the bill itself.
//
// Below MIN_VOTE_COUNT classified votes, vote_score stays null and the
// UI shows "Limited record".

"use strict";

const { DIMENSIONS } = require("./politicianMatch");
const { MIN_VOTE_COUNT } = require("./pillarScores");

const YEA = new Set(["yea", "aye", "yes", "y"]);
const NAY = new Set(["nay", "no", "n"]);

const PASSAGE = /\b(on passage|suspend the rules and pass|suspend the rules and concur|on agreeing to the resolution|passage of)\b/i;
const PROCEDURAL = /\b(recommit|previous question|motion to commit|motion to discharge|cloture|adjourn|table the)\b/i;
const DISAPPROVAL = /\b(congressional disapproval|disapproving the rule|nullif(?:y|ies)|providing for congressional disapproval)\b/i;

// Keyword poles follow lib/thumbprintFraming.js: 0 is the first pole,
// 100 is the second. These are descriptive bill-text cues, not identity labels.
const POLE_RULES = {
  economic: {
    high: /\b(minimum wage|earned income|child tax credit|paid leave|unemployment insurance|social security (?:expansion|benefit)|tax(?:es)? on (?:the )?(?:wealthy|billionaire|high[- ]income)|public investment|infrastructure investment|collective bargaining)\b/i,
    low: /\b(tax cuts?|tax relief|deregulat|spending cuts?|balanced budget|repeal(?:ing)? (?:the )?estate tax|right[- ]to[- ]work)\b/i,
  },
  healthcare: {
    high: /\b(medicare for all|public option|drug price negotiat|medicaid expansion|affordable care act|universal coverage|insulin cap)\b/i,
    low: /\b(repeal(?:ing)? (?:the )?(?:affordable care|obamacare)|health savings account|association health plan|price controls? kill)\b/i,
  },
  climate: {
    high: /\b(clean energy|renewable|greenhouse|climate|emissions? (?:reduction|standard)|pollution control|endangered species|clean water|paris agreement)\b/i,
    low: /\b(oil and gas|offshore drilling|fossil fuel|coal lease|pipeline approval|energy dominance|anwr)\b/i,
  },
  criminal: {
    high: /\b(sentencing reform|first step act|police reform|reentry|treatment instead|marijuana decriminal|expungement)\b/i,
    low: /\b(mandatory minimum|truth in sentencing|qualified immunity|cash bail|tough on crime|fentanyl trafficking penalty)\b/i,
  },
  immigration: {
    high: /\b(path(?:way)? to (?:citizenship|legal status)|dream act|asylum|refugee|daca|family reunification)\b/i,
    low: /\b(border wall|remain in mexico|title 42|deportation|illegal immigration|asylum restriction|enforcement first)\b/i,
  },
  foreign: {
    high: /\b(diplomacy|humanitarian aid|remove(?:al of)? united states armed forces|war powers|ceasefire|united nations)\b/i,
    low: /\b(authorization for use of military force|defense authorization|troop increase|military aid|sanctions against)\b/i,
  },
  education: {
    high: /\b(public school funding|title i|pell grant|student loan forgiveness|idea funding|school lunch)\b/i,
    low: /\b(school choice|voucher|education savings account|charter school expansion|local control of education)\b/i,
  },
  freedom: {
    high: /\b(reproductive freedom|abortion access|marriage equality|privacy of personal|first amendment protection)\b/i,
    low: /\b(born[- ]alive|heartbeat|religious freedom restoration against|parents.? bill of rights restriction)\b/i,
  },
  guns: {
    high: /\b(background check|assault weapon|red flag|ghost gun|safe storage|gun safety|bump stock)\b/i,
    low: /\b(concealed carry reciprocity|second amendment protection|hearing protection act|suppressor deregulation)\b/i,
  },
  housing: {
    high: /\b(public housing|housing trust fund|section 8|homeless assistance|tenant protection|fair housing)\b/i,
    low: /\b(zoning preemption repeal|reduce housing regulation|opportunity zone expansion without affordability)\b/i,
  },
  tech: {
    high: /\b(data privacy|children.?s online privacy|algorithmic transparency|antitrust against (?:big )?tech|cybersecurity standards)\b/i,
    low: /\b(section 230 expansion|light[- ]touch|preempt state privacy|encryption backdoor)\b/i,
  },
  voting: {
    high: /\b(voting rights|john lewis|automatic voter registration|mail voting|early voting|campaign finance disclosure)\b/i,
    low: /\b(voter id|proof of citizenship to vote|election integrity|save act|ballot harvesting ban)\b/i,
  },
};

function voteSide(position) {
  const value = String(position || "").trim().toLowerCase();
  if (YEA.has(value)) return "yea";
  if (NAY.has(value)) return "nay";
  return null;
}

function isPassageVote(question) {
  const text = String(question || "");
  if (PROCEDURAL.test(text) && !PASSAGE.test(text)) return false;
  if (!text.trim()) return true;
  if (PASSAGE.test(text)) return true;
  if (/^on passage$/i.test(text.trim())) return true;
  return !PROCEDURAL.test(text);
}

function billPole(pillar, text) {
  const rules = POLE_RULES[pillar];
  if (!rules) return null;
  const blob = String(text || "");
  if (!blob.trim()) return null;
  const high = rules.high.test(blob);
  const low = rules.low.test(blob);
  if (high === low) return null;
  let pole = high ? "high" : "low";
  if (DISAPPROVAL.test(blob)) pole = pole === "high" ? "low" : "high";
  return pole;
}

function voteScoreForSide(side, pole) {
  if (!side || !pole) return null;
  const yeaHigh = pole === "high";
  if (side === "yea") return yeaHigh ? 100 : 0;
  return yeaHigh ? 0 : 100;
}

function classifyVote({ question, billTitle, billSummary, pillars }) {
  if (!isPassageVote(question)) return [];
  const text = [billTitle, billSummary, question].filter(Boolean).join(" ");
  const tags = Array.isArray(pillars) ? pillars.filter((p) => DIMENSIONS.includes(p)) : [];
  const scored = [];
  for (const pillar of tags) {
    const pole = billPole(pillar, text);
    if (!pole) continue;
    scored.push({ pillar, pole });
  }
  return scored;
}

function scorePoliticianVotes(votes) {
  const buckets = {};
  for (const pillar of DIMENSIONS) buckets[pillar] = [];

  const seen = new Set();
  for (const vote of votes || []) {
    const side = voteSide(vote.position || vote.how_voted || vote.vote_position);
    if (!side) continue;
    const key = [
      vote.politician_id || "",
      vote.bill_id || vote.bill_key || vote.bill_title || "",
      String(vote.vote_date || vote.voted_at || "").slice(0, 10),
      side,
      vote.question || vote.bill_name || "",
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    const classified = classifyVote({
      question: vote.question || vote.bill_name || vote.vote_question,
      billTitle: vote.official_title || vote.bill_title_official || vote.cached_title,
      billSummary: vote.bill_summary,
      pillars: vote.issue_tags || vote.pillars || (vote.dimension ? [vote.dimension] : []),
    });
    for (const row of classified) {
      const value = voteScoreForSide(side, row.pole);
      if (value == null) continue;
      buckets[row.pillar].push(value);
    }
  }

  const pillars = {};
  for (const pillar of DIMENSIONS) {
    const values = buckets[pillar];
    const vote_count = values.length;
    const enough = vote_count >= MIN_VOTE_COUNT;
    const vote_score = enough
      ? Math.round(values.reduce((sum, n) => sum + n, 0) / vote_count)
      : null;
    pillars[pillar] = { pillar, vote_score, vote_count, limited: !enough };
  }
  return pillars;
}

function rhetoricFromStatements(statements) {
  const buckets = {};
  for (const pillar of DIMENSIONS) buckets[pillar] = [];
  for (const row of statements || []) {
    const pillar = String(row.pillar || "").trim().toLowerCase();
    if (!DIMENSIONS.includes(pillar)) continue;
    const stance = Number(row.stance_value);
    if (!Number.isFinite(stance)) continue;
    buckets[pillar].push(Math.max(0, Math.min(100, stance)));
  }
  const out = {};
  for (const pillar of DIMENSIONS) {
    const values = buckets[pillar];
    out[pillar] = {
      rhetoric_count: values.length,
      rhetoric_score: values.length
        ? Math.round(values.reduce((sum, n) => sum + n, 0) / values.length)
        : null,
    };
  }
  return out;
}

function mergeScoreRows({ politicianId, votePillars, rhetoricPillars }) {
  const rows = [];
  for (const pillar of DIMENSIONS) {
    const vote = votePillars?.[pillar] || { vote_score: null, vote_count: 0 };
    const rhetoric = rhetoricPillars?.[pillar] || { rhetoric_score: null, rhetoric_count: 0 };
    const voteScore = vote.vote_score;
    const rhetoricScore = rhetoric.rhetoric_score;
    const gap = voteScore != null && rhetoricScore != null
      ? Math.round(Math.abs(rhetoricScore - voteScore) * 10) / 10
      : null;
    rows.push({
      politician_id: politicianId,
      pillar,
      rhetoric_score: rhetoricScore,
      rhetoric_count: rhetoric.rhetoric_count || 0,
      vote_score: voteScore,
      vote_count: vote.vote_count || 0,
      gap_score: gap,
      updated_at: new Date().toISOString(),
    });
  }
  return rows;
}

module.exports = {
  DIMENSIONS,
  MIN_VOTE_COUNT,
  voteSide,
  isPassageVote,
  billPole,
  voteScoreForSide,
  classifyVote,
  scorePoliticianVotes,
  rhetoricFromStatements,
  mergeScoreRows,
};
