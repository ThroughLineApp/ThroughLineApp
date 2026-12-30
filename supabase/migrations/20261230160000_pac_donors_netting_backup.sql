-- Backup target for scripts/recompute-pac-donor-totals.js --apply.
-- The script copies pac_donors here before it changes totals.
-- RLS is on and there is no anon or authenticated policy.

CREATE TABLE IF NOT EXISTS public._backup_pac_donors_netting_20261230
  (LIKE public.pac_donors INCLUDING DEFAULTS);

ALTER TABLE public._backup_pac_donors_netting_20261230 ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public._backup_pac_donors_netting_20261230 FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public._backup_pac_donors_netting_20261230 TO service_role;
