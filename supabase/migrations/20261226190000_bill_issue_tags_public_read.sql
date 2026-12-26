-- Bill titles and policy areas are public reference data for throughline cards.
-- The cache stays writable only by the service role.

GRANT SELECT ON TABLE public.bill_issue_tags TO anon, authenticated;

DROP POLICY IF EXISTS bill_issue_tags_public_read ON public.bill_issue_tags;
CREATE POLICY bill_issue_tags_public_read
  ON public.bill_issue_tags
  FOR SELECT
  TO anon, authenticated
  USING (true);
