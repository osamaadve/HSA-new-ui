-- =====================================================
-- AI CONVERSATION NOTIFICATIONS - TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates database objects for the AI conversation notification system
-- that allows managers to receive alerts for keyword matches, new conversations,
-- and track unread conversation counts.
--
-- Features:
--   - Keyword/pattern alert configuration per tenant
--   - Unread conversation tracking per user
--   - Alert history log
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- Keyword alert rules configured by managers
CREATE TABLE IF NOT EXISTS template.ai_conversation_alert_rules (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name character varying(200) NOT NULL,
    keywords text[] NOT NULL DEFAULT '{}',
    channels text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    match_mode character varying(20) DEFAULT 'any'
        CHECK (match_mode IN ('any', 'all', 'exact')),
    alert_type character varying(30) DEFAULT 'keyword'
        CHECK (alert_type IN ('keyword', 'new_conversation', 'ai_failure', 'long_wait', 'takeover')),
    notify_roles text[] DEFAULT '{support_manager}',
    is_active boolean DEFAULT true,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT ai_conversation_alert_rules_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_ai_alert_rules_active
    ON template.ai_conversation_alert_rules(is_active);
CREATE INDEX IF NOT EXISTS idx_ai_alert_rules_type
    ON template.ai_conversation_alert_rules(alert_type);

-- Alert history / fired alerts
CREATE TABLE IF NOT EXISTS template.ai_conversation_alerts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    rule_id uuid REFERENCES template.ai_conversation_alert_rules(id) ON DELETE SET NULL,
    session_id uuid,
    contact_id uuid,
    channel character varying(30),
    alert_type character varying(30) NOT NULL,
    title character varying(300) NOT NULL,
    body text,
    matched_keywords text[],
    is_read boolean DEFAULT false,
    read_by uuid,
    read_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT ai_conversation_alerts_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_ai_alerts_read ON template.ai_conversation_alerts(is_read);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_created ON template.ai_conversation_alerts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_session ON template.ai_conversation_alerts(session_id);
CREATE INDEX IF NOT EXISTS idx_ai_alerts_type ON template.ai_conversation_alerts(alert_type);

-- Per-user unread conversation tracking
CREATE TABLE IF NOT EXISTS template.ai_conversation_read_status (
    user_id uuid NOT NULL,
    session_id uuid NOT NULL,
    last_read_at timestamp with time zone DEFAULT now(),
    CONSTRAINT ai_conversation_read_status_pkey PRIMARY KEY (user_id, session_id)
);

-- Updated_at trigger for alert rules
CREATE OR REPLACE TRIGGER set_ai_alert_rules_updated_at
    BEFORE UPDATE ON template.ai_conversation_alert_rules
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Get unread AI conversation count for a user
CREATE OR REPLACE FUNCTION template.get_ai_unread_count(
    p_user_id uuid
)
RETURNS bigint
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_count bigint;
BEGIN
    SELECT COUNT(DISTINCT cs.id)
    INTO v_count
    FROM template.chat_sessions cs
    JOIN template.chat_messages cm ON cm.session_id = cs.id
    WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok')
      AND cs.ended_at IS NULL
      AND cm.created_at > COALESCE(
          (SELECT rs.last_read_at
           FROM template.ai_conversation_read_status rs
           WHERE rs.user_id = p_user_id AND rs.session_id = cs.id),
          '1970-01-01'::timestamptz
      );
    RETURN v_count;
END;
$function$;

-- Mark conversation as read
CREATE OR REPLACE FUNCTION template.mark_ai_conversation_read(
    p_user_id uuid,
    p_session_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    INSERT INTO template.ai_conversation_read_status (user_id, session_id, last_read_at)
    VALUES (p_user_id, p_session_id, now())
    ON CONFLICT (user_id, session_id) DO UPDATE SET last_read_at = now();
END;
$function$;

-- List alert rules
CREATE OR REPLACE FUNCTION template.list_ai_alert_rules(
    p_active_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid, name text, keywords text[], channels text[],
    match_mode text, alert_type text, notify_roles text[],
    is_active boolean, created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT r.id, r.name::text, r.keywords, r.channels,
           r.match_mode::text, r.alert_type::text, r.notify_roles,
           r.is_active, r.created_at
    FROM template.ai_conversation_alert_rules r
    WHERE (NOT p_active_only OR r.is_active = true)
    ORDER BY r.created_at DESC;
END;
$function$;

-- Create alert rule
CREATE OR REPLACE FUNCTION template.create_ai_alert_rule(
    p_name text,
    p_keywords text[] DEFAULT '{}',
    p_channels text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    p_match_mode text DEFAULT 'any',
    p_alert_type text DEFAULT 'keyword',
    p_notify_roles text[] DEFAULT '{support_manager}',
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE v_id uuid;
BEGIN
    INSERT INTO template.ai_conversation_alert_rules
        (name, keywords, channels, match_mode, alert_type, notify_roles, created_by)
    VALUES (p_name, p_keywords, p_channels, p_match_mode, p_alert_type, p_notify_roles, p_created_by)
    RETURNING template.ai_conversation_alert_rules.id INTO v_id;
    RETURN v_id;
END;
$function$;

-- Update alert rule
CREATE OR REPLACE FUNCTION template.update_ai_alert_rule(
    p_rule_id uuid,
    p_name text DEFAULT NULL,
    p_keywords text[] DEFAULT NULL,
    p_channels text[] DEFAULT NULL,
    p_match_mode text DEFAULT NULL,
    p_alert_type text DEFAULT NULL,
    p_notify_roles text[] DEFAULT NULL,
    p_is_active boolean DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.ai_conversation_alert_rules
    SET name = COALESCE(p_name, name),
        keywords = COALESCE(p_keywords, keywords),
        channels = COALESCE(p_channels, channels),
        match_mode = COALESCE(p_match_mode, match_mode),
        alert_type = COALESCE(p_alert_type, alert_type),
        notify_roles = COALESCE(p_notify_roles, notify_roles),
        is_active = COALESCE(p_is_active, is_active)
    WHERE id = p_rule_id;
    RETURN FOUND;
END;
$function$;

-- Delete alert rule
CREATE OR REPLACE FUNCTION template.delete_ai_alert_rule(p_rule_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    DELETE FROM template.ai_conversation_alert_rules WHERE id = p_rule_id;
    RETURN FOUND;
END;
$function$;

-- Fire an alert (insert into history)
CREATE OR REPLACE FUNCTION template.fire_ai_alert(
    p_rule_id uuid,
    p_session_id uuid,
    p_contact_id uuid,
    p_channel text,
    p_alert_type text,
    p_title text,
    p_body text DEFAULT NULL,
    p_matched_keywords text[] DEFAULT '{}'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE v_id uuid;
BEGIN
    INSERT INTO template.ai_conversation_alerts
        (rule_id, session_id, contact_id, channel, alert_type, title, body, matched_keywords)
    VALUES (p_rule_id, p_session_id, p_contact_id, p_channel, p_alert_type, p_title, p_body, p_matched_keywords)
    RETURNING template.ai_conversation_alerts.id INTO v_id;
    RETURN v_id;
END;
$function$;

-- List recent alerts (for notification bell)
CREATE OR REPLACE FUNCTION template.list_ai_alerts(
    p_unread_only boolean DEFAULT false,
    p_limit integer DEFAULT 30
)
RETURNS TABLE(
    id uuid, rule_id uuid, session_id uuid, contact_id uuid,
    channel text, alert_type text, title text, body text,
    matched_keywords text[], is_read boolean,
    created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT a.id, a.rule_id, a.session_id, a.contact_id,
           a.channel::text, a.alert_type::text, a.title::text, a.body,
           a.matched_keywords, a.is_read, a.created_at
    FROM template.ai_conversation_alerts a
    WHERE (NOT p_unread_only OR a.is_read = false)
    ORDER BY a.created_at DESC
    LIMIT p_limit;
END;
$function$;

-- Mark alert as read
CREATE OR REPLACE FUNCTION template.mark_ai_alert_read(
    p_alert_id uuid,
    p_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.ai_conversation_alerts
    SET is_read = true, read_by = p_user_id, read_at = now()
    WHERE id = p_alert_id AND is_read = false;
    RETURN FOUND;
END;
$function$;

-- Mark all alerts as read
CREATE OR REPLACE FUNCTION template.mark_all_ai_alerts_read(
    p_user_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE v_count integer;
BEGIN
    UPDATE template.ai_conversation_alerts
    SET is_read = true, read_by = p_user_id, read_at = now()
    WHERE is_read = false;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;

-- Get unread alert count
CREATE OR REPLACE FUNCTION template.get_ai_unread_alert_count()
RETURNS bigint
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE v_count bigint;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM template.ai_conversation_alerts
    WHERE is_read = false;
    RETURN v_count;
END;
$function$;

-- Check message against keyword alert rules (called by webhooks)
CREATE OR REPLACE FUNCTION template.check_ai_keyword_alerts(
    p_session_id uuid,
    p_contact_id uuid,
    p_channel text,
    p_message_content text,
    p_contact_name text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_rule RECORD;
    v_matched text[];
    v_fired integer := 0;
    v_kw text;
    v_msg_lower text;
BEGIN
    v_msg_lower := lower(p_message_content);

    FOR v_rule IN
        SELECT * FROM template.ai_conversation_alert_rules
        WHERE is_active = true
        AND alert_type = 'keyword'
        AND (p_channel = ANY(channels) OR channels = '{whatsapp,messenger,instagram,telegram,tiktok}')
    LOOP
        v_matched := '{}';

        IF v_rule.match_mode = 'any' THEN
            FOREACH v_kw IN ARRAY v_rule.keywords LOOP
                IF v_msg_lower LIKE '%' || lower(v_kw) || '%' THEN
                    v_matched := array_append(v_matched, v_kw);
                END IF;
            END LOOP;
        ELSIF v_rule.match_mode = 'all' THEN
            v_matched := v_rule.keywords;
            FOREACH v_kw IN ARRAY v_rule.keywords LOOP
                IF v_msg_lower NOT LIKE '%' || lower(v_kw) || '%' THEN
                    v_matched := '{}';
                    EXIT;
                END IF;
            END LOOP;
        ELSIF v_rule.match_mode = 'exact' THEN
            FOREACH v_kw IN ARRAY v_rule.keywords LOOP
                IF v_msg_lower = lower(v_kw) THEN
                    v_matched := array_append(v_matched, v_kw);
                END IF;
            END LOOP;
        END IF;

        IF array_length(v_matched, 1) > 0 THEN
            PERFORM template.fire_ai_alert(
                v_rule.id, p_session_id, p_contact_id, p_channel,
                'keyword',
                'تنبيه كلمة مفتاحية: ' || v_rule.name,
                'رسالة من ' || COALESCE(p_contact_name, 'عميل') || ' تحتوي على: ' || array_to_string(v_matched, ', '),
                v_matched
            );
            v_fired := v_fired + 1;
        END IF;
    END LOOP;

    RETURN v_fired;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_ai_unread_count(p_tenant_id uuid, p_user_id uuid)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count bigint;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.get_ai_unread_count($1)', v_schema) INTO v_count USING p_user_id;
    RETURN COALESCE(v_count, 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_ai_conversation_read(p_tenant_id uuid, p_user_id uuid, p_session_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.mark_ai_conversation_read($1, $2)', v_schema) USING p_user_id, p_session_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_ai_alert_rules(p_tenant_id uuid, p_active_only boolean DEFAULT true)
RETURNS TABLE(id uuid, name text, keywords text[], channels text[], match_mode text, alert_type text, notify_roles text[], is_active boolean, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.list_ai_alert_rules($1)', v_schema) USING p_active_only;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_ai_alert_rule(
    p_tenant_id uuid, p_name text, p_keywords text[] DEFAULT '{}',
    p_channels text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    p_match_mode text DEFAULT 'any', p_alert_type text DEFAULT 'keyword',
    p_notify_roles text[] DEFAULT '{support_manager}', p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.create_ai_alert_rule($1,$2,$3,$4,$5,$6,$7)', v_schema)
    INTO v_id USING p_name, p_keywords, p_channels, p_match_mode, p_alert_type, p_notify_roles, p_created_by;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_ai_alert_rule(
    p_tenant_id uuid, p_rule_id uuid,
    p_name text DEFAULT NULL, p_keywords text[] DEFAULT NULL,
    p_channels text[] DEFAULT NULL, p_match_mode text DEFAULT NULL,
    p_alert_type text DEFAULT NULL, p_notify_roles text[] DEFAULT NULL,
    p_is_active boolean DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.update_ai_alert_rule($1,$2,$3,$4,$5,$6,$7,$8)', v_schema)
    INTO v_result USING p_rule_id, p_name, p_keywords, p_channels, p_match_mode, p_alert_type, p_notify_roles, p_is_active;
    RETURN COALESCE(v_result, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_ai_alert_rule(p_tenant_id uuid, p_rule_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.delete_ai_alert_rule($1)', v_schema) INTO v_result USING p_rule_id;
    RETURN COALESCE(v_result, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_ai_alerts(p_tenant_id uuid, p_unread_only boolean DEFAULT false, p_limit integer DEFAULT 30)
RETURNS TABLE(id uuid, rule_id uuid, session_id uuid, contact_id uuid, channel text, alert_type text, title text, body text, matched_keywords text[], is_read boolean, created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.list_ai_alerts($1, $2)', v_schema) USING p_unread_only, p_limit;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_ai_alert_read(p_tenant_id uuid, p_alert_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.mark_ai_alert_read($1, $2)', v_schema) INTO v_result USING p_alert_id, p_user_id;
    RETURN COALESCE(v_result, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_all_ai_alerts_read(p_tenant_id uuid, p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count integer;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.mark_all_ai_alerts_read($1)', v_schema) INTO v_count USING p_user_id;
    RETURN COALESCE(v_count, 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_ai_unread_alert_count(p_tenant_id uuid)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count bigint;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.get_ai_unread_alert_count()', v_schema) INTO v_count;
    RETURN COALESCE(v_count, 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.check_ai_keyword_alerts(
    p_tenant_id uuid, p_session_id uuid, p_contact_id uuid,
    p_channel text, p_message_content text, p_contact_name text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count integer;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.check_ai_keyword_alerts($1,$2,$3,$4,$5)', v_schema)
    INTO v_count USING p_session_id, p_contact_id, p_channel, p_message_content, p_contact_name;
    RETURN COALESCE(v_count, 0);
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.get_ai_unread_count(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_ai_conversation_read(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_ai_alert_rules(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_ai_alert_rule(uuid, text, text[], text[], text, text, text[], uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_ai_alert_rule(uuid, uuid, text, text[], text[], text, text, text[], boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_ai_alert_rule(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_ai_alerts(uuid, boolean, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_ai_alert_read(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_all_ai_alerts_read(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_ai_unread_alert_count(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.check_ai_keyword_alerts(uuid, uuid, uuid, text, text, text) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  AI CONVERSATION NOTIFICATIONS CREATED SUCCESSFULLY         ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables: ai_conversation_alert_rules,                       ║';
    RAISE NOTICE '║          ai_conversation_alerts,                            ║';
    RAISE NOTICE '║          ai_conversation_read_status                        ║';
    RAISE NOTICE '║  Template Functions: 11                                     ║';
    RAISE NOTICE '║  Public Wrappers: 11                                        ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
