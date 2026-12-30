// Attach the current alignment scores to feed events. The stored feed payload
// does not carry these fields, so the feed reads them from politicians.

"use strict";

const { SCORE_COLUMNS, scorePatch } = require("./alignmentScoreFields");

async function attachAlignment(supabase, events) {
  const ids = [...new Set((events || []).map((event) => event.politician_id).filter(Boolean))];
  if (!ids.length) return events || [];
  const byId = new Map();
  for (let from = 0; from < ids.length; from += 100) {
    const slice = ids.slice(from, from + 100);
    const { data, error } = await supabase.from("politicians").select(SCORE_COLUMNS).in("id", slice);
    if (error) throw new Error(error.message);
    for (const row of data || []) byId.set(row.id, row);
  }
  return (events || []).map((event) => ({
    ...event,
    ...scorePatch(byId.get(event.politician_id) || {}),
  }));
}

module.exports = { attachAlignment };
