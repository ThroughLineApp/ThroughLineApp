-- Store the donor-interest decision on each matched feed card.
-- with / against / unknown, plus the rule or override that decided it.

BEGIN;

ALTER TABLE public.matched_feed_cards
  ADD COLUMN IF NOT EXISTS donor_interest_vote text,
  ADD COLUMN IF NOT EXISTS donor_interest_rule text;

ALTER TABLE public.matched_feed_cards
  DROP CONSTRAINT IF EXISTS matched_feed_cards_donor_interest_vote_check;

ALTER TABLE public.matched_feed_cards
  ADD CONSTRAINT matched_feed_cards_donor_interest_vote_check
  CHECK (donor_interest_vote IS NULL OR donor_interest_vote IN ('with', 'against', 'unknown'));

COMMENT ON COLUMN public.matched_feed_cards.donor_interest_vote IS
  'Whether the member voted with the donor industry interest, against it, or the interest is unknown.';
COMMENT ON COLUMN public.matched_feed_cards.donor_interest_rule IS
  'Rule id or curated override that decided the donor-interest vote.';

CREATE OR REPLACE FUNCTION public.read_matched_feed(
  p_page integer DEFAULT 0,
  p_page_size integer DEFAULT 10,
  p_state text DEFAULT NULL,
  p_politicians uuid[] DEFAULT NULL,
  p_topics text[] DEFAULT NULL
) RETURNS jsonb
LANGUAGE sql
STABLE
AS $$
  WITH filtered AS (
    SELECT *
    FROM public.matched_feed_cards
    WHERE (p_politicians IS NULL OR cardinality(p_politicians) = 0 OR politician_id = ANY (p_politicians))
      AND (p_topics IS NULL OR cardinality(p_topics) = 0 OR issue_tags && p_topics)
  ),
  best AS (
    SELECT DISTINCT ON (politician_id) *
    FROM filtered
    ORDER BY politician_id, match_score DESC, vote_date DESC
  ),
  ordered AS (
    SELECT
      payload || jsonb_strip_nulls(jsonb_build_object(
        'donor_interest_vote', donor_interest_vote,
        'donor_interest_rule', donor_interest_rule
      )) AS payload,
      match_score,
      vote_date,
      CASE WHEN p_state IS NOT NULL AND politician_state = p_state THEN 1 ELSE 0 END AS state_boost
    FROM best
  ),
  page AS (
    SELECT payload
    FROM ordered
    ORDER BY state_boost DESC, match_score DESC, vote_date DESC
    OFFSET greatest(p_page, 0) * greatest(p_page_size, 1)
    LIMIT greatest(p_page_size, 1)
  )
  SELECT jsonb_build_object(
    'events', coalesce((SELECT jsonb_agg(payload) FROM page), '[]'::jsonb),
    'hasMore', (SELECT count(*) FROM ordered) > (greatest(p_page, 0) + 1) * greatest(p_page_size, 1),
    'total', (SELECT count(*) FROM ordered)
  );
$$;

GRANT EXECUTE ON FUNCTION public.read_matched_feed(integer, integer, text, uuid[], text[]) TO anon, authenticated, service_role;

COMMIT;
