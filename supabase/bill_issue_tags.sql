-- Per-bill issue tags.
--
-- Run this in the Supabase SQL editor before scripts/backfill-bill-tags.js.
-- Safe to run twice. It does not drop tables, rewrite historical vote text,
-- or delete rows.
--
-- bill_issue_tags is the cache, one row per canonical bill (congress, type,
-- and number). throughline_events.issue_tags is the copy the feed reads, so
-- a politician-vote row does not trigger another lookup.
--
-- The cache is written by the service role. RLS is on and anon/authenticated
-- have no policy, so the Data API does not expose the cache. service_role
-- bypasses RLS and is granted the writes the refresh job uses.
--
-- feed_events_deduped is not created here. If that view already selects from
-- throughline_events with one FROM clause, issue_tags is appended. Anything
-- more complicated is left alone; the feed API still runs when the column
-- is missing.

CREATE TABLE IF NOT EXISTS public.bill_issue_tags (
  bill_key text PRIMARY KEY,
  issue_tags text[] NOT NULL DEFAULT '{}'::text[],
  policy_area text,
  bill_title text,
  subjects text[] NOT NULL DEFAULT '{}'::text[],
  source text NOT NULL DEFAULT 'rules',
  tagged_at timestamptz NOT NULL DEFAULT now()
);

DO $bill_tags_check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'bill_issue_tags_source_check'
      AND conrelid = 'public.bill_issue_tags'::regclass
  ) THEN
    ALTER TABLE public.bill_issue_tags
      ADD CONSTRAINT bill_issue_tags_source_check
      CHECK (source IN ('congress_gov', 'rules', 'llm'));
  END IF;
END
$bill_tags_check$;

ALTER TABLE public.bill_issue_tags ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.bill_issue_tags FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.bill_issue_tags TO service_role;

DO $event_tags$
BEGIN
  IF to_regclass('public.throughline_events') IS NULL THEN
    RAISE NOTICE 'throughline_events was not found; skipped issue_tags';
    RETURN;
  END IF;

  ALTER TABLE public.throughline_events
    ADD COLUMN IF NOT EXISTS issue_tags text[] NOT NULL DEFAULT '{}'::text[];

  -- Fills only nulls, so a column added without a default can become NOT NULL.
  UPDATE public.throughline_events
    SET issue_tags = '{}'::text[]
    WHERE issue_tags IS NULL;

  ALTER TABLE public.throughline_events
    ALTER COLUMN issue_tags SET DEFAULT '{}'::text[];
  ALTER TABLE public.throughline_events
    ALTER COLUMN issue_tags SET NOT NULL;

  CREATE INDEX IF NOT EXISTS throughline_events_issue_tags_gin
    ON public.throughline_events USING gin (issue_tags);
END
$event_tags$;

DO $feed_view$
DECLARE
  kind "char";
  def text;
  rebuilt text;
  from_count int;
BEGIN
  SELECT c.relkind INTO kind
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'feed_events_deduped';

  IF kind IS NULL THEN
    RAISE NOTICE 'feed_events_deduped was not found. The feed API reads that name and skips issue_tags until the column exists.';
    RETURN;
  END IF;

  IF kind = 'r' THEN
    EXECUTE 'ALTER TABLE public.feed_events_deduped ADD COLUMN IF NOT EXISTS issue_tags text[] NOT NULL DEFAULT ''{}''::text[]';
    RAISE NOTICE 'added issue_tags on table feed_events_deduped';
    RETURN;
  END IF;

  IF kind <> 'v' THEN
    RAISE NOTICE 'feed_events_deduped relkind % was left unchanged', kind;
    RETURN;
  END IF;

  def := pg_get_viewdef('public.feed_events_deduped'::regclass, true);
  IF def ~* 'issue_tags' THEN
    RAISE NOTICE 'feed_events_deduped already exposes issue_tags';
    RETURN;
  END IF;
  IF def !~* 'throughline_events' THEN
    RAISE NOTICE 'feed_events_deduped does not read throughline_events; left unchanged';
    RETURN;
  END IF;
  IF def ~* '^\s*SELECT\s+\*' THEN
    RAISE NOTICE 'feed_events_deduped still uses SELECT *; recreate the view so issue_tags is part of its column list';
    RETURN;
  END IF;

  SELECT count(*) INTO from_count FROM regexp_matches(def, '\yfrom\y', 'gi');
  IF from_count <> 1 THEN
    RAISE NOTICE 'feed_events_deduped has % FROM clauses; left unchanged', from_count;
    RETURN;
  END IF;

  rebuilt := regexp_replace(
    def,
    '^(\s*SELECT\s+)([\s\S]*?)(\yFROM\y)',
    $$\1\2, issue_tags \3$$,
    'i'
  );
  IF rebuilt IS NULL OR rebuilt = def OR rebuilt !~* 'issue_tags' THEN
    RAISE NOTICE 'could not rewrite feed_events_deduped; left unchanged';
    RETURN;
  END IF;

  EXECUTE 'CREATE OR REPLACE VIEW public.feed_events_deduped WITH (security_invoker = true) AS ' || rebuilt;
  RAISE NOTICE 'feed_events_deduped now exposes issue_tags';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'could not update feed_events_deduped: %', SQLERRM;
END
$feed_view$;
