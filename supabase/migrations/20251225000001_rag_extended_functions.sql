-- =====================================================
-- MIGRATION: RAG Extended RPC Functions (Part 2 of 2)
-- Version: 20251225000001
-- Purpose: Suggested Questions, Handoffs, Analytics, Widget Config
-- =====================================================

-- =====================================================
-- SECTION 1: SUGGESTED QUESTIONS MANAGEMENT
-- =====================================================

-- 1.1 create_suggested_question
DROP FUNCTION IF EXISTS public.create_suggested_question(uuid, text, varchar, integer, uuid);

CREATE OR REPLACE FUNCTION public.create_suggested_question(
    p_tenant_id uuid, p_question text, p_category varchar DEFAULT NULL, p_display_order integer DEFAULT 0, p_user_id uuid DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_question_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('INSERT INTO %I.suggested_questions (question, category, display_order, created_by, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id', v_schema)
    INTO v_question_id USING p_question, p_category, p_display_order, p_user_id;
    RETURN jsonb_build_object('success', true, 'question_id', v_question_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.create_suggested_question(uuid, text, varchar, integer, uuid) TO authenticated, service_role;

-- 1.2 update_suggested_question
DROP FUNCTION IF EXISTS public.update_suggested_question(uuid, uuid, jsonb);

CREATE OR REPLACE FUNCTION public.update_suggested_question(p_tenant_id uuid, p_question_id uuid, p_updates jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_updated integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('UPDATE %I.suggested_questions SET question = COALESCE($1->>''question'', question), category = COALESCE($1->>''category'', category), display_order = COALESCE(($1->>''display_order'')::integer, display_order), is_active = COALESCE(($1->>''is_active'')::boolean, is_active), updated_at = NOW() WHERE id = $2', v_schema)
    USING p_updates, p_question_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Question not found'); END IF;
    RETURN jsonb_build_object('success', true, 'question_id', p_question_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.update_suggested_question(uuid, uuid, jsonb) TO authenticated, service_role;

-- 1.3 delete_suggested_question
DROP FUNCTION IF EXISTS public.delete_suggested_question(uuid, uuid);

CREATE OR REPLACE FUNCTION public.delete_suggested_question(p_tenant_id uuid, p_question_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_deleted integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('DELETE FROM %I.suggested_questions WHERE id = $1', v_schema) USING p_question_id;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    IF v_deleted = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Question not found'); END IF;
    RETURN jsonb_build_object('success', true, 'deleted_id', p_question_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.delete_suggested_question(uuid, uuid) TO authenticated, service_role;

-- =====================================================
-- SECTION 2: CHAT ATTACHMENTS
-- =====================================================

DROP FUNCTION IF EXISTS public.save_chat_attachment(uuid, uuid, uuid, text, text, text, integer);
DROP FUNCTION IF EXISTS public.save_chat_attachment(uuid, uuid, text, text, uuid, text, integer);

CREATE OR REPLACE FUNCTION public.save_chat_attachment(
    p_tenant_id uuid, p_session_id uuid, p_file_name text, p_file_path text, 
    p_message_id uuid DEFAULT NULL, p_file_type text DEFAULT NULL, p_file_size integer DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_attachment_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('INSERT INTO %I.chat_attachments (session_id, message_id, file_name, file_path, file_type, file_size) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', v_schema)
    INTO v_attachment_id USING p_session_id, p_message_id, p_file_name, p_file_path, p_file_type, p_file_size;
    RETURN jsonb_build_object('success', true, 'attachment_id', v_attachment_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.save_chat_attachment(uuid, uuid, text, text, uuid, text, integer) TO authenticated, service_role;

-- =====================================================
-- SECTION 3: HANDOFF MANAGEMENT
-- =====================================================

-- 3.1 create_chat_handoff
DROP FUNCTION IF EXISTS public.create_chat_handoff(uuid, uuid, text, varchar, text);

CREATE OR REPLACE FUNCTION public.create_chat_handoff(
    p_tenant_id uuid, p_session_id uuid, p_summary text DEFAULT NULL, p_priority varchar DEFAULT 'normal', p_reason text DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_handoff_id uuid; v_existing uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    
    EXECUTE format('SELECT id FROM %I.chat_handoff_requests WHERE session_id = $1 AND status = ''pending''', v_schema) INTO v_existing USING p_session_id;
    IF v_existing IS NOT NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Handoff already exists'); END IF;
    
    EXECUTE format('INSERT INTO %I.chat_handoff_requests (session_id, summary, priority, reason, status, requested_at) VALUES ($1, $2, $3, $4, ''pending'', NOW()) RETURNING id', v_schema)
    INTO v_handoff_id USING p_session_id, p_summary, p_priority, p_reason;
    RETURN jsonb_build_object('success', true, 'handoff_id', v_handoff_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.create_chat_handoff(uuid, uuid, text, varchar, text) TO authenticated, service_role;

-- 3.2 accept_chat_handoff
DROP FUNCTION IF EXISTS public.accept_chat_handoff(uuid, uuid, uuid);

CREATE OR REPLACE FUNCTION public.accept_chat_handoff(p_tenant_id uuid, p_handoff_id uuid, p_agent_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_updated integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('UPDATE %I.chat_handoff_requests SET status = ''accepted'', assigned_agent_id = $1, accepted_at = NOW() WHERE id = $2 AND status = ''pending''', v_schema) USING p_agent_id, p_handoff_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Handoff not found or processed'); END IF;
    RETURN jsonb_build_object('success', true, 'handoff_id', p_handoff_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.accept_chat_handoff(uuid, uuid, uuid) TO authenticated, service_role;

-- 3.3 decline_chat_handoff
DROP FUNCTION IF EXISTS public.decline_chat_handoff(uuid, uuid);

CREATE OR REPLACE FUNCTION public.decline_chat_handoff(p_tenant_id uuid, p_handoff_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_updated integer;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    EXECUTE format('UPDATE %I.chat_handoff_requests SET status = ''declined'', declined_at = NOW() WHERE id = $1 AND status = ''pending''', v_schema) USING p_handoff_id;
    GET DIAGNOSTICS v_updated = ROW_COUNT;
    IF v_updated = 0 THEN RETURN jsonb_build_object('success', false, 'error', 'Handoff not found or processed'); END IF;
    RETURN jsonb_build_object('success', true, 'handoff_id', p_handoff_id);
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.decline_chat_handoff(uuid, uuid) TO authenticated, service_role;

-- 3.4 get_pending_handoffs
DROP FUNCTION IF EXISTS public.get_pending_handoffs(uuid);

CREATE OR REPLACE FUNCTION public.get_pending_handoffs(p_tenant_id uuid)
RETURNS TABLE(handoff_id uuid, session_id uuid, summary text, priority varchar, reason text, requested_at timestamptz, user_id uuid, user_name varchar, message_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT chr.id, chr.session_id, chr.summary, chr.priority::varchar, chr.reason, chr.requested_at, cs.user_id, u.full_name::varchar, COUNT(cm.id) FROM %I.chat_handoff_requests chr JOIN %I.chat_sessions cs ON chr.session_id = cs.id LEFT JOIN %I.users u ON cs.user_id = u.id LEFT JOIN %I.chat_messages cm ON cm.session_id = cs.id WHERE chr.status = ''pending'' GROUP BY chr.id, cs.user_id, u.full_name ORDER BY CASE chr.priority WHEN ''urgent'' THEN 1 WHEN ''high'' THEN 2 ELSE 3 END, chr.requested_at', v_schema, v_schema, v_schema, v_schema);
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_pending_handoffs(uuid) TO authenticated, service_role;

-- =====================================================
-- SECTION 4: WIDGET CONFIG
-- =====================================================

DROP FUNCTION IF EXISTS public.get_widget_config(uuid);

CREATE OR REPLACE FUNCTION public.get_widget_config(p_tenant_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_config jsonb;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;
    
    EXECUTE format('SELECT jsonb_build_object(''success'', true, ''config'', jsonb_build_object(''is_enabled'', COALESCE(wc.is_enabled, true), ''allowed_domains'', COALESCE(wc.allowed_domains, ARRAY[]::text[]), ''primary_color'', COALESCE(wc.primary_color, ''#3B82F6''), ''greeting_message'', COALESCE(wc.greeting_message, ''مرحباً! كيف يمكنني مساعدتك؟''), ''position'', COALESCE(wc.position, ''bottom-right''), ''logo_url'', wc.logo_url, ''custom_css'', wc.custom_css)) FROM %I.widget_config wc LIMIT 1', v_schema) INTO v_config;
    
    IF v_config IS NULL THEN
        RETURN jsonb_build_object('success', true, 'config', jsonb_build_object('is_enabled', true, 'allowed_domains', ARRAY[]::text[], 'primary_color', '#3B82F6', 'greeting_message', 'مرحباً! كيف يمكنني مساعدتك؟', 'position', 'bottom-right'));
    END IF;
    RETURN v_config;
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_widget_config(uuid) TO authenticated, service_role, anon;

-- =====================================================
-- SECTION 5: CHAT ANALYTICS
-- =====================================================

-- 5.1 get_chat_analytics
DROP FUNCTION IF EXISTS public.get_chat_analytics(uuid, date, date);

CREATE OR REPLACE FUNCTION public.get_chat_analytics(p_tenant_id uuid, p_start_date date DEFAULT (CURRENT_DATE - 30), p_end_date date DEFAULT CURRENT_DATE)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT; v_result jsonb;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Tenant not found'); END IF;

    EXECUTE format('WITH ss AS (SELECT COUNT(DISTINCT cs.id) AS total_sessions, COUNT(DISTINCT cs.user_id) AS unique_users FROM %I.chat_sessions cs WHERE cs.started_at::date BETWEEN $1 AND $2), ms AS (SELECT COUNT(*) AS total_messages, COUNT(CASE WHEN cm.role = ''user'' THEN 1 END) AS user_messages, COUNT(CASE WHEN cm.feedback = ''positive'' THEN 1 END) AS positive, COUNT(CASE WHEN cm.feedback = ''negative'' THEN 1 END) AS negative FROM %I.chat_messages cm JOIN %I.chat_sessions cs ON cm.session_id = cs.id WHERE cs.started_at::date BETWEEN $1 AND $2), hs AS (SELECT COUNT(*) AS total_handoffs, COUNT(CASE WHEN status = ''accepted'' THEN 1 END) AS accepted FROM %I.chat_handoff_requests chr JOIN %I.chat_sessions cs ON chr.session_id = cs.id WHERE cs.started_at::date BETWEEN $1 AND $2) SELECT jsonb_build_object(''success'', true, ''sessions'', jsonb_build_object(''total'', ss.total_sessions, ''unique_users'', ss.unique_users), ''messages'', jsonb_build_object(''total'', ms.total_messages, ''user'', ms.user_messages), ''feedback'', jsonb_build_object(''positive'', ms.positive, ''negative'', ms.negative), ''handoffs'', jsonb_build_object(''total'', hs.total_handoffs, ''accepted'', hs.accepted, ''ai_resolution_rate'', CASE WHEN ss.total_sessions > 0 THEN ROUND(((ss.total_sessions - hs.total_handoffs)::numeric / ss.total_sessions) * 100, 1) ELSE 100.0 END)) FROM ss, ms, hs', v_schema, v_schema, v_schema, v_schema, v_schema)
    INTO v_result USING p_start_date, p_end_date;

    RETURN COALESCE(v_result, jsonb_build_object('success', true, 'sessions', jsonb_build_object('total', 0), 'messages', jsonb_build_object('total', 0)));
EXCEPTION WHEN OTHERS THEN RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_chat_analytics(uuid, date, date) TO authenticated, service_role;

-- 5.2 get_chat_daily_stats
DROP FUNCTION IF EXISTS public.get_chat_daily_stats(uuid, date, date);

CREATE OR REPLACE FUNCTION public.get_chat_daily_stats(p_tenant_id uuid, p_start_date date DEFAULT (CURRENT_DATE - 30), p_end_date date DEFAULT CURRENT_DATE)
RETURNS TABLE(date date, session_count bigint, message_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT d.date, COUNT(DISTINCT cs.id), COUNT(cm.id) FROM generate_series($1::date, $2::date, ''1 day''::interval) d(date) LEFT JOIN %I.chat_sessions cs ON cs.started_at::date = d.date LEFT JOIN %I.chat_messages cm ON cm.session_id = cs.id GROUP BY d.date ORDER BY d.date', v_schema, v_schema)
    USING p_start_date, p_end_date;
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_chat_daily_stats(uuid, date, date) TO authenticated, service_role;

-- 5.3 get_chat_peak_hours
DROP FUNCTION IF EXISTS public.get_chat_peak_hours(uuid, date, date);

CREATE OR REPLACE FUNCTION public.get_chat_peak_hours(p_tenant_id uuid, p_start_date date DEFAULT (CURRENT_DATE - 30), p_end_date date DEFAULT CURRENT_DATE)
RETURNS TABLE(day_of_week integer, hour_of_day integer, session_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT EXTRACT(DOW FROM cs.started_at)::integer, EXTRACT(HOUR FROM cs.started_at)::integer, COUNT(*) FROM %I.chat_sessions cs WHERE cs.started_at::date BETWEEN $1 AND $2 GROUP BY 1, 2 ORDER BY 1, 2', v_schema)
    USING p_start_date, p_end_date;
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_chat_peak_hours(uuid, date, date) TO authenticated, service_role;

-- 5.4 get_agent_chat_stats
DROP FUNCTION IF EXISTS public.get_agent_chat_stats(uuid, date, date);

CREATE OR REPLACE FUNCTION public.get_agent_chat_stats(p_tenant_id uuid, p_start_date date DEFAULT (CURRENT_DATE - 30), p_end_date date DEFAULT CURRENT_DATE)
RETURNS TABLE(agent_id uuid, agent_name varchar, handoffs_accepted bigint, handoffs_declined bigint, avg_response_time_seconds numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;
    RETURN QUERY EXECUTE format('SELECT u.id, u.full_name::varchar, COUNT(CASE WHEN chr.status = ''accepted'' THEN 1 END), COUNT(CASE WHEN chr.status = ''declined'' THEN 1 END), ROUND(AVG(CASE WHEN chr.accepted_at IS NOT NULL THEN EXTRACT(EPOCH FROM (chr.accepted_at - chr.requested_at)) END)::numeric, 1) FROM %I.users u LEFT JOIN %I.chat_handoff_requests chr ON chr.assigned_agent_id = u.id AND chr.requested_at::date BETWEEN $1 AND $2 WHERE u.role IN (''support_agent'', ''support_manager'') GROUP BY u.id HAVING COUNT(chr.id) > 0 ORDER BY 3 DESC', v_schema, v_schema)
    USING p_start_date, p_end_date;
END; $function$;

GRANT EXECUTE ON FUNCTION public.get_agent_chat_stats(uuid, date, date) TO authenticated, service_role;

-- =====================================================
-- SECTION 6: VERIFICATION
-- =====================================================

DO $$
DECLARE
    func_count INTEGER;
    func_name TEXT;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'RAG RPC FUNCTIONS MIGRATION COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE '';
    
    -- Count RAG-related functions
    SELECT COUNT(*) INTO func_count
    FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND (
        p.proname LIKE '%knowledge%' OR p.proname LIKE '%chat%' OR 
        p.proname LIKE '%embedding%' OR p.proname LIKE '%search%' OR 
        p.proname LIKE '%suggest%' OR p.proname LIKE '%handoff%' OR 
        p.proname LIKE '%widget%' OR p.proname LIKE '%message%' OR
        p.proname LIKE '%session%'
    );
    
    RAISE NOTICE 'Total RAG/Chat functions in public schema: %', func_count;
    RAISE NOTICE '';
    
    -- List critical functions
    RAISE NOTICE 'Critical Functions Status:';
    FOR func_name IN 
        SELECT unnest(ARRAY[
            'create_knowledge_article', 'update_knowledge_article', 'delete_knowledge_article',
            'get_knowledge_article', 'list_knowledge_articles', 'store_knowledge_embeddings',
            'search_knowledge_base', 'create_chat_session', 'store_chat_message',
            'get_chat_history', 'get_suggested_questions', 'update_message_feedback',
            'create_chat_handoff', 'get_chat_analytics', 'get_widget_config'
        ])
    LOOP
        IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid WHERE n.nspname = 'public' AND p.proname = func_name) THEN
            RAISE NOTICE '  ✅ %', func_name;
        ELSE
            RAISE NOTICE '  ❌ % MISSING!', func_name;
        END IF;
    END LOOP;
    
    RAISE NOTICE '';
    RAISE NOTICE '=====================================================';
END $$;
