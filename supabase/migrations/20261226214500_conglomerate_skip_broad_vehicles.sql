-- Conglomerate PACs skip rule votes, continuing resolutions, and other broad
-- funding bills. A long subject list does not count as a concrete business match.

CREATE OR REPLACE FUNCTION public.conglomerate_matches_bill(
  p_title text,
  p_subjects text[],
  p_bill_id text DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  subjects text := lower(array_to_string(coalesce(p_subjects, '{}'::text[]), ' '));
  title text := lower(coalesce(p_title, ''));
  subject_count integer := coalesce(cardinality(p_subjects), 0);
  business text[] := ARRAY[
    'oil and gas', 'petroleum', 'natural gas', 'pipeline', 'pipelines',
    'refining', 'refinery', 'refineries', 'emission', 'emissions',
    'air quality', 'chemical', 'chemicals', 'timber', 'paper', 'pulp',
    'fertilizer', 'fertilizers'
  ];
  title_hit boolean := public.bill_term_hit(title, business);
  business_hit boolean := false;
BEGIN
  IF title ~ '^providing for consideration of' OR public.bill_is_broad_vehicle(p_title, p_bill_id) THEN
    RETURN false;
  END IF;
  business_hit := title_hit OR (subject_count <= 25 AND public.bill_term_hit(subjects, business));
  IF title ~ 'conservation|wildlife|fisher|habitat|bird' AND NOT business_hit THEN
    RETURN false;
  END IF;
  RETURN business_hit;
END;
$$;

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
  title_hit boolean := false;
  specific boolean := false;
  broad boolean := false;
BEGIN
  IF lower(coalesce(p_title, '')) ~ '^providing for consideration of' THEN
    RETURN false;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.conglomerate_pacs WHERE committee_id = upper(trim(coalesce(p_pac_id, '')))
  ) THEN
    RETURN public.conglomerate_matches_bill(p_title, p_subjects, p_bill_id);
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

GRANT EXECUTE ON FUNCTION public.conglomerate_matches_bill(text, text[], text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.donor_matches_bill(text, text, text, text[], text[], text, text) TO anon, authenticated, service_role;
