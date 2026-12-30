-- A former member can carry a provisional end date until the historical roster confirms it.

ALTER TABLE public.politicians
  ADD COLUMN IF NOT EXISTS served_until_provisional boolean NOT NULL DEFAULT false;

ALTER TABLE public.pac_donors
  ADD COLUMN IF NOT EXISTS opposed_amount numeric;
