// Card titles lead with the bill's short name. The procedural step is secondary.
// A raw "Motion to Invoke Cloture..." string is never the only title.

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

function usableTitle(value) {
  const text = cleanText(value);
  if (!text || looksProcedural(text)) return null;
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

function splitVoteTitle({ rawName, enriched, billTitle, billId } = {}) {
  const shortTitle = usableTitle(billTitle)
    || usableTitle(enriched)
    || billCitation(billId)
    || billCitation(rawName)
    || billCitation(enriched)
    || usableTitle(rawName)
    || "Recorded vote";
  const step = proceduralStep(rawName);
  return {
    shortTitle,
    proceduralStep: step && step !== shortTitle ? step : null,
  };
}

module.exports = {
  splitVoteTitle,
  proceduralStep,
  billCitation,
  usableTitle,
};
