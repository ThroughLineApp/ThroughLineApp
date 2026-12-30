-- Store the FEC candidate ID that received each committee gift.

ALTER TABLE public.pac_donors
  ADD COLUMN IF NOT EXISTS recipient_fec_candidate_id text,
  ADD COLUMN IF NOT EXISTS fec_transaction_id text,
  ADD COLUMN IF NOT EXISTS fec_sub_id text;
