// Descriptive, non-judgmental framing for the 12-dimension thumbprint.
// Scores run 0–100 on each issue spectrum. 50 is the middle of that scale —
// the mainstream center of the quiz itself, not a poll or user average.

export const MAINSTREAM_CENTER = 50;
export const CENTER_BAND = { low: 40, high: 60 };

export const DIMENSION_ORDER = [
  "economic",
  "healthcare",
  "climate",
  "criminal",
  "immigration",
  "foreign",
  "education",
  "freedom",
  "guns",
  "housing",
  "tech",
  "voting",
];

const FRAMING = {
  economic: {
    poles: { low: "Market-led recovery", high: "Public investment" },
    short: {
      "0-20": "Clustered with market-led, local recovery",
      "21-40": "Leaned toward markets and community support",
      "41-60": "Balanced markets with a public bridge",
      "61-80": "Leaned toward public support for workers",
      "81-100": "Clustered with public investment in workers",
    },
    cluster: {
      "0-20": "prioritize market-led recovery and local solutions",
      "21-40": "lean toward markets, with some community support",
      "41-60": "balance market flexibility with targeted public support",
      "61-80": "lean toward public support and worker protections",
      "81-100": "prioritize public investment and asking those who gained to contribute more",
    },
  },
  healthcare: {
    poles: { low: "Markets and community care", high: "Universal public coverage" },
    short: {
      "0-20": "Clustered with markets and community care",
      "21-40": "Leaned toward private coverage and competition",
      "41-60": "Balanced private plans with a public backup",
      "61-80": "Leaned toward a public option and broader coverage",
      "81-100": "Clustered with universal public coverage",
    },
    cluster: {
      "0-20": "prioritize market competition and community care",
      "21-40": "lean toward private coverage, with more competition",
      "41-60": "balance private insurance with a public backup",
      "61-80": "lean toward a public option and wider coverage",
      "81-100": "prioritize the same care for everyone, regardless of job or income",
    },
  },
  climate: {
    poles: { low: "Jobs and energy supply", high: "Clean-energy transition" },
    short: {
      "0-20": "Clustered with jobs and energy supply",
      "21-40": "Leaned toward jobs, with some local control",
      "41-60": "Balanced jobs with environmental standards",
      "61-80": "Leaned toward a clean-energy transition",
      "81-100": "Clustered with urgent climate protection",
    },
    cluster: {
      "0-20": "prioritize jobs, energy supply, and local decisions",
      "21-40": "lean toward jobs and local control, with some environmental limits",
      "41-60": "balance jobs with environmental standards",
      "61-80": "lean toward clean-energy jobs and a managed transition",
      "81-100": "prioritize climate protection and a faster clean-energy shift",
    },
  },
  criminal: {
    poles: { low: "Consistent consequences", high: "Treatment and reform" },
    short: {
      "0-20": "Clustered with consistent consequences",
      "21-40": "Leaned toward deterrence and accountability",
      "41-60": "Balanced accountability with discretion",
      "61-80": "Leaned toward treatment and second chances",
      "81-100": "Clustered with treatment and system reform",
    },
    cluster: {
      "0-20": "prioritize consistent consequences and deterrence",
      "21-40": "lean toward accountability, with some room for circumstances",
      "41-60": "balance accountability with judicial discretion",
      "61-80": "lean toward treatment, jobs, and a second chance",
      "81-100": "prioritize treatment, opportunity, and broader reform",
    },
  },
  immigration: {
    poles: { low: "Enforcement first", high: "Legal status and belonging" },
    short: {
      "0-20": "Clustered with enforcement and the rule of law",
      "21-40": "Leaned toward enforcement, then legal pathways",
      "41-60": "Balanced enforcement with legal pathways",
      "61-80": "Leaned toward a path to legal status",
      "81-100": "Clustered with belonging and a path to stay",
    },
    cluster: {
      "0-20": "prioritize enforcement and the rule of law",
      "21-40": "lean toward enforcement, then dealing with people already here",
      "41-60": "balance enforcement with workable legal pathways",
      "61-80": "lean toward legal status for people who have built lives here",
      "81-100": "prioritize belonging, legal status, and humanitarian claims",
    },
  },
  foreign: {
    poles: { low: "Act only if directly at risk", high: "Diplomacy over force" },
    short: {
      "0-20": "Clustered with acting only if directly at risk",
      "21-40": "Leaned toward a narrower U.S. role",
      "41-60": "Balanced allied support with restraint",
      "61-80": "Leaned toward alliances and diplomacy",
      "81-100": "Clustered with diplomacy over military force",
    },
    cluster: {
      "0-20": "prioritize acting only when American lives or soil are directly at risk",
      "21-40": "lean toward a narrower role and shared burdens",
      "41-60": "balance standing with allies and keeping troops closer to home",
      "61-80": "lean toward alliances, diplomacy, and conditions on military aid",
      "81-100": "prioritize diplomacy and reducing the military footprint",
    },
  },
  education: {
    poles: { low: "Choice and local control", high: "Equal public funding" },
    short: {
      "0-20": "Clustered with choice and local control",
      "21-40": "Leaned toward choice and accountability",
      "41-60": "Balanced local control with raising the floor",
      "61-80": "Leaned toward equalizing school funding",
      "81-100": "Clustered with fully funded public education",
    },
    cluster: {
      "0-20": "prioritize school choice, accountability, and local control",
      "21-40": "lean toward choice and local decisions",
      "41-60": "balance local control with better funding for under-resourced schools",
      "61-80": "lean toward equalizing funding so zip code matters less",
      "81-100": "prioritize fully funding public schools for every child",
    },
  },
  freedom: {
    poles: { low: "Community standards", high: "Personal choice" },
    short: {
      "0-20": "Clustered with community standards and guardrails",
      "21-40": "Leaned toward local standards",
      "41-60": "Balanced personal choice with some public limits",
      "61-80": "Leaned toward personal liberty",
      "81-100": "Clustered with personal choice over government limits",
    },
    cluster: {
      "0-20": "prioritize community standards and social guardrails",
      "21-40": "lean toward local standards rather than national rules",
      "41-60": "balance personal choice with limited public-health rules",
      "61-80": "lean toward keeping government out of personal choices",
      "81-100": "prioritize personal freedom when a choice does not harm others",
    },
  },
  guns: {
    poles: { low: "Protect existing ownership", high: "Restrict weapons for safety" },
    short: {
      "0-20": "Clustered with protecting existing ownership",
      "21-40": "Leaned toward ownership, with limited new rules",
      "41-60": "Balanced ownership with targeted safety checks",
      "61-80": "Leaned toward broader safety restrictions",
      "81-100": "Clustered with restricting weapons for public safety",
    },
    cluster: {
      "0-20": "prioritize protecting existing ownership",
      "21-40": "lean toward ownership, with limited new requirements",
      "41-60": "balance ownership with targeted checks such as background reviews",
      "61-80": "lean toward broader restrictions aimed at public safety",
      "81-100": "prioritize restricting military-style weapons and tightening rules",
    },
  },
  housing: {
    poles: { low: "Build through the market", high: "Public housing investment" },
    short: {
      "0-20": "Clustered with building through the market",
      "21-40": "Leaned toward supply and lighter rules",
      "41-60": "Balanced market supply with targeted incentives",
      "61-80": "Leaned toward public investment and tenant support",
      "81-100": "Clustered with public housing at real scale",
    },
    cluster: {
      "0-20": "prioritize deregulation and letting the market add supply",
      "21-40": "lean toward zoning reform and market-led building",
      "41-60": "balance market flexibility with targeted incentives",
      "61-80": "lean toward public investment, tenant support, and limits on speculation",
      "81-100": "prioritize public housing and treating homes as places to live",
    },
  },
  tech: {
    poles: { low: "Market pressure and user choice", high: "Strong privacy rules" },
    short: {
      "0-20": "Clustered with market pressure and user choice",
      "21-40": "Leaned toward lighter rules and competition",
      "41-60": "Balanced innovation with clear privacy laws",
      "61-80": "Leaned toward enforceable privacy protections",
      "81-100": "Clustered with strong rules on data and platform power",
    },
    cluster: {
      "0-20": "prioritize market pressure and user choice over new mandates",
      "21-40": "lean toward competition and lighter regulation",
      "41-60": "balance market flexibility with targeted privacy guardrails",
      "61-80": "lean toward clear, enforceable rules on data collection and sale",
      "81-100": "prioritize data ownership, audits, and limits on concentrated platform power",
    },
  },
  voting: {
    poles: { low: "Integrity checks first", high: "Expand access and participation" },
    short: {
      "0-20": "Clustered with integrity checks and civic culture",
      "21-40": "Leaned toward verification alongside access",
      "41-60": "Balanced access with election security",
      "61-80": "Leaned toward removing barriers to voting",
      "81-100": "Clustered with expanding access and participation",
    },
    cluster: {
      "0-20": "prioritize election integrity and civic engagement",
      "21-40": "lean toward verification, with some easier access",
      "41-60": "balance wider access with security checks",
      "61-80": "lean toward automatic registration, mail voting, and fairer maps",
      "81-100": "prioritize expanding access and limiting the role of money in elections",
    },
  },
};

