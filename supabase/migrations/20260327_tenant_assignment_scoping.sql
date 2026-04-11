-- =====================================================
-- TENANT ASSIGNMENT & SCOPING FOR SYSTEM ADMINS
-- =====================================================
-- Enables per-admin tenant scoping: each system admin
-- can be assigned to specific tenants (shared model).
-- Super admins see all tenants regardless.
-- Unassigned tenants visible only to super admins.
--
-- SAFE TO RE-RUN: drops and recreates all objects.
-- =====================================================


-- =========================================
-- 0. CLEANUP — Drop existing objects for clean re-run
-- =========================================

-- Drop table (CASCADE removes dependent policies)
DROP TABLE IF EXISTS public.system_admin_tenant_assignments CASCADE;

-- Drop policy only if the table exists
DO $$
BEGIN
  IF to_regclass('public.system_admin_tenant_assignments') IS NOT NULL THEN
    DROP POLICY IF EXISTS "system_admin_tenant_assignments_policy"
    ON public.system_admin_tenant_assignments;
  END IF;
END $$;

-- Drop indexes
DROP INDEX IF EXISTS public.idx_admin_tenant_assignments_admin;
DROP INDEX IF EXISTS public.idx_admin_tenant_assignments_tenant;
DROP INDEX IF EXISTS public.idx_admin_tenant_assignments_assigned_by;

-- Drop new RPC functions
DROP FUNCTION IF EXISTS public.get_admin_assigned_tenant_ids(UUID);
DROP FUNCTION IF EXISTS public.assign_tenants_to_admin(UUID, UUID[], UUID);
DROP FUNCTION IF EXISTS public.unassign_tenants_from_admin(UUID, UUID[]);
DROP FUNCTION IF EXISTS public.get_admin_tenant_assignments(UUID);

-- Note: Modified RPCs (list_tenants, get_ai_usage_dashboard_stats, etc.)
-- use CREATE OR REPLACE so they don't need explicit DROP.


-- =========================================
-- 1. NEW TABLE: system_admin_tenant_assignments
-- =========================================

