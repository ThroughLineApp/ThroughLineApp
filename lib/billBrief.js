// Congress.gov bill summary and latest action for the detail bill card.
// Uses CONGRESS_API_KEY when set, otherwise the public demo key.

"use strict";

const { parseBill, stripHtml } = require("./billTags");

const cache = new Map();

function apiKey() {
  return process.env.CONGRESS_API_KEY || "DEMO_KEY";
}

function sentences(text, count = 3) {
  const clean = stripHtml(text).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const parts = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  return parts.slice(0, count).join(" ").trim();
}

function fallbackBrief({ policyArea, latestAction, voteDate } = {}) {
  const area = String(policyArea || "").trim();
  const action = String(latestAction || "").trim();
  if (area && action) return `${area}. Latest action: ${action}`;
  if (area && voteDate) return `${area}. Latest recorded vote on this page: ${voteDate}.`;
  if (action) return `Latest action: ${action}`;
  if (area) return area;
  return null;
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": "Throughline/1.0" } });
  if (!response.ok) return null;
  return response.json();
}

function congressFromDate(value) {
  const year = Number(String(value || "").slice(0, 4));
  if (!Number.isFinite(year) || year < 1789) return null;
  return Math.floor((year - 1789) / 2) + 1;
}

async function billBrief({ billLink, billId, voteDate, policyArea } = {}) {
  const parsed = parseBill({
    bill_link: billLink,
    bill_id: billId,
    congress: congressFromDate(voteDate),
  });
  const cacheKey = parsed?.key || billLink || "";
  if (cacheKey && cache.has(cacheKey)) return cache.get(cacheKey);

  let summary = "";
  let latestAction = "";
  let area = policyArea || "";
  if (parsed) {
    const key = encodeURIComponent(apiKey());
    const root = `https://api.congress.gov/v3/bill/${parsed.congress}/${parsed.type}/${parsed.number}`;
    const [bill, summaries] = await Promise.all([
      fetchJson(`${root}?format=json&api_key=${key}`),
      fetchJson(`${root}/summaries?format=json&api_key=${key}`),
    ]);
    const body = bill?.bill || {};
    latestAction = body.latestAction?.text || "";
    area = area || body.policyArea?.name || "";
    const list = Array.isArray(summaries?.summaries) ? summaries.summaries : [];
    const latest = list.slice().sort((a, b) => String(b.updateDate || "").localeCompare(String(a.updateDate || "")))[0];
    summary = sentences(latest?.text || "");
  }

  const brief = summary || fallbackBrief({ policyArea: area, latestAction, voteDate });
  const result = { summary: brief, latestAction: latestAction || null, policyArea: area || null };
  if (cacheKey) cache.set(cacheKey, result);
  return result;
}

module.exports = { billBrief, sentences, fallbackBrief };
