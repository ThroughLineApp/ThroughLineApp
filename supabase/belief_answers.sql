-- Daily Question saves.
-- The app upserts user_question_responses on (user_id, question_id).
-- PostgREST rejects that upsert when the unique key is missing, so the
-- insert never lands and the table stays empty. This adds the key.
-- Safe to run twice. It does not delete rows.
--
-- If the table is missing, it is created with the columns the app writes.
-- If it already exists, missing columns are added and the unique key is
-- created when user_id and question_id are already there.

CREATE TABLE IF NOT EXISTS public.user_question_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  question_id uuid NOT NULL,
  response text NOT NULL,
  answered_at timestamptz DEFAULT now()
);

DO $belief$
BEGIN
  IF to_regclass('public.user_question_responses') IS NULL THEN
    RAISE NOTICE 'user_question_responses is missing';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_question_responses' AND column_name = 'response'
  ) THEN
    ALTER TABLE public.user_question_responses ADD COLUMN response text;
    RAISE NOTICE 'added user_question_responses.response';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_question_responses' AND column_name = 'answered_at'
  ) THEN
    ALTER TABLE public.user_question_responses ADD COLUMN answered_at timestamptz DEFAULT now();
    RAISE NOTICE 'added user_question_responses.answered_at';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_question_responses' AND column_name = 'user_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_question_responses' AND column_name = 'question_id'
  ) THEN
    RAISE NOTICE 'user_question_responses needs user_id and question_id before the daily question can save.';
    RETURN;
  END IF;

  BEGIN
    CREATE UNIQUE INDEX IF NOT EXISTS user_question_responses_user_question_uidx
      ON public.user_question_responses (user_id, question_id);
  EXCEPTION
    WHEN unique_violation THEN
      RAISE NOTICE 'user_question_responses has duplicate (user_id, question_id) rows. Remove the duplicates, then run this script again.';
  END;
END
$belief$;

ALTER TABLE public.user_question_responses ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON TABLE public.user_question_responses TO authenticated;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.user_question_responses FROM anon;

DO $belief_policy$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_question_responses'
      AND policyname = 'user_question_responses_select_own'
  ) THEN
    CREATE POLICY user_question_responses_select_own
      ON public.user_question_responses
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_question_responses'
      AND policyname = 'user_question_responses_insert_own'
  ) THEN
    CREATE POLICY user_question_responses_insert_own
      ON public.user_question_responses
      FOR INSERT TO authenticated
      WITH CHECK (user_id = auth.uid());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'user_question_responses'
      AND policyname = 'user_question_responses_update_own'
  ) THEN
    CREATE POLICY user_question_responses_update_own
      ON public.user_question_responses
      FOR UPDATE TO authenticated
      USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END
$belief_policy$;
