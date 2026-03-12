-- =====================================================
-- WHATSAPP BUSINESS TEMPLATES - TABLES AND RPC FUNCTIONS
-- =====================================================
--
-- DROP EVERYTHING FIRST (for idempotent re-runs)
-- =====================================================

-- Drop public wrapper functions
DROP FUNCTION IF EXISTS public.sync_whatsapp_templates(uuid, jsonb) CASCADE;
DROP FUNCTION IF EXISTS public.get_whatsapp_templates(uuid, text, text, text, boolean) CASCADE;
DROP FUNCTION IF EXISTS public.get_whatsapp_template_by_name(uuid, text, text) CASCADE;
DROP FUNCTION IF EXISTS public.get_whatsapp_template_by_id(uuid, uuid) CASCADE;
DROP FUNCTION IF EXISTS public.toggle_whatsapp_template(uuid, uuid, boolean) CASCADE;
DROP FUNCTION IF EXISTS public.pin_whatsapp_template(uuid, uuid, boolean) CASCADE;
DROP FUNCTION IF EXISTS public.track_whatsapp_template_usage(uuid, uuid, uuid, uuid, text, text) CASCADE;
DROP FUNCTION IF EXISTS public.get_whatsapp_template_usage_stats(uuid, uuid, integer) CASCADE;

-- Drop template schema functions
DROP FUNCTION IF EXISTS template.sync_whatsapp_templates(jsonb) CASCADE;
DROP FUNCTION IF EXISTS template.get_whatsapp_templates(text, text, text, boolean) CASCADE;
DROP FUNCTION IF EXISTS template.get_whatsapp_template_by_name(text, text) CASCADE;
DROP FUNCTION IF EXISTS template.get_whatsapp_template_by_id(uuid) CASCADE;
DROP FUNCTION IF EXISTS template.toggle_whatsapp_template(uuid, boolean) CASCADE;
DROP FUNCTION IF EXISTS template.pin_whatsapp_template(uuid, boolean) CASCADE;
DROP FUNCTION IF EXISTS template.track_whatsapp_template_usage(uuid, uuid, uuid, text, text) CASCADE;
DROP FUNCTION IF EXISTS template.get_whatsapp_template_usage_stats(uuid, integer) CASCADE;

-- Drop tables (CASCADE drops indexes, triggers, and FK constraints automatically)
DROP TABLE IF EXISTS template.whatsapp_template_usage CASCADE;
DROP TABLE IF EXISTS template.whatsapp_templates CASCADE;

-- =====================================================
-- 
-- Purpose: Creates database objects for the WhatsApp Business Template
-- Management feature. Syncs Meta-approved message templates, provides
-- template selection for broadcasts and conversation takeover, and
-- tracks per-send usage for cost monitoring.
-- 
-- Spec: Doc/Feature_Integration_Guides/WHATSAPP_TEMPLATE_MANAGEMENT_PLAN.md
-- 
-- Dependencies:
--   - template schema must exist
--   - template.set_updated_at() trigger function must exist
--   - broadcasts table (for usage tracking FK)
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- WhatsApp Business Templates (synced from Meta Graph API)
CREATE TABLE IF NOT EXISTS template.whatsapp_templates (
    id uuid NOT NULL DEFAULT gen_random_uuid(),

    -- Meta template identifiers
    meta_template_id character varying(100) NOT NULL,
    name character varying(200) NOT NULL,

    -- Template content
    language character varying(10) NOT NULL DEFAULT 'ar',
    category character varying(30) NOT NULL,
    status character varying(30) NOT NULL DEFAULT 'PENDING',

    -- Components (header, body, footer, buttons) — raw from Meta
    components jsonb NOT NULL DEFAULT '[]'::jsonb,

    -- Parameter info (extracted from components)
    parameter_count integer DEFAULT 0,
    parameter_names jsonb DEFAULT '[]'::jsonb,

    -- Preview fields (extracted from components for quick display)
    body_text text,
    header_text text,
    header_format character varying(20),
    header_media_url text,
    footer_text text,
    example_values jsonb DEFAULT '[]'::jsonb,

    -- Quality & limits
    quality_score character varying(20),

    -- Usage counters (denormalized for fast display)
    total_sends integer DEFAULT 0,
    total_delivered integer DEFAULT 0,
    total_read integer DEFAULT 0,
    total_failed integer DEFAULT 0,
    last_used_at timestamp with time zone,

    -- Sync metadata
    last_synced_at timestamp with time zone DEFAULT now(),
    raw_meta_response jsonb,

    -- Local status
    is_active boolean DEFAULT true,
    is_pinned boolean DEFAULT false,

    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),

    CONSTRAINT whatsapp_templates_pkey PRIMARY KEY (id),
    CONSTRAINT whatsapp_templates_meta_id_lang UNIQUE (meta_template_id, language)
);

