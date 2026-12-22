-- Hosted media images and attribution.
-- Does not drop or rewrite existing rows beyond adding nullable credit columns.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.commentators
  ADD COLUMN IF NOT EXISTS image_credit text,
  ADD COLUMN IF NOT EXISTS image_source_url text;

ALTER TABLE public.commentator_shows
  ADD COLUMN IF NOT EXISTS image_credit text,
  ADD COLUMN IF NOT EXISTS image_source_url text;

COMMENT ON COLUMN public.commentators.image_credit IS
  'Short attribution for the hosted portrait, shown on the profile.';
COMMENT ON COLUMN public.commentators.image_source_url IS
  'Source page for the hosted portrait, such as a Wikimedia Commons file page.';
COMMENT ON COLUMN public.commentator_shows.image_credit IS
  'Short attribution for the hosted show image, shown on the show page.';
COMMENT ON COLUMN public.commentator_shows.image_source_url IS
  'Source page for the hosted show image.';

COMMIT;
