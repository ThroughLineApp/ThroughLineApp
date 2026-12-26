-- Followed PAC/committee IDs on the signed-in profile.
-- Owner-only profiles policies already cover the new column.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS followed_donors text[] NOT NULL DEFAULT '{}'::text[];

COMMENT ON COLUMN public.profiles.followed_donors IS
  'FEC committee IDs the account follows. Used to rank personalized throughline stories.';

COMMIT;
