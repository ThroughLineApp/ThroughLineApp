// Realistic preview record for local rendering when live dual-trace rows
// are not populated yet. Used only with ?preview=dual-trace.
// Scores and quotes here are labeled preview data, not a live backfill.

"use strict";

const PREVIEW_NOTE = "Preview record for layout review. Live scores replace this once the dual-trace tables are populated.";

function previewDualTrace(politician) {
  const name = politician?.name || "this member";
  const pillars = {
    economic: { rhetoric_score: 82, rhetoric_count: 2, vote_score: 74, vote_count: 11 },
    healthcare: { rhetoric_score: 88, rhetoric_count: 2, vote_score: 80, vote_count: 9 },
    climate: { rhetoric_score: 90, rhetoric_count: 3, vote_score: 42, vote_count: 8 },
    criminal: { rhetoric_score: 70, rhetoric_count: 1, vote_score: 66, vote_count: 5 },
    immigration: { rhetoric_score: 76, rhetoric_count: 2, vote_score: 71, vote_count: 6 },
    foreign: { rhetoric_score: 64, rhetoric_count: 1, vote_score: 58, vote_count: 7 },
    education: { rhetoric_score: 84, rhetoric_count: 2, vote_score: 79, vote_count: 6 },
    freedom: { rhetoric_score: 72, rhetoric_count: 1, vote_score: 70, vote_count: 4 },
    guns: { rhetoric_score: 86, rhetoric_count: 2, vote_score: 81, vote_count: 5 },
    housing: { rhetoric_score: 80, rhetoric_count: 2, vote_score: 55, vote_count: 4 },
    tech: { rhetoric_score: 68, rhetoric_count: 1, vote_score: null, vote_count: 1 },
    voting: { rhetoric_score: 78, rhetoric_count: 2, vote_score: 73, vote_count: 5 },
  };

  const pillarRows = Object.entries(pillars).map(([pillar, row]) => ({
    politician_id: politician?.id || "preview",
    pillar,
    ...row,
    gap_score: row.rhetoric_score != null && row.vote_score != null
      ? Math.abs(row.rhetoric_score - row.vote_score)
      : null,
  }));

  const statements = [
    {
      id: "preview-climate-1",
      pillar: "climate",
      quote: "The Congresswoman’s first piece of legislation was the Green New Deal. Like President Roosevelt’s New Deal, the Green New Deal would create millions of jobs preparing our country for the impacts of climate change and transitioning our national energy grid to renewable sources.",
      stance_value: 90,
      source_type: "campaign_site",
      source_url: "https://ocasio-cortez.house.gov/legislation/climate",
      published_at: null,
    },
    {
      id: "preview-housing-1",
      pillar: "housing",
      quote: "She has also advocated for solutions to the affordable housing crisis like the repeal of the Faircloth amendment, which prohibits a net increase in the amount of public housing units.",
      stance_value: 86,
      source_type: "campaign_site",
      source_url: "https://ocasio-cortez.house.gov/legislation/housing",
      published_at: null,
    },
  ];

  const explanations = [
    {
      id: "preview-climate-vote-1",
      pillar: "climate",
      bill_vote_id: "preview-hjres-210",
      bill_title: "H.J.Res. 210 — Disapproval of an EPA authorization for California vessel emissions rules",
      vote_cast: "Nay",
      vote_date: "2026-09-16",
      bill_summary: "The resolution would revoke EPA authorization for California's expanded at-berth emissions rules for ocean-going vessels.",
      stated_reason_summary: null,
      reason_category: "no_statement_found",
      source_url: "https://www.congress.gov/bill/119th-congress/house-joint-resolution/210",
      source_title: "Congress.gov bill page",
      published_at: "2026-09-16",
    },
    {
      id: "preview-climate-vote-2",
      pillar: "climate",
      bill_vote_id: "preview-hr-3276",
      bill_title: "H.R. 3276 — Local Communities & Bird Habitat Stewardship Act of 2026",
      vote_cast: "Yea",
      vote_date: "2026-09-14",
      bill_summary: "A House natural-resources measure on local communities and bird habitat stewardship, passed under suspension of the rules.",
      stated_reason_summary: null,
      reason_category: "no_statement_found",
      source_url: "https://www.congress.gov/votes/house/119/2/297",
      source_title: "House roll call",
      published_at: "2026-09-14",
    },
    {
      id: "preview-housing-vote-1",
      pillar: "housing",
      bill_vote_id: "preview-hr-8278",
      bill_title: "H.R. 8278",
      vote_cast: "Yea",
      vote_date: "2026-09-16",
      bill_summary: "A House measure tagged for economic policy, housing, and technology.",
      stated_reason_summary: null,
      reason_category: "no_statement_found",
      source_url: "https://www.congress.gov/bill/119th-congress/house-bill/8278",
      source_title: "Congress.gov bill page",
      published_at: "2026-09-16",
    },
  ];

  return { preview: true, note: PREVIEW_NOTE, pillarRows, statements, explanations };
}

module.exports = {
  PREVIEW_NOTE,
  previewDualTrace,
};