-- WhatsApp Template Usage (per-send tracking)
CREATE TABLE IF NOT EXISTS template.whatsapp_template_usage (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    template_id uuid NOT NULL REFERENCES template.whatsapp_templates(id),
    broadcast_id uuid,
    session_id uuid,
    recipient_phone character varying(20),
    status character varying(20) DEFAULT 'sent',
    error_message text,
    created_at timestamp with time zone DEFAULT now(),

    CONSTRAINT whatsapp_template_usage_pkey PRIMARY KEY (id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_name ON template.whatsapp_templates(name);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_status ON template.whatsapp_templates(status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_category ON template.whatsapp_templates(category);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_active ON template.whatsapp_templates(is_active, status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_synced ON template.whatsapp_templates(last_synced_at DESC);

CREATE INDEX IF NOT EXISTS idx_wa_template_usage_template ON template.whatsapp_template_usage(template_id);
CREATE INDEX IF NOT EXISTS idx_wa_template_usage_broadcast ON template.whatsapp_template_usage(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_wa_template_usage_created ON template.whatsapp_template_usage(created_at DESC);

-- Updated_at trigger
CREATE OR REPLACE TRIGGER set_whatsapp_templates_updated_at
    BEFORE UPDATE ON template.whatsapp_templates
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- Sync (upsert) templates from Meta API response
CREATE OR REPLACE FUNCTION template.sync_whatsapp_templates(p_templates jsonb)
RETURNS TABLE(
    synced_count integer,
    new_count integer,
    updated_count integer,
    removed_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_synced integer := 0;
    v_new integer := 0;
    v_updated integer := 0;
    v_removed integer := 0;
    v_tpl jsonb;
    v_existing_id uuid;
    v_body_text text;
    v_header_text text;
    v_header_format text;
    v_header_media_url text;
    v_footer_text text;
    v_param_count integer;
    v_param_names jsonb;
    v_example_values jsonb;
    v_comp jsonb;
    v_synced_ids uuid[] := ARRAY[]::uuid[];
BEGIN
    FOR v_tpl IN SELECT * FROM jsonb_array_elements(p_templates)
    LOOP
        -- Extract component data
        v_body_text := NULL;
        v_header_text := NULL;
        v_header_format := NULL;
        v_header_media_url := NULL;
        v_footer_text := NULL;
        v_param_count := 0;
        v_param_names := '[]'::jsonb;
        v_example_values := '[]'::jsonb;

        FOR v_comp IN SELECT * FROM jsonb_array_elements(COALESCE(v_tpl->'components', '[]'::jsonb))
        LOOP
            CASE v_comp->>'type'
                WHEN 'HEADER' THEN
                    v_header_format := v_comp->>'format';
                    IF v_header_format = 'TEXT' THEN
                        v_header_text := v_comp->>'text';
                    END IF;
                    IF v_comp->'example'->'header_handle' IS NOT NULL THEN
                        v_header_media_url := v_comp->'example'->'header_handle'->>0;
                    END IF;
                WHEN 'BODY' THEN
                    v_body_text := v_comp->>'text';
                    -- Count parameters {{1}}, {{2}}, etc.
                    IF v_body_text IS NOT NULL THEN
                        SELECT COUNT(*)::integer INTO v_param_count
                        FROM regexp_matches(v_body_text, '\{\{(\d+)\}\}', 'g');
                    END IF;
                    -- Extract example values if available
                    IF v_comp->'example'->'body_text' IS NOT NULL
                       AND jsonb_array_length(v_comp->'example'->'body_text') > 0 THEN
                        v_example_values := v_comp->'example'->'body_text'->0;
                    END IF;
                WHEN 'FOOTER' THEN
                    v_footer_text := v_comp->>'text';
                ELSE
                    NULL;
            END CASE;
        END LOOP;

        -- Check if header has parameters too
        IF v_header_text IS NOT NULL THEN
            DECLARE
                v_header_param_count integer;
            BEGIN
                SELECT COUNT(*)::integer INTO v_header_param_count
                FROM regexp_matches(v_header_text, '\{\{(\d+)\}\}', 'g');
                v_param_count := v_param_count + v_header_param_count;
            END;
        END IF;

        -- Upsert
        SELECT id INTO v_existing_id
        FROM template.whatsapp_templates
        WHERE meta_template_id = (v_tpl->>'id')
          AND language = (v_tpl->>'language');

        IF v_existing_id IS NOT NULL THEN
            -- Update existing
            UPDATE template.whatsapp_templates SET
                name = v_tpl->>'name',
                category = COALESCE(v_tpl->>'category', category),
                status = COALESCE(v_tpl->>'status', status),
                components = COALESCE(v_tpl->'components', components),
                parameter_count = v_param_count,
                body_text = v_body_text,
                header_text = v_header_text,
                header_format = v_header_format,
                header_media_url = v_header_media_url,
                footer_text = v_footer_text,
                example_values = v_example_values,
                quality_score = COALESCE(v_tpl->'quality_score'->>'score', quality_score),
                last_synced_at = now(),
                raw_meta_response = v_tpl
            WHERE id = v_existing_id;
            v_updated := v_updated + 1;
            v_synced_ids := array_append(v_synced_ids, v_existing_id);
        ELSE
            -- Insert new
            INSERT INTO template.whatsapp_templates (
                meta_template_id, name, language, category, status,
                components, parameter_count, parameter_names,
                body_text, header_text, header_format, header_media_url,
                footer_text, example_values, quality_score,
                last_synced_at, raw_meta_response
            ) VALUES (
                v_tpl->>'id', v_tpl->>'name', v_tpl->>'language',
                COALESCE(v_tpl->>'category', 'UTILITY'),
                COALESCE(v_tpl->>'status', 'PENDING'),
                COALESCE(v_tpl->'components', '[]'::jsonb),
                v_param_count, v_param_names,
                v_body_text, v_header_text, v_header_format, v_header_media_url,
                v_footer_text, v_example_values,
                v_tpl->'quality_score'->>'score',
                now(), v_tpl
            )
            RETURNING id INTO v_existing_id;
            v_new := v_new + 1;
            v_synced_ids := array_append(v_synced_ids, v_existing_id);
        END IF;

        v_synced := v_synced + 1;
    END LOOP;

    -- Mark templates not in this sync as potentially removed from Meta
    -- (Don't delete — just update synced_at to track staleness)
    -- Templates that were in Meta but are no longer returned may have been deleted
    UPDATE template.whatsapp_templates
    SET status = 'DISABLED'
    WHERE id != ALL(v_synced_ids)
      AND last_synced_at < now() - interval '1 minute'
      AND status NOT IN ('DISABLED', 'REJECTED');
    GET DIAGNOSTICS v_removed = ROW_COUNT;

    RETURN QUERY SELECT v_synced, v_new, v_updated, v_removed;
END;
$function$;

-- List templates with filters
CREATE OR REPLACE FUNCTION template.get_whatsapp_templates(
    p_status text DEFAULT NULL,
    p_category text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_active_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid,
    meta_template_id text,
    name text,
    language text,
    category text,
    status text,
    components jsonb,
    parameter_count integer,
    parameter_names jsonb,
    body_text text,
    header_text text,
    header_format text,
    footer_text text,
    example_values jsonb,
    quality_score text,
    total_sends integer,
    total_delivered integer,
    total_read integer,
    total_failed integer,
    last_used_at timestamptz,
    last_synced_at timestamptz,
    is_active boolean,
    is_pinned boolean,
    created_at timestamptz,
    updated_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        wt.id,
        wt.meta_template_id::text,
        wt.name::text,
        wt.language::text,
        wt.category::text,
        wt.status::text,
        wt.components,
        wt.parameter_count,
        wt.parameter_names,
        wt.body_text,
        wt.header_text,
        wt.header_format::text,
        wt.footer_text,
        wt.example_values,
        wt.quality_score::text,
        wt.total_sends,
        wt.total_delivered,
        wt.total_read,
        wt.total_failed,
        wt.last_used_at,
        wt.last_synced_at,
        wt.is_active,
        wt.is_pinned,
        wt.created_at,
        wt.updated_at
    FROM template.whatsapp_templates wt
    WHERE
        (NOT p_active_only OR wt.is_active = true)
        AND (p_status IS NULL OR wt.status = p_status)
        AND (p_category IS NULL OR wt.category = p_category)
        AND (p_search IS NULL OR p_search = '' OR
            wt.name ILIKE '%' || p_search || '%' OR
            wt.body_text ILIKE '%' || p_search || '%')
    ORDER BY wt.is_pinned DESC NULLS LAST, wt.name ASC, wt.language ASC;
END;
$function$;

-- Get single template by name + language
CREATE OR REPLACE FUNCTION template.get_whatsapp_template_by_name(
    p_name text,
    p_language text DEFAULT 'ar'
)
RETURNS TABLE(
    id uuid,
    meta_template_id text,
    name text,
    language text,
    category text,
    status text,
    components jsonb,
    parameter_count integer,
    parameter_names jsonb,
    body_text text,
    header_text text,
    header_format text,
    footer_text text,
    example_values jsonb,
    quality_score text,
    is_active boolean
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        wt.id,
        wt.meta_template_id::text,
        wt.name::text,
        wt.language::text,
        wt.category::text,
        wt.status::text,
        wt.components,
        wt.parameter_count,
        wt.parameter_names,
        wt.body_text,
        wt.header_text,
        wt.header_format::text,
        wt.footer_text,
        wt.example_values,
        wt.quality_score::text,
        wt.is_active
    FROM template.whatsapp_templates wt
    WHERE wt.name = p_name AND wt.language = p_language
    LIMIT 1;
END;
$function$;

-- Get single template by ID
CREATE OR REPLACE FUNCTION template.get_whatsapp_template_by_id(p_template_id uuid)
RETURNS TABLE(
    id uuid,
    meta_template_id text,
    name text,
    language text,
    category text,
    status text,
    components jsonb,
    parameter_count integer,
    parameter_names jsonb,
    body_text text,
    header_text text,
    header_format text,
    header_media_url text,
    footer_text text,
    example_values jsonb,
    quality_score text,
    total_sends integer,
    total_delivered integer,
    total_read integer,
    total_failed integer,
    last_used_at timestamptz,
    last_synced_at timestamptz,
    raw_meta_response jsonb,
    is_active boolean,
    is_pinned boolean,
    created_at timestamptz,
    updated_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        wt.id,
        wt.meta_template_id::text,
        wt.name::text,
        wt.language::text,
        wt.category::text,
        wt.status::text,
        wt.components,
        wt.parameter_count,
        wt.parameter_names,
        wt.body_text,
        wt.header_text,
        wt.header_format::text,
        wt.header_media_url,
        wt.footer_text,
        wt.example_values,
        wt.quality_score::text,
        wt.total_sends,
        wt.total_delivered,
        wt.total_read,
        wt.total_failed,
        wt.last_used_at,
        wt.last_synced_at,
        wt.raw_meta_response,
        wt.is_active,
        wt.is_pinned,
        wt.created_at,
        wt.updated_at
    FROM template.whatsapp_templates wt
    WHERE wt.id = p_template_id;
END;
$function$;

-- Toggle template active status
CREATE OR REPLACE FUNCTION template.toggle_whatsapp_template(
    p_template_id uuid,
    p_is_active boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.whatsapp_templates
    SET is_active = p_is_active
    WHERE id = p_template_id;
    RETURN FOUND;
END;
$function$;

-- Toggle template pinned status
CREATE OR REPLACE FUNCTION template.pin_whatsapp_template(
    p_template_id uuid,
    p_is_pinned boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.whatsapp_templates
    SET is_pinned = p_is_pinned
    WHERE id = p_template_id;
    RETURN FOUND;
END;
$function$;

-- Track template usage
CREATE OR REPLACE FUNCTION template.track_whatsapp_template_usage(
    p_template_id uuid,
    p_broadcast_id uuid DEFAULT NULL,
    p_session_id uuid DEFAULT NULL,
    p_phone text DEFAULT NULL,
    p_status text DEFAULT 'sent'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id uuid;
BEGIN
    INSERT INTO template.whatsapp_template_usage (
        template_id, broadcast_id, session_id, recipient_phone, status
    ) VALUES (
        p_template_id, p_broadcast_id, p_session_id, p_phone, p_status
    )
    RETURNING id INTO v_id;

    -- Update denormalized counters on the template
    UPDATE template.whatsapp_templates
    SET
        total_sends = total_sends + CASE WHEN p_status = 'sent' THEN 1 ELSE 0 END,
        total_delivered = total_delivered + CASE WHEN p_status = 'delivered' THEN 1 ELSE 0 END,
        total_read = total_read + CASE WHEN p_status = 'read' THEN 1 ELSE 0 END,
        total_failed = total_failed + CASE WHEN p_status = 'failed' THEN 1 ELSE 0 END,
        last_used_at = now()
    WHERE id = p_template_id;

    RETURN v_id;
END;
$function$;

-- Get template usage stats for a specific template
CREATE OR REPLACE FUNCTION template.get_whatsapp_template_usage_stats(
    p_template_id uuid,
    p_days integer DEFAULT 30
)
RETURNS TABLE(
    usage_date date,
    sent_count bigint,
    delivered_count bigint,
    read_count bigint,
    failed_count bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        d.dt::date AS usage_date,
        COALESCE(SUM(CASE WHEN u.status = 'sent' THEN 1 ELSE 0 END), 0)::bigint AS sent_count,
        COALESCE(SUM(CASE WHEN u.status = 'delivered' THEN 1 ELSE 0 END), 0)::bigint AS delivered_count,
        COALESCE(SUM(CASE WHEN u.status = 'read' THEN 1 ELSE 0 END), 0)::bigint AS read_count,
        COALESCE(SUM(CASE WHEN u.status = 'failed' THEN 1 ELSE 0 END), 0)::bigint AS failed_count
    FROM generate_series(
        (now() - (p_days || ' days')::interval)::date,
        now()::date,
        '1 day'::interval
    ) AS d(dt)
    LEFT JOIN template.whatsapp_template_usage u
        ON u.template_id = p_template_id
        AND u.created_at::date = d.dt::date
    GROUP BY d.dt
    ORDER BY d.dt;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper: sync_whatsapp_templates
CREATE OR REPLACE FUNCTION public.sync_whatsapp_templates(
    p_tenant_id uuid,
    p_templates jsonb
)
RETURNS TABLE(synced_count integer, new_count integer, updated_count integer, removed_count integer)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.sync_whatsapp_templates($1)', v_schema
    ) USING p_templates;
END;
$function$;

-- Public wrapper: get_whatsapp_templates
CREATE OR REPLACE FUNCTION public.get_whatsapp_templates(
    p_tenant_id uuid,
    p_status text DEFAULT NULL,
    p_category text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_active_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid, meta_template_id text, name text, language text,
    category text, status text, components jsonb,
    parameter_count integer, parameter_names jsonb,
    body_text text, header_text text, header_format text, footer_text text,
    example_values jsonb, quality_score text,
    total_sends integer, total_delivered integer, total_read integer, total_failed integer,
    last_used_at timestamptz, last_synced_at timestamptz,
    is_active boolean, is_pinned boolean, created_at timestamptz, updated_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_whatsapp_templates($1, $2, $3, $4)', v_schema
    ) USING p_status, p_category, p_search, p_active_only;
END;
$function$;

-- Public wrapper: get_whatsapp_template_by_name
CREATE OR REPLACE FUNCTION public.get_whatsapp_template_by_name(
    p_tenant_id uuid,
    p_name text,
    p_language text DEFAULT 'ar'
)
RETURNS TABLE(
    id uuid, meta_template_id text, name text, language text,
    category text, status text, components jsonb,
    parameter_count integer, parameter_names jsonb,
    body_text text, header_text text, header_format text, footer_text text,
    example_values jsonb, quality_score text, is_active boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_whatsapp_template_by_name($1, $2)', v_schema
    ) USING p_name, p_language;
END;
$function$;

-- Public wrapper: get_whatsapp_template_by_id
CREATE OR REPLACE FUNCTION public.get_whatsapp_template_by_id(
    p_tenant_id uuid,
    p_template_id uuid
)
RETURNS TABLE(
    id uuid, meta_template_id text, name text, language text,
    category text, status text, components jsonb,
    parameter_count integer, parameter_names jsonb,
    body_text text, header_text text, header_format text, header_media_url text,
    footer_text text, example_values jsonb, quality_score text,
    total_sends integer, total_delivered integer, total_read integer, total_failed integer,
    last_used_at timestamptz, last_synced_at timestamptz,
    raw_meta_response jsonb, is_active boolean, is_pinned boolean,
    created_at timestamptz, updated_at timestamptz
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_whatsapp_template_by_id($1)', v_schema
    ) USING p_template_id;
END;
$function$;

-- Public wrapper: toggle_whatsapp_template
CREATE OR REPLACE FUNCTION public.toggle_whatsapp_template(
    p_tenant_id uuid,
    p_template_id uuid,
    p_is_active boolean
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.toggle_whatsapp_template($1, $2)', v_schema)
    INTO v_result USING p_template_id, p_is_active;
    RETURN COALESCE(v_result, false);
END;
$function$;

-- Public wrapper: pin_whatsapp_template
CREATE OR REPLACE FUNCTION public.pin_whatsapp_template(
    p_tenant_id uuid,
    p_template_id uuid,
    p_is_pinned boolean
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.pin_whatsapp_template($1, $2)', v_schema)
    INTO v_result USING p_template_id, p_is_pinned;
    RETURN COALESCE(v_result, false);
END;
$function$;

-- Public wrapper: track_whatsapp_template_usage
CREATE OR REPLACE FUNCTION public.track_whatsapp_template_usage(
    p_tenant_id uuid,
    p_template_id uuid,
    p_broadcast_id uuid DEFAULT NULL,
    p_session_id uuid DEFAULT NULL,
    p_phone text DEFAULT NULL,
    p_status text DEFAULT 'sent'
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.track_whatsapp_template_usage($1, $2, $3, $4, $5)', v_schema)
    INTO v_id USING p_template_id, p_broadcast_id, p_session_id, p_phone, p_status;
    RETURN v_id;
END;
$function$;

-- Public wrapper: get_whatsapp_template_usage_stats
CREATE OR REPLACE FUNCTION public.get_whatsapp_template_usage_stats(
    p_tenant_id uuid,
    p_template_id uuid,
    p_days integer DEFAULT 30
)
RETURNS TABLE(usage_date date, sent_count bigint, delivered_count bigint, read_count bigint, failed_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_whatsapp_template_usage_stats($1, $2)', v_schema
    ) USING p_template_id, p_days;
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.sync_whatsapp_templates(uuid, jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_templates(uuid, text, text, text, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_template_by_name(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_template_by_id(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.toggle_whatsapp_template(uuid, uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.pin_whatsapp_template(uuid, uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.track_whatsapp_template_usage(uuid, uuid, uuid, uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_whatsapp_template_usage_stats(uuid, uuid, integer) TO authenticated, service_role;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  WHATSAPP BUSINESS TEMPLATES CREATED SUCCESSFULLY           ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables: whatsapp_templates, whatsapp_template_usage        ║';
    RAISE NOTICE '║  Template Functions: 7 (sync, list, get, toggle, track,     ║';
    RAISE NOTICE '║                        usage stats, get by name)            ║';
    RAISE NOTICE '║  Public Wrappers: 7                                         ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
