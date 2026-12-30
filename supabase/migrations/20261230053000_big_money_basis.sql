-- Store whether a published big-money score used vote evidence or funding only.

ALTER TABLE public.politicians
  ADD COLUMN IF NOT EXISTS big_money_basis text;
