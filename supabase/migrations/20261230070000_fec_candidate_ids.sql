-- Keep every verified FEC candidate ID for a member, with one stable primary.

ALTER TABLE public.politicians
  ADD COLUMN IF NOT EXISTS fec_candidate_ids text[] NOT NULL DEFAULT '{}';
