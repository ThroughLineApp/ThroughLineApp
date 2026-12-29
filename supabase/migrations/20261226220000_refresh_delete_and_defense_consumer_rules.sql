-- Supabase safeupdate rejects DELETE without a WHERE clause.
-- Defense contractors do not match consumer-finance or military-lending rules.

CREATE OR REPLACE FUNCTION public.donor_matches_bill(
  p_industry text,
  p_policy_area text,
  p_title text,
  p_tags text[],
  p_subjects text[] DEFAULT '{}'::text[],
  p_bill_id text DEFAULT NULL,
  p_pac_id text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  rule public.donor_bill_match_rules%ROWTYPE;
  area text := lower(trim(coalesce(p_policy_area, '')));
  subjects text := lower(array_to_string(coalesce(p_subjects, '{}'::text[]), ' '));
  subject_count integer := coalesce(cardinality(p_subjects), 0);
  title text := lower(coalesce(p_title, ''));
  title_hit boolean := false;
  specific boolean := false;
  broad boolean := false;
BEGIN
  IF title ~ '^providing for consideration of' THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.conglomerate_pacs WHERE committee_id = upper(trim(coalesce(p_pac_id, '')))
  ) THEN
    RETURN public.conglomerate_matches_bill(p_title, p_subjects, p_bill_id);
  END IF;
  IF lower(trim(coalesce(p_industry, ''))) = 'defense'
     AND title !~ 'national defense authorization|\mndaa\M|war powers'
     AND (
       title ~ 'consumer financial protection|military lending|servicemember'
       OR subjects ~ 'consumer financial protection bureau|military lending'
     ) THEN
    RETURN false;
  END IF;
  SELECT * INTO rule FROM public.donor_bill_match_rules WHERE industry = lower(trim(coalesce(p_industry, '')));
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  title_hit := public.bill_term_hit(p_title, rule.title_terms);
  broad := public.bill_is_broad_vehicle(p_title, p_bill_id);
  IF broad OR subject_count > 25 THEN
    specific := title_hit;
  ELSE
    specific := title_hit OR public.bill_term_hit(subjects, rule.subject_terms);
  END IF;
  IF broad OR title ~ 'commemorative coin|congressional gold medal' THEN
    RETURN specific;
  END IF;
  IF specific THEN
    RETURN true;
  END IF;
  IF subject_count > 25 THEN
    RETURN false;
  END IF;
  RETURN area <> '' AND area = ANY (rule.specific_policy_areas);
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_matched_feed()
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
    JOIN public.pac_attributions a ON a.committee_id = upper(e.donor_name)
    JOIN public.donor_bill_match_rules rule ON rule.industry = a.industry
    LEFT JOIN public.bill_issue_tags b
      ON b.bill_key = public.matched_feed_bill_key(e.bill_id, e.vote_date)
    LEFT JOIN public.pac_donors gifts
      ON gifts.politician_id = e.politician_id AND gifts.pac_id = upper(e.donor_name)
    LEFT JOIN (
      SELECT politician_id, sum(total_amount) AS total_amount
      FROM public.pac_donors
      GROUP BY politician_id
    ) totals ON totals.politician_id = e.politician_id
    WHERE e.vote_date IS NOT NULL
      AND e.donation_date IS NOT NULL
      AND e.politician_id IS NOT NULL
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
  ) picked;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_matched_feed() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed() TO service_role;
GRANT EXECUTE ON FUNCTION public.donor_matches_bill(text, text, text, text[], text[], text, text) TO anon, authenticated, service_role;
