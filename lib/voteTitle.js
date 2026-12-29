// Card titles lead with a plain short name. The official title stays available
// for the detail page. A raw procedural string is never the only title.

"use strict";

function cleanText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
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
  return /^(motion to|shall the bill|on cloture|on the nomination|confirmation:|cloture)/i.test(cleanText(value));
}

function agencyLabel(value) {
  const text = cleanText(value).toLowerCase();
  if (/consumer financial protection|bureau of consumer financial/.test(text)) return "CFPB";
  if (/environmental protection/.test(text)) return "EPA";
  if (/medicare|medicaid|centers for medicare/.test(text)) return "CMS";
  if (/internal revenue/.test(text)) return "IRS";
  if (/securities and exchange/.test(text)) return "SEC";
  return cleanText(value).replace(/^the\s+/i, "");
}

function ruleLabel(value) {
  const text = cleanText(value).replace(/^["“]|["”]$/g, "");
  if (/servicemember/i.test(text) && /exam/i.test(text)) return "servicemember exams";
  if (text.length <= 48) return text;
  return text.slice(0, 45).replace(/\s+\S*$/, "");
}

function plainShortTitle(value) {
  const text = cleanText(value);
  if (!text) return null;
  const disapproval = text.match(/disapproval[\s\S]*rule submitted by the (.+?) relating to (?:the withdrawal of the rule relating to )?["“]([^"”]+)["”]/i);
  if (disapproval) {
    return `Disapproval of ${agencyLabel(disapproval[1])} rule on ${ruleLabel(disapproval[2])}`;
  }
  if (/removal of united states armed forces from hostilities/i.test(text)) {
    const place = text.match(/(?:against|with) the ([A-Z][^,.]+?)(?: that have not been authorized|,|\.|$)/);
    if (place) return `Removal of U.S. forces from hostilities with ${place[1].replace(/^Islamic Republic of /i, "")}`;
    return "Removal of U.S. forces from hostilities";
  }
  if (/^a joint resolution to /i.test(text)) {
    const rest = text.replace(/^a joint resolution to /i, "").replace(/\.$/, "");
    if (rest.length <= 90) return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return null;
}

function usableTitle(value) {
  const text = cleanText(value);
  if (!text || looksProcedural(text)) return null;
  const generated = plainShortTitle(text);
  if (generated) return generated;
  if (/^a (bill|joint resolution|resolution)\b/i.test(text)) return null;
  if (/^to (amend|provide|direct|authorize)\b/i.test(text) && text.length > 90) return null;
  if (text.length > 110) return text.slice(0, 107).replace(/\s+\S*$/, "") + "…";
  return text;
}

function proceduralStep(raw) {
  const text = cleanText(raw);
  if (!text) return null;
  if (/motion to invoke cloture/i.test(text) && /motion to concur/i.test(text)) return "Cloture on motion to concur";
  if (/motion to invoke cloture/i.test(text) && /motion to proceed/i.test(text)) return "Cloture on motion to proceed";
  if (/motion to invoke cloture/i.test(text)) return "Cloture";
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
    const text = cleanText(value);
    if (text && !looksProcedural(text) && !/^S\.?J\.?Res\.?\s*\d+$/i.test(text)) return text;
  }
  return null;
}

function splitVoteTitle({ rawName, enriched, billTitle, billId } = {}) {
  const shortTitle = usableTitle(billTitle)
    || usableTitle(enriched)
    || usableTitle(rawName)
    || billCitation(billId)
    || billCitation(rawName)
    || billCitation(enriched)
    || "Recorded vote";
  const step = proceduralStep(rawName);
  return {
    shortTitle,
    officialTitle: officialTitle({ billTitle, enriched, rawName }) || shortTitle,
    proceduralStep: step && step !== shortTitle ? step : null,
  };
}

module.exports = {
  splitVoteTitle,
  proceduralStep,
  billCitation,
  usableTitle,
  plainShortTitle,
  officialTitle,
};
