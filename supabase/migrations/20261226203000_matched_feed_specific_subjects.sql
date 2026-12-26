-- Match donor industries to Congress.gov policy areas and legislative subjects.
-- Budget resolutions, continuing resolutions, broad appropriations, and omnibus
-- vehicles stay out unless the bill's subjects or title specifically target
-- that industry. NDAA and war-powers measures still match defense.

ALTER TABLE public.bill_issue_tags
  ADD COLUMN IF NOT EXISTS subjects text[] NOT NULL DEFAULT '{}'::text[];

ALTER TABLE public.donor_bill_match_rules
  ADD COLUMN IF NOT EXISTS specific_policy_areas text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS subject_terms text[] NOT NULL DEFAULT '{}'::text[];

UPDATE public.donor_bill_match_rules SET
  specific_policy_areas = ARRAY[]::text[],
  subject_terms = ARRAY['defense spending','military personnel','military procurement','military operations','armed forces','national defense','defense contracts','war powers','intelligence activities'],
  title_terms = ARRAY['national defense authorization','ndaa','war powers','armed forces','department of defense','defense appropriations','military construction'],
  policy_areas = ARRAY['armed forces and national security','international affairs'],
  tight_policy_areas = ARRAY[]::text[]
WHERE industry = 'defense';

UPDATE public.donor_bill_match_rules SET
  specific_policy_areas = ARRAY[]::text[],
  subject_terms = ARRAY['digital assets','cryptocurrency','blockchain','digital commodities','virtual currency'],
  title_terms = ARRAY['digital asset','digital assets','crypto','blockchain','digital commodity','digital commodities'],
  policy_areas = ARRAY['finance and financial sector','science, technology, communications'],
  tight_policy_areas = ARRAY[]::text[]
WHERE industry = 'crypto';

UPDATE public.donor_bill_match_rules SET
  specific_policy_areas = ARRAY['energy','environmental protection'],
  subject_terms = ARRAY['oil and gas','petroleum','natural gas','pipeline','pipelines','energy efficiency','air quality','emissions','climate change','environmental protection'],
  title_terms = ARRAY['oil','natural gas','petroleum','pipeline','pipelines','emission','emissions','epa','climate'],
  policy_areas = ARRAY['energy','environmental protection','public lands and natural resources'],
  tight_policy_areas = ARRAY['energy','environmental protection']
WHERE industry = 'oil_gas';

UPDATE public.donor_bill_match_rules SET
  specific_policy_areas = ARRAY['health'],
  subject_terms = ARRAY['medicare','medicaid','prescription drugs','health insurance','hospitals','public health'],
  title_terms = ARRAY['medicare','medicaid','prescription drug','prescription drugs','hospital','hospitals','health insurance','public health'],
  policy_areas = ARRAY['health'],
  tight_policy_areas = ARRAY['health']
WHERE industry = 'healthcare';

UPDATE public.donor_bill_match_rules SET
  specific_policy_areas = ARRAY['finance and financial sector'],
  subject_terms = ARRAY['banks and banking','bank','banks','banking','credit','securities','mortgages','housing finance','financial services','consumer credit','lending','digital assets','cryptocurrency'],
  title_terms = ARRAY['bank','banks','banking','credit union','securities','mortgage','mortgages','housing finance','financial services','lending','digital asset','digital assets','crypto'],
  policy_areas = ARRAY['finance and financial sector','housing and community development'],
  tight_policy_areas = ARRAY['finance and financial sector'],
  topics = ARRAY['economic']
WHERE industry = 'finance';

UPDATE public.donor_bill_match_rules SET
  specific_policy_areas = ARRAY['labor and employment'],
  subject_terms = ARRAY['labor unions','wages','employment','collective bargaining','workplace'],
  title_terms = ARRAY['labor union','labor unions','collective bargaining','minimum wage','workplace','worker','workers'],
  policy_areas = ARRAY['labor and employment'],
  tight_policy_areas = ARRAY['labor and employment']
WHERE industry = 'labor';

CREATE OR REPLACE FUNCTION public.matched_feed_bill_key(p_bill_id text, p_vote_date date)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  compact text := upper(regexp_replace(coalesce(p_bill_id, ''), '[^A-Za-z0-9]', '', 'g'));
  kind text;
  num text;
