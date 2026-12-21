-- Dual-trace pillar scores, public statements, and vote explanations.
--
-- Apply in the Supabase SQL editor (this repo has no migration runner).
-- Safe to run more than once. Creates three public-read tables.
-- Does not drop, rename, or rewrite existing tables, columns, or rows.
--
-- politician_pillar_scores holds one row per politician and pillar.
-- politician_statements stores verbatim public quotes with source URLs.
-- vote_explanations stores a neutral summary of a member's own stated
-- reason for a recorded vote, or no_statement_found when none is on record.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE IF NOT EXISTS public.politician_pillar_scores (
  politician_id uuid NOT NULL,
  pillar text NOT NULL,
  rhetoric_score numeric,
  rhetoric_count integer NOT NULL DEFAULT 0,
  vote_score numeric,
  vote_count integer NOT NULL DEFAULT 0,
  gap_score numeric,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (politician_id, pillar)
);

CREATE TABLE IF NOT EXISTS public.politician_statements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  politician_id uuid NOT NULL,
  pillar text NOT NULL,
  quote text NOT NULL,
  stance_value numeric NOT NULL,
  source_type text NOT NULL,
  source_url text NOT NULL,
  published_at date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vote_explanations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  politician_id uuid NOT NULL,
  bill_vote_id text,
  bill_title text,
  vote_cast text,
  vote_date date,
  pillar text NOT NULL,
  bill_summary text,
  stated_reason_summary text,
  reason_category text NOT NULL DEFAULT 'no_statement_found',
  source_url text,
  source_title text,
  published_at date,
  created_at timestamptz NOT NULL DEFAULT now()
);