CREATE TABLE IF NOT EXISTS public.system_admin_tenant_assignments (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    admin_id UUID NOT NULL REFERENCES public.system_admins(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    assigned_by UUID REFERENCES public.system_admins(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ DEFAULT NOW(),
    notes TEXT,

    -- Shared model: multiple admins can be assigned to the same tenant
    UNIQUE(admin_id, tenant_id)
);

-- Indexes for fast lookup
CREATE INDEX IF NOT EXISTS idx_admin_tenant_assignments_admin
    ON public.system_admin_tenant_assignments(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_tenant_assignments_tenant
    ON public.system_admin_tenant_assignments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_admin_tenant_assignments_assigned_by
    ON public.system_admin_tenant_assignments(assigned_by);

-- Enable RLS
ALTER TABLE public.system_admin_tenant_assignments ENABLE ROW LEVEL SECURITY;

-- RLS policy: only system admins can access
CREATE POLICY "system_admin_tenant_assignments_policy"
    ON public.system_admin_tenant_assignments
    FOR ALL
    USING (public.is_system_admin())
    WITH CHECK (public.is_system_admin());


-- =========================================
-- 2. RPC: get_admin_assigned_tenant_ids
-- =========================================
-- Returns array of tenant IDs assigned to an admin.
-- Returns NULL for super admins (meaning "all tenants").
-- Returns empty array for admins with no assignments.

CREATE OR REPLACE FUNCTION public.get_admin_assigned_tenant_ids(
    admin_id_param UUID
) RETURNS UUID[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_admin_level VARCHAR;
    v_tenant_ids UUID[];
BEGIN
    -- Check admin level (super_admin sees everything)
    SELECT admin_level
    INTO v_admin_level
    FROM public.system_admins
    WHERE id = admin_id_param AND deleted_at IS NULL;

    IF v_admin_level IS NULL THEN
        RETURN ARRAY[]::UUID[];
    END IF;

    -- Super admin sees all tenants (return NULL = no filter)
    IF v_admin_level = 'super_admin' THEN
        RETURN NULL;
    END IF;

    -- Get assigned tenant IDs for non-super admins
    SELECT ARRAY_AGG(tenant_id)
    INTO v_tenant_ids
    FROM public.system_admin_tenant_assignments
    WHERE admin_id = admin_id_param;

    RETURN COALESCE(v_tenant_ids, ARRAY[]::UUID[]);
END;
$$;


-- =========================================
-- 3. RPC: assign_tenants_to_admin
-- =========================================
-- Assigns one or more tenants to an admin.
-- Skips tenants already assigned to this admin.

CREATE OR REPLACE FUNCTION public.assign_tenants_to_admin(
    admin_id_param UUID,
    tenant_ids_param UUID[],
    assigned_by_param UUID
) RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_assigned_count INTEGER := 0;
    v_skipped_count INTEGER := 0;
    v_tid UUID;
BEGIN
    -- Validate admin exists
    IF NOT EXISTS (SELECT 1 FROM public.system_admins WHERE id = admin_id_param AND deleted_at IS NULL) THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'message', 'Admin not found');
    END IF;

    -- Process each tenant
    FOREACH v_tid IN ARRAY tenant_ids_param
    LOOP
        -- Validate tenant exists
        IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = v_tid) THEN
            v_skipped_count := v_skipped_count + 1;
            CONTINUE;
        END IF;

        -- Try to insert (skip if already assigned to this admin)
        BEGIN
            INSERT INTO public.system_admin_tenant_assignments (admin_id, tenant_id, assigned_by)
            VALUES (admin_id_param, v_tid, assigned_by_param);
            v_assigned_count := v_assigned_count + 1;
        EXCEPTION WHEN unique_violation THEN
            v_skipped_count := v_skipped_count + 1;
        END;
    END LOOP;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', format('Assigned %s tenants (%s skipped)', v_assigned_count, v_skipped_count),
        'assigned_count', v_assigned_count,
        'skipped_count', v_skipped_count
    );
END;
$$;


-- =========================================
-- 4. RPC: unassign_tenants_from_admin
-- =========================================

CREATE OR REPLACE FUNCTION public.unassign_tenants_from_admin(
    admin_id_param UUID,
    tenant_ids_param UUID[]
) RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_removed_count INTEGER;
BEGIN
    DELETE FROM public.system_admin_tenant_assignments
    WHERE admin_id = admin_id_param
      AND tenant_id = ANY(tenant_ids_param);

    GET DIAGNOSTICS v_removed_count = ROW_COUNT;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', format('Unassigned %s tenants', v_removed_count),
        'removed_count', v_removed_count
    );
END;
$$;


-- =========================================
-- 5. RPC: get_admin_tenant_assignments
-- =========================================
-- Returns list of tenants assigned to an admin with tenant details.

CREATE OR REPLACE FUNCTION public.get_admin_tenant_assignments(
    admin_id_param UUID
) RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_assignments JSON;
BEGIN
    -- FIXED: Changed "ORDER BY t.name" to "ORDER BY name" 
    SELECT COALESCE(JSON_AGG(row_data ORDER BY name ASC), '[]'::json)
    INTO v_assignments
    FROM (
        SELECT JSON_BUILD_OBJECT(
            'id', a.id,
            'tenant_id', a.tenant_id,
            'tenant_name', t.name,
            'tenant_subdomain', t.subdomain,
            'tenant_plan', t.subscription_tier,
            'tenant_status', t.status,
            'assigned_by', a.assigned_by,
            'assigned_by_name', sa.full_name,
            'assigned_at', a.assigned_at,
            'notes', a.notes
        ) AS row_data,
        t.name -- This exposes the name column to the outer query
        FROM public.system_admin_tenant_assignments a
        JOIN public.tenants t ON t.id = a.tenant_id
        LEFT JOIN public.system_admins sa ON sa.id = a.assigned_by
        WHERE a.admin_id = admin_id_param
    ) sub;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'assignments', v_assignments,
        'total', (SELECT COUNT(*) FROM public.system_admin_tenant_assignments WHERE admin_id = admin_id_param)
    );
END;
$$;


-- =========================================
-- 6. MODIFY: list_tenants — add tenant scoping
-- =========================================

CREATE OR REPLACE FUNCTION public.list_tenants(
    page_param integer DEFAULT 1,
    limit_param integer DEFAULT 10,
    search_param text DEFAULT NULL::text,
    status_param text DEFAULT NULL::text,
    plan_param text DEFAULT NULL::text,
    requesting_user_id uuid DEFAULT NULL::uuid,
    admin_tenant_ids UUID[] DEFAULT NULL
) RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    offset_val INTEGER;
    total_count INTEGER;
    tenants_data JSON;
    result JSON;
