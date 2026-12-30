-- Proposed only. Do not apply while the database disk IO budget is exhausted.
--
-- One refresh_matched_feed_batch call for a single member took about 3.3s.
-- The default batch of 8 can therefore approach PostgREST's 8s statement limit,
-- and each batch rereads throughline_events and pac_donors.
--
-- This migration is idempotent. It lowers the default batch to 2 members and
-- adds indexes the batch query can use. Apply it only after disk IO has recovered.

CREATE INDEX IF NOT EXISTS throughline_events_politician_vote_idx
  ON public.throughline_events (politician_id, vote_date)
  WHERE vote_date IS NOT NULL
    AND donation_date IS NOT NULL
    AND politician_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS pac_donors_batch_verified_idx
  ON public.pac_donors (politician_id, pac_id)
  INCLUDE (total_amount, recipient_fec_candidate_id);

CREATE INDEX IF NOT EXISTS pac_attributions_committee_industry_idx
  ON public.pac_attributions (committee_id)
  WHERE industry IS NOT NULL;

CREATE INDEX IF NOT EXISTS bill_issue_tags_bill_key_idx
  ON public.bill_issue_tags (bill_key);

-- Same batch body as 20261230101000, with the default batch size lowered from 8 to 2.
-- The gift sum stays limited to politician_id = ANY (ids).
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
  batch_limit integer := greatest(1, least(coalesce(p_limit, 2), 4));
BEGIN
  SELECT coalesce(array_agg(id ORDER BY id), '{}'::uuid[])
  INTO ids
  FROM (
    SELECT id
    FROM public.politicians
    WHERE p_after IS NULL OR id > p_after
    ORDER BY id
    LIMIT batch_limit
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
    LEFT JOIN (
      SELECT d.politician_id, d.pac_id, sum(d.total_amount) AS total_amount
      FROM public.pac_donors d
      JOIN public.politicians vp ON vp.id = d.politician_id
      WHERE d.politician_id = ANY (ids)
        AND d.recipient_fec_candidate_id IS NOT NULL
        AND (
          vp.fec_candidate_id = d.recipient_fec_candidate_id
          OR d.recipient_fec_candidate_id = ANY (coalesce(vp.fec_candidate_ids, '{}'::text[]))
        )
      GROUP BY d.politician_id, d.pac_id
    ) gifts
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
    'done', array_length(ids, 1) < batch_limit
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.refresh_matched_feed_batch(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_matched_feed_batch(uuid, integer) TO service_role;
