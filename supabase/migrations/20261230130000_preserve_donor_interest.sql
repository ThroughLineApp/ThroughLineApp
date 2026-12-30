-- refresh_matched_feed_finish rebuilds matched_feed_cards from staging.
-- Staging rows do not carry donor-interest labels, so a refresh cleared them.
-- Keep the previous label for the same event, and copy any label already stored
-- on the staging payload. The app refresh still recomputes labels afterward.

CREATE OR REPLACE FUNCTION public.refresh_matched_feed_finish()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer := 0;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS matched_feed_interest_keep (
    event_id uuid PRIMARY KEY,
    donor_interest_vote text,
    donor_interest_rule text,
    payload_vote text,
    payload_rule text,
    payload_side text
  ) ON COMMIT DROP;
  DELETE FROM matched_feed_interest_keep WHERE true;

  INSERT INTO matched_feed_interest_keep (
    event_id, donor_interest_vote, donor_interest_rule, payload_vote, payload_rule, payload_side
  )
  SELECT
    event_id,
    donor_interest_vote,
    donor_interest_rule,
    payload->>'donor_interest_vote',
    payload->>'donor_interest_rule',
    payload->>'donor_interest_side'
  FROM public.matched_feed_cards
  WHERE donor_interest_vote IS NOT NULL
     OR donor_interest_rule IS NOT NULL
     OR payload ? 'donor_interest_vote';

  DELETE FROM public.matched_feed_cards WHERE true;
  INSERT INTO public.matched_feed_cards (
    event_id, politician_id, politician_state, vote_date, match_score, issue_tags, payload, refreshed_at,
    donor_interest_vote, donor_interest_rule
  )
  SELECT
    staging.event_id,
    staging.politician_id,
    staging.politician_state,
    staging.vote_date,
    staging.match_score,
    staging.issue_tags,
    CASE
      WHEN keep.event_id IS NULL THEN staging.payload
      ELSE staging.payload || jsonb_strip_nulls(jsonb_build_object(
        'donor_interest_vote', coalesce(keep.donor_interest_vote, keep.payload_vote),
        'donor_interest_rule', coalesce(keep.donor_interest_rule, keep.payload_rule),
        'donor_interest_side', keep.payload_side
      ))
    END,
    now(),
    coalesce(keep.donor_interest_vote, keep.payload_vote),
    coalesce(keep.donor_interest_rule, keep.payload_rule)
  FROM public.matched_feed_refresh_staging staging
  LEFT JOIN matched_feed_interest_keep keep ON keep.event_id = staging.event_id;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  DELETE FROM public.matched_feed_refresh_staging WHERE true;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_matched_feed_finish() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed_finish() TO service_role;