export function scoreBand(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return "41-60";
  if (n <= 20) return "0-20";
  if (n <= 40) return "21-40";
  if (n <= 60) return "41-60";
  if (n <= 80) return "61-80";
  return "81-100";
}

export function clampThumbprintScore(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return MAINSTREAM_CENTER;
  return Math.max(0, Math.min(100, n));
}

export function dimensionFraming(dimension) {
  return FRAMING[dimension] || null;
}

export function shortFraming(dimension, score) {
  const framing = FRAMING[dimension];
  if (!framing) return "Clustered from this quiz's answers";
  return framing.short[scoreBand(score)];
}

export function clusterPhrase(dimension, score) {
  const framing = FRAMING[dimension];
  if (!framing) return "reflect a mix of priorities on this issue";
  return framing.cluster[scoreBand(score)];
}

export function poleLabels(dimension) {
  const framing = FRAMING[dimension];
  return framing ? framing.poles : { low: "One set of priorities", high: "Another set of priorities" };
}

export function distanceFromCenter(score) {
  return Math.round(clampThumbprintScore(score) - MAINSTREAM_CENTER);
}

export function relativeFraming(dimension, score) {
  const value = clampThumbprintScore(score);
  const abs = Math.abs(distanceFromCenter(value));
  const cluster = clusterPhrase(dimension, value);

  if (abs <= 8) {
    return `On this issue, your answers landed near the middle of the scale, clustering with people who ${cluster}.`;
  }
  return `On this issue, your answers landed ${abs} points from the middle, clustering with people who ${cluster}.`;
}

export function snapshotSummary(scores) {
  if (!scores) {
    return {
      name: "Your Political Thumbprint",
      tagline: "Answer questions in your feed to see a snapshot of how your answers cluster.",
    };
  }
  return {
    name: "Your Political Thumbprint",
    tagline: "A snapshot of how your answers clustered across real-world scenarios — not a fixed identity.",
  };
}
