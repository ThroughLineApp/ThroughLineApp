-- Two alignment scores replace the single published donor alignment score.
-- donor_alignment_score stays so existing score readers keep working.
-- It matches big_money_alignment: higher means the member lines up more with big donors.
-- A legacy score is stored when the member has at least 10 scored votes.

BEGIN;

ALTER TABLE public.politicians
  ADD COLUMN IF NOT EXISTS big_money_alignment integer,
  ADD COLUMN IF NOT EXISTS big_money_share numeric,
  ADD COLUMN IF NOT EXISTS big_money_amount numeric,
  ADD COLUMN IF NOT EXISTS recorded_money_total numeric,
  ADD COLUMN IF NOT EXISTS big_money_scored_votes integer,
  ADD COLUMN IF NOT EXISTS small_donor_alignment integer,
  ADD COLUMN IF NOT EXISTS small_dollar_share numeric,
  ADD COLUMN IF NOT EXISTS small_donor_basis text,
  ADD COLUMN IF NOT EXISTS constituent_alignment integer,
  ADD COLUMN IF NOT EXISTS fec_candidate_id text,
  ADD COLUMN IF NOT EXISTS fec_cycle integer,
  ADD COLUMN IF NOT EXISTS fec_receipts numeric,
  ADD COLUMN IF NOT EXISTS small_dollar_amount numeric,
  ADD COLUMN IF NOT EXISTS alignment_scored_at timestamptz;

COMMENT ON COLUMN public.politicians.donor_alignment_score IS
  'Legacy donor alignment score. Same value as big-money alignment: higher means the member lines up more with big donors. Stored when the member has at least 10 scored votes.';
COMMENT ON COLUMN public.politicians.big_money_alignment IS
  'Money-weighted share of scored votes that matched big-money donor interests.';
COMMENT ON COLUMN public.politicians.small_donor_alignment IS
  'Small-dollar share of FEC receipts, combined with constituent match only when that data exists.';

COMMIT;