BEGIN
    -- Calculate offset
    offset_val := (page_param - 1) * limit_param;

    -- Ensure limit is reasonable
    IF limit_param > 50 THEN
        limit_param := 50;
    END IF;

    -- Get total count with filters + tenant scoping
    SELECT COUNT(*)::INTEGER INTO total_count
    FROM public.tenants t
    WHERE
        (status_param IS NULL OR t.status = status_param)
        AND (plan_param IS NULL OR t.subscription_tier = plan_param)
        AND (search_param IS NULL OR search_param = '' OR
             t.name ILIKE '%' || search_param || '%' OR
             t.subdomain ILIKE '%' || search_param || '%')
        AND (admin_tenant_ids IS NULL OR t.id = ANY(admin_tenant_ids));

    -- Get tenants with user counts + tenant scoping
    SELECT JSON_AGG(tenant_row ORDER BY tenant_row.created_at DESC)
    INTO tenants_data
    FROM (
        SELECT
            t.id,
            t.name,
            t.subdomain,
            t.subscription_tier,
            t.status,
            t.schema_name,
            t.created_at,
            t.updated_at,
            t.settings,
            t.features,
            t.deleted_at,
            COALESCE(
                (SELECT COUNT(*)::INTEGER
                 FROM public.user_tenant_mapping utm
                 WHERE utm.tenant_id = t.id AND utm.is_active = true),
                0
            ) as user_count
        FROM public.tenants t
        WHERE
            (status_param IS NULL OR t.status = status_param)
            AND (plan_param IS NULL OR t.subscription_tier = plan_param)
            AND (search_param IS NULL OR search_param = '' OR
                 t.name ILIKE '%' || search_param || '%' OR
                 t.subdomain ILIKE '%' || search_param || '%')
            AND (admin_tenant_ids IS NULL OR t.id = ANY(admin_tenant_ids))
        ORDER BY t.created_at DESC
        LIMIT limit_param
        OFFSET offset_val
    ) tenant_row;

    -- Build result
    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenants', COALESCE(tenants_data, '[]'::json),
        'pagination', JSON_BUILD_OBJECT(
            'page', page_param,
            'limit', limit_param,
            'total', total_count,
            'totalPages', CEIL(total_count::FLOAT / limit_param)
        ),
        'filters', JSON_BUILD_OBJECT(
            'search', search_param,
            'status', status_param,
            'plan', plan_param
        )
    );

    RETURN result;

EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to list tenants: ' || SQLERRM
        );
END;
$$;


-- =========================================
-- 7. MODIFY: get_ai_usage_dashboard_stats — add tenant scoping
-- =========================================

