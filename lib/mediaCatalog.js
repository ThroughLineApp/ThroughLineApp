// Shared labels and helpers for the commentator / media directory.
// Funding indicators use the approved prototype labels. Color words are
// never used as badge or filter text.

export const MEDIA_COLORS = {
  Independent: {
    color: "#06b6d4",
    bg: "rgba(6, 182, 212, 0.16)",
    border: "rgba(6, 182, 212, 0.6)",
  },
  Mainstream: {
    color: "#8b5cf6",
    bg: "rgba(139, 92, 246, 0.16)",
    border: "rgba(139, 92, 246, 0.6)",
  },
};

export const LEVEL_STYLE = {
  low: { color: "#16a34a", bg: "rgba(22, 163, 74, 0.12)", border: "rgba(22, 163, 74, 0.45)" },
  mid: { color: "#d97706", bg: "rgba(217, 119, 6, 0.12)", border: "rgba(217, 119, 6, 0.45)" },
  high: { color: "#dc2626", bg: "rgba(220, 38, 38, 0.12)", border: "rgba(220, 38, 38, 0.45)" },
};

export const PILLARS = [
  { id: "economic", name: "Economic Policy", short: "Economic" },
  { id: "healthcare", name: "Healthcare", short: "Healthcare" },
  { id: "climate", name: "Climate & Energy", short: "Climate" },
  { id: "criminal", name: "Criminal Justice", short: "Justice" },
  { id: "immigration", name: "Immigration", short: "Immigration" },
  { id: "foreign", name: "Foreign Policy", short: "Foreign" },
  { id: "education", name: "Education", short: "Education" },
  { id: "freedom", name: "Personal Freedom", short: "Freedom" },
  { id: "guns", name: "Gun Policy", short: "Guns" },
  { id: "housing", name: "Housing & Urban", short: "Housing" },
  { id: "tech", name: "Tech & Privacy", short: "Tech" },
  { id: "voting", name: "Electoral Rights", short: "Electoral" },
];

export const BANNED_PUBLIC_TERMS = [
  "progressive",
  "conservative",
  "liberal",
  "democrat",
  "republican",
  "left-leaning",
  "right-leaning",
  "centrist",
  "corrupt",
  "grifter",
  "shill",
  "propagandist",
  "left-wing",
  "right-wing",
];

export function mediaStyle(category) {
  return MEDIA_COLORS[category] || MEDIA_COLORS.Independent;
}

export function levelStyle(level) {
  return LEVEL_STYLE[level] || LEVEL_STYLE.mid;
}

export function formatMediaPersonSubtitle(networkOrOutlet, showName) {
  const outlet = String(networkOrOutlet || "").trim();
  const show = String(showName || "").trim();
  if (!outlet) return show;
  if (!show) return outlet;
  const outletKey = outlet.toLowerCase();
  const showKey = show.toLowerCase();
  if (showKey === outletKey || showKey.startsWith(`${outletKey} `) || showKey.startsWith(`${outletKey}·`) || showKey.startsWith(`${outletKey} ·`)) {
    return show;
  }
  return `${outlet} · ${show}`;
}

export function personHref(slug) {
  return `/media/person/${slug}`;
}

export function showHref(slug) {
  return `/media/show/${slug}`;
}

export function initialsFromName(name) {
  const parts = String(name || "").split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return "?";
}

export function normalizeMediaQuery(value) {
  return String(value || "").trim().toLowerCase();
}

export function matchesMediaSearch(query, fields) {
  const q = normalizeMediaQuery(query);
  if (!q) return true;
  return fields.some((field) => String(field || "").toLowerCase().includes(q));
}

export function containsBannedPublicTerm(text) {
  const hay = String(text || "").toLowerCase();
  return BANNED_PUBLIC_TERMS.some((term) => hay.includes(term));
}

export function isPrimaryLegalUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return (
      host === "justice.gov"
      || host.endsWith(".justice.gov")
      || host === "courtlistener.com"
      || host.endsWith(".courtlistener.com")
      || host === "ftc.gov"
      || host.endsWith(".ftc.gov")
      || host === "sec.gov"
      || host.endsWith(".sec.gov")
      || host === "fec.gov"
      || host.endsWith(".fec.gov")
      || host === "uscourts.gov"
      || host.endsWith(".uscourts.gov")
    );
  } catch {
    return false;
  }
}

const mediaCatalog = {
  MEDIA_COLORS,
  LEVEL_STYLE,
  PILLARS,
  BANNED_PUBLIC_TERMS,
  mediaStyle,
  levelStyle,
  formatMediaPersonSubtitle,
  personHref,
  showHref,
  initialsFromName,
  normalizeMediaQuery,
  matchesMediaSearch,
  containsBannedPublicTerm,
  isPrimaryLegalUrl,
};

export default mediaCatalog;
