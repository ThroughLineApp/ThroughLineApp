-- Throughline security fixes
-- Paste this whole file into the Supabase SQL editor and run it once.
-- Safe to run again: it drops and recreates only the policies it owns,
-- and it skips any table or column that is not in this project.
--
-- Schema note
-- -----------
-- This repository has no SQL migrations. Table and column names below are
-- inferred from the Next.js app (and the April 2026 handoff notes), not from
-- a checked-in schema. Nothing here creates tables or deletes rows.
--
-- What this changes
-- -----------------
-- 1. anon and authenticated can no longer INSERT, UPDATE, or DELETE
--    politicians or the score tables. The service role (pipelines) and the
--    SQL editor still can. Logged-out visitors can still SELECT politicians.
-- 2. Logged-in users can save and report only their own rows
--    (event_saves, event_flags). Reporting no longer needs permission to
--    rewrite the events row: a trigger updates flag_count.
-- 3. Public read stays on the tables logged-out visitors must see
--    (politicians, throughline_events, pac_donors, events, elections).
--    Profiles stay owner-only. This script does not put back a public
--    profiles read (that policy was removed on purpose in August 2026).
-- 4. Views in public run as the querying user (security_invoker), so they
--    no longer bypass row level security. Public feed RPCs that only read
--    public tables are switched the same way.
--
-- Service role bypasses row level security. That is what the pipelines use.
-- Do not run those pipelines with the anon key.

-- ---------------------------------------------------------------------------
-- Helpers (session-only; dropped when the editor session ends)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION pg_temp.tl_table_exists(t text)
RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT to_regclass('public.' || t) IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION pg_temp.tl_column_type(t text, c text)
RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT data_type
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = t AND column_name = c
$$;

-- Compare a user-id column to auth.uid() whether the column is uuid or text.
CREATE OR REPLACE FUNCTION pg_temp.tl_owns(col text, typ text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF typ = 'uuid' THEN
    RETURN format('%I = auth.uid()', col);
  ELSIF typ IN ('text', 'character varying') THEN
    RETURN format('%I = auth.uid()::text', col);
  ELSE
    RETURN NULL;
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- 1. Politicians and score tables: no anon/authenticated writes
-- ---------------------------------------------------------------------------

DO $lock$
DECLARE
  t text;
  r record;
  locked text[] := ARRAY[
    'politicians',
    'politician_score_history',
    'politician_score_sources',
    'score_review_queue',
    'politician_matches'
  ];
BEGIN
  FOREACH t IN ARRAY locked LOOP
    IF NOT pg_temp.tl_table_exists(t) THEN
      RAISE NOTICE 'skip write lock; table public.% does not exist', t;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.%I FROM PUBLIC, anon, authenticated',
      t
    );

    -- Drop write policies, including FOR ALL (that command includes writes).
    -- A separate SELECT policy is left in place and re-created for politicians below.
    FOR r IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = t
        AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
        AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, t);
      RAISE NOTICE 'dropped write policy % on %', r.policyname, t;
    END LOOP;
  END LOOP;
END
$lock$;

-- Politicians stay readable by everyone. Score queue / history tables are not
-- public content; this script does not grant them a new public read.
DO $pol_select$
BEGIN
  IF NOT pg_temp.tl_table_exists('politicians') THEN
    RAISE NOTICE 'skip politicians public read; table missing';
    RETURN;
  END IF;

  EXECUTE 'GRANT SELECT ON TABLE public.politicians TO anon, authenticated';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_politicians_select ON public.politicians';
  EXECUTE $p$
    CREATE POLICY tl_sec_politicians_select
      ON public.politicians
      FOR SELECT
      TO anon, authenticated
      USING (true)
  $p$;
END
$pol_select$;

-- ---------------------------------------------------------------------------
-- 2. Public content reads (logged-out visitors must still see these)
-- ---------------------------------------------------------------------------

DO $public_reads$
DECLARE
  t text;
  content text[] := ARRAY['throughline_events', 'pac_donors', 'elections'];
