// Canonical Congress.gov bill pages.
//
// Stored links sometimes keep a bill prefix in the last segment
// ("house-bill/H R 7567") or file a Senate bill under house-bill.
// Roll-call pages and every non-Congress.gov URL stay as they were.

"use strict";

const BILL_SLUGS = {
  "house-bill": "house-bill",
  "senate-bill": "senate-bill",
  "house-joint-resolution": "house-joint-resolution",
  "senate-joint-resolution": "senate-joint-resolution",
  "house-concurrent-resolution": "house-concurrent-resolution",
  "senate-concurrent-resolution": "senate-concurrent-resolution",
  "house-resolution": "house-resolution",
  "senate-resolution": "senate-resolution",
  hr: "house-bill",
  s: "senate-bill",
  hjres: "house-joint-resolution",
  sjres: "senate-joint-resolution",
  hconres: "house-concurrent-resolution",
  sconres: "senate-concurrent-resolution",
  hres: "house-resolution",
  sres: "senate-resolution",
};

// Longer codes first so HRES is not read as HR, and SRES is not read as S.
const BILL_CODES = [
  ["HCONRES", "house-concurrent-resolution"],
  ["SCONRES", "senate-concurrent-resolution"],
  ["HJRES", "house-joint-resolution"],
  ["SJRES", "senate-joint-resolution"],
  ["HRES", "house-resolution"],
  ["SRES", "senate-resolution"],
  ["HR", "house-bill"],
  ["S", "senate-bill"],
];

const CANONICAL_BILL = /^https:\/\/www\.congress\.gov\/bill\/\d+(?:st|nd|rd|th)-congress\/(?:house-bill|senate-bill|house-joint-resolution|senate-joint-resolution|house-concurrent-resolution|senate-concurrent-resolution|house-resolution|senate-resolution)\/\d+$/;

function ordinal(n) {
  const value = Number(n);
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  const mod10 = value % 10;
  if (mod10 === 1) return `${value}st`;
  if (mod10 === 2) return `${value}nd`;
  if (mod10 === 3) return `${value}rd`;
  return `${value}th`;
}

function isCongressHost(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/\.$/, "");
  return host === "congress.gov" || host === "www.congress.gov";
}

function decodePath(pathname) {
  const text = String(pathname || "").replace(/\+/g, "%20");
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function parseCompact(value) {
  const compact = String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  if (!compact) return null;
  for (const [code, slug] of BILL_CODES) {
    if (!compact.startsWith(code)) continue;
    const rest = compact.slice(code.length);
    if (!/^\d+$/.test(rest)) continue;
    const number = String(Number(rest));
    if (number === "0") continue;
    return { slug, number };
  }
  if (/^\d+$/.test(compact)) {
    const number = String(Number(compact));
    if (number === "0") return null;
    return { slug: null, number };
  }
  return null;
}

function parseIdentifier(value) {
  const direct = parseCompact(value);
  if (direct) return direct;
  const segments = String(value || "").split(/[/?#]/).filter(Boolean);
  for (let size = 1; size <= Math.min(3, segments.length); size++) {
    const parsed = parseCompact(segments.slice(0, size).join(" "));
    if (parsed) return parsed;
  }
  return null;
}

function isCanonicalCongressBillUrl(value) {
  return typeof value === "string" && CANONICAL_BILL.test(value);
}

/**
 * Rewrite a Congress.gov bill URL to
 * https://www.congress.gov/bill/<ordinal>-congress/<slug>/<number>.
 * Senate.gov roll calls and every other URL are returned unchanged.
 */
function normalizeCongressBillUrl(value) {
  if (typeof value !== "string") return value;
  const raw = value.trim();
  if (!raw) return value;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return value;
  }
  if (!isCongressHost(url.hostname)) return value;
  const match = decodePath(url.pathname).match(
    /^\/bill\/(\d+)(?:st|nd|rd|th)?(?:-congress)?\/([^/]+)\/(.+)$/i
  );
  if (!match) return value;
  const congress = Number(match[1]);
  if (!Number.isInteger(congress) || congress <= 0) return value;
  const pathSlug = BILL_SLUGS[match[2].toLowerCase()] || null;
  const ident = parseIdentifier(match[3]);
  if (!ident) return value;
  const slug = ident.slug || pathSlug;
  if (!slug || !ident.number) return value;
  return `https://www.congress.gov/bill/${ordinal(congress)}-congress/${slug}/${ident.number}`;
}

/**
 * Prefer a canonical bill page. A roll-call URL in source_url is used only
 * when it is itself a Congress.gov bill link. Other links pass through.
 */
function billHref(billLink, sourceUrl) {
  const primary = normalizeCongressBillUrl(billLink);
  if (isCanonicalCongressBillUrl(primary)) return primary;
  const source = normalizeCongressBillUrl(sourceUrl);
  if (isCanonicalCongressBillUrl(source)) return source;
  if (typeof primary === "string" && primary.trim()) return primary.trim();
  return null;
}

module.exports = {
  normalizeCongressBillUrl,
  isCanonicalCongressBillUrl,
  billHref,
};
