-- PAC-to-cause attribution for throughline cards.
-- Public read. Writes stay with the service role.

BEGIN;

SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE IF NOT EXISTS public.pac_attributions (
  committee_id text PRIMARY KEY,
  committee_name text NOT NULL,
  connected_organization text,
  designation text,
  committee_type text,
  industry text,
  cause text,
  cause_label text,
  who_they_are text,
  donation_kind text NOT NULL DEFAULT 'pac',
  logo_url text,
  source text NOT NULL DEFAULT 'fec_committee_master',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pac_attributions_committee_id_format CHECK (committee_id ~ '^C[0-9]{8}$'),
  CONSTRAINT pac_attributions_donation_kind CHECK (donation_kind IN ('individual', 'pac', 'super_pac', 'undisclosed'))
);

COMMENT ON TABLE public.pac_attributions IS
  'FEC committee id mapped to the connected organization, industry, and cause shown on throughline cards.';

ALTER TABLE public.pac_attributions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pac_attributions_public_read ON public.pac_attributions;
CREATE POLICY pac_attributions_public_read
  ON public.pac_attributions
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.pac_attributions TO anon, authenticated;

INSERT INTO public.pac_attributions (
  committee_id, committee_name, connected_organization, designation, committee_type,
  industry, cause, cause_label, who_they_are, donation_kind, source
) VALUES
  ('C00836221', 'DEFEND AMERICAN JOBS', NULL, 'U', 'O', 'crypto', 'crypto industry', 'crypto industry', 'Defend American Jobs is registered with the FEC as a super PAC. The amount shown is independent spending, not a contribution to the campaign.', 'super_pac', 'curated_override'),
  ('C00848440', 'PROTECT PROGRESS', NULL, 'U', 'O', 'crypto', 'crypto industry', 'crypto industry', 'Protect Progress is registered with the FEC as a super PAC. The amount shown is independent spending, not a contribution to the campaign.', 'super_pac', 'curated_override'),
  ('C00835959', 'FAIRSHAKE', NULL, 'U', 'O', 'crypto', 'crypto industry', 'crypto industry', 'Fairshake is registered with the FEC as a super PAC. The amount shown is independent spending, not a contribution to the campaign.', 'super_pac', 'curated_override'),
  ('C00483677', 'AMERICAN PETROLEUM INSTITUTE POLITICAL ACTION COMMITTEE (API PAC)', 'AMERICAN PETROLEUM INSTITUTE', 'B', 'Q', 'oil_gas', 'oil and gas', 'oil & gas', 'API PAC is the political committee of the American Petroleum Institute, a trade association for the oil and gas industry.', 'pac', 'curated_override'),
  ('C00100321', 'L3HARRIS TECHNOLOGIES, INC. PAC', 'L3HARRIS TECHNOLOGIES, INC.', 'B', 'Q', 'defense', 'defense contracting', 'defense contractor', 'L3Harris Technologies PAC is the political committee connected to the defense contractor L3Harris Technologies.', 'pac', 'curated_override'),
  ('C00078451', 'GENERAL DYNAMICS CORPORATION POLITICAL ACTION COMMITTEE (GENERAL DYNAMICS EMPLOYEE PAC)', 'GENERAL DYNAMICS CORPORATION', 'B', 'Q', 'defense', 'defense contracting', 'defense contractor', 'This is the employee political committee connected to General Dynamics, a defense contractor.', 'pac', 'curated_override'),
  ('C00142711', 'THE BOEING COMPANY PAC', 'THE BOEING COMPANY', 'B', 'Q', 'defense', 'defense contracting', 'defense contractor', 'Boeing PAC is the political committee connected to The Boeing Company.', 'pac', 'curated_override'),
  ('C00003251', 'NEA FUND FOR CHILDREN AND PUBLIC EDUCATION', 'NATIONAL EDUCATION ASSOCIATION', 'B', 'Q', 'labor', 'education labor', 'teachers union', 'The NEA Fund is the political committee of the National Education Association.', 'pac', 'curated_override'),
  ('C00002469', 'MACHINISTS NON PARTISAN POLITICAL LEAGUE OF THE INTERNATIONAL ASSOCIATION OF MACHINISTS & AEROSPACE WORKERS', 'INTERNATIONAL ASSOCIATION OF MACHINISTS AND AEROSPACE WORKERS', 'B', 'Q', 'labor', 'machinists union', 'machinists union', 'This is the political committee of the International Association of Machinists and Aerospace Workers.', 'pac', 'curated_override'),
  ('C00489419', 'AKSM UROLOGY POLITICAL ACTION COMMITTEE ''AKSM UROLOGY PAC''', 'AKSM UROLOGY', 'B', 'Q', 'healthcare', 'urology practice', 'urology practice', 'AKSM Urology PAC is a political committee connected to a urology practice.', 'pac', 'curated_override'),
  ('C00692202', 'COURAGE TO CHANGE', NULL, 'U', 'N', 'leadership', 'leadership committee', 'leadership PAC', 'Courage to Change is a leadership PAC. It is not a corporate or trade-association committee.', 'pac', 'curated_override'),
  ('C00573261', 'END CITIZENS UNITED', NULL, 'U', 'Q', 'advocacy', 'campaign finance advocacy', 'campaign-finance group', 'End Citizens United is a political committee focused on campaign-finance advocacy.', 'pac', 'curated_override')
ON CONFLICT (committee_id) DO UPDATE SET
  committee_name = EXCLUDED.committee_name,
  connected_organization = EXCLUDED.connected_organization,
  designation = EXCLUDED.designation,
  committee_type = EXCLUDED.committee_type,
  industry = EXCLUDED.industry,
  cause = EXCLUDED.cause,
  cause_label = EXCLUDED.cause_label,
  who_they_are = EXCLUDED.who_they_are,
  donation_kind = EXCLUDED.donation_kind,
  source = EXCLUDED.source,
  updated_at = now();

COMMIT;