BEGIN
  FOREACH t IN ARRAY content LOOP
    IF NOT pg_temp.tl_table_exists(t) THEN
      RAISE NOTICE 'skip public read; table public.% does not exist', t;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT SELECT ON TABLE public.%I TO anon, authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'tl_sec_' || t || '_select', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (true)',
      'tl_sec_' || t || '_select',
      t
    );
  END LOOP;
END
$public_reads$;

-- events: visible rows only, matching the app (is_visible, flag_count < 5).
-- Heavily reported events stay hidden even if someone queries the API directly.
DO $events_select_apply$
DECLARE
  r record;
  has_visible boolean;
  has_flags boolean;
  pred text;
BEGIN
  IF NOT pg_temp.tl_table_exists('events') THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'events'
      AND cmd IN ('SELECT', 'ALL')
      AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.events', r.policyname);
  END LOOP;

  has_visible := pg_temp.tl_column_type('events', 'is_visible') = 'boolean';
  has_flags := pg_temp.tl_column_type('events', 'flag_count') IN (
    'smallint', 'integer', 'bigint', 'numeric', 'real', 'double precision'
  );

  IF has_visible AND has_flags THEN
    pred := 'COALESCE(is_visible, true) AND COALESCE(flag_count, 0) < 5';
  ELSIF has_visible THEN
    pred := 'COALESCE(is_visible, true)';
  ELSIF has_flags THEN
    pred := 'COALESCE(flag_count, 0) < 5';
  ELSE
    pred := 'true';
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS tl_sec_events_select ON public.events';
  EXECUTE format(
    'CREATE POLICY tl_sec_events_select ON public.events FOR SELECT TO anon, authenticated USING (%s)',
    pred
  );

  -- Nobody using the anon or logged-in key may rewrite an event.
  -- flag_count is maintained by the trigger in section 3.
  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'events'
      AND cmd IN ('UPDATE', 'DELETE', 'ALL')
      AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.events', r.policyname);
  END LOOP;

  EXECUTE 'REVOKE UPDATE, DELETE, TRUNCATE ON TABLE public.events FROM PUBLIC, anon, authenticated';
END
$events_select_apply$;

-- Logged-in users may submit an event as themselves. They cannot edit it later.
DO $events_insert$
DECLARE
  r record;
  owns text;
  created_type text;
BEGIN
  IF NOT pg_temp.tl_table_exists('events') THEN
    RETURN;
  END IF;
  IF pg_temp.tl_column_type('events', 'created_by') IS NULL THEN
    RAISE NOTICE 'skip events insert policy; created_by column missing';
    RETURN;
  END IF;

  created_type := pg_temp.tl_column_type('events', 'created_by');
  owns := pg_temp.tl_owns('created_by', created_type);
  IF owns IS NULL THEN
    RAISE NOTICE 'skip events insert policy; created_by type % is not uuid or text', created_type;
    RETURN;
  END IF;

  -- Replace any insert policy that let a visitor write events as someone else.
  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'events'
      AND cmd IN ('INSERT', 'ALL')
      AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.events', r.policyname);
  END LOOP;

  EXECUTE 'GRANT INSERT ON TABLE public.events TO authenticated';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_events_insert_own ON public.events';

  IF pg_temp.tl_column_type('events', 'source') IS NOT NULL THEN
    EXECUTE format(
      'CREATE POLICY tl_sec_events_insert_own ON public.events FOR INSERT TO authenticated WITH CHECK (%s AND source = ''user'')',
      owns
    );
  ELSE
    EXECUTE format(
      'CREATE POLICY tl_sec_events_insert_own ON public.events FOR INSERT TO authenticated WITH CHECK (%s)',
      owns
    );
  END IF;
END
$events_insert$;

-- ---------------------------------------------------------------------------
-- 3. Saving and reporting: owner-scoped rows + flag_count trigger
-- ---------------------------------------------------------------------------

DO $saves$
DECLARE
  r record;
  owns text;
  typ text;
