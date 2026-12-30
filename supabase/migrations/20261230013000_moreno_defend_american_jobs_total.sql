-- Defend American Jobs reported $40,134,929.71 of independent expenditures
-- supporting Bernie Moreno. The stored total, $40,134,927, is the sum of
-- those FEC line items after each amount was cut down to a whole dollar.
-- Restore the FEC total so every page rounds the same source to $40,134,930.

BEGIN;

UPDATE public.pac_donors
SET total_amount = 40134929.71
WHERE politician_id = '75d69375-f1dc-4562-bfea-2cb6758f356c'
  AND upper(pac_id) = 'C00836221'
  AND total_amount = 40134927;

UPDATE public.throughline_events
SET donation_amount = 40134929.71
WHERE politician_id = '75d69375-f1dc-4562-bfea-2cb6758f356c'
  AND upper(donor_name) = 'C00836221'
  AND donation_amount = 40134927;

UPDATE public.matched_feed_cards
SET payload = jsonb_set(payload, '{donation_amount}', '40134929.71'::jsonb)
WHERE politician_id = '75d69375-f1dc-4562-bfea-2cb6758f356c'
  AND payload->>'donation_amount' = '40134927';

COMMIT;
