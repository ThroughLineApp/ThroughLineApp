// Rank throughline matches by how readable the donation-to-vote gap is.
// Weak matches stay in the feed, lower down. Nothing here claims a donation caused a vote.

const INDUSTRY_DIMENSIONS = {
  oil_gas: ["climate"],
  defense: ["foreign"],
  healthcare: ["healthcare"],
  finance: ["economic"],
  crypto: ["economic", "tech"],
  labor: ["economic", "education"],
  "oil & gas": ["climate"],
  "defense contractor": ["foreign"],
  "health industry": ["healthcare"],
  "banking & finance": ["economic"],
  "crypto industry": ["economic", "tech"],
  "labor union": ["economic", "education"],
};

function billText(row) {
  return `${row?.vote_question || ""} ${row?.bill_name || ""} ${row?.bill_name_enriched || ""} ${row?.billName || ""} ${row?.bill_title || ""}`;
}

function voteKind(row) {
  const text = billText(row);
  if (/nomination|confirmation:|s\.\s*res\.?\s*\d+|pn\s*\d+/i.test(text)) return "nomination";
  if (/previous question|motion to recommit|providing for consideration|h\.\s*res\.?\s*\d+/i.test(text)) return "procedural";
  return "substantive";
}

function gapDays(row) {
  if (row?.days_between != null && Number.isFinite(Number(row.days_between))) {
    return Math.abs(Number(row.days_between));
  }
  const donation = Date.parse(row?.donation_date || row?.donationDate || "");
  const vote = Date.parse(row?.vote_date || row?.voteDate || "");
  if (!Number.isFinite(donation) || !Number.isFinite(vote)) return null;
  return Math.round(Math.abs(vote - donation) / 86400000);
}

function industryMatchesBill(row) {
  const industry = String(row?.donor_industry || row?.causeLabel || row?.industry || "").toLowerCase();
  const dimension = String(row?.dimension || (row?.issues && row.issues[0]) || "").toLowerCase();
  if (!industry || !dimension) return false;
  const mapped = INDUSTRY_DIMENSIONS[industry] || [];
  if (mapped.includes(dimension)) return true;
  return industry.includes(dimension) || dimension.includes(industry);
}

function matchQuality(row) {
  const kind = voteKind(row);
  let score = 0;
  if (kind === "nomination") score -= 500;
  else if (kind === "procedural") score -= 220;
  else score += 40;

  const gap = gapDays(row);
  if (gap == null) score -= 30;
  else if (gap <= 120) score += 160;
  else if (gap <= 400) score += 40;
  else score -= Math.min(420, gap - 400);

  if (industryMatchesBill(row)) score += 70;
  else score -= 15;
  return score;
}

export {
  voteKind,
  gapDays,
  industryMatchesBill,
  matchQuality,
};
