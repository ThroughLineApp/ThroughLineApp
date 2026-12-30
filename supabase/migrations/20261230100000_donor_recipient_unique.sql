-- One donor row per member, committee, cycle, and recipient candidate ID.
-- NULLS NOT DISTINCT keeps two unverified rows from sharing that key.

CREATE UNIQUE INDEX IF NOT EXISTS pac_donors_member_donor_cycle_recipient_uidx
  ON public.pac_donors (politician_id, pac_id, cycle, recipient_fec_candidate_id)
  NULLS NOT DISTINCT;