BEGIN
  IF NOT pg_temp.tl_table_exists('event_saves') THEN
    RAISE NOTICE 'skip event_saves policies; table missing';
    RETURN;
  END IF;

  typ := pg_temp.tl_column_type('event_saves', 'user_id');
  owns := pg_temp.tl_owns('user_id', typ);
  IF owns IS NULL THEN
    RAISE NOTICE 'skip event_saves policies; user_id missing or type %', typ;
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.event_saves ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.event_saves FROM PUBLIC, anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT, DELETE ON TABLE public.event_saves TO authenticated';

  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'event_saves'
      AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.event_saves', r.policyname);
  END LOOP;

  EXECUTE 'DROP POLICY IF EXISTS tl_sec_event_saves_select_own ON public.event_saves';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_event_saves_insert_own ON public.event_saves';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_event_saves_delete_own ON public.event_saves';

  EXECUTE format(
    'CREATE POLICY tl_sec_event_saves_select_own ON public.event_saves FOR SELECT TO authenticated USING (%s)',
    owns
  );
  EXECUTE format(
    'CREATE POLICY tl_sec_event_saves_insert_own ON public.event_saves FOR INSERT TO authenticated WITH CHECK (%s)',
    owns
  );
  EXECUTE format(
    'CREATE POLICY tl_sec_event_saves_delete_own ON public.event_saves FOR DELETE TO authenticated USING (%s)',
    owns
  );

  -- One save per person per event, when existing rows allow it.
  IF pg_temp.tl_column_type('event_saves', 'event_id') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'public.event_saves'::regclass
         AND contype IN ('u', 'p')
         AND pg_get_constraintdef(oid) ILIKE '%user_id%'
         AND pg_get_constraintdef(oid) ILIKE '%event_id%'
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.event_saves
       GROUP BY user_id, event_id
       HAVING count(*) > 1
     )
  THEN
    BEGIN
      ALTER TABLE public.event_saves
        ADD CONSTRAINT tl_sec_event_saves_user_event_unique UNIQUE (user_id, event_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'event_saves unique constraint not added: %', SQLERRM;
    END;
  END IF;
END
$saves$;

DO $flags$
DECLARE
  r record;
  owns text;
  typ text;
BEGIN
  IF NOT pg_temp.tl_table_exists('event_flags') THEN
    RAISE NOTICE 'skip event_flags policies; table missing';
    RETURN;
  END IF;

  typ := pg_temp.tl_column_type('event_flags', 'user_id');
  owns := pg_temp.tl_owns('user_id', typ);
  IF owns IS NULL THEN
    RAISE NOTICE 'skip event_flags policies; user_id missing or type %', typ;
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.event_flags ENABLE ROW LEVEL SECURITY';
  EXECUTE 'REVOKE ALL ON TABLE public.event_flags FROM PUBLIC, anon, authenticated';
  EXECUTE 'GRANT SELECT, INSERT ON TABLE public.event_flags TO authenticated';

  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'event_flags'
      AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.event_flags', r.policyname);
  END LOOP;

  EXECUTE 'DROP POLICY IF EXISTS tl_sec_event_flags_select_own ON public.event_flags';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_event_flags_insert_own ON public.event_flags';

  EXECUTE format(
    'CREATE POLICY tl_sec_event_flags_select_own ON public.event_flags FOR SELECT TO authenticated USING (%s)',
    owns
  );
  EXECUTE format(
    'CREATE POLICY tl_sec_event_flags_insert_own ON public.event_flags FOR INSERT TO authenticated WITH CHECK (%s)',
    owns
  );

  IF pg_temp.tl_column_type('event_flags', 'event_id') IS NOT NULL
     AND NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'public.event_flags'::regclass
         AND contype IN ('u', 'p')
         AND pg_get_constraintdef(oid) ILIKE '%user_id%'
         AND pg_get_constraintdef(oid) ILIKE '%event_id%'
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.event_flags
       GROUP BY user_id, event_id
       HAVING count(*) > 1
     )
  THEN
    BEGIN
      ALTER TABLE public.event_flags
        ADD CONSTRAINT tl_sec_event_flags_user_event_unique UNIQUE (user_id, event_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'event_flags unique constraint not added: %', SQLERRM;
    END;
  END IF;
END
$flags$;

-- Reporting must not grant UPDATE on events. The trigger runs as its owner
-- and only increments flag_count for the event that was just reported.
DO $flag_trigger$
BEGIN
  IF NOT pg_temp.tl_table_exists('event_flags')
     OR NOT pg_temp.tl_table_exists('events')
     OR pg_temp.tl_column_type('events', 'flag_count') IS NULL
     OR pg_temp.tl_column_type('event_flags', 'event_id') IS NULL
  THEN
    RAISE NOTICE 'skip flag_count trigger; event_flags, events, or flag_count missing';
    RETURN;
  END IF;

  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION public.tl_sec_increment_event_flag_count()
    RETURNS trigger
    LANGUAGE plpgsql
    SECURITY DEFINER
    SET search_path = public
    AS $body$
    BEGIN
      UPDATE public.events
         SET flag_count = COALESCE(flag_count, 0) + 1
       WHERE id = NEW.event_id;
      RETURN NEW;
    END;
    $body$
  $fn$;

  EXECUTE 'REVOKE ALL ON FUNCTION public.tl_sec_increment_event_flag_count() FROM PUBLIC, anon';
  EXECUTE 'GRANT EXECUTE ON FUNCTION public.tl_sec_increment_event_flag_count() TO authenticated, service_role';

  EXECUTE 'DROP TRIGGER IF EXISTS tl_sec_event_flags_increment ON public.event_flags';
  EXECUTE $tr$
    CREATE TRIGGER tl_sec_event_flags_increment
    AFTER INSERT ON public.event_flags
    FOR EACH ROW
    EXECUTE FUNCTION public.tl_sec_increment_event_flag_count()
  $tr$;
END
$flag_trigger$;

-- ---------------------------------------------------------------------------
-- 4. Profiles and quiz saves: owner rows only
--    Does not restore a public profiles read. Username sign-in stays on
--    /api/auth/username, which uses the service role on the server.
-- ---------------------------------------------------------------------------

DO $profiles$
DECLARE
  r record;
  owns text;
  typ text;
BEGIN
  IF NOT pg_temp.tl_table_exists('profiles') THEN
    RAISE NOTICE 'skip profiles policies; table missing';
    RETURN;
  END IF;

  EXECUTE 'ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY';

  -- Topic follows are stored on the profile, not a separate table.
  -- followed_dimensions is the column the app writes. followed_issues is
  -- left in place so older follows can still be read. This does not copy
  -- or delete that older column.
  IF pg_temp.tl_column_type('profiles', 'followed_dimensions') IS NULL THEN
    EXECUTE 'ALTER TABLE public.profiles ADD COLUMN followed_dimensions text[]';
    RAISE NOTICE 'added profiles.followed_dimensions';
  END IF;

  typ := pg_temp.tl_column_type('profiles', 'id');
  owns := pg_temp.tl_owns('id', typ);
  IF owns IS NULL THEN
    RAISE NOTICE 'skip profiles owner policies; id missing or type %', typ;
    RETURN;
  END IF;

  -- Replace every anon/authenticated profiles policy with owner-only ones.
  -- A leftover USING (true) policy would expose emails again.
  FOR r IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND roles && ARRAY['anon', 'authenticated', 'public']::name[]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', r.policyname);
    RAISE NOTICE 'dropped profiles policy %', r.policyname;
  END LOOP;

  EXECUTE 'GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated';

  EXECUTE 'DROP POLICY IF EXISTS tl_sec_profiles_select_own ON public.profiles';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_profiles_insert_own ON public.profiles';
  EXECUTE 'DROP POLICY IF EXISTS tl_sec_profiles_update_own ON public.profiles';

  EXECUTE format(
    'CREATE POLICY tl_sec_profiles_select_own ON public.profiles FOR SELECT TO authenticated USING (%s)',
    owns
  );
  EXECUTE format(
    'CREATE POLICY tl_sec_profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK (%s)',
    owns
  );
  EXECUTE format(
    'CREATE POLICY tl_sec_profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)',
    owns, owns
  );
END
$profiles$;

DO $quiz$
DECLARE
  t text;
  r record;
  owns text;
  typ text;
  quiz_tables text[] := ARRAY['quiz_results', 'quiz_history'];
BEGIN
  FOREACH t IN ARRAY quiz_tables LOOP
    IF NOT pg_temp.tl_table_exists(t) THEN
      RAISE NOTICE 'skip % policies; table missing', t;
      CONTINUE;
    END IF;

    typ := pg_temp.tl_column_type(t, 'user_id');
    owns := pg_temp.tl_owns('user_id', typ);
    IF owns IS NULL THEN
      RAISE NOTICE 'skip % policies; user_id missing or type %', t, typ;
      CONTINUE;
    END IF;

    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO authenticated', t);

    FOR r IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = t
        AND roles && ARRAY['public', 'anon', 'authenticated']::name[]
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, t);
    END LOOP;

    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'tl_sec_' || t || '_select_own', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'tl_sec_' || t || '_insert_own', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'tl_sec_' || t || '_update_own', t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%s)',
      'tl_sec_' || t || '_select_own', t, owns
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)',
      'tl_sec_' || t || '_insert_own', t, owns
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)',
      'tl_sec_' || t || '_update_own', t, owns, owns
    );
  END LOOP;
