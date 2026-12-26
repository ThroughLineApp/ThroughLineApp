-- Precomputed donor-industry to bill-topic feed.
-- The feed API reads this table. refresh_matched_feed() rebuilds it.

BEGIN;

ALTER TABLE public.pac_attributions
  ADD COLUMN IF NOT EXISTS organization_type text;

COMMENT ON COLUMN public.pac_attributions.organization_type IS
  'FEC organization type: C corporation, L labor, M membership, T trade association, V cooperative, W corporation without capital stock.';

CREATE TABLE IF NOT EXISTS public.donor_bill_match_rules (
  industry text PRIMARY KEY,
  policy_areas text[] NOT NULL,
  tight_policy_areas text[] NOT NULL DEFAULT '{}',
  topics text[] NOT NULL DEFAULT '{}',
  title_terms text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS public.matched_feed_cards (
  event_id uuid PRIMARY KEY,
  politician_id uuid NOT NULL,
  politician_state text,
  vote_date date,
  match_score numeric NOT NULL,
  issue_tags text[] NOT NULL DEFAULT '{}',
  payload jsonb NOT NULL,
  refreshed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS matched_feed_cards_rank_idx
  ON public.matched_feed_cards (match_score DESC, vote_date DESC);
CREATE INDEX IF NOT EXISTS matched_feed_cards_politician_idx
  ON public.matched_feed_cards (politician_id);
CREATE INDEX IF NOT EXISTS matched_feed_cards_state_idx
  ON public.matched_feed_cards (politician_state);

ALTER TABLE public.donor_bill_match_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matched_feed_cards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS donor_bill_match_rules_public_read ON public.donor_bill_match_rules;
CREATE POLICY donor_bill_match_rules_public_read
  ON public.donor_bill_match_rules FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS matched_feed_cards_public_read ON public.matched_feed_cards;
CREATE POLICY matched_feed_cards_public_read
  ON public.matched_feed_cards FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT ON public.donor_bill_match_rules TO anon, authenticated;
GRANT SELECT ON public.matched_feed_cards TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.donor_bill_match_rules TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.matched_feed_cards TO service_role;

INSERT INTO public.donor_bill_match_rules (industry, policy_areas, tight_policy_areas, topics, title_terms) VALUES
  ('defense', ARRAY['armed forces and national security','international affairs'], ARRAY[]::text[], ARRAY['foreign'], ARRAY['defense','armed forces','national security','ndaa','armed services','war powers']),
  ('crypto', ARRAY['finance and financial sector','science, technology, communications'], ARRAY[]::text[], ARRAY['economic','tech'], ARRAY['digital asset','crypto','blockchain','digital commodit']),
  ('oil_gas', ARRAY['energy','environmental protection','public lands and natural resources'], ARRAY['energy','environmental protection'], ARRAY['climate'], ARRAY['energy','oil','gas','emission','epa','environment','climate','pipeline']),
  ('healthcare', ARRAY['health'], ARRAY['health'], ARRAY['healthcare'], ARRAY['health','medicare','medicaid','drug','pharma','hospital','insurer']),
  ('finance', ARRAY['finance and financial sector','economics and public finance','taxation','commerce','foreign trade and international finance'], ARRAY['finance and financial sector','taxation'], ARRAY['economic'], ARRAY['bank','financ','tax','credit','securities','lending','digital asset']),
  ('labor', ARRAY['labor and employment','education'], ARRAY['labor and employment'], ARRAY['economic','education'], ARRAY['labor','wage','union','worker','employment'])
ON CONFLICT (industry) DO UPDATE SET
  policy_areas = EXCLUDED.policy_areas,
  tight_policy_areas = EXCLUDED.tight_policy_areas,
  topics = EXCLUDED.topics,
  title_terms = EXCLUDED.title_terms;

CREATE OR REPLACE FUNCTION public.matched_feed_bill_key(p_bill_id text, p_vote_date date)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_bill_id IS NULL OR p_vote_date IS NULL THEN NULL
    ELSE (
      ((extract(year from p_vote_date)::int - 1789) / 2) + 1
    )::text || ':' ||
    CASE upper(split_part(replace(p_bill_id, '.', ''), ' ', 1))
      WHEN 'HR' THEN 'hr'
      WHEN 'H' THEN 'hr'
      WHEN 'S' THEN 's'
      WHEN 'HJRES' THEN 'hjres'
      WHEN 'SJRES' THEN 'sjres'
      WHEN 'HCONRES' THEN 'hconres'
      WHEN 'SCONRES' THEN 'sconres'
      WHEN 'HRES' THEN 'hres'
      WHEN 'SRES' THEN 'sres'
      ELSE NULL
    END || ':' ||
    NULLIF(regexp_replace(p_bill_id, '^[^0-9]*', ''), '')
  END;
$$;

CREATE OR REPLACE FUNCTION public.donor_matches_bill(
  p_industry text,
  p_policy_area text,
  p_title text,
  p_tags text[]
) RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  rule public.donor_bill_match_rules%ROWTYPE;
  area text := lower(trim(coalesce(p_policy_area, '')));
  haystack text := lower(coalesce(p_title, ''));
  title_hit boolean := false;
  term text;
BEGIN
  SELECT * INTO rule FROM public.donor_bill_match_rules WHERE industry = lower(trim(coalesce(p_industry, '')));
  IF NOT FOUND THEN
    RETURN false;
  END IF;
  FOREACH term IN ARRAY rule.title_terms LOOP
    IF haystack LIKE '%' || term || '%' THEN
      title_hit := true;
      EXIT;
    END IF;
  END LOOP;
  IF area <> '' THEN
    IF NOT (area = ANY (rule.policy_areas) OR title_hit) THEN
      RETURN false;
    END IF;
    IF area = ANY (rule.tight_policy_areas) THEN
      RETURN true;
    END IF;
    RETURN title_hit;
  END IF;
  IF p_tags IS NOT NULL AND p_tags && rule.topics THEN
    RETURN true;
  END IF;
  RETURN title_hit;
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
    e.id,
    e.politician_id,
    p.state,
    e.vote_date,
    (
      extract(epoch from e.vote_date::timestamp) / 86400
      + CASE WHEN e.days_between IS NOT NULL AND abs(e.days_between) <= 120 THEN 20 ELSE 0 END
    ),
    coalesce(b.issue_tags, e.issue_tags, '{}'),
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
      'days_between', e.days_between,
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
      'issue_tags', coalesce(b.issue_tags, e.issue_tags, '{}'),
      'dimension', e.dimension,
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
    )
  FROM public.throughline_events e
  JOIN public.politicians p ON p.id = e.politician_id
  JOIN public.pac_attributions a ON a.committee_id = upper(e.donor_name)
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
    AND a.industry IS NOT NULL
    AND e.bill_name !~* 'nomination|confirmation:|^PN'
    AND coalesce(e.bill_id, '') !~* '^PN'
    AND public.donor_matches_bill(
      a.industry,
      b.policy_area,
      concat_ws(' ', b.bill_title, e.bill_name_enriched, e.bill_name),
      coalesce(b.issue_tags, e.issue_tags, '{}')
    );

  GET DIAGNOSTICS inserted = ROW_COUNT;
  RETURN inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.refresh_matched_feed() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed() TO service_role;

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
    SELECT payload, match_score, vote_date,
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
