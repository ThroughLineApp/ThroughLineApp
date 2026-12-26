-- A rule vote is not the underlying bill. Drop subject words that pulled in
-- unrelated bills, such as student-aid lending, college-sports wages, and
-- intelligence surveillance.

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
  subject_count integer := coalesce(cardinality(p_subjects), 0);
  title_hit boolean := false;
  specific boolean := false;
  broad boolean := false;
BEGIN
  SELECT * INTO rule FROM public.donor_bill_match_rules WHERE industry = lower(trim(coalesce(p_industry, '')));
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  IF lower(coalesce(p_title, '')) ~ '^providing for consideration of' THEN
    RETURN false;
  END IF;
  title_hit := public.bill_term_hit(p_title, rule.title_terms);
  broad := public.bill_is_broad_vehicle(p_title, p_bill_id);
  IF broad OR subject_count > 25 THEN
    specific := title_hit;
  ELSE
    specific := title_hit OR public.bill_term_hit(subjects, rule.subject_terms);
  END IF;
  IF broad OR lower(coalesce(p_title, '')) ~ 'commemorative coin|congressional gold medal' THEN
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

UPDATE public.donor_bill_match_rules
SET subject_terms = ARRAY['defense spending','military personnel','military procurement','military operations','armed forces','national defense','defense contracts','war powers']
WHERE industry = 'defense';

UPDATE public.donor_bill_match_rules
SET subject_terms = ARRAY[
  'banks and banking',
  'banking and financial institutions regulation',
  'banking',
  'securities',
  'mortgages',
  'housing finance',
  'housing finance and home ownership',
  'financial services',
  'financial services and investments',
  'consumer credit',
  'digital assets',
  'cryptocurrency'
]
WHERE industry = 'finance';

UPDATE public.donor_bill_match_rules
SET subject_terms = ARRAY['labor unions','collective bargaining','labor-management relations']
WHERE industry = 'labor';

GRANT EXECUTE ON FUNCTION public.donor_matches_bill(text, text, text, text[], text[], text) TO anon, authenticated, service_role;
