-- Count only donor rows whose recipient candidate ID is verified for the member.

CREATE OR REPLACE FUNCTION public.donor_recipient_verified(p_politician_id uuid, p_recipient text)
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT p_recipient IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.politicians p
      WHERE p.id = p_politician_id
        AND (
          p.fec_candidate_id = p_recipient
          OR p_recipient = ANY (coalesce(p.fec_candidate_ids, '{}'::text[]))
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.get_donation_breakdown(pol_id uuid)
RETURNS TABLE(small_dollar_total numeric, pac_total numeric)
LANGUAGE sql
STABLE
AS $$
  SELECT
    COALESCE(SUM(CASE WHEN (total_amount / NULLIF(contribution_count, 0)) < 200
                      THEN total_amount ELSE 0 END), 0) as small_dollar_total,
    COALESCE(SUM(CASE WHEN (total_amount / NULLIF(contribution_count, 0)) >= 200
                      THEN total_amount ELSE 0 END), 0) as pac_total
  FROM pac_donors
  WHERE politician_id = pol_id
    AND public.donor_recipient_verified(politician_id, recipient_fec_candidate_id);
$$;

CREATE OR REPLACE FUNCTION public.refresh_matched_feed_start()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  DELETE FROM public.matched_feed_refresh_staging WHERE true;
  DELETE FROM public.matched_feed_pac_totals WHERE true;
  INSERT INTO public.matched_feed_pac_totals (politician_id, total_amount)
  SELECT politician_id, sum(total_amount)
  FROM public.pac_donors
  WHERE public.donor_recipient_verified(politician_id, recipient_fec_candidate_id)
  GROUP BY politician_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_matched_feed_batch(p_after uuid, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
        'bill_name', coalesce(b.short_title, b.bill_title, e.bill_name_enriched, e.bill_name),
        'bill_name_enriched', e.bill_name_enriched,
        'bill_title', coalesce(b.bill_title, e.bill_name_enriched, e.bill_name),
        'short_title', b.short_title,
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
      AND public.donor_recipient_verified(gifts.politician_id, gifts.recipient_fec_candidate_id)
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
$function$
