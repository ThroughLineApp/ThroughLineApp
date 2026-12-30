// Attach the current alignment scores to feed events. The stored feed payload
// does not carry these fields, so the feed reads them from politicians.

"use strict";

const SCORE_COLUMNS = [
  "id",
  "big_money_alignment",
  "big_money_share",
  "big_money_amount",
  "recorded_money_total",
  "big_money_scored_votes",
  "small_donor_alignment",
  "small_donor_basis",
].join(", ");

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
  return (events || []).map((event) => {
    const score = byId.get(event.politician_id) || {};
    return {
      ...event,
      big_money_alignment: score.big_money_alignment ?? null,
      big_money_share: score.big_money_share ?? null,
      big_money_amount: score.big_money_amount ?? null,
      recorded_money_total: score.recorded_money_total ?? null,
      big_money_scored_votes: score.big_money_scored_votes ?? null,
      small_donor_alignment: score.small_donor_alignment ?? null,
      small_donor_basis: score.small_donor_basis ?? null,
    };
  });
}

module.exports = { attachAlignment };
