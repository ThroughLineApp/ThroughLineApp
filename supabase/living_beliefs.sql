-- Living Beliefs tables.
-- position_prompts and user_positions are not defined in any SQL file
-- or migration already in this repo, so their live column names could not
-- be copied from here. If a table is missing, this creates the minimum
-- columns the feed reads and writes. If a table is already there, it only
-- adds a column that is missing. It does not drop or rename anything.
-- Safe to run twice.

CREATE TABLE IF NOT EXISTS public.position_prompts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dimension text,
  topic text,
  prompt_text text,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_positions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  prompt_id uuid,
  dimension text,
  response text,
  answered_at timestamptz DEFAULT now()
);

DO $living$
DECLARE
  col text;
BEGIN
  IF to_regclass('public.position_prompts') IS NOT NULL THEN
    FOREACH col IN ARRAY ARRAY['dimension', 'topic', 'prompt_text']
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'position_prompts' AND column_name = col
      ) THEN
        EXECUTE format('ALTER TABLE public.position_prompts ADD COLUMN %I text', col);
        RAISE NOTICE 'added position_prompts.%', col;
      END IF;
    END LOOP;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'position_prompts' AND column_name = 'active'
    ) THEN
      ALTER TABLE public.position_prompts ADD COLUMN active boolean DEFAULT true;
      RAISE NOTICE 'added position_prompts.active';
    END IF;
  END IF;

  IF to_regclass('public.user_positions') IS NOT NULL THEN
    FOREACH col IN ARRAY ARRAY['dimension', 'response']
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'user_positions' AND column_name = col
      ) THEN
        EXECUTE format('ALTER TABLE public.user_positions ADD COLUMN %I text', col);
        RAISE NOTICE 'added user_positions.%', col;
      END IF;
    END LOOP;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_positions' AND column_name = 'prompt_id'
    ) THEN
      ALTER TABLE public.user_positions ADD COLUMN prompt_id uuid;
      RAISE NOTICE 'added user_positions.prompt_id';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_positions' AND column_name = 'answered_at'
    ) THEN
      ALTER TABLE public.user_positions ADD COLUMN answered_at timestamptz DEFAULT now();
      RAISE NOTICE 'added user_positions.answered_at';
    END IF;

    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_positions' AND column_name = 'user_id'
    ) AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'user_positions' AND column_name = 'prompt_id'
    ) THEN
      BEGIN
        CREATE UNIQUE INDEX IF NOT EXISTS user_positions_user_prompt_uidx
          ON public.user_positions (user_id, prompt_id);
      EXCEPTION
        WHEN unique_violation THEN
          RAISE NOTICE 'user_positions has duplicate (user_id, prompt_id) rows. Remove them, then run this script again.';
      END;
    END IF;
  END IF;
END
$living$;

ALTER TABLE public.position_prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_positions ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON TABLE public.position_prompts TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.position_prompts FROM anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON TABLE public.user_positions TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.user_positions FROM anon;

DO $living_policy$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'position_prompts' AND policyname = 'position_prompts_select_public'
  ) THEN
    CREATE POLICY position_prompts_select_public
      ON public.position_prompts FOR SELECT TO anon, authenticated
      USING (active IS DISTINCT FROM false);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_positions' AND policyname = 'user_positions_select_own'
  ) THEN
    CREATE POLICY user_positions_select_own
      ON public.user_positions FOR SELECT TO authenticated
      USING (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_positions' AND policyname = 'user_positions_insert_own'
  ) THEN
    CREATE POLICY user_positions_insert_own
      ON public.user_positions FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'user_positions' AND policyname = 'user_positions_update_own'
  ) THEN
    CREATE POLICY user_positions_update_own
      ON public.user_positions FOR UPDATE TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END
$living_policy$;
