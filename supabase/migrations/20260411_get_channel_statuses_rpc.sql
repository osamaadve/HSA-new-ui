-- =====================================================
-- Public RPC: get_channel_statuses
-- =====================================================
-- Returns all messaging channel rows for a given tenant.
-- Uses the same public→tenant schema delegation pattern
-- as get_unified_conversations.
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_channel_statuses(p_tenant_id uuid)
RETURNS TABLE(
  id uuid,
  channel_type text,
  provider text,
  provider_type text,
  is_enabled boolean,
  config jsonb,
  auth_settings jsonb,
  rate_limits jsonb
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema text;
BEGIN
  SELECT t.schema_name INTO v_schema
  FROM public.tenants t
  WHERE t.id = p_tenant_id;

  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;

  RETURN QUERY EXECUTE format(
    'SELECT mc.id, mc.channel_type::text, mc.provider::text, mc.provider_type::text,
            mc.is_enabled, mc.config, mc.auth_settings, mc.rate_limits
     FROM %I.messaging_channels mc',
    v_schema
  );
END;
$$;

-- Grant to service_role (used by API routes with service role key)
GRANT EXECUTE ON FUNCTION public.get_channel_statuses(uuid) TO service_role;
-- Grant to authenticated (used by manager/admin via session)
GRANT EXECUTE ON FUNCTION public.get_channel_statuses(uuid) TO authenticated;

-- =====================================================
-- Public RPC: update_channel_status
-- =====================================================
-- Updates a specific messaging channel's config for a tenant.
-- =====================================================

CREATE OR REPLACE FUNCTION public.update_channel_status(
  p_tenant_id uuid,
  p_channel_type text,
  p_is_enabled boolean DEFAULT NULL,
  p_config jsonb DEFAULT NULL,
  p_auth_settings jsonb DEFAULT NULL,
  p_rate_limits jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema text;
  v_set_parts text[] := '{}';
  v_sql text;
BEGIN
  SELECT t.schema_name INTO v_schema
  FROM public.tenants t
  WHERE t.id = p_tenant_id;

  IF v_schema IS NULL THEN
    RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
  END IF;

  IF p_is_enabled IS NOT NULL THEN
    v_set_parts := array_append(v_set_parts, format('is_enabled = %L', p_is_enabled));
  END IF;
  IF p_config IS NOT NULL THEN
    v_set_parts := array_append(v_set_parts, format('config = %L::jsonb', p_config));
  END IF;
  IF p_auth_settings IS NOT NULL THEN
    v_set_parts := array_append(v_set_parts, format('auth_settings = %L::jsonb', p_auth_settings));
  END IF;
  IF p_rate_limits IS NOT NULL THEN
    v_set_parts := array_append(v_set_parts, format('rate_limits = %L::jsonb', p_rate_limits));
  END IF;

  IF array_length(v_set_parts, 1) = 0 THEN
    RETURN;
  END IF;

  v_sql := format(
    'UPDATE %I.messaging_channels SET %s WHERE channel_type = %L',
    v_schema,
    array_to_string(v_set_parts, ', '),
    p_channel_type
  );

  EXECUTE v_sql;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_channel_status(uuid, text, boolean, jsonb, jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.update_channel_status(uuid, text, boolean, jsonb, jsonb, jsonb) TO authenticated;
