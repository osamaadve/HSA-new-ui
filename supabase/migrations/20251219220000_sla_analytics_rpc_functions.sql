-- =====================================================
-- SLA ANALYTICS RPC FUNCTIONS
-- Task 4.3: Create RPC functions for SLA analytics queries
-- =====================================================
-- Functions:
-- 1. get_sla_compliance_stats - Overall SLA compliance metrics
-- 2. get_sla_performance_by_priority - Breakdown by priority
-- 3. get_sla_performance_by_agent - Agent-level SLA metrics
-- 4. get_sla_trends - Historical SLA trend data
-- 5. get_extension_analytics - Extension request statistics
-- =====================================================

-- =====================================================
-- 1. GET SLA COMPLIANCE STATS
-- Returns overall SLA compliance metrics for a date range
-- =====================================================
CREATE OR REPLACE FUNCTION get_sla_compliance_stats(
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::DATE,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_stats JSONB;
BEGIN
    -- Get current user from auth
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    -- Get tenant from user's JWT claim
    v_tenant_id := (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No tenant context');
    END IF;

    -- Get schema name
    SELECT schema_name INTO v_schema_name 
    FROM public.tenants 
    WHERE id = v_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get comprehensive SLA stats
    EXECUTE format('
        WITH ticket_sla AS (
            SELECT 
                t.id,
                t.status,
                t.created_at,
                t.first_response_at,
                t.resolved_at,
                t.response_due_at,
                t.resolution_due_at,
                -- Response SLA status
                CASE 
                    WHEN t.first_response_at IS NOT NULL AND t.response_due_at IS NOT NULL THEN
                        CASE WHEN t.first_response_at <= t.response_due_at THEN ''met'' ELSE ''breached'' END
                    WHEN t.first_response_at IS NULL AND t.response_due_at IS NOT NULL AND NOW() > t.response_due_at THEN ''breached''
                    WHEN t.first_response_at IS NULL AND t.response_due_at IS NOT NULL THEN ''pending''
                    ELSE ''no_sla''
                END as response_sla_status,
                -- Resolution SLA status
                CASE 
                    WHEN t.resolved_at IS NOT NULL AND t.resolution_due_at IS NOT NULL THEN
                        CASE WHEN t.resolved_at <= t.resolution_due_at THEN ''met'' ELSE ''breached'' END
                    WHEN t.resolved_at IS NULL AND t.resolution_due_at IS NOT NULL AND NOW() > t.resolution_due_at THEN ''breached''
                    WHEN t.resolved_at IS NULL AND t.resolution_due_at IS NOT NULL THEN ''pending''
                    ELSE ''no_sla''
                END as resolution_sla_status
            FROM %I.tickets t
            WHERE t.created_at >= $1 AND t.created_at <= ($2 + INTERVAL ''1 day'')
        )
        SELECT jsonb_build_object(
            ''total_tickets'', COUNT(*),
            ''response_sla'', jsonb_build_object(
                ''met'', COUNT(*) FILTER (WHERE response_sla_status = ''met''),
                ''breached'', COUNT(*) FILTER (WHERE response_sla_status = ''breached''),
                ''pending'', COUNT(*) FILTER (WHERE response_sla_status = ''pending''),
                ''no_sla'', COUNT(*) FILTER (WHERE response_sla_status = ''no_sla''),
                ''compliance_rate'', CASE 
                    WHEN COUNT(*) FILTER (WHERE response_sla_status IN (''met'', ''breached'')) > 0 
                    THEN ROUND(
                        COUNT(*) FILTER (WHERE response_sla_status = ''met'')::NUMERIC * 100 / 
                        COUNT(*) FILTER (WHERE response_sla_status IN (''met'', ''breached'')),
                        2
                    )
                    ELSE 0 
                END
            ),
            ''resolution_sla'', jsonb_build_object(
                ''met'', COUNT(*) FILTER (WHERE resolution_sla_status = ''met''),
                ''breached'', COUNT(*) FILTER (WHERE resolution_sla_status = ''breached''),
                ''pending'', COUNT(*) FILTER (WHERE resolution_sla_status = ''pending''),
                ''no_sla'', COUNT(*) FILTER (WHERE resolution_sla_status = ''no_sla''),
                ''compliance_rate'', CASE 
                    WHEN COUNT(*) FILTER (WHERE resolution_sla_status IN (''met'', ''breached'')) > 0 
                    THEN ROUND(
                        COUNT(*) FILTER (WHERE resolution_sla_status = ''met'')::NUMERIC * 100 / 
                        COUNT(*) FILTER (WHERE resolution_sla_status IN (''met'', ''breached'')),
                        2
                    )
                    ELSE 0 
                END
            ),
            ''avg_response_time_minutes'', ROUND(AVG(
                EXTRACT(EPOCH FROM (first_response_at - created_at)) / 60
            ) FILTER (WHERE first_response_at IS NOT NULL)),
            ''avg_resolution_time_minutes'', ROUND(AVG(
                EXTRACT(EPOCH FROM (resolved_at - created_at)) / 60
            ) FILTER (WHERE resolved_at IS NOT NULL))
        )
        FROM ticket_sla
    ', v_schema_name)
    INTO v_stats
    USING p_start_date, p_end_date;

    RETURN jsonb_build_object(
        'success', true,
        'start_date', p_start_date,
        'end_date', p_end_date,
        'stats', COALESCE(v_stats, '{}'::jsonb)
    );
END;
$$;

-- =====================================================
-- 2. GET SLA PERFORMANCE BY PRIORITY
-- =====================================================
CREATE OR REPLACE FUNCTION get_sla_performance_by_priority(
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::DATE,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_data JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    v_tenant_id := (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No tenant context');
    END IF;

    SELECT schema_name INTO v_schema_name 
    FROM public.tenants 
    WHERE id = v_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT COALESCE(jsonb_agg(priority_stats ORDER BY level), ''[]''::jsonb)
        FROM (
            SELECT 
                p.id as priority_id,
                p.name as priority_name,
                p.level,
                p.color,
                p.response_time_hours,
                p.resolution_time_hours,
                COUNT(t.id) as ticket_count,
                COUNT(t.id) FILTER (
                    WHERE t.first_response_at IS NOT NULL 
                    AND t.response_due_at IS NOT NULL 
                    AND t.first_response_at <= t.response_due_at
                ) as response_met,
                COUNT(t.id) FILTER (
                    WHERE (t.first_response_at IS NOT NULL AND t.response_due_at IS NOT NULL AND t.first_response_at > t.response_due_at)
                    OR (t.first_response_at IS NULL AND t.response_due_at IS NOT NULL AND NOW() > t.response_due_at)
                ) as response_breached,
                COUNT(t.id) FILTER (
                    WHERE t.resolved_at IS NOT NULL 
                    AND t.resolution_due_at IS NOT NULL 
                    AND t.resolved_at <= t.resolution_due_at
                ) as resolution_met,
                COUNT(t.id) FILTER (
                    WHERE (t.resolved_at IS NOT NULL AND t.resolution_due_at IS NOT NULL AND t.resolved_at > t.resolution_due_at)
                    OR (t.resolved_at IS NULL AND t.resolution_due_at IS NOT NULL AND NOW() > t.resolution_due_at)
                ) as resolution_breached
            FROM %I.ticket_priorities p
            LEFT JOIN %I.tickets t ON t.priority_id = p.id 
                AND t.created_at >= $1 
                AND t.created_at <= ($2 + INTERVAL ''1 day'')
            GROUP BY p.id, p.name, p.level, p.color, p.response_time_hours, p.resolution_time_hours
        ) priority_stats
    ', v_schema_name, v_schema_name)
    INTO v_data
    USING p_start_date, p_end_date;

    RETURN jsonb_build_object(
        'success', true,
        'priorities', COALESCE(v_data, '[]'::jsonb)
    );
END;
$$;

-- =====================================================
-- 3. GET SLA PERFORMANCE BY AGENT
-- =====================================================
CREATE OR REPLACE FUNCTION get_sla_performance_by_agent(
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::DATE,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_user_role TEXT;
    v_data JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    v_tenant_id := (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No tenant context');
    END IF;

    SELECT schema_name INTO v_schema_name 
    FROM public.tenants 
    WHERE id = v_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Check role - only managers can see all agents
    EXECUTE format('SELECT role FROM %I.users WHERE auth_user_id = $1', v_schema_name)
    INTO v_user_role
    USING v_user_id;

    IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Permission denied');
    END IF;

    EXECUTE format('
        SELECT COALESCE(jsonb_agg(agent_stats ORDER BY ticket_count DESC), ''[]''::jsonb)
        FROM (
            SELECT 
                u.id as agent_id,
                u.full_name as agent_name,
                u.email,
                u.avatar_url,
                COUNT(t.id) as ticket_count,
                COUNT(t.id) FILTER (WHERE t.status IN (''resolved'', ''closed'')) as resolved_count,
                -- Response SLA
                COUNT(t.id) FILTER (
                    WHERE t.first_response_at IS NOT NULL 
                    AND t.response_due_at IS NOT NULL 
                    AND t.first_response_at <= t.response_due_at
                ) as response_met,
                COUNT(t.id) FILTER (
                    WHERE (t.first_response_at IS NOT NULL AND t.response_due_at IS NOT NULL AND t.first_response_at > t.response_due_at)
                    OR (t.first_response_at IS NULL AND t.response_due_at IS NOT NULL AND NOW() > t.response_due_at)
                ) as response_breached,
                -- Resolution SLA
                COUNT(t.id) FILTER (
                    WHERE t.resolved_at IS NOT NULL 
                    AND t.resolution_due_at IS NOT NULL 
                    AND t.resolved_at <= t.resolution_due_at
                ) as resolution_met,
                COUNT(t.id) FILTER (
                    WHERE (t.resolved_at IS NOT NULL AND t.resolution_due_at IS NOT NULL AND t.resolved_at > t.resolution_due_at)
                    OR (t.resolved_at IS NULL AND t.resolution_due_at IS NOT NULL AND NOW() > t.resolution_due_at)
                ) as resolution_breached,
                -- Average times
                ROUND(AVG(
                    EXTRACT(EPOCH FROM (t.first_response_at - t.created_at)) / 60
                ) FILTER (WHERE t.first_response_at IS NOT NULL)) as avg_response_minutes,
                ROUND(AVG(
                    EXTRACT(EPOCH FROM (t.resolved_at - t.created_at)) / 60
                ) FILTER (WHERE t.resolved_at IS NOT NULL)) as avg_resolution_minutes
            FROM %I.users u
            LEFT JOIN %I.tickets t ON t.assignee_id = u.id 
                AND t.created_at >= $1 
                AND t.created_at <= ($2 + INTERVAL ''1 day'')
            WHERE u.role IN (''support_agent'', ''support_manager'')
            GROUP BY u.id, u.full_name, u.email, u.avatar_url
            HAVING COUNT(t.id) > 0
        ) agent_stats
    ', v_schema_name, v_schema_name)
    INTO v_data
    USING p_start_date, p_end_date;

    RETURN jsonb_build_object(
        'success', true,
        'agents', COALESCE(v_data, '[]'::jsonb)
    );
END;
$$;

-- =====================================================
-- 4. GET SLA TRENDS
-- Returns daily SLA metrics for charting
-- =====================================================
CREATE OR REPLACE FUNCTION get_sla_trends(
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::DATE,
    p_end_date DATE DEFAULT CURRENT_DATE,
    p_granularity VARCHAR DEFAULT 'day' -- 'day', 'week', 'month'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_data JSONB;
    v_date_trunc TEXT;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    v_tenant_id := (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No tenant context');
    END IF;

    SELECT schema_name INTO v_schema_name 
    FROM public.tenants 
    WHERE id = v_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Determine date truncation
    v_date_trunc := CASE p_granularity
        WHEN 'week' THEN 'week'
        WHEN 'month' THEN 'month'
        ELSE 'day'
    END;

    EXECUTE format('
        SELECT COALESCE(jsonb_agg(trend_data ORDER BY period), ''[]''::jsonb)
        FROM (
            SELECT 
                DATE_TRUNC(%L, t.created_at)::DATE as period,
                COUNT(*) as total_tickets,
                COUNT(*) FILTER (
                    WHERE t.first_response_at IS NOT NULL 
                    AND t.response_due_at IS NOT NULL 
                    AND t.first_response_at <= t.response_due_at
                ) as response_met,
                COUNT(*) FILTER (
                    WHERE (t.first_response_at IS NOT NULL AND t.response_due_at IS NOT NULL AND t.first_response_at > t.response_due_at)
                    OR (t.first_response_at IS NULL AND t.response_due_at IS NOT NULL AND NOW() > t.response_due_at)
                ) as response_breached,
                COUNT(*) FILTER (
                    WHERE t.resolved_at IS NOT NULL 
                    AND t.resolution_due_at IS NOT NULL 
                    AND t.resolved_at <= t.resolution_due_at
                ) as resolution_met,
                COUNT(*) FILTER (
                    WHERE (t.resolved_at IS NOT NULL AND t.resolution_due_at IS NOT NULL AND t.resolved_at > t.resolution_due_at)
                    OR (t.resolved_at IS NULL AND t.resolution_due_at IS NOT NULL AND NOW() > t.resolution_due_at)
                ) as resolution_breached
            FROM %I.tickets t
            WHERE t.created_at >= $1 AND t.created_at <= ($2 + INTERVAL ''1 day'')
            GROUP BY DATE_TRUNC(%L, t.created_at)
        ) trend_data
    ', v_date_trunc, v_schema_name, v_date_trunc)
    INTO v_data
    USING p_start_date, p_end_date;

    RETURN jsonb_build_object(
        'success', true,
        'granularity', p_granularity,
        'trends', COALESCE(v_data, '[]'::jsonb)
    );
END;
$$;

-- =====================================================
-- 5. GET EXTENSION ANALYTICS
-- Statistics about SLA extension requests
-- =====================================================
CREATE OR REPLACE FUNCTION get_extension_analytics(
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::DATE,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_user_id UUID;
    v_stats JSONB;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
    END IF;

    v_tenant_id := (auth.jwt() -> 'app_metadata' ->> 'tenant_id')::UUID;
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'No tenant context');
    END IF;

    SELECT schema_name INTO v_schema_name 
    FROM public.tenants 
    WHERE id = v_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''total_requests'', COUNT(*),
            ''by_status'', jsonb_build_object(
                ''pending'', COUNT(*) FILTER (WHERE status = ''pending''),
                ''approved'', COUNT(*) FILTER (WHERE status = ''approved''),
                ''rejected'', COUNT(*) FILTER (WHERE status = ''rejected''),
                ''cancelled'', COUNT(*) FILTER (WHERE status = ''cancelled'')
            ),
            ''by_type'', jsonb_build_object(
                ''response'', COUNT(*) FILTER (WHERE extension_type = ''response''),
                ''resolution'', COUNT(*) FILTER (WHERE extension_type = ''resolution'')
            ),
            ''approval_rate'', CASE 
                WHEN COUNT(*) FILTER (WHERE status IN (''approved'', ''rejected'')) > 0 
                THEN ROUND(
                    COUNT(*) FILTER (WHERE status = ''approved'')::NUMERIC * 100 / 
                    COUNT(*) FILTER (WHERE status IN (''approved'', ''rejected'')),
                    2
                )
                ELSE 0 
            END,
            ''avg_extension_hours'', ROUND(AVG(extension_hours) FILTER (WHERE status = ''approved'')),
            ''avg_review_time_minutes'', ROUND(AVG(
                EXTRACT(EPOCH FROM (reviewed_at - created_at)) / 60
            ) FILTER (WHERE reviewed_at IS NOT NULL))
        )
        FROM %I.sla_extension_requests
        WHERE created_at >= $1 AND created_at <= ($2 + INTERVAL ''1 day'')
    ', v_schema_name)
    INTO v_stats
    USING p_start_date, p_end_date;

    RETURN jsonb_build_object(
        'success', true,
        'start_date', p_start_date,
        'end_date', p_end_date,
        'stats', COALESCE(v_stats, '{}'::jsonb)
    );
END;
$$;

-- =====================================================
-- Grant execute permissions
-- =====================================================
GRANT EXECUTE ON FUNCTION get_sla_compliance_stats(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION get_sla_performance_by_priority(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION get_sla_performance_by_agent(DATE, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION get_sla_trends(DATE, DATE, VARCHAR) TO authenticated;
GRANT EXECUTE ON FUNCTION get_extension_analytics(DATE, DATE) TO authenticated;

-- =====================================================
-- Migration Complete
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'SLA Analytics RPC Functions Created';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Functions available:';
    RAISE NOTICE '  - get_sla_compliance_stats(start_date, end_date)';
    RAISE NOTICE '  - get_sla_performance_by_priority(start_date, end_date)';
    RAISE NOTICE '  - get_sla_performance_by_agent(start_date, end_date)';
    RAISE NOTICE '  - get_sla_trends(start_date, end_date, granularity)';
    RAISE NOTICE '  - get_extension_analytics(start_date, end_date)';
    RAISE NOTICE '=====================================================';
END $$;