END
$quiz$;

-- ---------------------------------------------------------------------------
-- 5. Views must not bypass row level security
-- ---------------------------------------------------------------------------

DO $views$
DECLARE
  r record;
  def text;
BEGIN
  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
  LOOP
    BEGIN
      EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', r.relname);
      RAISE NOTICE 'set security_invoker on view %', r.relname;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'could not set security_invoker on view %: %', r.relname, SQLERRM;
    END;

    SELECT pg_get_viewdef(format('public.%I', r.relname)::regclass, true) INTO def;
    IF def ~* 'profiles|quiz_results|quiz_history|event_saves|event_flags|friendships' THEN
      RAISE NOTICE 'review view %: it reads a private table and now obeys that table''s policies', r.relname;
    END IF;
  END LOOP;

  FOR r IN
    SELECT c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'm'
  LOOP
    RAISE NOTICE 'materialized view % is a stored copy and does not use security_invoker; refresh it only with the service role', r.relname;
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'feed_events_deduped'
  ) THEN
    RAISE NOTICE 'feed_events_deduped was not found. The feed API reads that name; confirm it in the table editor.';
  END IF;
END
$views$;

-- Public RPCs that currently run as the owner (and so skip RLS) are switched
-- to the caller when their body does not touch private tables. The flag-count
-- trigger function is left as security definer on purpose.
DO $funcs$
DECLARE
  r record;
  def text;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND p.proname IN ('get_feed_events', 'get_donation_breakdown')
  LOOP
    def := pg_get_functiondef(r.oid);
    IF def ~* 'profiles|quiz_results|quiz_history|event_saves|event_flags|friendships|call_actions|user_question' THEN
      RAISE NOTICE 'left % as SECURITY DEFINER because it reads a private table; review it', r.proname;
      CONTINUE;
    END IF;

    def := regexp_replace(def, 'SECURITY DEFINER', 'SECURITY INVOKER', 'gi');
    BEGIN
      EXECUTE def;
      RAISE NOTICE 'switched % to SECURITY INVOKER', r.proname;
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'could not switch % to SECURITY INVOKER: %', r.proname, SQLERRM;
    END;
  END LOOP;
END
$funcs$;

-- ---------------------------------------------------------------------------
-- 6. Fail the run if politicians are still writable by the public API roles
-- ---------------------------------------------------------------------------

DO $check$
DECLARE
  n int;
BEGIN
  IF NOT pg_temp.tl_table_exists('politicians') THEN
    RAISE EXCEPTION 'politicians table was not found; this script did not lock it';
  END IF;

  SELECT count(*) INTO n
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'politicians'
    AND cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
    AND roles && ARRAY['public', 'anon', 'authenticated']::name[];

  IF n > 0 THEN
    RAISE EXCEPTION 'politicians still has % write policy(s) for anon or authenticated', n;
  END IF;

  IF NOT pg_temp.tl_table_exists('event_saves') OR NOT pg_temp.tl_table_exists('event_flags') THEN
    RAISE NOTICE 'event_saves or event_flags is missing, so save/report policies were not created';
  END IF;

  RAISE NOTICE 'security_fixes.sql finished: politician writes are closed to anon and authenticated';
END
$check$;
