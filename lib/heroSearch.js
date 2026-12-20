// Anonymous landing-hero search. A 5-digit ZIP stays on the home feed.
// Any other non-empty query goes to /explore?q=.

export const ZIP_STORAGE_KEY = "throughline_zip";

export function normalizeHeroQuery(value) {
  return String(value || "").trim();
}

export function isFiveDigitZip(value) {
  return /^\d{5}$/.test(normalizeHeroQuery(value));
}

export function exploreHrefForQuery(query) {
  const q = normalizeHeroQuery(query);
  if (!q) return "/explore";
  return `/explore?q=${encodeURIComponent(q)}`;
}

export function exploreSearchFromQuery(query) {
  if (!query) return "";
  const raw = query.q;
  if (Array.isArray(raw)) return normalizeHeroQuery(raw[0]);
  return normalizeHeroQuery(raw);
}

/**
 * Decide what the hero search should do.
 * Empty input is a no-op. A 5-digit US ZIP applies locally.
 * Everything else is a politician-name search on /explore.
 */
export function resolveHeroSearch(value) {
  const q = normalizeHeroQuery(value);
  if (!q) return { type: "empty" };
  if (isFiveDigitZip(q)) return { type: "zip", zip: q };
  return { type: "explore", query: q, href: exploreHrefForQuery(q) };
}

export function readStoredZip() {
  try {
    const stored = localStorage.getItem(ZIP_STORAGE_KEY) || "";
    return isFiveDigitZip(stored) ? stored : "";
  } catch (_) {
    return "";
  }
}

export function writeStoredZip(zip) {
  if (!isFiveDigitZip(zip)) return false;
  try {
    localStorage.setItem(ZIP_STORAGE_KEY, zip);
    return true;
  } catch (_) {
    return false;
  }
}
