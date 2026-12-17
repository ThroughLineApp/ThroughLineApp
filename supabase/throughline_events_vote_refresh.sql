-- Vote refresh: idempotent throughline_events upserts, plus a completion log.
--
-- /api/cron/refresh-votes and scripts/refresh-votes.js upsert one
-- throughline_events row per politician, FEC committee, and roll-call URL.
-- donor_name stores the committee id (pac_id). donor_pac_name stores the
-- committee name from pac_donors. source_url is the House or Senate roll-call
-- page for that vote.
--
-- Historical throughline_events rows leave source_url null. Postgres treats
-- those nulls as distinct, so the unique index does not rewrite or delete
-- them.
--
-- roll_call_imports stores one row per roll call after its member rows have
-- been written. The daily job reads that log so it does not download the same
-- roll call again, and a partial write is retried. The browser cannot read or
-- write the log.
--
-- Safe to run twice. Does not drop or alter any other table. Run this in the
-- Supabase SQL editor before the backfill.

DO $te_vote$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS throughline_events_politician_donor_vote_uidx
    ON public.throughline_events (politician_id, donor_name, source_url);
EXCEPTION
  WHEN unique_violation THEN
    RAISE NOTICE 'throughline_events already has duplicate (politician_id, donor_name, source_url) rows. Remove the duplicates, then run this script again so the refresh can upsert.';
END
$te_vote$;

CREATE TABLE IF NOT EXISTS public.roll_call_imports (
  govtrack_vote_id text PRIMARY KEY,
  vote_date date NOT NULL,
  source_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.roll_call_imports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.roll_call_imports FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.roll_call_imports TO service_role;
