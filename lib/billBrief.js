// Congress.gov bill summary and latest action for the detail bill card.
// Successful CRS summaries are cached in public.bill_briefs.

"use strict";

const { parseBill, stripHtml } = require("./billTags");
const { plainShortTitle, usableTitle } = require("./voteTitle");

const cache = new Map();

function apiKey() {
  return String(process.env.CONGRESS_API_KEY || "DEMO_KEY").trim();
}

function sentences(text, count = 3) {
  const clean = stripHtml(text).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const parts = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  return parts.slice(0, count).join(" ").trim();
}

function titleDescription(officialTitle) {
  const title = String(officialTitle || "").replace(/\s+/g, " ").trim();
  if (!title) return null;
  const plain = plainShortTitle(title) || usableTitle(title);
  if (!plain) return null;
  const sentence = /^(disapproval|remove|reauthorize|extend|clean air|military|continuing)\b/i.test(plain)
    ? `${plain.charAt(0).toUpperCase()}${plain.slice(1)}.`
    : `${plain}.`;
  return `No Congress.gov summary yet. From the official title: ${sentence}`;
}

function fallbackBrief({ policyArea, latestAction, voteDate, officialTitle } = {}) {
  const fromTitle = titleDescription(officialTitle);
  if (fromTitle) return fromTitle;
  const area = String(policyArea || "").trim();
  const action = String(latestAction || "").trim();
  if (area && action) return `${area}. Latest action: ${action}`;
  if (action) return `Latest action: ${action}`;
  if (area) return `${area}.`;
  return null;
}

async function fetchJson(url) {
  const key = apiKey();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, {
      headers: { "User-Agent": "Throughline/1.0", "X-Api-Key": key },
    });
    if (response.status === 429 && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      continue;
    }
    if (!response.ok) {
      const detail = (await response.text()).replace(/\s+/g, " ").slice(0, 180);
      console.error(`Congress.gov HTTP ${response.status} for ${url.split("?")[0]} key=${process.env.CONGRESS_API_KEY ? "set" : "demo"} len=${apiKey().length} ${detail}`);
      return null;
    }
    return response.json();
  }
  console.error(`Congress.gov rate limited for ${url.split("?")[0]}`);
  return null;
}

function congressFromDate(value) {
  const year = Number(String(value || "").slice(0, 4));
  if (!Number.isFinite(year) || year < 1789) return null;
  return Math.floor((year - 1789) / 2) + 1;
}

function briefFromRow(row, voteDate, officialTitle) {
  if (!row) return null;
  if (row.has_crs_summary && row.summary) {
    return {
      summary: row.summary,
      latestAction: row.latest_action || null,
      policyArea: row.policy_area || null,
      cached: true,
    };
  }
  const fallback = fallbackBrief({
    policyArea: row.policy_area,
    latestAction: row.latest_action,
    voteDate,
    officialTitle,
  });
  return {
    summary: fallback,
    latestAction: row.latest_action || null,
    policyArea: row.policy_area || null,
    cached: true,
    missingSummary: true,
  };
}

async function billBrief({ billLink, billId, voteDate, policyArea, officialTitle, cacheOnly = false } = {}, store = null) {
  const parsed = parseBill({
    bill_link: billLink,
    bill_id: billId,
    congress: congressFromDate(voteDate),
  });
  const cacheKey = parsed?.key || billLink || "";
  if (cacheKey && cache.has(cacheKey)) return cache.get(cacheKey);

  if (store && cacheKey) {
    const stored = await store.read(cacheKey);
    if (stored?.has_crs_summary && stored.summary) {
      const result = briefFromRow(stored, voteDate, officialTitle);
      cache.set(cacheKey, result);
      return result;
    }
    if (cacheOnly) {
      return briefFromRow(stored, voteDate, officialTitle) || {
        summary: fallbackBrief({ policyArea, voteDate, officialTitle }),
        latestAction: null,
        policyArea: policyArea || null,
        missingSummary: true,
      };
    }
  } else if (cacheOnly) {
    return {
      summary: fallbackBrief({ policyArea, voteDate, officialTitle }),
      latestAction: null,
      policyArea: policyArea || null,
      missingSummary: true,
    };
  }

  let summary = "";
  let latestAction = "";
  let area = policyArea || "";
  let fetched = false;
  if (parsed) {
    const key = encodeURIComponent(apiKey());
    const root = `https://api.congress.gov/v3/bill/${parsed.congress}/${parsed.type}/${parsed.number}`;
    const [bill, summaries] = await Promise.all([
      fetchJson(`${root}?format=json&api_key=${key}`),
      fetchJson(`${root}/summaries?format=json&api_key=${key}`),
    ]);
    fetched = Boolean(bill || summaries);
    const body = bill?.bill || {};
    latestAction = body.latestAction?.text || "";
    area = area || body.policyArea?.name || "";
    const list = Array.isArray(summaries?.summaries) ? summaries.summaries : [];
    const latest = list.slice().sort((a, b) => String(b.updateDate || "").localeCompare(String(a.updateDate || "")))[0];
    summary = sentences(latest?.text || "");
  }

  const brief = summary || fallbackBrief({ policyArea: area, latestAction, voteDate, officialTitle });
  const result = {
    summary: brief,
    latestAction: latestAction || null,
    policyArea: area || null,
    hasCrsSummary: Boolean(summary),
  };
  // Keep a failed or fallback lookup out of the process cache so the next view
  // can still load the Congress.gov summary.
  if (cacheKey && summary) cache.set(cacheKey, result);
  if (store && cacheKey && fetched) {
    await store.write({
      bill_key: cacheKey,
      summary: summary || null,
      latest_action: latestAction || null,
      policy_area: area || null,
      has_crs_summary: Boolean(summary),
      fetched_at: new Date().toISOString(),
    });
  }
  return result;
}

module.exports = { billBrief, sentences, fallbackBrief, titleDescription };
