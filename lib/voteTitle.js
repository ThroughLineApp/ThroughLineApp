// Card titles lead with a plain short name. The official title stays available
// for the detail page. A raw procedural string is never the only title.

"use strict";

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function stripCitation(value) {
  return cleanText(value).replace(/^(?:H\.?\s*R\.?|S\.?|H\.?\s*J\.?\s*Res\.?|S\.?\s*J\.?\s*Res\.?|H\.?\s*Con\.?\s*Res\.?|S\.?\s*Con\.?\s*Res\.?|H\.?\s*Res\.?|S\.?\s*Res\.?|HR|HCONRES|SCONRES|HJRES|SJRES|HRES|SRES)\s*\d+(?:\s*\((?:Amdt|Motion)\))?\s*[:—-]\s*/i, "");
}

function billCitation(value) {
  const text = cleanText(value).toUpperCase().replace(/\./g, "");
  const match = text.match(/\b(HCONRES|SCONRES|HJRES|SJRES|HRES|SRES|HR|S)\s*(\d+)\b/);
  if (!match) return null;
  const labels = {
    HR: "H.R.",
    S: "S.",
    HRES: "H.Res.",
    SRES: "S.Res.",
    HJRES: "H.J.Res.",
    SJRES: "S.J.Res.",
    HCONRES: "H.Con.Res.",
    SCONRES: "S.Con.Res.",
  };
  return `${labels[match[1]]} ${Number(match[2])}`;
}

function looksProcedural(value) {
  return /^(motion to|shall the bill|on cloture|on the nomination|on motion|confirmation:|cloture)/i.test(cleanText(value));
}

function agencyLabel(value) {
  const text = cleanText(value).toLowerCase();
  if (/consumer financial protection|bureau of consumer financial/.test(text)) return "CFPB";
  if (/environmental protection/.test(text)) return "EPA";
  if (/medicare|medicaid|centers for medicare/.test(text)) return "CMS";
  if (/internal revenue/.test(text)) return "IRS";
  if (/securities and exchange/.test(text)) return "SEC";
  if (/health and human services/.test(text)) return "HHS";
  if (/fish and wildlife|oceanic and atmospheric/.test(text)) return "wildlife agencies";
  if (/immigration review/.test(text)) return "immigration appeals office";
  if (/immigration and customs/.test(text)) return "ICE";
  return cleanText(value).replace(/^the\s+/i, "");
}

function ruleLabel(value) {
  const text = cleanText(value).replace(/^["“]|["”]$/g, "");
  if (/servicemember/i.test(text) && /exam/i.test(text)) return "servicemember exams";
  if (/ocean-going vessels at-berth/i.test(text)) return "ocean-going vessels at berth";
  if (/coal- and oil-fired/i.test(text)) return "power plant emissions repeal";
  if (/notice of benefit and payment parameters/i.test(text)) return "2027 health plan payments";
  if (/prior authorization/i.test(text) && /medicare/i.test(text)) return "Medicare prior authorization";
  if (/child care and development fund/i.test(text)) return "child care funding rules";
  if (/definition of .harm./i.test(text)) return "the Endangered Species Act harm definition";
  if (/board of immigration appeals/i.test(text)) return "Board of Immigration Appeals procedures";
  if (text.length <= 42) return text;
  return text.slice(0, 42).replace(/\s+\S*$/, "");
}

function placeLabel(value) {
  return cleanText(value)
    .replace(/^the\s+/i, "")
    .replace(/^Islamic Republic of\s+/i, "")
    .replace(/\.$/, "");
}