CREATE OR REPLACE FUNCTION public.get_ai_usage_dashboard_stats(
    p_tenant_ids UUID[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_result jsonb;
BEGIN
    -- Authorization: require system admin
    IF NOT public.is_system_admin() THEN
        RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
    END IF;

    SELECT jsonb_build_object(
        -- Tenant counts (scoped)
        'totalTenants', (SELECT COUNT(*) FROM public.tenants WHERE status = 'active' AND deleted_at IS NULL AND (p_tenant_ids IS NULL OR id = ANY(p_tenant_ids))),
        'tenantsWithAI', (SELECT COUNT(*) FROM public.tenant_ai_limits l WHERE l.ai_enabled = true AND (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'tenantsWithOwnKeys', (SELECT COUNT(*) FROM public.tenant_ai_limits l WHERE l.use_own_api_keys = true AND (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'tenantsSuspended', (SELECT COUNT(*) FROM public.tenant_ai_limits l WHERE l.suspended_until IS NOT NULL AND l.suspended_until > now() AND (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'tenantsAIDisabled', (SELECT COUNT(*) FROM public.tenant_ai_limits l WHERE l.ai_enabled = false AND (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        -- Current period usage (scoped)
        'totalMessagesToday', (SELECT COALESCE(SUM(l.messages_today), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'totalMessagesThisMonth', (SELECT COALESCE(SUM(l.messages_this_month), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'totalTokensThisMonth', (SELECT COALESCE(SUM(l.tokens_this_month), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        -- All-time stats (scoped)
        'totalMessagesAllTime', (SELECT COALESCE(SUM(l.total_messages_all_time), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'totalTokensAllTime', (SELECT COALESCE(SUM(l.total_tokens_all_time), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'totalSessionsAllTime', (SELECT COALESCE(SUM(l.total_sessions_all_time), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'totalTicketsCreated', (SELECT COALESCE(SUM(l.total_tickets_created), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        'totalEscalations', (SELECT COALESCE(SUM(l.total_escalations), 0) FROM public.tenant_ai_limits l WHERE (p_tenant_ids IS NULL OR l.tenant_id = ANY(p_tenant_ids))),
        -- Global API key stats (NOT scoped — these are platform-wide)
        'globalKeysTotal', (SELECT COUNT(*) FROM public.global_ai_credentials),
        'globalKeysActive', (SELECT COUNT(*) FROM public.global_ai_credentials WHERE is_active = true AND (cooldown_until IS NULL OR cooldown_until < now())),
        'globalKeysInCooldown', (SELECT COUNT(*) FROM public.global_ai_credentials WHERE cooldown_until IS NOT NULL AND cooldown_until > now()),
        'globalKeyRequestsToday', (SELECT COALESCE(SUM(requests_today), 0) FROM public.global_ai_credentials),
        -- Usage by tier (scoped)
        'usageByTier', (
            SELECT COALESCE(jsonb_agg(tier_stats), '[]'::jsonb)
            FROM (
                SELECT jsonb_build_object(
                    'tier', st.tier,
                    'displayName', st.display_name,
                    'displayNameAr', st.display_name_ar,
                    'color', st.color,
                    'tenantCount', COUNT(t.id),
                    'messagesToday', COALESCE(SUM(l.messages_today), 0),
                    'messagesThisMonth', COALESCE(SUM(l.messages_this_month), 0),
                    'tokensThisMonth', COALESCE(SUM(l.tokens_this_month), 0)
                ) AS tier_stats
                FROM public.subscription_tiers st
                LEFT JOIN public.tenants t ON t.subscription_tier = st.tier AND t.status = 'active' AND t.deleted_at IS NULL
                    AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))
                LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
                WHERE st.is_active = true
                GROUP BY st.tier, st.display_name, st.display_name_ar, st.color, st.sort_order
                ORDER BY st.sort_order ASC
            ) sub
        ),
        -- Usage by provider (NOT scoped — platform-wide global keys)
        'usageByProvider', (
            SELECT COALESCE(jsonb_agg(provider_stats), '[]'::jsonb)
            FROM (
                SELECT jsonb_build_object(
                    'provider', provider,
                    'keysTotal', COUNT(*),
                    'keysActive', COUNT(*) FILTER (WHERE is_active = true),
                    'requestsToday', COALESCE(SUM(requests_today), 0),
                    'requestsThisHour', COALESCE(SUM(requests_this_hour), 0),
                    'tokensThisMonth', COALESCE(SUM(tokens_used_this_month), 0),
                    'failureCount', COALESCE(SUM(failure_count), 0)
                ) AS provider_stats
                FROM public.global_ai_credentials
                GROUP BY provider
                ORDER BY provider
            ) sub
        )
    ) INTO v_result;

    RETURN v_result;
END;
$$;


-- =========================================
-- 8. MODIFY: get_ai_usage_warnings — add tenant scoping
-- =========================================

CREATE OR REPLACE FUNCTION public.get_ai_usage_warnings(
    p_threshold_pct integer DEFAULT 80,
    p_tenant_ids UUID[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    -- Authorization: require system admin
    IF NOT public.is_system_admin() THEN
        RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
    END IF;

    RETURN (
        SELECT COALESCE(jsonb_agg(warning ORDER BY severity DESC, usage_pct DESC), '[]'::jsonb)
        FROM (
            -- Daily message limit warnings
            SELECT jsonb_build_object(
                'tenantId', t.id,
                'tenantName', t.name,
                'subdomain', t.subdomain,
                'tier', t.subscription_tier,
                'warningType', 'daily_messages',
                'current', l.messages_today,
                'limit', COALESCE(l.messages_per_day_override, s.messages_per_day),
                'usagePct', CASE
                    WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL THEN 0
                    WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 100
                    ELSE ROUND(l.messages_today * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day))
                END,
                'severity', CASE
                    WHEN l.messages_today >= COALESCE(l.messages_per_day_override, s.messages_per_day) THEN 'critical'
                    ELSE 'warning'
                END
            ) AS warning,
            CASE WHEN l.messages_today >= COALESCE(l.messages_per_day_override, s.messages_per_day) THEN 2 ELSE 1 END AS severity,
            CASE
                WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL THEN 0
                WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 100
                ELSE ROUND(l.messages_today * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day))
            END AS usage_pct
            FROM public.tenants t
            JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
            JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
            WHERE t.status = 'active' AND t.deleted_at IS NULL
                AND COALESCE(l.messages_per_day_override, s.messages_per_day) IS NOT NULL
                AND l.messages_today >= (COALESCE(l.messages_per_day_override, s.messages_per_day) * p_threshold_pct / 100)
                AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))

            UNION ALL

            -- Monthly message limit warnings
            SELECT jsonb_build_object(
                'tenantId', t.id,
                'tenantName', t.name,
                'subdomain', t.subdomain,
                'tier', t.subscription_tier,
                'warningType', 'monthly_messages',
                'current', l.messages_this_month,
                'limit', COALESCE(l.messages_per_month_override, s.messages_per_month),
                'usagePct', CASE
                    WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL THEN 0
                    WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 100
                    ELSE ROUND(l.messages_this_month * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month))
                END,
                'severity', CASE
                    WHEN l.messages_this_month >= COALESCE(l.messages_per_month_override, s.messages_per_month) THEN 'critical'
                    ELSE 'warning'
                END
            ),
            CASE WHEN l.messages_this_month >= COALESCE(l.messages_per_month_override, s.messages_per_month) THEN 2 ELSE 1 END,
            CASE
                WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL THEN 0
                WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 100
                ELSE ROUND(l.messages_this_month * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month))
            END
            FROM public.tenants t
            JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
            JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
            WHERE t.status = 'active' AND t.deleted_at IS NULL
                AND COALESCE(l.messages_per_month_override, s.messages_per_month) IS NOT NULL
                AND l.messages_this_month >= (COALESCE(l.messages_per_month_override, s.messages_per_month) * p_threshold_pct / 100)
                AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))

            UNION ALL

            -- Monthly token limit warnings
            SELECT jsonb_build_object(
                'tenantId', t.id,
                'tenantName', t.name,
                'subdomain', t.subdomain,
                'tier', t.subscription_tier,
                'warningType', 'monthly_tokens',
                'current', l.tokens_this_month,
                'limit', COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month),
                'usagePct', CASE
                    WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL THEN 0
                    WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 100
                    ELSE ROUND(l.tokens_this_month * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month))
                END,
                'severity', CASE
                    WHEN l.tokens_this_month >= COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) THEN 'critical'
                    ELSE 'warning'
                END
            ),
            CASE WHEN l.tokens_this_month >= COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) THEN 2 ELSE 1 END,
            CASE
                WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL THEN 0
                WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 100
                ELSE ROUND(l.tokens_this_month * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month))
            END
            FROM public.tenants t
            JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
            JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
            WHERE t.status = 'active' AND t.deleted_at IS NULL
                AND COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NOT NULL
                AND l.tokens_this_month >= (COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) * p_threshold_pct / 100)
                AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))

            UNION ALL

            -- Suspended tenants
            SELECT jsonb_build_object(
                'tenantId', t.id,
                'tenantName', t.name,
                'subdomain', t.subdomain,
                'tier', t.subscription_tier,
                'warningType', 'suspended',
                'current', 0,
                'limit', 0,
                'usagePct', 100,
                'severity', 'critical',
                'suspendedUntil', l.suspended_until,
                'suspensionReason', l.suspension_reason
            ),
            3,
            100
            FROM public.tenants t
            JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
            WHERE t.status = 'active' AND t.deleted_at IS NULL
                AND l.suspended_until IS NOT NULL AND l.suspended_until > now()
                AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))

            UNION ALL

            -- AI disabled tenants
            SELECT jsonb_build_object(
                'tenantId', t.id,
                'tenantName', t.name,
                'subdomain', t.subdomain,
                'tier', t.subscription_tier,
                'warningType', 'ai_disabled',
                'current', 0,
                'limit', 0,
                'usagePct', 0,
                'severity', 'info'
            ),
            0,
            0
            FROM public.tenants t
            JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
            WHERE t.status = 'active' AND t.deleted_at IS NULL
                AND l.ai_enabled = false
                AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))
        ) warnings
    );
END;
$$;


-- =========================================
-- 9. MODIFY: get_ai_tenant_usage_list — add tenant scoping
-- =========================================

CREATE OR REPLACE FUNCTION public.get_ai_tenant_usage_list(
    p_sort_by text DEFAULT 'messages_today'::text,
    p_sort_dir text DEFAULT 'desc'::text,
    p_filter_tier text DEFAULT NULL::text,
    p_filter_status text DEFAULT NULL::text,
    p_search text DEFAULT NULL::text,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0,
    p_tenant_ids UUID[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_total integer;
    v_rows jsonb;
BEGIN
    -- Authorization: require system admin
    IF NOT public.is_system_admin() THEN
        RETURN jsonb_build_object('error', 'Unauthorized: system admin access required');
    END IF;

    -- Count total matching rows (scoped)
    SELECT COUNT(*) INTO v_total
    FROM public.tenants t
    LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
    WHERE t.status = 'active' AND t.deleted_at IS NULL
        AND (p_filter_tier IS NULL OR t.subscription_tier = p_filter_tier)
        AND (p_filter_status IS NULL
            OR (p_filter_status = 'suspended' AND l.suspended_until IS NOT NULL AND l.suspended_until > now())
            OR (p_filter_status = 'ai_disabled' AND l.ai_enabled = false)
            OR (p_filter_status = 'own_keys' AND l.use_own_api_keys = true)
            OR (p_filter_status = 'active' AND l.ai_enabled = true AND (l.suspended_until IS NULL OR l.suspended_until <= now()))
        )
        AND (p_search IS NULL OR t.name ILIKE '%' || p_search || '%' OR t.subdomain ILIKE '%' || p_search || '%')
        AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids));

    -- Get paginated rows with dynamic sorting (scoped)
    SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb) INTO v_rows
    FROM (
        SELECT jsonb_build_object(
            'tenantId', t.id,
            'tenantName', t.name,
            'subdomain', t.subdomain,
            'tier', t.subscription_tier,
            'aiEnabled', COALESCE(l.ai_enabled, true),
            'useOwnKeys', COALESCE(l.use_own_api_keys, false),
            'suspendedUntil', l.suspended_until,
            'suspensionReason', l.suspension_reason,
            'messagesToday', COALESCE(l.messages_today, 0),
            'messagesThisMonth', COALESCE(l.messages_this_month, 0),
            'tokensThisMonth', COALESCE(l.tokens_this_month, 0),
            'dailyMessageLimit', COALESCE(l.messages_per_day_override, s.messages_per_day),
            'monthlyMessageLimit', COALESCE(l.messages_per_month_override, s.messages_per_month),
            'monthlyTokenLimit', COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month),
            'dailyUsagePct', CASE
                WHEN COALESCE(l.messages_per_day_override, s.messages_per_day) IS NULL OR COALESCE(l.messages_per_day_override, s.messages_per_day) = 0 THEN 0
                ELSE LEAST(ROUND(COALESCE(l.messages_today, 0) * 100.0 / COALESCE(l.messages_per_day_override, s.messages_per_day)), 999)
            END,
            'monthlyUsagePct', CASE
                WHEN COALESCE(l.messages_per_month_override, s.messages_per_month) IS NULL OR COALESCE(l.messages_per_month_override, s.messages_per_month) = 0 THEN 0
                ELSE LEAST(ROUND(COALESCE(l.messages_this_month, 0) * 100.0 / COALESCE(l.messages_per_month_override, s.messages_per_month)), 999)
            END,
            'tokenUsagePct', CASE
                WHEN COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) IS NULL OR COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month) = 0 THEN 0
                ELSE LEAST(ROUND(COALESCE(l.tokens_this_month, 0) * 100.0 / COALESCE(l.ai_tokens_per_month_override, s.ai_tokens_per_month)), 999)
            END,
            'totalMessagesAllTime', COALESCE(l.total_messages_all_time, 0),
            'totalTokensAllTime', COALESCE(l.total_tokens_all_time, 0),
            'totalSessionsAllTime', COALESCE(l.total_sessions_all_time, 0),
            'totalTicketsCreated', COALESCE(l.total_tickets_created, 0),
            'totalEscalations', COALESCE(l.total_escalations, 0),
            'ownKeyCount', (SELECT COUNT(*) FROM public.tenant_ai_credentials c WHERE c.tenant_id = t.id),
            'lastDailyReset', l.last_daily_reset,
            'lastMonthlyReset', l.last_monthly_reset
        ) AS row_data
        FROM public.tenants t
        LEFT JOIN public.tenant_ai_limits l ON l.tenant_id = t.id
        LEFT JOIN public.subscription_ai_limits s ON s.subscription_tier = t.subscription_tier
        LEFT JOIN public.subscription_tiers st ON st.tier = t.subscription_tier
        WHERE t.status = 'active' AND t.deleted_at IS NULL
            AND (p_filter_tier IS NULL OR t.subscription_tier = p_filter_tier)
            AND (p_filter_status IS NULL
                OR (p_filter_status = 'suspended' AND l.suspended_until IS NOT NULL AND l.suspended_until > now())
                OR (p_filter_status = 'ai_disabled' AND l.ai_enabled = false)
                OR (p_filter_status = 'own_keys' AND l.use_own_api_keys = true)
                OR (p_filter_status = 'active' AND l.ai_enabled = true AND (l.suspended_until IS NULL OR l.suspended_until <= now()))
            )
            AND (p_search IS NULL OR t.name ILIKE '%' || p_search || '%' OR t.subdomain ILIKE '%' || p_search || '%')
            AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))
        ORDER BY
            CASE WHEN p_sort_by = 'messages_today' AND p_sort_dir = 'desc' THEN COALESCE(l.messages_today, 0) END DESC NULLS LAST,
            CASE WHEN p_sort_by = 'messages_today' AND p_sort_dir = 'asc' THEN COALESCE(l.messages_today, 0) END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'messages_month' AND p_sort_dir = 'desc' THEN COALESCE(l.messages_this_month, 0) END DESC NULLS LAST,
            CASE WHEN p_sort_by = 'messages_month' AND p_sort_dir = 'asc' THEN COALESCE(l.messages_this_month, 0) END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'tokens_month' AND p_sort_dir = 'desc' THEN COALESCE(l.tokens_this_month, 0) END DESC NULLS LAST,
            CASE WHEN p_sort_by = 'tokens_month' AND p_sort_dir = 'asc' THEN COALESCE(l.tokens_this_month, 0) END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'total_messages' AND p_sort_dir = 'desc' THEN COALESCE(l.total_messages_all_time, 0) END DESC NULLS LAST,
            CASE WHEN p_sort_by = 'total_messages' AND p_sort_dir = 'asc' THEN COALESCE(l.total_messages_all_time, 0) END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'asc' THEN t.name END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'name' AND p_sort_dir = 'desc' THEN t.name END DESC NULLS LAST,
            CASE WHEN p_sort_by = 'tier' AND p_sort_dir = 'asc' THEN COALESCE(st.sort_order, 999) END ASC NULLS LAST,
            CASE WHEN p_sort_by = 'tier' AND p_sort_dir = 'desc' THEN COALESCE(st.sort_order, 999) END DESC NULLS LAST,
            t.name ASC
        LIMIT p_limit OFFSET p_offset
    ) sub;

    RETURN jsonb_build_object(
        'total', v_total,
        'tenants', v_rows,
        'limit', p_limit,
        'offset', p_offset
    );
