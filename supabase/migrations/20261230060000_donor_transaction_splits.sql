-- Store independent expenditures, party coordinated spending, and direct
-- contributions separately so money is classified by transaction type.

ALTER TABLE public.pac_donors
  ADD COLUMN IF NOT EXISTS outside_amount numeric,
  ADD COLUMN IF NOT EXISTS party_amount numeric,
  ADD COLUMN IF NOT EXISTS direct_amount numeric;