function plainShortTitle(value) {
  const text = stripCitation(value);
  if (!text) return null;
  const disapproval = text.match(/disapproval[\s\S]*rule (?:submitted|issued) by (?:the )?(.+?) relating to (?:the withdrawal of the rule relating to )?(?:the )?["“]([^"”]+)["”]/i);
  if (disapproval) {
    if (/coal- and oil-fired/i.test(disapproval[2])) return "Disapproval of EPA power plant emissions repeal";
    return `Disapproval of ${agencyLabel(disapproval[1])} rule on ${ruleLabel(disapproval[2])}`;
  }
  if (/war powers resolution/i.test(text) && /remove (?:the )?united states armed forces/i.test(text)) {
    const hostility = text.match(/hostilities (?:with|against) (?:the )?(.+?)(?:\.|$)/i);
    if (hostility) return `Remove U.S. forces from hostilities with ${placeLabel(hostility[1])}`;
    const place = text.match(/armed forces from ([^.]+)/i);
    if (place) return `Remove U.S. forces from ${placeLabel(place[1])}`;
    return "Remove U.S. forces from hostilities";
  }
  if (/removal of united states armed forces from hostilities/i.test(text)) {
    const place = text.match(/(?:against|with) the ([A-Z][^,.]+?)(?: that have not been authorized|,|\.|$)/);
    if (place) return `Remove U.S. forces from hostilities with ${placeLabel(place[1])}`;
    return "Remove U.S. forces from hostilities";
  }
  if (/ethanol waiver/i.test(text) && /clean air act/i.test(text)) {
    return "Clean Air Act ethanol waiver for gasoline vapor pressure";
  }
  if (/young women.+breast health/i.test(text)) return "Reauthorize breast health education for young women";
  if (/^making appropriations for military construction/i.test(text)) {
    return "Military construction and veterans appropriations, 2027";
  }
  if (/federal energy regulatory commission/i.test(text) && /hydropower/i.test(text)) {
    return "Extend the construction deadline for certain hydropower projects";
  }
  if (/fostering the use of technology to uphold regulatory effectiveness in supervision/i.test(text)) {
    return "Bank supervision technology act";
  }
  if (/^further continuing appropriations/i.test(text)) {
    return "Continuing appropriations and extensions, 2027";
  }
  const ruleBill = text.match(/providing for consideration of the bill \((H\.\s*R\.\s*\d+|S\.\s*\d+)\)/i);
  if (ruleBill) return `House rule for ${ruleBill[1].replace(/\s+/g, " ").replace("H. R.", "H.R.")}`;
  const budget = text.match(/congressional budget for the United States Government for fiscal year (\d{4})/i);
  if (budget) return `Congressional budget for fiscal year ${budget[1]}`;
  if (/en bloc consideration/i.test(text) && /nominations/i.test(text)) return "Group vote on executive nominations";
  if (/^a bill to /i.test(text) || /^to amend /i.test(text)) {
    const rest = text.replace(/^a bill to /i, "").replace(/\.$/, "").replace(/, and for other purposes$/i, "");
    if (rest.length <= 90) return rest.charAt(0).toUpperCase() + rest.slice(1);
    return rest.slice(0, 90).replace(/\s+\S*$/, "");
  }
  if (/^a joint resolution to /i.test(text)) {
    const rest = text.replace(/^a joint resolution to /i, "").replace(/\.$/, "");
    if (rest.length <= 90) return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  if (/^to (amend|provide|direct|authorize|require|reauthorize)\b/i.test(text)) {
    const rest = text.replace(/\.$/, "").replace(/, and for other purposes$/i, "");
    if (rest.length <= 90) return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return null;
}

function usableTitle(value) {
  const text = stripCitation(value);
  if (!text || looksProcedural(text)) return null;
  const generated = plainShortTitle(text);
  if (generated) return generated;
  if (/^a (bill|joint resolution|resolution)\b/i.test(text)) return null;
  if (/^to (amend|provide|direct|authorize|require)\b/i.test(text) && text.length > 90) return null;
  if (/^directing the president/i.test(text)) return null;
  if (text.length > 90) return text.slice(0, 90).replace(/\s+\S*$/, "");
  return text;
}

function proceduralStep(raw) {
  const text = cleanText(raw);
  if (!text) return null;
  if (/motion to invoke cloture/i.test(text) && /motion to concur/i.test(text)) return "Cloture on motion to concur";
  if (/motion to invoke cloture/i.test(text) && /motion to proceed/i.test(text)) return "Cloture on motion to proceed";
  if (/motion to invoke cloture/i.test(text)) return "Cloture";
  if (/motion to recommit/i.test(text)) return "Motion to recommit";
  if (/motion to discharge/i.test(text)) return "Motion to discharge";
  if (/motion to proceed/i.test(text)) return "Motion to proceed";
  if (/motion to concur/i.test(text)) return "Motion to concur";
  if (/motion to table/i.test(text)) return "Motion to table";
  if (/^confirmation:/i.test(text) || /nomination/i.test(text)) return "Confirmation";
  if (/objections of the president|veto/i.test(text)) return "Veto override";
  if (/^shall the bill .+ pass/i.test(text) || /^on passage/i.test(text)) return "Passage";
  if (looksProcedural(text)) return text.replace(/:\s*.+$/, "").replace(/\s+to\s+[HS]\..+$/i, "");
  return null;
}

function officialTitle({ billTitle, enriched, rawName } = {}) {
  for (const value of [billTitle, enriched, rawName]) {
    const text = stripCitation(value);
    if (text && !looksProcedural(text) && !/^S\.?J\.?Res\.?\s*\d+$/i.test(text)) return text;
  }
  return null;
}

function shortenFallback(value) {
  const text = stripCitation(value);
  if (!text || looksProcedural(text)) return null;
  if (text.length <= 90) return text;
  return text.slice(0, 90).replace(/\s+\S*$/, "");
}

function plainStoredShortTitle(value) {
  const text = cleanText(value);
  if (!text || text.includes("…") || text.length > 90) return null;
  if (looksProcedural(text)) return null;
  return text;
}

function splitVoteTitle({ rawName, enriched, billTitle, billId, shortTitle } = {}) {
  const stored = plainStoredShortTitle(shortTitle);
  const short = stored
    || usableTitle(billTitle)
    || usableTitle(enriched)
    || usableTitle(rawName)
    || billCitation(billId)
    || billCitation(rawName)
    || billCitation(enriched)
    || shortenFallback(billTitle || enriched || rawName)
    || "Recorded vote";
  const step = proceduralStep(rawName);
  return {
    shortTitle: short,
    officialTitle: officialTitle({ billTitle, enriched, rawName }) || short,
    proceduralStep: step && step !== short ? step : null,
  };
}

module.exports = {
  splitVoteTitle,
  proceduralStep,
  billCitation,
  usableTitle,
  plainShortTitle,
  plainStoredShortTitle,
  officialTitle,
};
