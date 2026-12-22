-- Commentator / media directory, funding receipts, pillar citations, and submissions.
--
-- Public visitors can read published, approved directory rows.
-- Submissions are inserted by the server with the service role.
-- Does not drop, rename, or rewrite existing tables, columns, or rows.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.commentator_shows (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  media_category text NOT NULL,
  network_or_outlet text NOT NULL,
  parent_or_funding_model text NOT NULL,
  bio text NOT NULL,
  photo_url text,
  image_kind text NOT NULL DEFAULT 'photo',
  monogram text NOT NULL,
  links jsonb NOT NULL DEFAULT '[]'::jsonb,
  assessment_status text NOT NULL DEFAULT 'unassessed',
  thumbprint_note text,
  published boolean NOT NULL DEFAULT true,
  editorial_status text NOT NULL DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commentators (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  role text NOT NULL,
  media_category text NOT NULL,
  show_name text NOT NULL,
  network_or_outlet text NOT NULL,
  parent_or_funding_model text NOT NULL,
  verified_status_note text NOT NULL,
  bio text NOT NULL,
  photo_url text,
  initials text NOT NULL,
  links jsonb NOT NULL DEFAULT '[]'::jsonb,
  assessment_status text NOT NULL DEFAULT 'unassessed',
  published boolean NOT NULL DEFAULT true,
  editorial_status text NOT NULL DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commentator_memberships (
  show_id text NOT NULL REFERENCES public.commentator_shows(id) ON DELETE CASCADE,
  commentator_id text NOT NULL REFERENCES public.commentators(id) ON DELETE CASCADE,
  role text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (show_id, commentator_id)
);

CREATE TABLE IF NOT EXISTS public.commentator_funding_assessments (
  subject_type text NOT NULL,
  subject_id text NOT NULL,
  transparency_level text NOT NULL,
  transparency_label text NOT NULL,
  influence_level text NOT NULL,
  influence_label text NOT NULL,
  parent_or_model text NOT NULL,
  funding_summary text NOT NULL,
  assessed boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_type, subject_id)
);

CREATE TABLE IF NOT EXISTS public.commentator_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL,
  subject_id text NOT NULL,
  kind text NOT NULL,
  pillar text,
  flag text,
  label text NOT NULL,
  detail text NOT NULL,
  url text NOT NULL,
  outlet text NOT NULL,
  source_date text,
  subject_response text,
  subject_response_url text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.commentator_pillar_scores (
  subject_type text NOT NULL,
  subject_id text NOT NULL,
  pillar text NOT NULL,
  score numeric,
  role_kind text,
  note text,
  caveat text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (subject_type, subject_id, pillar)
);

CREATE TABLE IF NOT EXISTS public.commentator_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submitter_ip_hash text NOT NULL,
  input_name text NOT NULL,
  input_url text,
  normalized_slug text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  progress_pct integer NOT NULL DEFAULT 0,
  result_payload jsonb,
  error_message text,
  matched_commentator_id text REFERENCES public.commentators(id) ON DELETE SET NULL,
  provisional boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

DO $commentator_constraints$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_shows_media_category_check') THEN
    ALTER TABLE public.commentator_shows
      ADD CONSTRAINT commentator_shows_media_category_check
      CHECK (media_category IN ('Independent', 'Mainstream'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_shows_image_kind_check') THEN
    ALTER TABLE public.commentator_shows
      ADD CONSTRAINT commentator_shows_image_kind_check
      CHECK (image_kind IN ('photo', 'logo'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_shows_assessment_status_check') THEN
    ALTER TABLE public.commentator_shows
      ADD CONSTRAINT commentator_shows_assessment_status_check
      CHECK (assessment_status IN ('assessed', 'unassessed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_shows_editorial_status_check') THEN
    ALTER TABLE public.commentator_shows
      ADD CONSTRAINT commentator_shows_editorial_status_check
      CHECK (editorial_status IN ('provisional', 'approved', 'archived'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_shows_links_check') THEN
    ALTER TABLE public.commentator_shows
      ADD CONSTRAINT commentator_shows_links_check
      CHECK (jsonb_typeof(links) = 'array');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentators_media_category_check') THEN
    ALTER TABLE public.commentators
      ADD CONSTRAINT commentators_media_category_check
      CHECK (media_category IN ('Independent', 'Mainstream'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentators_assessment_status_check') THEN
    ALTER TABLE public.commentators
      ADD CONSTRAINT commentators_assessment_status_check
      CHECK (assessment_status IN ('assessed', 'unassessed'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentators_editorial_status_check') THEN
    ALTER TABLE public.commentators
      ADD CONSTRAINT commentators_editorial_status_check
      CHECK (editorial_status IN ('provisional', 'approved', 'archived'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentators_links_check') THEN
    ALTER TABLE public.commentators
      ADD CONSTRAINT commentators_links_check
      CHECK (jsonb_typeof(links) = 'array');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_funding_subject_type_check') THEN
    ALTER TABLE public.commentator_funding_assessments
      ADD CONSTRAINT commentator_funding_subject_type_check
      CHECK (subject_type IN ('person', 'show'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_funding_transparency_level_check') THEN
    ALTER TABLE public.commentator_funding_assessments
      ADD CONSTRAINT commentator_funding_transparency_level_check
      CHECK (transparency_level IN ('low', 'mid', 'high'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_funding_influence_level_check') THEN
    ALTER TABLE public.commentator_funding_assessments
      ADD CONSTRAINT commentator_funding_influence_level_check
      CHECK (influence_level IN ('low', 'mid', 'high'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_receipts_subject_type_check') THEN
    ALTER TABLE public.commentator_receipts
      ADD CONSTRAINT commentator_receipts_subject_type_check
      CHECK (subject_type IN ('person', 'show'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_receipts_kind_check') THEN
    ALTER TABLE public.commentator_receipts
      ADD CONSTRAINT commentator_receipts_kind_check
      CHECK (kind IN ('funding', 'pillar', 'coverage'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_receipts_pillar_check') THEN
    ALTER TABLE public.commentator_receipts
      ADD CONSTRAINT commentator_receipts_pillar_check
      CHECK (
        pillar IS NULL OR pillar IN (
          'economic', 'healthcare', 'climate', 'criminal', 'immigration', 'foreign',
          'education', 'freedom', 'guns', 'housing', 'tech', 'voting'
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_pillar_subject_type_check') THEN
    ALTER TABLE public.commentator_pillar_scores
      ADD CONSTRAINT commentator_pillar_subject_type_check
      CHECK (subject_type IN ('person', 'show'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_pillar_pillar_check') THEN
    ALTER TABLE public.commentator_pillar_scores
      ADD CONSTRAINT commentator_pillar_pillar_check
      CHECK (pillar IN (
        'economic', 'healthcare', 'climate', 'criminal', 'immigration', 'foreign',
        'education', 'freedom', 'guns', 'housing', 'tech', 'voting'
      ));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_pillar_score_range_check') THEN
    ALTER TABLE public.commentator_pillar_scores
      ADD CONSTRAINT commentator_pillar_score_range_check
      CHECK (score IS NULL OR (score >= 0 AND score <= 100));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_submissions_status_check') THEN
    ALTER TABLE public.commentator_submissions
      ADD CONSTRAINT commentator_submissions_status_check
      CHECK (status IN ('queued', 'resolving_entity', 'checking_filings', 'scoring', 'completed', 'failed', 'needs_review'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_submissions_progress_check') THEN
    ALTER TABLE public.commentator_submissions
      ADD CONSTRAINT commentator_submissions_progress_check
      CHECK (progress_pct BETWEEN 0 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'commentator_submissions_name_check') THEN
    ALTER TABLE public.commentator_submissions
      ADD CONSTRAINT commentator_submissions_name_check
      CHECK (char_length(btrim(input_name)) BETWEEN 2 AND 160);
  END IF;
END
$commentator_constraints$;

CREATE INDEX IF NOT EXISTS commentators_category_name_idx
  ON public.commentators (media_category, name);
CREATE INDEX IF NOT EXISTS commentators_assessment_idx
  ON public.commentators (assessment_status, published);
CREATE INDEX IF NOT EXISTS commentator_shows_category_name_idx
  ON public.commentator_shows (media_category, name);
CREATE INDEX IF NOT EXISTS commentator_memberships_commentator_idx
  ON public.commentator_memberships (commentator_id);
CREATE INDEX IF NOT EXISTS commentator_receipts_subject_idx
  ON public.commentator_receipts (subject_type, subject_id, kind, pillar);
CREATE INDEX IF NOT EXISTS commentator_submissions_slug_recent_idx
  ON public.commentator_submissions (normalized_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS commentator_submissions_status_idx
  ON public.commentator_submissions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS commentator_submissions_ip_created_idx
  ON public.commentator_submissions (submitter_ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS commentator_submissions_matched_idx
  ON public.commentator_submissions (matched_commentator_id);

ALTER TABLE public.commentator_shows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentator_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentator_funding_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentator_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentator_pillar_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.commentator_submissions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.commentator_shows FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.commentators FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.commentator_memberships FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.commentator_funding_assessments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.commentator_receipts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.commentator_pillar_scores FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.commentator_submissions FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.commentator_shows TO anon, authenticated;
GRANT SELECT ON TABLE public.commentators TO anon, authenticated;
GRANT SELECT ON TABLE public.commentator_memberships TO anon, authenticated;
GRANT SELECT ON TABLE public.commentator_funding_assessments TO anon, authenticated;
GRANT SELECT ON TABLE public.commentator_receipts TO anon, authenticated;
GRANT SELECT ON TABLE public.commentator_pillar_scores TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentator_shows TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentators TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentator_memberships TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentator_funding_assessments TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentator_receipts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentator_pillar_scores TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.commentator_submissions TO service_role;

DO $commentator_policies$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'commentator_shows'
      AND policyname = 'commentator_shows_public_read'
  ) THEN
    CREATE POLICY commentator_shows_public_read
      ON public.commentator_shows
      FOR SELECT
      TO anon, authenticated
      USING (published = true AND editorial_status = 'approved');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'commentators'
      AND policyname = 'commentators_public_read'
  ) THEN
    CREATE POLICY commentators_public_read
      ON public.commentators
      FOR SELECT
      TO anon, authenticated
      USING (published = true AND editorial_status = 'approved');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'commentator_memberships'
      AND policyname = 'commentator_memberships_public_read'
  ) THEN
    CREATE POLICY commentator_memberships_public_read
      ON public.commentator_memberships
      FOR SELECT
      TO anon, authenticated
      USING (
        EXISTS (
          SELECT 1 FROM public.commentator_shows s
          WHERE s.id = commentator_memberships.show_id
            AND s.published = true
            AND s.editorial_status = 'approved'
        )
        AND EXISTS (
          SELECT 1 FROM public.commentators c
          WHERE c.id = commentator_memberships.commentator_id
            AND c.published = true
            AND c.editorial_status = 'approved'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'commentator_funding_assessments'
      AND policyname = 'commentator_funding_public_read'
  ) THEN
    CREATE POLICY commentator_funding_public_read
      ON public.commentator_funding_assessments
      FOR SELECT
      TO anon, authenticated
      USING (
        assessed = true
        AND (
          (subject_type = 'person' AND EXISTS (
            SELECT 1 FROM public.commentators c
            WHERE c.id = commentator_funding_assessments.subject_id
              AND c.published = true
              AND c.editorial_status = 'approved'
              AND c.assessment_status = 'assessed'
          ))
          OR
          (subject_type = 'show' AND EXISTS (
            SELECT 1 FROM public.commentator_shows s
            WHERE s.id = commentator_funding_assessments.subject_id
              AND s.published = true
              AND s.editorial_status = 'approved'
              AND s.assessment_status = 'assessed'
          ))
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'commentator_receipts'
      AND policyname = 'commentator_receipts_public_read'
  ) THEN
    CREATE POLICY commentator_receipts_public_read
      ON public.commentator_receipts
      FOR SELECT
      TO anon, authenticated
      USING (
        (subject_type = 'person' AND EXISTS (
          SELECT 1 FROM public.commentators c
          WHERE c.id = commentator_receipts.subject_id
            AND c.published = true
            AND c.editorial_status = 'approved'
        ))
        OR
        (subject_type = 'show' AND EXISTS (
          SELECT 1 FROM public.commentator_shows s
          WHERE s.id = commentator_receipts.subject_id
            AND s.published = true
            AND s.editorial_status = 'approved'
        ))
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'commentator_pillar_scores'
      AND policyname = 'commentator_pillar_scores_public_read'
  ) THEN
    CREATE POLICY commentator_pillar_scores_public_read
      ON public.commentator_pillar_scores
      FOR SELECT
      TO anon, authenticated
      USING (
        (subject_type = 'person' AND EXISTS (
          SELECT 1 FROM public.commentators c
          WHERE c.id = commentator_pillar_scores.subject_id
            AND c.published = true
            AND c.editorial_status = 'approved'
            AND c.assessment_status = 'assessed'
        ))
        OR
        (subject_type = 'show' AND EXISTS (
          SELECT 1 FROM public.commentator_shows s
          WHERE s.id = commentator_pillar_scores.subject_id
            AND s.published = true
            AND s.editorial_status = 'approved'
        ))
      );
  END IF;
END
$commentator_policies$;

COMMENT ON TABLE public.commentators IS
  'Published commentator and host profiles. Unassessed rows stay browsable and must not carry guessed funding scores.';
COMMENT ON TABLE public.commentator_shows IS
  'Published shows. Host membership lives in commentator_memberships.';
COMMENT ON TABLE public.commentator_receipts IS
  'Clickable primary sources for funding flags and scored pillars. subject_response holds the person''s own reply when one is on record.';
COMMENT ON TABLE public.commentator_submissions IS
  'Reader submissions queued for review. Not granted to anon or authenticated; writes use the service role.';

COMMIT;
