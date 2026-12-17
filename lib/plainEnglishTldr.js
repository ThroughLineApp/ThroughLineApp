// Plain-English reading of one receipt.
//
// The sentences use only fields on the record, plus the ordinary meaning of a
// named parliamentary motion (cloture, a rule, an amendment vote). They do not
// guess a policy effect, a motive, or a party.

"use strict";

const FORBIDDEN = /\b(grift|corrupt|shill|bought|bribe|sold out|quid pro quo|democrat|republican|liberal|conservative|partisan|crooked|shady)\b/i;

const DIMENSION_SUFFIXES = [
  "Economic Policy",
  "Healthcare",
  "Climate & Energy",
  "Criminal Justice",
  "Immigration",
  "Foreign Policy",
  "Education",
  "Personal Freedom",
  "Gun Policy",
  "Housing & Urban",
  "Tech & Privacy",
  "Electoral Rights",
];

const MOTIONS = [
  {
    id: "cloture",
    test: (text) => /\bcloture\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to limit debate on ${measure} so the chamber can move toward a final vote.`
      : "This vote decides whether to limit debate so the chamber can move toward a final vote.",
  },
  {
    id: "motion_to_table",
    test: (text) => /\bmotion to table\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to set ${measure} aside instead of voting on its substance.`
      : "This vote decides whether to set the measure aside instead of voting on its substance.",
  },
  {
    id: "previous_question",
    test: (text) => /\bprevious question\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to end debate on ${measure} and take that question immediately.`
      : "This vote decides whether to end debate and take the underlying question immediately.",
  },
  {
    id: "motion_to_recommit",
    test: (text) => /\bmotion to recommit\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to send ${measure} back to committee instead of passing it as written.`
      : "This vote decides whether to send the bill back to committee instead of passing it as written.",
  },
  {
    id: "suspend_rules",
    test: (text) => /\bsuspend the rules\b/i.test(text),
    sentence: () => "This is a faster House vote that limits debate and limits changes to the measure.",
  },
  {
    id: "motion_to_proceed",
    test: (text) => /\bmotion to proceed\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether the chamber will begin formal consideration of ${measure}.`
      : "This vote decides whether the chamber will begin formal consideration of the measure.",
  },
  {
    id: "conference_report",
    test: (text) => /\bconference report\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to accept the House and Senate compromise text of ${measure}.`
      : "This vote decides whether to accept the final compromise text worked out by the House and the Senate.",
  },
  {
    id: "nomination",
    test: (text) => /\b(on the nomination|nomination vote|confirmation vote|confirmation)\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to approve ${measure} for a federal post.`
      : "This vote decides whether to approve a person for a federal post.",
  },
  {
    id: "resolution",
    test: (text) => /\b(on agreeing to the resolution|on the resolution|resolution vote)\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote decides whether to adopt ${measure}.`
      : "This vote decides whether to adopt a resolution.",
  },
  {
    id: "rule",
    test: (text) => /\b(on the rule\b|special rule|providing for consideration)\b/i.test(text),
    sentence: (measure) => measure
      ? `This vote sets the debate rules for ${measure}, including speaking time and which changes are allowed, rather than deciding the measure itself.`
      : "This vote sets the debate rules for a bill, including speaking time and which changes are allowed, rather than deciding the bill itself.",
  },
];

const BILL_KINDS = [
  {
    id: "omnibus",
    test: (text) => /\bomnibus\b/i.test(text),
    sentence: () => "This vote is on one large bill that packages many separate measures together.",
  },
  {
    id: "continuing_resolution",
    test: (text) => /\b(continuing resolution|stopgap)\b/i.test(text),
    sentence: () => "This vote is on a stopgap spending bill that keeps government funding going for a limited time.",
  },
  {
    id: "appropriations",
    test: (text) => /\bappropriat/i.test(text),
    sentence: () => "This vote is on a spending bill that sets how much money a program or agency can use.",
  },
  {
    id: "reauthorization",
    test: (text) => /\breauthoriz/i.test(text),
    sentence: () => "This vote is on whether to renew an existing law and the rules that come with it.",
  },
  {
    id: "amendment",
    test: (text) => isAmendmentVote(text),
    sentence: (measure) => measure
      ? `This vote is on a proposed change to ${measure}, not necessarily the final vote on the whole bill.`
      : "This vote is on a proposed change to a bill, not necessarily the final vote on the whole bill.",
  },
];

