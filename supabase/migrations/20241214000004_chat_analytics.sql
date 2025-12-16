-- ============================================================================
-- CHAT ANALYTICS - RPC functions for analytics dashboard
-- Created: December 14, 2025
-- ============================================================================

SET search_path TO public;

-- ============================================================================
-- 1. Chat Analytics - Session and message metrics
-- ============================================================================

CREATE OR REPLACE FUNCTION get_chat_analytics(
    p_tenant_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
    v_result JSONB;
    v_total_sessions INTEGER;
    v_total_messages INTEGER;
    v_avg_messages_per_session NUMERIC;
    v_ai_resolved INTEGER;
    v_handoff_count INTEGER;
    v_resolution_rate NUMERIC;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found');
    END IF;

    -- Total sessions in date range
    EXECUTE format('
        SELECT COUNT(*) FROM %I.chat_sessions 
        WHERE created_at::date BETWEEN $1 AND $2
    ', v_schema) INTO v_total_sessions USING p_start_date, p_end_date;

    -- Total messages
    EXECUTE format('
        SELECT COUNT(*) FROM %I.chat_messages cm
        JOIN %I.chat_sessions cs ON cs.id = cm.session_id
        WHERE cs.created_at::date BETWEEN $1 AND $2
    ', v_schema, v_schema) INTO v_total_messages USING p_start_date, p_end_date;

    -- Average messages per session
    v_avg_messages_per_session := CASE WHEN v_total_sessions > 0 
        THEN ROUND(v_total_messages::numeric / v_total_sessions, 1) 
        ELSE 0 
    END;

    -- Handoff count
    EXECUTE format('
        SELECT COUNT(*) FROM %I.chat_handoff_requests hr
        WHERE hr.requested_at::date BETWEEN $1 AND $2
    ', v_schema) INTO v_handoff_count USING p_start_date, p_end_date;

    -- AI resolved (sessions without handoff)
    v_ai_resolved := v_total_sessions - v_handoff_count;
    v_resolution_rate := CASE WHEN v_total_sessions > 0 
        THEN ROUND((v_ai_resolved::numeric / v_total_sessions) * 100, 1) 
        ELSE 0 
    END;

    RETURN jsonb_build_object(
        'total_sessions', v_total_sessions,
        'total_messages', v_total_messages,
        'avg_messages_per_session', v_avg_messages_per_session,
        'handoff_count', v_handoff_count,
        'ai_resolved', v_ai_resolved,
        'resolution_rate', v_resolution_rate,
        'date_range', jsonb_build_object('start', p_start_date, 'end', p_end_date)
    );
END;
$$;

-- Daily session counts for trend chart
CREATE OR REPLACE FUNCTION get_chat_daily_stats(
    p_tenant_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    date DATE,
    session_count BIGINT,
    message_count BIGINT
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        WITH dates AS (
            SELECT generate_series($1::date, $2::date, ''1 day''::interval)::date AS date
        ),
        session_counts AS (
            SELECT cs.created_at::date AS date, COUNT(*) AS cnt
            FROM %I.chat_sessions cs
            WHERE cs.created_at::date BETWEEN $1 AND $2
            GROUP BY cs.created_at::date
        ),
        message_counts AS (
            SELECT cs.created_at::date AS date, COUNT(*) AS cnt
            FROM %I.chat_messages cm
            JOIN %I.chat_sessions cs ON cs.id = cm.session_id
            WHERE cs.created_at::date BETWEEN $1 AND $2
            GROUP BY cs.created_at::date
        )
        SELECT 
            d.date,
            COALESCE(s.cnt, 0) AS session_count,
            COALESCE(m.cnt, 0) AS message_count
        FROM dates d
        LEFT JOIN session_counts s ON s.date = d.date
        LEFT JOIN message_counts m ON m.date = d.date
        ORDER BY d.date
    ', v_schema, v_schema, v_schema) USING p_start_date, p_end_date;
END;
$$;

-- Peak hours heatmap
CREATE OR REPLACE FUNCTION get_chat_peak_hours(
    p_tenant_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    day_of_week INTEGER,
    hour_of_day INTEGER,
    session_count BIGINT
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT 
            EXTRACT(DOW FROM created_at)::integer AS day_of_week,
            EXTRACT(HOUR FROM created_at)::integer AS hour_of_day,
            COUNT(*) AS session_count
        FROM %I.chat_sessions
        WHERE created_at::date BETWEEN $1 AND $2
        GROUP BY EXTRACT(DOW FROM created_at), EXTRACT(HOUR FROM created_at)
        ORDER BY day_of_week, hour_of_day
    ', v_schema) USING p_start_date, p_end_date;
END;
$$;

-- ============================================================================
-- 2. Top Questions - Frequent user queries
-- ============================================================================

CREATE OR REPLACE FUNCTION get_top_questions(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 20,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    question TEXT,
    count BIGINT,
    last_asked TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    -- Get user messages (questions) with counts
    RETURN QUERY EXECUTE format('
        SELECT 
            LEFT(cm.content, 200) AS question,
            COUNT(*) AS count,
            MAX(cm.created_at) AS last_asked
        FROM %I.chat_messages cm
        JOIN %I.chat_sessions cs ON cs.id = cm.session_id
        WHERE cm.role = ''user''
          AND cs.created_at::date BETWEEN $1 AND $2
          AND LENGTH(cm.content) > 10
        GROUP BY LEFT(cm.content, 200)
        ORDER BY count DESC
        LIMIT $3
    ', v_schema, v_schema) USING p_start_date, p_end_date, p_limit;
END;
$$;

-- ============================================================================
-- 3. Feedback Analytics - User satisfaction metrics
-- ============================================================================

CREATE OR REPLACE FUNCTION get_feedback_stats(
    p_tenant_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
    v_positive INTEGER;
    v_negative INTEGER;
    v_total INTEGER;
    v_ratio NUMERIC;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found');
    END IF;

    -- Count positive feedback
    EXECUTE format('
        SELECT COUNT(*) FROM %I.chat_messages cm
        JOIN %I.chat_sessions cs ON cs.id = cm.session_id
        WHERE cm.feedback = ''positive''
          AND cs.created_at::date BETWEEN $1 AND $2
    ', v_schema, v_schema) INTO v_positive USING p_start_date, p_end_date;

    -- Count negative feedback
    EXECUTE format('
        SELECT COUNT(*) FROM %I.chat_messages cm
        JOIN %I.chat_sessions cs ON cs.id = cm.session_id
        WHERE cm.feedback = ''negative''
          AND cs.created_at::date BETWEEN $1 AND $2
    ', v_schema, v_schema) INTO v_negative USING p_start_date, p_end_date;

    v_total := v_positive + v_negative;
    v_ratio := CASE WHEN v_total > 0 
        THEN ROUND((v_positive::numeric / v_total) * 100, 1) 
        ELSE 0 
    END;

    RETURN jsonb_build_object(
        'positive', v_positive,
        'negative', v_negative,
        'total', v_total,
        'satisfaction_rate', v_ratio
    );
END;
$$;

-- Get negatively rated responses for review
CREATE OR REPLACE FUNCTION get_negative_feedback_responses(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
    message_id UUID,
    content TEXT,
    feedback_at TIMESTAMPTZ,
    session_id UUID
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT cm.id, cm.content, cm.feedback_at, cm.session_id
        FROM %I.chat_messages cm
        WHERE cm.feedback = ''negative''
          AND cm.role = ''assistant''
        ORDER BY cm.feedback_at DESC NULLS LAST
        LIMIT $1
    ', v_schema) USING p_limit;
END;
$$;

-- Feedback trend over time
CREATE OR REPLACE FUNCTION get_feedback_trend(
    p_tenant_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    date DATE,
    positive_count BIGINT,
    negative_count BIGINT
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        WITH dates AS (
            SELECT generate_series($1::date, $2::date, ''1 day''::interval)::date AS date
        )
        SELECT 
            d.date,
            COALESCE(SUM(CASE WHEN cm.feedback = ''positive'' THEN 1 ELSE 0 END), 0) AS positive_count,
            COALESCE(SUM(CASE WHEN cm.feedback = ''negative'' THEN 1 ELSE 0 END), 0) AS negative_count
        FROM dates d
        LEFT JOIN %I.chat_messages cm ON cm.feedback_at::date = d.date
        GROUP BY d.date
        ORDER BY d.date
    ', v_schema) USING p_start_date, p_end_date;
END;
$$;

-- ============================================================================
-- 4. Agent Performance - Handoff and response metrics
-- ============================================================================

CREATE OR REPLACE FUNCTION get_agent_chat_stats(
    p_tenant_id UUID,
    p_start_date DATE DEFAULT (CURRENT_DATE - INTERVAL '30 days')::date,
    p_end_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    agent_id UUID,
    agent_name TEXT,
    handoffs_accepted INTEGER,
    handoffs_declined INTEGER,
    avg_response_time_seconds NUMERIC
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT 
            u.id AS agent_id,
            u.name AS agent_name,
            COALESCE(SUM(CASE WHEN hr.status = ''accepted'' THEN 1 ELSE 0 END), 0)::integer AS handoffs_accepted,
            COALESCE(SUM(CASE WHEN hr.status = ''declined'' THEN 1 ELSE 0 END), 0)::integer AS handoffs_declined,
            ROUND(AVG(EXTRACT(EPOCH FROM (hr.accepted_at - hr.requested_at))), 0) AS avg_response_time_seconds
        FROM %I.users u
        LEFT JOIN %I.chat_handoff_requests hr ON hr.assigned_agent_id = u.id
            AND hr.requested_at::date BETWEEN $1 AND $2
        WHERE u.role IN (''support_agent'', ''support_manager'')
        GROUP BY u.id, u.name
        ORDER BY handoffs_accepted DESC
    ', v_schema, v_schema) USING p_start_date, p_end_date;
END;
$$;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION get_chat_analytics TO authenticated;
GRANT EXECUTE ON FUNCTION get_chat_daily_stats TO authenticated;
GRANT EXECUTE ON FUNCTION get_chat_peak_hours TO authenticated;
GRANT EXECUTE ON FUNCTION get_top_questions TO authenticated;
GRANT EXECUTE ON FUNCTION get_feedback_stats TO authenticated;
GRANT EXECUTE ON FUNCTION get_negative_feedback_responses TO authenticated;
GRANT EXECUTE ON FUNCTION get_feedback_trend TO authenticated;
GRANT EXECUTE ON FUNCTION get_agent_chat_stats TO authenticated;
