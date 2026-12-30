// When two bills in one view share a short title, show the bill number too.

"use strict";

const { billCitation } = require("./voteTitle");

function titleOf(row) {
  return String(row.short_title || row.shortTitle || row.billTitle || row.bill_name || row.billName || "").trim();
}

function billOf(row) {
  return String(row.bill_id || row.billId || "").trim();
}

function disambiguateShortTitles(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const billsByTitle = new Map();
  for (const row of list) {
    const title = titleOf(row);
    const bill = billOf(row);
    if (!title || !bill) continue;
    if (!billsByTitle.has(title)) billsByTitle.set(title, new Set());
    billsByTitle.get(title).add(bill);
  }
  return list.map((row) => {
    const title = titleOf(row);
    const shared = (billsByTitle.get(title) || new Set()).size > 1;
    const citation = shared ? billCitation(billOf(row)) : null;
    const displayTitle = citation && !title.includes(citation) ? `${title} (${citation})` : title;
    return { ...row, displayTitle, display_title: displayTitle };
  });
}

module.exports = { disambiguateShortTitles };