BEGIN
  IF p_bill_id IS NULL OR p_vote_date IS NULL OR compact = '' THEN
    RETURN NULL;
  END IF;
  kind := CASE
    WHEN compact ~ '^HCONRES[0-9]' THEN 'hconres'
    WHEN compact ~ '^SCONRES[0-9]' THEN 'sconres'
    WHEN compact ~ '^HJRES[0-9]' THEN 'hjres'
    WHEN compact ~ '^SJRES[0-9]' THEN 'sjres'
    WHEN compact ~ '^HRES[0-9]' THEN 'hres'
    WHEN compact ~ '^SRES[0-9]' THEN 'sres'
    WHEN compact ~ '^HR[0-9]' THEN 'hr'
    WHEN compact ~ '^S[0-9]' THEN 's'
    ELSE NULL
  END;
  num := NULLIF(regexp_replace(compact, '^[A-Z]+', ''), '');
  IF kind IS NULL OR num IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN (((extract(year from p_vote_date)::int - 1789) / 2) + 1)::text || ':' || kind || ':' || num::int::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.bill_term_hit(p_text text, p_terms text[])
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  padded text := ' ' || regexp_replace(lower(coalesce(p_text, '')), '[^a-z0-9]+', ' ', 'g') || ' ';
  term text;
BEGIN
  IF p_terms IS NULL THEN
    RETURN false;
  END IF;
  FOREACH term IN ARRAY p_terms LOOP
    IF position(' ' || lower(term) || ' ' IN padded) > 0 THEN
      RETURN true;
    END IF;
  END LOOP;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.bill_is_broad_vehicle(p_title text, p_bill_id text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(coalesce(p_title, '') || ' ' || coalesce(p_bill_id, '')) ~ 'national defense authorization|\mndaa\M' THEN false
    WHEN lower(coalesce(p_title, '')) ~ 'providing for consideration of' THEN true
    WHEN lower(coalesce(p_title, '') || ' ' || coalesce(p_bill_id, '')) ~ 'congressional budget|budget resolution|setting forth the congressional budget|concurrent resolution on the budget' THEN true
    WHEN lower(coalesce(p_title, '')) ~ 'continuing resolution|continuing appropriations' THEN true
    WHEN lower(coalesce(p_title, '')) ~ '\momnibus\M' THEN true
    WHEN lower(coalesce(p_title, '')) ~ 'making appropriations|appropriations act|consolidated appropriations' THEN true
    ELSE false
  END;
$$;

DROP FUNCTION IF EXISTS public.donor_matches_bill(text, text, text, text[]);

CREATE OR REPLACE FUNCTION public.donor_matches_bill(
  p_industry text,
  p_policy_area text,
  p_title text,
  p_tags text[],
  p_subjects text[] DEFAULT '{}'::text[],
  p_bill_id text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  rule public.donor_bill_match_rules%ROWTYPE;
  area text := lower(trim(coalesce(p_policy_area, '')));
  subjects text := lower(array_to_string(coalesce(p_subjects, '{}'::text[]), ' '));
  specific boolean := false;
BEGIN
  SELECT * INTO rule FROM public.donor_bill_match_rules WHERE industry = lower(trim(coalesce(p_industry, '')));
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  specific := public.bill_term_hit(subjects, rule.subject_terms)
    OR public.bill_term_hit(p_title, rule.title_terms);
  IF public.bill_is_broad_vehicle(p_title, p_bill_id) THEN
    RETURN specific;
  END IF;
  IF specific THEN
    RETURN true;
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
  DELETE FROM public.matched_feed_cards;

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
        e.bill_id
      )
    ORDER BY e.politician_id, coalesce(e.bill_id, e.bill_name), (e.vote_date - e.donation_date) ASC, e.donation_amount DESC NULLS LAST
  ) picked;

  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_matched_feed() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed() TO service_role;
GRANT EXECUTE ON FUNCTION public.donor_matches_bill(text, text, text, text[], text[], text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bill_term_hit(text, text[]) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.bill_is_broad_vehicle(text, text) TO anon, authenticated, service_role;