function squash(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function isAmendmentVote(text) {
  const t = squash(text);
  if (!t) return false;
  if (/^\s*a bill to amend\b/i.test(t)) return false;
  return /\b(on agreeing to the amendment|amendment vote|amendment no\.|amendment offered|substitute amendment|to the amendment|an amendment|on the amendment)\b/i.test(t);
}

function signalText(record) {
  const voteType = squash(record?.vote_type);
  const usefulType = /roll[_\s-]*call/i.test(voteType) ? "" : voteType;
  return [record?.bill_name, record?.bill_name_enriched, record?.bill_id, usefulType]
    .map(squash)
    .filter(Boolean)
    .join(" \n ");
}

function summaryText(record) {
  return [record?.vote_impact, record?.relevant_excerpt, record?.throughline_summary]
    .map(squash)
    .filter(Boolean)
    .join(" ");
}

function wordCount(text) {
  const t = squash(text);
  return t ? t.split(" ").length : 0;
}

function isDenseTitle(title) {
  const t = squash(title);
  if (!t) return false;
  const words = wordCount(t);
  if (words >= 24) return true;
  if (/\b(u\.s\.c\.|public law|hereinafter|notwithstanding|subtitle|sec\.\s*\d)/i.test(t)) return true;
  if ((t.match(/;/g) || []).length >= 1 && words >= 14) return true;
  if ((t.match(/,/g) || []).length >= 4 && words >= 18) return true;
  return false;
}

function isTechnicalSummary(text) {
  const t = squash(text);
  if (!t) return false;
  const words = wordCount(t);
  const jargon = (t.match(/\b(pursuant|hereinafter|notwithstanding|authorization of appropriations|cloture|reauthorization|omnibus|conferees|engrossed|enrolled|u\.s\.c\.)\b/gi) || []).length;
  return words >= 48 || (jargon >= 2 && words >= 24);
}

function stripDimensionSuffix(title) {
  let t = squash(title);
  for (const suffix of DIMENSION_SUFFIXES) {
    const pattern = new RegExp(`\\s+[—–-]\\s+${suffix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    t = t.replace(pattern, "");
  }
  return squash(t);
}

function stripMotionPrefix(title) {
  let t = stripDimensionSuffix(title);
  const patterns = [
    /^(on\s+)?(the\s+)?cloture(\s+motion|\s+on\s+the\s+motion\s+to\s+proceed)?\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?motion\s+to\s+table\b[:\s,–—-]*/i,
    /^(on\s+)?ordering\s+the\s+previous\s+question\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?previous\s+question\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?motion\s+to\s+recommit\b[:\s,–—-]*/i,
    /^(on\s+)?motion\s+to\s+suspend\s+the\s+rules\s+and\s+(pass|agree)(\s+to)?\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?motion\s+to\s+proceed\b[:\s,–—-]*/i,
    /^(on\s+)?agreeing\s+to\s+the\s+amendment\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?conference\s+report\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?nomination\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?passage\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?resolution\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?joint\s+resolution\b[:\s,–—-]*/i,
    /^(on\s+)?(the\s+)?rule\b[:\s,–—-]*/i,
    /^(vote\s+on|final\s+passage\s+vote|amendment\s+vote|cloture\s+vote|resolution\s+vote|nomination\s+vote|conference\s+report\s+vote|motion\s+to\s+recommit|joint\s+resolution\s+vote)\b\s*[—–:-]*\s*/i,
    /^(providing\s+for\s+consideration(\s+of(\s+the\s+bill)?)?)\b[:\s,–—-]*/i,
  ];
  let guard = 0;
  while (guard < 4) {
    const next = patterns.reduce((current, pattern) => squash(current.replace(pattern, "")), t);
    if (next === t) break;
    t = next;
    guard += 1;
  }
  return t;
}

function isOnlyDimension(title) {
  return DIMENSION_SUFFIXES.some((suffix) => suffix.toLowerCase() === squash(title).toLowerCase());
}

function shortTitle(record) {
  const candidates = [record?.bill_name_enriched, record?.bill_name];
  for (const candidate of candidates) {
    const cleaned = stripMotionPrefix(candidate);
    if (!cleaned || isOnlyDimension(cleaned)) continue;
    if (wordCount(cleaned) > 18) continue;
    if (isDenseTitle(cleaned)) continue;
    if (MOTIONS.some((motion) => motion.test(cleaned)) || BILL_KINDS.some((kind) => kind.test(cleaned))) continue;
    return cleaned;
  }
  return "";
}

function measureName(record) {
  const raw = [record?.bill_name_enriched, record?.bill_name, record?.bill_id].map(squash).filter(Boolean).join(" ");
  const act = raw.match(/\b((?:[A-Z0-9][\w'’.&/-]*\s+){0,7}(?:Act|Resolution))\b/);
  if (act) {
    const name = act[1].replace(/^(On|To|The|Agreeing to the|Agreeing to)\s+/i, "").trim();
    const lower = name.toLowerCase();
    const generic = /^(cloture|motion|previous|special|continuing|consolidated|resolution|act|amendment|bill)$/i.test(name)
      || /^(the\s+)?(resolution|act|amendment|bill)$/i.test(lower);
    if (!generic && name.split(/\s+/).length <= 8 && !DIMENSION_SUFFIXES.some((suffix) => suffix.toLowerCase() === lower)) {
      return `the ${name}`;
    }
  }
  const bill = raw.match(/\b((?:H\.?\s*R\.?|S\.|H\.?\s*J\.?\s*Res\.?|S\.?\s*J\.?\s*Res\.?|H\.?\s*Res\.?|S\.?\s*Res\.?)\s*\d+)\b/i);
  if (!bill) return "";
  return prettyBill(bill[1]);
}

function prettyBill(value) {
  return squash(value)
    .replace(/\bH\s*J\s*RES\b/i, "H.J.Res.")
    .replace(/\bS\s*J\s*RES\b/i, "S.J.Res.")
    .replace(/\bH\s*CON\s*RES\b/i, "H.Con.Res.")
    .replace(/\bS\s*CON\s*RES\b/i, "S.Con.Res.")
    .replace(/\bH\s*RES\b/i, "H.Res.")
    .replace(/\bS\s*RES\b/i, "S.Res.")
    .replace(/\bH\s*R\b/i, "H.R.")
    .replace(/\bS\s+(?=\d)/i, "S. ");
}

function firstPlainSentence(record) {
  const blobs = [record?.vote_impact, record?.relevant_excerpt, record?.throughline_summary];
  for (const blob of blobs) {
    const text = squash(blob);
    if (!text) continue;
    const parts = text.split(/(?<=[.!?])\s+(?=[A-Z“"])/);
    const sentence = squash(parts[0]);
    if (!sentence) continue;
    const words = wordCount(sentence);
    if (words < 8 || words > 32) continue;
    if ((sentence.match(/[.!?]/g) || []).length !== 1) continue;
    if (!/[.!?]$/.test(sentence)) continue;
    if (FORBIDDEN.test(sentence)) continue;
    if (/\$\s?\d|\b(donation|donor|received|pac|days?\s+after|days?\s+before)\b/i.test(sentence)) continue;
    if (/\b(pursuant|hereinafter|notwithstanding|cloture|u\.s\.c|conferees|engrossed|enrolled|reauthorization|omnibus|appropriation)\b/i.test(sentence)) continue;
    return sentence;
  }
  return "";
}

function isComplexVote(record) {
  const input = record || {};
  const titles = signalText(input);
  const summaries = summaryText(input);
  const reasons = [];
  let motion = null;
  let kind = null;

  for (const entry of MOTIONS) {
    if (entry.test(titles)) {
      motion = entry;
      reasons.push(entry.id);
      break;
    }
  }
  for (const entry of BILL_KINDS) {
    if (entry.test(titles) || entry.test(summaries)) {
      if (!kind) kind = entry;
      if (!reasons.includes(entry.id)) reasons.push(entry.id);
    }
  }
  const title = squash(input.bill_name_enriched || input.bill_name);
  if (isDenseTitle(title)) reasons.push("dense_title");
  if (isTechnicalSummary(summaries)) reasons.push("technical_summary");

  return {
    complex: reasons.length > 0,
    reasons,
    motion,
    kind,
  };
}

function finishSentence(text) {
  const t = squash(text);
  if (!t) return "";
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

function whatThisVoteDoes(record, detection) {
  const plain = detection.motion ? "" : firstPlainSentence(record);
  if (plain) return finishSentence(plain);
  const measure = measureName(record);
  if (detection.motion) return finishSentence(detection.motion.sentence(measure));
  if (detection.kind) return finishSentence(detection.kind.sentence(measure));
  if (detection.complex) {
    return "This vote is on a long, technical measure, and the record does not include a short plain-language description of its effect.";
  }
  const title = shortTitle(record);
  if (title) {
    if (/^(H\.R\.|S\.|H\. ?Res|S\. ?Res|H\.J\.|S\.J\.)/i.test(title)) {
      return `This is a vote on ${title}.`;
    }
    if (/^the\b/i.test(title)) return `This is a vote on ${title}.`;
    return `This is a vote on the ${title}.`;
  }
  return "The record does not say what this vote would do.";
}

function formatMoney(value) {
  if (value == null || value === "") return "";
  const numeric = typeof value === "number" ? value : Number(String(value).replace(/[$,\s]/g, ""));
  if (!Number.isFinite(numeric)) return "";
  const sign = numeric < 0 ? "-" : "";
  const abs = Math.abs(numeric);
  const digits = Number.isInteger(abs) ? 0 : 2;
  const fixed = abs.toFixed(digits);
  const [whole, frac] = fixed.split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${sign}$${withCommas}${frac ? `.${frac}` : ""}`;
}

function industryLabel(value) {
  const t = squash(value).replace(/\s+industry$/i, "");
  if (!t || /^unknown$/i.test(t)) return "";
  return t;
}

function safeGoal(value) {
  const t = squash(value).replace(/[.]+$/g, "");
  if (!t || t.length > 160) return "";
  if (FORBIDDEN.test(t)) return "";
  return t;
}

function donorName(record) {
  const name = squash(record?.donor_pac_name || record?.donor_name);
  if (!name) return "";
  if (/^C\d{8}$/i.test(name)) return "";
  if (/^unknown(\s+pac)?$/i.test(name)) return "";
  return name;
}

function politicianName(record) {
  const raw = record?.politician_name || record?.politician?.name || record?.politicians?.name || "";
  let name = squash(raw);
  name = name.replace(/\s*\((?:[DRI]|Democrat|Republican|Independent)[^)]*\)\s*$/i, "");
  name = name.replace(/\s*[-–—]\s*[DRI]\s*$/i, "");
  name = squash(name);
  if (!name || /^unknown(\s+politician)?$/i.test(name)) return "";
  return name;
}

function normalizeVote(value) {
  const v = squash(value).toLowerCase().replace(/[.]+$/g, "");
  if (!v || v === "—" || v === "-" || v === "unknown") return "";
  if (["yea", "yes", "y", "aye"].includes(v)) return "YEA";
  if (["nay", "no", "n"].includes(v)) return "NAY";
  if (v === "present") return "PRESENT";
  if (["not voting", "not-voting", "nv", "absent"].includes(v)) return "NOT_VOTING";
  return "";
}

function voteClause(record) {
  const vote = normalizeVote(record?.how_voted);
  if (!vote) return "";
  const name = politicianName(record);
  if (vote === "NOT_VOTING") {
    return name ? `${name} is recorded as not voting` : "The politician is recorded as not voting";
  }
  return `${name || "The politician"} voted ${vote}`;
}

function timingText(record) {
  let days = record?.days_between;
  if (days == null || days === "") {
    const donation = Date.parse(record?.donation_date);
    const vote = Date.parse(record?.vote_date);
    if (Number.isFinite(donation) && Number.isFinite(vote)) {
      days = Math.round((vote - donation) / 86400000);
    }
  }
  if (days == null || days === "") return "";
  const rounded = Math.round(Number(days));
  if (!Number.isFinite(rounded)) return "";
  const abs = Math.abs(rounded);
  if (abs === 0) return "The donation is dated the same day as the vote";
  const unit = abs === 1 ? "day" : "days";
  if (rounded > 0) return `The donation is dated ${abs} ${unit} before the vote`;
  return `The donation is dated ${abs} ${unit} after the vote`;
}

function sentenceFromDetails(details) {
  const items = details.filter(Boolean);
  if (!items.length) return "";
  const rendered = items.map((part, index) => {
    if (index === 0) return part.charAt(0).toUpperCase() + part.slice(1);
    if (/^(the|a|an)\b/i.test(part)) return part.charAt(0).toLowerCase() + part.slice(1);
    return part;
  });
  if (rendered.length === 1) return rendered[0];
  if (rendered.length === 2) return `${rendered[0]}, and ${rendered[1]}`;
  return `${rendered.slice(0, -1).join(", ")}, and ${rendered[rendered.length - 1]}`;
}

function buildThroughline(record) {
  const donor = donorName(record);
  const amount = formatMoney(record?.donation_amount);
  const industry = industryLabel(record?.donor_industry);
  const goal = safeGoal(record?.donor_goal);
  const timing = timingText(record);
  const vote = voteClause(record);

  let lead = "";
  if (donor && amount) lead = `${donor} gave ${amount}`;
  else if (donor) lead = `${donor} is listed as the donor`;
  else if (amount && industry) lead = `A donor in the ${industry} industry gave ${amount}`;
  else if (amount) lead = `A donor gave ${amount}`;
  else if (industry) lead = `A donor in the ${industry} industry is listed`;

  const details = [];
  if (industry && (donor || !amount)) {
    if (donor) details.push(`the donor is in the ${industry} industry`);
  }
  if (goal) details.push(`the recorded goal is "${goal}"`);
  if (timing) details.push(timing);
  if (vote) details.push(vote);

  if (!lead && details.length === 0) {
    return "The record does not list a donor, an amount, or a recorded vote.";
  }
  if (!lead) {
    return `The record does not list a donor or an amount. ${sentenceFromDetails(details)}.`;
  }
  if (!details.length) {
    return `${lead}. The record does not include a recorded vote.`;
  }
  return `${lead}. ${sentenceFromDetails(details)}.`;
}

function sentenceCount(text) {
  return squash(text).split(/(?<=[.!?])\s+(?=[A-Z“"])/).filter(Boolean).length;
}

function buildPlainEnglishTldr(record) {
  const input = record || {};
  const detection = isComplexVote(input);
  const whatItDoes = whatThisVoteDoes(input, detection);
  const throughline = buildThroughline(input);
  return {
    complex: detection.complex,
    reasons: detection.reasons,
    whatItDoes,
    throughline,
    whatItDoesSentences: sentenceCount(whatItDoes),
    throughlineSentences: sentenceCount(throughline),
  };
}

module.exports = {
  buildPlainEnglishTldr,
  isComplexVote,
  FORBIDDEN,
};
