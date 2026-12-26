-- PostgREST cancels statements after 8 seconds. Rebuild the matched feed in
-- politician batches, then swap the finished rows in one short statement.

CREATE INDEX IF NOT EXISTS throughline_events_donor_name_idx
  ON public.throughline_events (donor_name);
CREATE INDEX IF NOT EXISTS pac_donors_politician_pac_idx
  ON public.pac_donors (politician_id, pac_id);

CREATE TABLE IF NOT EXISTS public.matched_feed_refresh_staging (
  LIKE public.matched_feed_cards INCLUDING DEFAULTS
);
ALTER TABLE public.matched_feed_refresh_staging
  DROP CONSTRAINT IF EXISTS matched_feed_refresh_staging_pkey;
ALTER TABLE public.matched_feed_refresh_staging
  ADD CONSTRAINT matched_feed_refresh_staging_pkey PRIMARY KEY (event_id);

CREATE TABLE IF NOT EXISTS public.matched_feed_pac_totals (
  politician_id uuid PRIMARY KEY,
  total_amount numeric NOT NULL
);

ALTER TABLE public.matched_feed_refresh_staging ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matched_feed_pac_totals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.matched_feed_refresh_staging FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.matched_feed_pac_totals FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.matched_feed_refresh_staging TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE ON public.matched_feed_pac_totals TO service_role;

CREATE OR REPLACE FUNCTION public.refresh_matched_feed_start()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.matched_feed_refresh_staging WHERE true;
  DELETE FROM public.matched_feed_pac_totals WHERE true;
  INSERT INTO public.matched_feed_pac_totals (politician_id, total_amount)
  SELECT politician_id, sum(total_amount)
  FROM public.pac_donors
  GROUP BY politician_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_matched_feed_batch(p_after uuid, p_limit integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ids uuid[];
  inserted integer := 0;
  next_id uuid;
BEGIN
  SELECT coalesce(array_agg(id ORDER BY id), '{}'::uuid[])
  INTO ids
  FROM (
    SELECT id
    FROM public.politicians
    WHERE p_after IS NULL OR id > p_after
    ORDER BY id
    LIMIT greatest(1, least(coalesce(p_limit, 8), 20))
  ) batch;

  IF coalesce(array_length(ids, 1), 0) = 0 THEN
    RETURN jsonb_build_object('inserted', 0, 'next_id', NULL, 'done', true);
  END IF;

  next_id := ids[array_length(ids, 1)];

  INSERT INTO public.matched_feed_refresh_staging (
    event_id, politician_id, politician_state, vote_date, match_score, issue_tags, payload
  )
  SELECT
    picked.id,
    picked.politician_id,
    picked.state,
    picked.vote_date,
    (public.max_donation_vote_gap_days() - picked.gap_days),
    picked.matched_topics,
    picked.payload
  FROM (
    SELECT DISTINCT ON (e.politician_id, coalesce(e.bill_id, e.bill_name))
      e.id,
      e.politician_id,
      p.state,
      e.vote_date,
      (e.vote_date - e.donation_date) AS gap_days,
      rule.topics AS matched_topics,
      jsonb_build_object(
        'id', e.id,
        'politician_id', e.politician_id,
        'politician_name', p.name,
        'politician_party', p.party,
        'politician_state', p.state,
        'politician_chamber', p.chamber,
        'politician_slug', p.slug,
        'politician_bioguide_id', p.bioguide_id,
        'donor_pac_id', e.donor_name,
        'donor_name', coalesce(e.donor_pac_name, a.committee_name, e.donor_name),
        'donor_industry', e.donor_industry,
        'donation_amount', e.donation_amount,
        'donation_date', e.donation_date,
        'days_between', (e.vote_date - e.donation_date),
        'how_voted', e.how_voted,
        'vote_date', e.vote_date,
        'bill_name', coalesce(b.bill_title, e.bill_name_enriched, e.bill_name),
        'bill_name_enriched', e.bill_name_enriched,
        'bill_title', coalesce(b.bill_title, e.bill_name_enriched, e.bill_name),
        'vote_question', e.bill_name,
        'bill_id', e.bill_id,
        'bill_link', e.bill_link,
        'source_url', e.source_url,
        'policy_area', b.policy_area,
        'subjects', to_jsonb(coalesce(b.subjects, '{}'::text[])),
        'issue_tags', to_jsonb(rule.topics),
        'dimension', rule.topics[1],
        'industry', a.industry,
        'cause_label', a.cause_label,
        'donation_kind', a.donation_kind,
        'organization_type', a.organization_type,
        'connected_organization', a.connected_organization,
        'donor_share', CASE
          WHEN totals.total_amount > 0 AND gifts.total_amount IS NOT NULL
          THEN gifts.total_amount / totals.total_amount
          ELSE NULL
        END
      ) AS payload
    FROM public.throughline_events e
    JOIN public.politicians p ON p.id = e.politician_id
    JOIN public.pac_attributions a ON a.committee_id = e.donor_name
    JOIN public.donor_bill_match_rules rule ON rule.industry = a.industry
    LEFT JOIN public.bill_issue_tags b
      ON b.bill_key = public.matched_feed_bill_key(e.bill_id, e.vote_date)
    LEFT JOIN public.pac_donors gifts
      ON gifts.politician_id = e.politician_id AND gifts.pac_id = e.donor_name
    LEFT JOIN public.matched_feed_pac_totals totals
      ON totals.politician_id = e.politician_id
    WHERE e.politician_id = ANY (ids)
      AND e.vote_date IS NOT NULL
      AND e.donation_date IS NOT NULL
      AND e.donation_date < e.vote_date
      AND (e.vote_date - e.donation_date) <= public.max_donation_vote_gap_days()
      AND a.industry IS NOT NULL
      AND e.bill_name !~* 'nomination|confirmation:|^PN'
      AND coalesce(e.bill_id, '') !~* '^PN'
      AND public.donor_matches_bill(
        a.industry,
        b.policy_area,
        coalesce(b.bill_title, e.bill_name_enriched, e.bill_name),
        coalesce(b.issue_tags, e.issue_tags, '{}'),
        coalesce(b.subjects, '{}'::text[]),
        e.bill_id,
        a.committee_id
      )
    ORDER BY e.politician_id, coalesce(e.bill_id, e.bill_name), (e.vote_date - e.donation_date) ASC, e.donation_amount DESC NULLS LAST
  ) picked
  ON CONFLICT (event_id) DO NOTHING;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN jsonb_build_object(
    'inserted', inserted,
    'next_id', next_id,
    'done', array_length(ids, 1) < greatest(1, least(coalesce(p_limit, 8), 20))
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_matched_feed_finish()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  inserted integer := 0;
BEGIN
  DELETE FROM public.matched_feed_cards WHERE true;
  INSERT INTO public.matched_feed_cards (
    event_id, politician_id, politician_state, vote_date, match_score, issue_tags, payload, refreshed_at
  )
  SELECT event_id, politician_id, politician_state, vote_date, match_score, issue_tags, payload, now()
  FROM public.matched_feed_refresh_staging;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  DELETE FROM public.matched_feed_refresh_staging WHERE true;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_matched_feed_start() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_matched_feed_batch(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refresh_matched_feed_finish() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed_start() TO service_role;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed_batch(uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed_finish() TO service_role;
