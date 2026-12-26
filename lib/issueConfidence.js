// Show an issue chip only when the bill title or policy area supports it.
// Stored tags can come from a side subject or a summary aside. S. 4668,
// the Protect College Sports Act, was tagged education and tech because
// Congress listed "Higher education" and the summary mentions broadband.

"use strict";

const POLICY_AREA_TAGS = {
  health: ["healthcare"],
  immigration: ["immigration"],
  education: ["education"],
  "armed forces and national security": ["foreign"],
  "international affairs": ["foreign"],
  energy: ["climate"],
  "environmental protection": ["climate"],
  "public lands and natural resources": ["climate"],
  "water resources development": ["climate"],
  "housing and community development": ["housing"],
  "crime and law enforcement": ["criminal"],
  "economics and public finance": ["economic"],
  "finance and financial sector": ["economic"],
  taxation: ["economic"],
  commerce: ["economic"],
  "labor and employment": ["economic"],
  "foreign trade and international finance": ["economic"],
  "transportation and public works": ["economic"],
  "agriculture and food": ["economic"],
  "science, technology, communications": ["tech"],
  "civil rights and liberties, minority issues": ["freedom"],
  "social welfare": ["economic"],
};

const TITLE_HINTS = {
  economic: /\b(tax(?:es|ation)?|tariffs?|farm|food|agricultur\w*|appropriat\w*|budget|wage|trade|bank(?:ing)?|econom\w*|jobs?|infrastructure|postal|digital asset|crypto)\b/i,
  healthcare: /\b(health|medicare|medicaid|drug|hospital|patient)\b/i,
  climate: /\b(climate|energy|emission|epa|environment|pollution|oil|coal|conservation)\b/i,
  criminal: /\b(crime|criminal|police|prison|sentenc\w*|fentanyl)\b/i,
  immigration: /\b(immigra\w*|border|visa|asylum|refugee|deport)\b/i,
  foreign: /\b(defense|military|armed forces|national security|foreign|iran|war powers|nato)\b/i,
  education: /\b(education|student loans?|student aid|pell grants?|teachers?|schools?)\b/i,
  freedom: /\b(abortion|civil rights|civil liberties|speech|religion|reproductive)\b/i,
  guns: /\b(gun|firearm|ammunition|second amendment)\b/i,
  housing: /\b(housing|mortgage|homeless|rent)\b/i,
  tech: /\b(tech(?:nology)?|privacy|cyber|broadband|artificial intelligence|semiconductor|telecom|digital asset|crypto)\b/i,
  voting: /\b(voting|votes?|elections?|ballots?|campaign finance|voters?)\b/i,
};

function policyTags(policyArea) {
  const area = String(policyArea || "").trim().toLowerCase();
  return POLICY_AREA_TAGS[area] || [];
}

function titleSupports(tag, text) {
  const hint = TITLE_HINTS[tag];
  return Boolean(hint && hint.test(String(text || "")));
}

function confidentIssueTags({ tags, title, policyArea, billName } = {}) {
  const list = Array.isArray(tags) ? tags.map((tag) => String(tag || "").trim().toLowerCase()).filter(Boolean) : [];
  const unique = [];
  for (const tag of list) if (!unique.includes(tag)) unique.push(tag);
  // A specific policy area outside the quiz topics, such as Sports and
  // Recreation, should not keep a side tag the title does not support.
  if (!unmappedPolicyArea(policyArea)) return unique;
  const haystack = [title, billName].filter(Boolean).join(" ");
  return unique.filter((tag) => titleSupports(tag, haystack));
}

const BROAD_POLICY_AREAS = new Set([
  "government operations and politics",
  "congress",
  "law",
  "emergency management",
]);

function unmappedPolicyArea(policyArea) {
  const area = String(policyArea || "").trim().toLowerCase();
  if (!area || BROAD_POLICY_AREAS.has(area)) return false;
  return policyTags(area).length === 0;
}

module.exports = {
  POLICY_AREA_TAGS,
  confidentIssueTags,
  titleSupports,
  unmappedPolicyArea,
  policyTags,
};
