-- donor_alignment_score keeps its original meaning: how much the member's
-- votes line up with big donors, where higher is worse. It matches
-- big_money_alignment. Refresh writes that value.

COMMENT ON COLUMN public.politicians.donor_alignment_score IS
  'Legacy donor alignment score. Same value as big-money alignment: higher means the member lines up more with big donors. Stored when the member has at least 10 scored votes.';
