-- Service role updates FEC organization types on existing PAC attribution rows.

CREATE OR REPLACE FUNCTION public.set_pac_organization_types(p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated integer := 0;
BEGIN
  UPDATE public.pac_attributions AS p
  SET organization_type = upper(trim(item->>'organization_type')),
      updated_at = now()
  FROM jsonb_array_elements(p_rows) AS item
  WHERE p.committee_id = upper(item->>'committee_id')
    AND coalesce(item->>'organization_type', '') <> '';
  GET DIAGNOSTICS updated = ROW_COUNT;
  RETURN updated;
END;
$$;

REVOKE ALL ON FUNCTION public.set_pac_organization_types(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_pac_organization_types(jsonb) TO service_role;