DO $dual_trace_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_pillar_scores_pillar_check'
      AND conrelid = 'public.politician_pillar_scores'::regclass
  ) THEN
    ALTER TABLE public.politician_pillar_scores
      ADD CONSTRAINT politician_pillar_scores_pillar_check
      CHECK (pillar IN (
        'economic', 'healthcare', 'climate', 'criminal', 'immigration', 'foreign',
        'education', 'freedom', 'guns', 'housing', 'tech', 'voting'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_pillar_scores_rhetoric_score_check'
      AND conrelid = 'public.politician_pillar_scores'::regclass
  ) THEN
    ALTER TABLE public.politician_pillar_scores
      ADD CONSTRAINT politician_pillar_scores_rhetoric_score_check
      CHECK (rhetoric_score IS NULL OR (rhetoric_score >= 0 AND rhetoric_score <= 100));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_pillar_scores_vote_score_check'
      AND conrelid = 'public.politician_pillar_scores'::regclass
  ) THEN
    ALTER TABLE public.politician_pillar_scores
      ADD CONSTRAINT politician_pillar_scores_vote_score_check
      CHECK (vote_score IS NULL OR (vote_score >= 0 AND vote_score <= 100));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_pillar_scores_counts_check'
      AND conrelid = 'public.politician_pillar_scores'::regclass
  ) THEN
    ALTER TABLE public.politician_pillar_scores
      ADD CONSTRAINT politician_pillar_scores_counts_check
      CHECK (rhetoric_count >= 0 AND vote_count >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_statements_pillar_check'
      AND conrelid = 'public.politician_statements'::regclass
  ) THEN
    ALTER TABLE public.politician_statements
      ADD CONSTRAINT politician_statements_pillar_check
      CHECK (pillar IN (
        'economic', 'healthcare', 'climate', 'criminal', 'immigration', 'foreign',
        'education', 'freedom', 'guns', 'housing', 'tech', 'voting'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_statements_stance_check'
      AND conrelid = 'public.politician_statements'::regclass
  ) THEN
    ALTER TABLE public.politician_statements
      ADD CONSTRAINT politician_statements_stance_check
      CHECK (stance_value >= 0 AND stance_value <= 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'politician_statements_source_type_check'
      AND conrelid = 'public.politician_statements'::regclass
  ) THEN
    ALTER TABLE public.politician_statements
      ADD CONSTRAINT politician_statements_source_type_check
      CHECK (source_type IN (
        'campaign_site', 'floor_speech', 'press_release', 'interview', 'survey'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vote_explanations_pillar_check'
      AND conrelid = 'public.vote_explanations'::regclass
  ) THEN
    ALTER TABLE public.vote_explanations
      ADD CONSTRAINT vote_explanations_pillar_check
      CHECK (pillar IN (
        'economic', 'healthcare', 'climate', 'criminal', 'immigration', 'foreign',
        'education', 'freedom', 'guns', 'housing', 'tech', 'voting'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'vote_explanations_reason_category_check'
      AND conrelid = 'public.vote_explanations'::regclass
  ) THEN
    ALTER TABLE public.vote_explanations
      ADD CONSTRAINT vote_explanations_reason_category_check
      CHECK (reason_category IN (
        'bill_amendment', 'funding_mechanism', 'procedural',
        'jurisdiction', 'changed_position', 'no_statement_found'
      ));
  END IF;
END
$dual_trace_constraints$;

DO $dual_trace_fks$
BEGIN
  IF to_regclass('public.politicians') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'politician_pillar_scores_politician_id_fkey'
        AND conrelid = 'public.politician_pillar_scores'::regclass
    ) THEN
      ALTER TABLE public.politician_pillar_scores
        ADD CONSTRAINT politician_pillar_scores_politician_id_fkey
        FOREIGN KEY (politician_id) REFERENCES public.politicians(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'politician_statements_politician_id_fkey'
        AND conrelid = 'public.politician_statements'::regclass
    ) THEN
      ALTER TABLE public.politician_statements
        ADD CONSTRAINT politician_statements_politician_id_fkey
        FOREIGN KEY (politician_id) REFERENCES public.politicians(id) ON DELETE CASCADE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'vote_explanations_politician_id_fkey'
        AND conrelid = 'public.vote_explanations'::regclass
    ) THEN
      ALTER TABLE public.vote_explanations
        ADD CONSTRAINT vote_explanations_politician_id_fkey
        FOREIGN KEY (politician_id) REFERENCES public.politicians(id) ON DELETE CASCADE;
    END IF;
  END IF;
END
$dual_trace_fks$;

CREATE INDEX IF NOT EXISTS politician_statements_politician_pillar_idx
  ON public.politician_statements (politician_id, pillar);

CREATE INDEX IF NOT EXISTS vote_explanations_politician_pillar_idx
  ON public.vote_explanations (politician_id, pillar);

CREATE UNIQUE INDEX IF NOT EXISTS politician_statements_source_uidx
  ON public.politician_statements (politician_id, pillar, source_url, quote);

CREATE UNIQUE INDEX IF NOT EXISTS vote_explanations_member_bill_uidx
  ON public.vote_explanations (politician_id, pillar, COALESCE(bill_vote_id, ''), COALESCE(bill_title, ''), COALESCE(vote_date, DATE '1970-01-01'));

ALTER TABLE public.politician_pillar_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.politician_statements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vote_explanations ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.politician_pillar_scores TO anon, authenticated;
GRANT SELECT ON TABLE public.politician_statements TO anon, authenticated;
GRANT SELECT ON TABLE public.vote_explanations TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.politician_pillar_scores FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.politician_statements FROM PUBLIC, anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.vote_explanations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.politician_pillar_scores TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.politician_statements TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vote_explanations TO service_role;

DO $dual_trace_policies$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'politician_pillar_scores'
      AND policyname = 'politician_pillar_scores_select_public'
  ) THEN
    CREATE POLICY politician_pillar_scores_select_public
      ON public.politician_pillar_scores
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'politician_statements'
      AND policyname = 'politician_statements_select_public'
  ) THEN
    CREATE POLICY politician_statements_select_public
      ON public.politician_statements
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'vote_explanations'
      AND policyname = 'vote_explanations_select_public'
  ) THEN
    CREATE POLICY vote_explanations_select_public
      ON public.vote_explanations
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END
$dual_trace_policies$;

COMMENT ON TABLE public.politician_pillar_scores IS
  'One row per politician and issue pillar. rhetoric_score is what they ran on; vote_score is how they voted. Null scores mean the record is too thin to display a number.';
COMMENT ON TABLE public.politician_statements IS
  'Verbatim public statements with a source URL. Quotes are stored as published; they are not rewritten.';
COMMENT ON TABLE public.vote_explanations IS
  'Neutral summary of a member''s own stated reason for a recorded vote, or no_statement_found when none is on the public record.';

COMMIT;
