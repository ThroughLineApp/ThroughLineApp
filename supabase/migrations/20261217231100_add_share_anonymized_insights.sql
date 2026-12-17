-- Opt-in anonymized civic insights on public.profiles.
--
-- Apply in the Supabase SQL editor (this repo has no migration runner).
-- Safe to run more than once. Adds two columns only.
-- Does not drop, rename, or rewrite existing tables, columns, or rows.
--
-- share_anonymized_insights defaults to false. Existing accounts stay off.
-- The timestamp stays null until a person changes the choice.
-- Owner-only profiles policies already cover new columns. No policy changes.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

DO $insights$
BEGIN
  IF to_regclass('public.profiles') IS NULL THEN
    RAISE NOTICE 'skip share_anonymized_insights; public.profiles is missing';
    RETURN;
  END IF;

  EXECUTE $sql$
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS share_anonymized_insights boolean NOT NULL DEFAULT false
  $sql$;

  EXECUTE $sql$
    ALTER TABLE public.profiles
      ADD COLUMN IF NOT EXISTS share_anonymized_insights_updated_at timestamptz
  $sql$;

  EXECUTE $comment$
    COMMENT ON COLUMN public.profiles.share_anonymized_insights IS
      'Off by default. When true, this account may be counted in strictly anonymized, aggregated civic trends shared to help fund Throughline. Never a name, email, or individual profile.'
  $comment$;

  EXECUTE $comment$
    COMMENT ON COLUMN public.profiles.share_anonymized_insights_updated_at IS
      'When the person last changed share_anonymized_insights. Null means they have not changed the default.'
  $comment$;
END
$insights$;

COMMIT;