END;
$$;


-- =========================================
-- 10. MODIFY: list_global_users — add tenant scoping
-- =========================================

CREATE OR REPLACE FUNCTION public.list_global_users(
    p_requesting_user_id uuid,
    p_filters jsonb DEFAULT '{}'::jsonb,
    p_pagination jsonb DEFAULT '{}'::jsonb,
    p_tenant_ids UUID[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_role TEXT;
    v_is_active BOOLEAN;
    v_tenant_id UUID;
    v_sort_by TEXT;
    v_sort_order TEXT;
    v_users JSONB;
    v_total_count INTEGER;
BEGIN
    -- Verify requesting user is system admin
    IF NOT EXISTS (
        SELECT 1 FROM public.system_admins
        WHERE auth_user_id = p_requesting_user_id AND is_active = true
    ) THEN
        RAISE EXCEPTION 'Unauthorized: System admin access required';
    END IF;

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 25), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_search := p_filters->>'search';
    v_role := p_filters->>'role';
    v_is_active := (p_filters->>'is_active')::BOOLEAN;
    v_tenant_id := (p_filters->>'tenant_id')::UUID;
    v_sort_by := COALESCE(p_filters->>'sort_by', 'created_at');
    v_sort_order := UPPER(COALESCE(p_filters->>'sort_order', 'DESC'));

    -- Get total count (with tenant scoping)
    SELECT COUNT(*)
    INTO v_total_count
    FROM public.user_tenant_mapping utm
    WHERE (v_role IS NULL OR utm.role = v_role)
      AND (v_is_active IS NULL OR utm.is_active = v_is_active)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id)
      AND (p_tenant_ids IS NULL OR utm.tenant_id = ANY(p_tenant_ids));

    -- Get users with tenant info (with tenant scoping)
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', utm.id,
            'user_id', utm.user_id,
            'tenant_id', utm.tenant_id,
            'tenant_name', t.name,
            'role', utm.role,
            'is_active', utm.is_active,
            'joined_at', utm.joined_at,
            'last_login', utm.last_login,
            'created_at', utm.created_at,
            'updated_at', utm.updated_at
        )
        ORDER BY
            CASE WHEN v_sort_by = 'created_at' AND v_sort_order = 'ASC' THEN utm.created_at END ASC,
            CASE WHEN v_sort_by = 'created_at' AND v_sort_order = 'DESC' THEN utm.created_at END DESC,
            CASE WHEN v_sort_by = 'updated_at' AND v_sort_order = 'ASC' THEN utm.updated_at END ASC,
            CASE WHEN v_sort_by = 'updated_at' AND v_sort_order = 'DESC' THEN utm.updated_at END DESC
    )
    INTO v_users
    FROM public.user_tenant_mapping utm
    LEFT JOIN public.tenants t ON utm.tenant_id = t.id
    WHERE (v_role IS NULL OR utm.role = v_role)
      AND (v_is_active IS NULL OR utm.is_active = v_is_active)
      AND (v_tenant_id IS NULL OR utm.tenant_id = v_tenant_id)
      AND (p_tenant_ids IS NULL OR utm.tenant_id = ANY(p_tenant_ids))
    LIMIT v_limit OFFSET v_offset;

    RETURN jsonb_build_object(
        'users', COALESCE(v_users, '[]'::jsonb),
        'pagination', jsonb_build_object(
            'page', v_page,
            'limit', v_limit,
            'total', v_total_count,
            'total_pages', CEIL(v_total_count::FLOAT / v_limit)
        )
    );
