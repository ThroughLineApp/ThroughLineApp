-- Additive column for the small-donor bar. The stored small-dollar share stays
-- in small_dollar_share and small_donor_alignment. The bar shows the member's
-- percentile among members with at least 10 scored votes.

ALTER TABLE public.politicians
  ADD COLUMN IF NOT EXISTS small_donor_percentile integer;

COMMENT ON COLUMN public.politicians.small_donor_percentile IS
  'Percentile of the member small-dollar share among members with at least 10 scored votes. Higher means a larger small-donor share than more members.';
