-- Party committees and independent expenditures need their own money buckets.

ALTER TABLE public.pac_attributions
  DROP CONSTRAINT IF EXISTS pac_attributions_donation_kind;

ALTER TABLE public.pac_attributions
  ADD CONSTRAINT pac_attributions_donation_kind
  CHECK (donation_kind IN ('pac', 'super_pac', 'undisclosed', 'party', 'independent_expenditure'));
