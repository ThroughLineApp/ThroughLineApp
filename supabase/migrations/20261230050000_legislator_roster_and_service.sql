-- Current roster cache and service dates used by ZIP lookup and vote matching.
-- Safe to run more than once.

ALTER TABLE public.politicians
  ADD COLUMN IF NOT EXISTS lis_id text,
  ADD COLUMN IF NOT EXISTS served_from date,
  ADD COLUMN IF NOT EXISTS served_until date,
  ADD COLUMN IF NOT EXISTS service_terms jsonb;

CREATE TABLE IF NOT EXISTS public.legislator_roster (
  id text PRIMARY KEY,
  payload jsonb NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.legislator_roster ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.legislator_roster FROM anon, authenticated;
GRANT SELECT ON public.legislator_roster TO anon, authenticated;

DROP POLICY IF EXISTS legislator_roster_read ON public.legislator_roster;
CREATE POLICY legislator_roster_read
  ON public.legislator_roster
  FOR SELECT
  TO anon, authenticated
  USING (true);
