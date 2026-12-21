-- Data disputes, grouped counts, and public verified notes.
--
-- Apply in the Supabase SQL editor (this repo has no migration runner).
-- Safe to run more than once. Creates one table and two views.
-- Does not drop, rename, or rewrite existing tables, columns, or rows.
--
-- Public visitors never read contact_email. Published resolutions are
-- exposed only through public_verified_notes. Writes and admin reads
-- happen on the server with the service role.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE IF NOT EXISTS public.data_disputes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  politician_id uuid NOT NULL,
  target_type text NOT NULL,
  target_pillar text,
  target_ref_id text,
  target_label text,
  user_id uuid,
  contact_email text,
  user_note text NOT NULL,
  suggested_source_url text,
  ai_initial_response text NOT NULL,
  status text NOT NULL DEFAULT 'submitted',
  admin_resolution_note text,
  admin_source_urls jsonb NOT NULL DEFAULT '[]'::jsonb,
  resolution_outcome text,
  publish_public_note boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);

DO $data_disputes_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'data_disputes_target_type_check'
      AND conrelid = 'public.data_disputes'::regclass
  ) THEN
    ALTER TABLE public.data_disputes
      ADD CONSTRAINT data_disputes_target_type_check
      CHECK (target_type IN (
        'pillar_score', 'vote_record', 'statement', 'gap', 'vote_explanation', 'radar'
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'data_disputes_target_pillar_check'
      AND conrelid = 'public.data_disputes'::regclass
  ) THEN
    ALTER TABLE public.data_disputes
      ADD CONSTRAINT data_disputes_target_pillar_check
      CHECK (
        target_pillar IS NULL OR target_pillar IN (
          'economic', 'healthcare', 'climate', 'criminal', 'immigration', 'foreign',
          'education', 'freedom', 'guns', 'housing', 'tech', 'voting'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'data_disputes_status_check'
      AND conrelid = 'public.data_disputes'::regclass
  ) THEN
    ALTER TABLE public.data_disputes
      ADD CONSTRAINT data_disputes_status_check
      CHECK (status IN ('submitted', 'under_review', 'resolved'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'data_disputes_resolution_outcome_check'
      AND conrelid = 'public.data_disputes'::regclass
  ) THEN
    ALTER TABLE public.data_disputes
      ADD CONSTRAINT data_disputes_resolution_outcome_check
      CHECK (
        resolution_outcome IS NULL OR resolution_outcome IN (
          'verified_no_vote', 'data_updated', 'context_added'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'data_disputes_user_note_check'
      AND conrelid = 'public.data_disputes'::regclass
  ) THEN
    ALTER TABLE public.data_disputes
      ADD CONSTRAINT data_disputes_user_note_check
      CHECK (char_length(btrim(user_note)) > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'data_disputes_admin_source_urls_check'
      AND conrelid = 'public.data_disputes'::regclass
  ) THEN
    ALTER TABLE public.data_disputes
      ADD CONSTRAINT data_disputes_admin_source_urls_check
      CHECK (jsonb_typeof(admin_source_urls) = 'array');
  END IF;
END
$data_disputes_constraints$;

DO $data_disputes_fks$
BEGIN
  IF to_regclass('public.politicians') IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'data_disputes_politician_id_fkey'
        AND conrelid = 'public.data_disputes'::regclass
    ) THEN
      ALTER TABLE public.data_disputes
        ADD CONSTRAINT data_disputes_politician_id_fkey
        FOREIGN KEY (politician_id) REFERENCES public.politicians(id) ON DELETE CASCADE;
    END IF;
  END IF;
END
$data_disputes_fks$;

CREATE INDEX IF NOT EXISTS data_disputes_item_idx
  ON public.data_disputes (politician_id, target_type, target_pillar);

CREATE INDEX IF NOT EXISTS data_disputes_status_created_idx
  ON public.data_disputes (status, created_at DESC);

CREATE INDEX IF NOT EXISTS data_disputes_politician_created_idx
  ON public.data_disputes (politician_id, created_at DESC);

CREATE INDEX IF NOT EXISTS data_disputes_published_idx
  ON public.data_disputes (politician_id, resolved_at DESC)
  WHERE status = 'resolved' AND publish_public_note = true;

CREATE OR REPLACE VIEW public.dispute_counts_by_item
WITH (security_invoker = true) AS
SELECT
  politician_id,
  target_type,
  target_pillar,
  COUNT(*)::integer AS total_disputes,
  COUNT(*) FILTER (WHERE status <> 'resolved')::integer AS open_disputes,
  MAX(created_at) AS latest_dispute_at
FROM public.data_disputes
GROUP BY politician_id, target_type, target_pillar;

CREATE OR REPLACE VIEW public.public_verified_notes
WITH (security_invoker = true) AS
SELECT
  id,
  politician_id,
  target_type,
  target_pillar,
  target_ref_id,
  admin_resolution_note,
  admin_source_urls,
  resolution_outcome,
  resolved_at
FROM public.data_disputes
WHERE status = 'resolved'
  AND publish_public_note = true
  AND admin_resolution_note IS NOT NULL
  AND char_length(btrim(admin_resolution_note)) > 0;

ALTER TABLE public.data_disputes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.data_disputes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.dispute_counts_by_item FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.public_verified_notes FROM PUBLIC, anon, authenticated;

-- Column grants keep contact_email, user_note, and user_id off the Data API
-- even if a client queries the table directly. The public view is the
-- supported read path for published notes.
GRANT SELECT (
  id,
  politician_id,
  target_type,
  target_pillar,
  target_ref_id,
  target_label,
  status,
  admin_resolution_note,
  admin_source_urls,
  resolution_outcome,
  publish_public_note,
  created_at,
  resolved_at
) ON TABLE public.data_disputes TO anon, authenticated;

GRANT SELECT ON TABLE public.public_verified_notes TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.data_disputes TO service_role;
GRANT SELECT ON TABLE public.dispute_counts_by_item TO service_role;
GRANT SELECT ON TABLE public.public_verified_notes TO service_role;

DO $data_disputes_policies$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'data_disputes'
      AND policyname = 'data_disputes_select_published'
  ) THEN
    CREATE POLICY data_disputes_select_published
      ON public.data_disputes
      FOR SELECT
      TO anon, authenticated
      USING (status = 'resolved' AND publish_public_note = true);
  END IF;
END
$data_disputes_policies$;

COMMENT ON TABLE public.data_disputes IS
  'User disputes of a Throughline record item. Writes and admin reads use the service role. Public reads are limited to resolved rows with publish_public_note = true, and contact_email is never granted to anon or authenticated.';
COMMENT ON VIEW public.dispute_counts_by_item IS
  'Admin grouping of disputes by politician, target type, and pillar. Not granted to anon or authenticated.';
COMMENT ON VIEW public.public_verified_notes IS
  'Published admin resolutions for politician pages. Omits contact_email, user notes, and unpublished rows.';
COMMENT ON COLUMN public.data_disputes.contact_email IS
  'Optional follow-up address. Never exposed on public_verified_notes or granted to anon.';

COMMIT;
