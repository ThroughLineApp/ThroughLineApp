-- Donor Alignment Score sample columns.
-- donor_alignment_score stays. These two columns say whether that number
-- is a real vote-alignment share. Safe to run twice. Does not delete rows.

DO $das$
BEGIN
  IF to_regclass('public.politicians') IS NULL THEN
    RAISE NOTICE 'politicians is missing; skipped DAS columns';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'politicians' AND column_name = 'das_scored_votes'
  ) THEN
    ALTER TABLE public.politicians ADD COLUMN das_scored_votes integer;
    RAISE NOTICE 'added politicians.das_scored_votes';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'politicians' AND column_name = 'das_classified_pct'
  ) THEN
    ALTER TABLE public.politicians ADD COLUMN das_classified_pct numeric;
    RAISE NOTICE 'added politicians.das_classified_pct';
  END IF;
END
$das$;

DO $das_org$
BEGIN
  IF to_regclass('public.pac_donors') IS NULL THEN
    RAISE NOTICE 'pac_donors is missing; skipped org_type';
    RETURN;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'pac_donors' AND column_name = 'org_type'
  ) THEN
    ALTER TABLE public.pac_donors ADD COLUMN org_type text;
    RAISE NOTICE 'added pac_donors.org_type';
  END IF;
END
$das_org$;
