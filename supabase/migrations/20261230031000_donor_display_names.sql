-- Official donor display names. Public read. Writes stay with the service role.
-- The browser does not download this table; server loaders format names.

BEGIN;

CREATE TABLE IF NOT EXISTS public.donor_display_names (
  raw_name text PRIMARY KEY,
  display_name text NOT NULL,
  source text NOT NULL,
  reviewed boolean NOT NULL DEFAULT false
);

COMMENT ON TABLE public.donor_display_names IS
  'Raw FEC donor name mapped to the display name. Reviewed rows and rows that pass the display check are used; other names fall back to the master formatter.';

ALTER TABLE public.donor_display_names ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS donor_display_names_public_read ON public.donor_display_names;
CREATE POLICY donor_display_names_public_read
  ON public.donor_display_names
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.donor_display_names TO anon, authenticated;

COMMIT;
