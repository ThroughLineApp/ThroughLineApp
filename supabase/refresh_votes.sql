-- Vote refresh table shape.
-- The app already upserts bill_votes on (govtrack_vote_id, bioguide_id)
-- from pipeline_congress.js. This file creates that table only when it
-- is missing, and adds the unique key when it is missing.
-- Safe to run twice. It does not delete rows.
--
-- govtrack_vote_id stores a stable id for the roll call. New rows from
-- the daily job use congressgov-house-... and senate-lis-... so a second
-- run updates the same row instead of inserting another one.

CREATE TABLE IF NOT EXISTS public.bill_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  politician_id uuid,
  bioguide_id text,
  govtrack_vote_id text,
  bill_title text,
  vote_position text,
  voted_at timestamptz,
  source_url text,
  created_at timestamptz DEFAULT now()
);

DO $votes_idx$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS bill_votes_vote_member_uidx
    ON public.bill_votes (govtrack_vote_id, bioguide_id);
EXCEPTION
  WHEN unique_violation THEN
    RAISE NOTICE 'bill_votes already has duplicate (govtrack_vote_id, bioguide_id) rows. Remove the duplicates, then run this script again so the daily job can upsert.';
END
$votes_idx$;

ALTER TABLE public.bill_votes ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.bill_votes TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.bill_votes FROM PUBLIC, anon, authenticated;

DO $votes$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'bill_votes'
      AND policyname = 'bill_votes_select_public'
  ) THEN
    CREATE POLICY bill_votes_select_public
      ON public.bill_votes
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END
$votes$;
