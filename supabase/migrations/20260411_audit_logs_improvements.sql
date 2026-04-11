-- =====================================================
-- AUDIT LOGS IMPROVEMENTS
-- Migration: 20260411_audit_logs_improvements.sql
-- Adds: performance indexes, get_audit_logs RPC,
--       audit_logs.view permission for system admins
-- =====================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. INDEXES for query performance
-- ─────────────────────────────────────────────────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id
  ON public.audit_logs(user_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_id
  ON public.audit_logs(tenant_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
  ON public.audit_logs(action);

CREATE INDEX IF NOT EXISTS idx_audit_logs_table_name
  ON public.audit_logs(table_name);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
  ON public.audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_date
  ON public.audit_logs(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_changes_role
  ON public.audit_logs((changes->>'role'));

CREATE INDEX IF NOT EXISTS idx_audit_logs_changes_status
  ON public.audit_logs((changes->>'status'));


-- ─────────────────────────────────────────────────────────────────────────────
-- 2. get_audit_logs — paginated, filtered query with user/tenant enrichment
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_audit_logs(
  p_tenant_id   UUID         DEFAULT NULL,
  p_user_id     UUID         DEFAULT NULL,
  p_action      TEXT         DEFAULT NULL,
  p_role        TEXT         DEFAULT NULL,
  p_table_name  TEXT         DEFAULT NULL,
  p_status      TEXT         DEFAULT NULL,
  p_date_from   TIMESTAMPTZ  DEFAULT NULL,
  p_date_to     TIMESTAMPTZ  DEFAULT NULL,
  p_search      TEXT         DEFAULT NULL,
  p_page        INT          DEFAULT 1,
  p_limit       INT          DEFAULT 50
)
RETURNS TABLE (
  id           UUID,
  tenant_id    UUID,
  tenant_name  TEXT,
  user_id      UUID,
  user_name    TEXT,
  user_email   TEXT,
  action       TEXT,
  table_name   TEXT,
  record_id    UUID,
  changes      JSONB,
  ip_address   TEXT,
  user_agent   TEXT,
  created_at   TIMESTAMPTZ,
  total_count  BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_offset INT;
  v_limit  INT;
BEGIN
  v_limit  := LEAST(COALESCE(p_limit, 50), 200);
  v_offset := (COALESCE(p_page, 1) - 1) * v_limit;

  RETURN QUERY
  WITH filtered AS (
    SELECT
      al.id,
      al.tenant_id,
      al.user_id,
      al.action,
      al.table_name,
      al.record_id,
      al.changes,
      CAST(al.ip_address AS TEXT) AS ip_address,
      al.user_agent,
      al.created_at
    FROM public.audit_logs al
    WHERE
      -- tenant filter
      (p_tenant_id IS NULL OR al.tenant_id = p_tenant_id)
      -- user filter
      AND (p_user_id IS NULL OR al.user_id = p_user_id)
      -- exact action filter
      AND (p_action IS NULL OR al.action ILIKE p_action)
      -- table_name filter
      AND (p_table_name IS NULL OR al.table_name = p_table_name)
      -- role filter (from changes JSONB)
      AND (p_role IS NULL OR al.changes->>'role' = p_role)
      -- status filter (from changes JSONB)
      AND (p_status IS NULL OR al.changes->>'status' = p_status)
      -- date range
      AND (p_date_from IS NULL OR al.created_at >= p_date_from)
      AND (p_date_to   IS NULL OR al.created_at <= p_date_to)
      -- search: action text or changes JSON string
      AND (
        p_search IS NULL
        OR al.action ILIKE '%' || p_search || '%'
        OR al.changes::TEXT ILIKE '%' || p_search || '%'
      )
  )
  SELECT
    f.id,
    f.tenant_id,
    COALESCE(t.name, '')         AS tenant_name,
    f.user_id,
    -- Try auth.users metadata for the display name
    COALESCE(
      au.raw_user_meta_data->>'full_name',
      au.raw_user_meta_data->>'name',
      au.email,
      ''
    )                            AS user_name,
    COALESCE(au.email, '')       AS user_email,
    f.action,
    f.table_name,
    f.record_id,
    f.changes,
    f.ip_address,
    f.user_agent,
    f.created_at,
    COUNT(*) OVER ()             AS total_count
  FROM filtered f
  LEFT JOIN public.tenants t  ON t.id = f.tenant_id
  LEFT JOIN auth.users au     ON au.id = f.user_id
  ORDER BY f.created_at DESC
  LIMIT v_limit OFFSET v_offset;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_audit_logs TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_audit_logs TO service_role;


-- ─────────────────────────────────────────────────────────────────────────────
-- 3. get_audit_log_stats — summary counts for the stats cards
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.get_audit_log_stats(
  p_tenant_id  UUID        DEFAULT NULL,
  p_date_from  TIMESTAMPTZ DEFAULT (NOW() - INTERVAL '24 hours')
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'total_today',
    COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('day', NOW())),

    'failed_last_24h',
    COUNT(*) FILTER (WHERE changes->>'status' = 'failed' AND created_at >= p_date_from),

    'unique_users',
    COUNT(DISTINCT user_id) FILTER (WHERE created_at >= p_date_from),

    'critical_actions',
    COUNT(*) FILTER (
      WHERE action IN (
        'ADMIN_TENANT_DELETE', 'ADMIN_USER_DEACTIVATE', 'ADMIN_SYSADMIN_MANAGE',
        'ADMIN_PERMISSION_UPDATE', 'PRIVILEGE_ESCALATION_ATTEMPT', 'ADMIN_TENANT_UPDATE',
        'ADMIN_ROLE_UPDATE'
      )
      AND created_at >= p_date_from
    )
  )
  INTO v_result
  FROM public.audit_logs
  WHERE (p_tenant_id IS NULL OR tenant_id = p_tenant_id);

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_audit_log_stats TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_audit_log_stats TO service_role;


-- ─────────────────────────────────────────────────────────────────────────────
-- 4. audit_logs.view permission for system admins
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO public.permission_definitions (key, name, name_ar, description, description_ar, category, category_ar, sort_order)
VALUES
  ('audit_logs.view',   'View Audit Logs',   'عرض سجلات التدقيق',
   'Ability to view the audit and activity log',
   'القدرة على عرض سجل التدقيق والنشاط',
   'audit_logs', 'سجلات التدقيق', 800),
  ('audit_logs.export', 'Export Audit Logs', 'تصدير سجلات التدقيق',
   'Ability to export audit logs to CSV',
   'القدرة على تصدير سجلات التدقيق إلى CSV',
   'audit_logs', 'سجلات التدقيق', 801)
ON CONFLICT (key) DO UPDATE SET
  name        = EXCLUDED.name,
  name_ar     = EXCLUDED.name_ar,
  description = EXCLUDED.description,
  sort_order  = EXCLUDED.sort_order;

-- Grant to super_admin role
UPDATE public.system_roles
SET permissions = permissions || '{"audit_logs.view": true, "audit_logs.export": true}'::jsonb,
    updated_at  = NOW()
WHERE name = 'super_admin';

-- Grant view (not export) to admin role
UPDATE public.system_roles
SET permissions = permissions || '{"audit_logs.view": true, "audit_logs.export": false}'::jsonb,
    updated_at  = NOW()
WHERE name = 'admin';

-- No access for support role
UPDATE public.system_roles
SET permissions = permissions || '{"audit_logs.view": false, "audit_logs.export": false}'::jsonb,
    updated_at  = NOW()
WHERE name = 'support';

-- Apply to existing super_admin users
UPDATE public.system_admins
SET permissions = permissions || '{"audit_logs.view": true, "audit_logs.export": true}'::jsonb,
    updated_at  = NOW()
WHERE admin_level = 'super_admin' AND deleted_at IS NULL;

-- Apply to existing admin users
UPDATE public.system_admins
SET permissions = permissions || '{"audit_logs.view": true, "audit_logs.export": false}'::jsonb,
    updated_at  = NOW()
WHERE admin_level = 'admin' AND deleted_at IS NULL;

-- support users — no access
UPDATE public.system_admins
SET permissions = permissions || '{"audit_logs.view": false, "audit_logs.export": false}'::jsonb,
    updated_at  = NOW()
WHERE admin_level = 'support' AND deleted_at IS NULL;


DO $$
BEGIN
  RAISE NOTICE 'Migration 20260411_audit_logs_improvements completed successfully';
END $$;