END;
$$;


-- =========================================
-- 11. MODIFY: get_subscription_tier_list — add tenant scoping
-- =========================================

CREATE OR REPLACE FUNCTION public.get_subscription_tier_list(
    p_tenant_ids UUID[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'tier', tier,
        'displayName', display_name,
        'displayNameAr', display_name_ar,
        'description', description,
        'descriptionAr', description_ar,
        'icon', icon,
        'color', color,
        'sortOrder', sort_order,
        'isActive', is_active,
        'isDefault', is_default,
        'tenantCount', (SELECT COUNT(*) FROM public.tenants t WHERE t.subscription_tier = subscription_tiers.tier AND t.status = 'active' AND t.deleted_at IS NULL AND (p_tenant_ids IS NULL OR t.id = ANY(p_tenant_ids))),
        'createdAt', created_at,
        'updatedAt', updated_at
      )
      ORDER BY sort_order ASC
    ), '[]'::jsonb)
    FROM public.subscription_tiers
  );
END;
$$;


-- =========================================
-- 12. Add permission_definitions for tenant assignment
-- =========================================

INSERT INTO public.permission_definitions (key, category, name, name_ar, description)
VALUES
  (
    'system_admins.manage_tenant_assignments',
    'system_admins',
    'Manage Tenant Assignments',
    'إدارة تعيين المستأجرين',
    'Assign and unassign tenants to/from system admins'
  )
ON CONFLICT (key) DO NOTHING;