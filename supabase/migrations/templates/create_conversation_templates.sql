-- =====================================================
-- CONVERSATION TEMPLATES - TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates database objects for the Conversation Templates feature
-- that allows managers to use pre-written response templates during
-- conversation takeover from the AI assistant.
-- 
-- Spec: Doc/Feature_Integration_Guides/CONVERSATION_TEMPLATES_SPEC.md
-- 
-- Dependencies:
--   - create_unified_chat_management.sql (unified conversations)
-- =====================================================

-- =====================================================
-- TEMPLATE SCHEMA TABLES
-- =====================================================

-- Template Categories
CREATE TABLE IF NOT EXISTS template.conversation_template_categories (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name character varying(100) NOT NULL,
    name_en character varying(100),
    icon character varying(50),
    color character varying(30),
    sort_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT conversation_template_categories_pkey PRIMARY KEY (id)
);

-- Conversation Templates
CREATE TABLE IF NOT EXISTS template.conversation_templates (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    name character varying(200) NOT NULL,
    content text NOT NULL,
    content_en text,
    category_id uuid REFERENCES template.conversation_template_categories(id) ON DELETE SET NULL,
    tags text[] DEFAULT '{}',
    platforms text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    shortcut character varying(50),
    variables text[] DEFAULT '{}',
    use_count integer DEFAULT 0,
    last_used_at timestamp with time zone,
    is_active boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT conversation_templates_pkey PRIMARY KEY (id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_conv_templates_category ON template.conversation_templates(category_id);
CREATE INDEX IF NOT EXISTS idx_conv_templates_active ON template.conversation_templates(is_active);
CREATE INDEX IF NOT EXISTS idx_conv_templates_shortcut ON template.conversation_templates(shortcut);
CREATE INDEX IF NOT EXISTS idx_conv_templates_platforms ON template.conversation_templates USING gin(platforms);
CREATE INDEX IF NOT EXISTS idx_conv_templates_tags ON template.conversation_templates USING gin(tags);
CREATE INDEX IF NOT EXISTS idx_conv_templates_use_count ON template.conversation_templates(use_count DESC);
CREATE INDEX IF NOT EXISTS idx_conv_template_categories_active ON template.conversation_template_categories(is_active);

-- Updated_at trigger
CREATE OR REPLACE TRIGGER set_conv_templates_updated_at
    BEFORE UPDATE ON template.conversation_templates
    FOR EACH ROW
    EXECUTE FUNCTION template.set_updated_at();

-- =====================================================
-- TEMPLATE SCHEMA FUNCTIONS
-- =====================================================

-- List templates with filtering
CREATE OR REPLACE FUNCTION template.list_conversation_templates(
    p_category_id uuid DEFAULT NULL,
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_active_only boolean DEFAULT true,
    p_limit integer DEFAULT 100
)
RETURNS TABLE(
    id uuid,
    name text,
    content text,
    content_en text,
    category_id uuid,
    category_name text,
    category_icon text,
    category_color text,
    tags text[],
    platforms text[],
    shortcut text,
    variables text[],
    use_count integer,
    last_used_at timestamptz,
    is_active boolean,
    sort_order integer,
    created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        ct.id,
        ct.name::text,
        ct.content,
        ct.content_en,
        ct.category_id,
        COALESCE(cat.name, '')::text AS category_name,
        cat.icon::text AS category_icon,
        cat.color::text AS category_color,
        ct.tags,
        ct.platforms,
        ct.shortcut::text,
        ct.variables,
        ct.use_count,
        ct.last_used_at,
        ct.is_active,
        ct.sort_order,
        ct.created_at
    FROM template.conversation_templates ct
    LEFT JOIN template.conversation_template_categories cat ON ct.category_id = cat.id
    WHERE
        (NOT p_active_only OR ct.is_active = true)
        AND (p_category_id IS NULL OR ct.category_id = p_category_id)
        AND (p_platform IS NULL OR p_platform = ANY(ct.platforms))
        AND (p_search IS NULL OR p_search = '' OR
            ct.name ILIKE '%' || p_search || '%' OR
            ct.content ILIKE '%' || p_search || '%' OR
            ct.shortcut ILIKE '%' || p_search || '%' OR
            p_search = ANY(ct.tags)
        )
    ORDER BY ct.sort_order ASC, ct.use_count DESC, ct.name ASC
    LIMIT p_limit;
END;
$function$;

-- Get single template
CREATE OR REPLACE FUNCTION template.get_conversation_template(p_template_id uuid)
RETURNS TABLE(
    id uuid,
    name text,
    content text,
    content_en text,
    category_id uuid,
    category_name text,
    tags text[],
    platforms text[],
    shortcut text,
    variables text[],
    use_count integer,
    is_active boolean,
    sort_order integer,
    created_by uuid,
    created_at timestamptz,
    updated_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        ct.id, ct.name::text, ct.content, ct.content_en, ct.category_id,
        COALESCE(cat.name, '')::text,
        ct.tags, ct.platforms, ct.shortcut::text, ct.variables,
        ct.use_count, ct.is_active, ct.sort_order, ct.created_by,
        ct.created_at, ct.updated_at
    FROM template.conversation_templates ct
    LEFT JOIN template.conversation_template_categories cat ON ct.category_id = cat.id
    WHERE ct.id = p_template_id;
END;
$function$;

-- Create template
CREATE OR REPLACE FUNCTION template.create_conversation_template(
    p_name text,
    p_content text,
    p_content_en text DEFAULT NULL,
    p_category_id uuid DEFAULT NULL,
    p_tags text[] DEFAULT '{}',
    p_platforms text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    p_shortcut text DEFAULT NULL,
    p_variables text[] DEFAULT '{}',
    p_sort_order integer DEFAULT 0,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id uuid;
BEGIN
    INSERT INTO template.conversation_templates (
        name, content, content_en, category_id, tags, platforms,
        shortcut, variables, sort_order, created_by
    ) VALUES (
        p_name, p_content, p_content_en, p_category_id, p_tags, p_platforms,
        p_shortcut, p_variables, p_sort_order, p_created_by
    )
    RETURNING template.conversation_templates.id INTO v_id;
    RETURN v_id;
END;
$function$;

-- Update template
CREATE OR REPLACE FUNCTION template.update_conversation_template(
    p_template_id uuid,
    p_name text DEFAULT NULL,
    p_content text DEFAULT NULL,
    p_content_en text DEFAULT NULL,
    p_category_id uuid DEFAULT NULL,
    p_tags text[] DEFAULT NULL,
    p_platforms text[] DEFAULT NULL,
    p_shortcut text DEFAULT NULL,
    p_variables text[] DEFAULT NULL,
    p_is_active boolean DEFAULT NULL,
    p_sort_order integer DEFAULT NULL,
    p_updated_by uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.conversation_templates
    SET
        name = COALESCE(p_name, name),
        content = COALESCE(p_content, content),
        content_en = COALESCE(p_content_en, content_en),
        category_id = COALESCE(p_category_id, category_id),
        tags = COALESCE(p_tags, tags),
        platforms = COALESCE(p_platforms, platforms),
        shortcut = COALESCE(p_shortcut, shortcut),
        variables = COALESCE(p_variables, variables),
        is_active = COALESCE(p_is_active, is_active),
        sort_order = COALESCE(p_sort_order, sort_order),
        updated_by = COALESCE(p_updated_by, updated_by)
    WHERE id = p_template_id;
    RETURN FOUND;
END;
$function$;

-- Delete template (soft delete)
CREATE OR REPLACE FUNCTION template.delete_conversation_template(p_template_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.conversation_templates
    SET is_active = false
    WHERE id = p_template_id;
    RETURN FOUND;
END;
$function$;

-- Use template: increment counter, return rendered content
CREATE OR REPLACE FUNCTION template.use_conversation_template(p_template_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_content text;
BEGIN
    UPDATE template.conversation_templates
    SET use_count = use_count + 1, last_used_at = now()
    WHERE id = p_template_id AND is_active = true
    RETURNING content INTO v_content;
    RETURN v_content;
END;
$function$;

-- List categories
CREATE OR REPLACE FUNCTION template.list_template_categories(
    p_active_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid,
    name text,
    name_en text,
    icon text,
    color text,
    sort_order integer,
    is_active boolean,
    template_count bigint
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        cat.id,
        cat.name::text,
        cat.name_en::text,
        cat.icon::text,
        cat.color::text,
        cat.sort_order,
        cat.is_active,
        (SELECT COUNT(*) FROM template.conversation_templates ct
         WHERE ct.category_id = cat.id AND ct.is_active = true) AS template_count
    FROM template.conversation_template_categories cat
    WHERE (NOT p_active_only OR cat.is_active = true)
    ORDER BY cat.sort_order ASC, cat.name ASC;
END;
$function$;

-- Create category
CREATE OR REPLACE FUNCTION template.create_template_category(
    p_name text,
    p_name_en text DEFAULT NULL,
    p_icon text DEFAULT NULL,
    p_color text DEFAULT NULL,
    p_sort_order integer DEFAULT 0
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id uuid;
BEGIN
    INSERT INTO template.conversation_template_categories (name, name_en, icon, color, sort_order)
    VALUES (p_name, p_name_en, p_icon, p_color, p_sort_order)
    RETURNING template.conversation_template_categories.id INTO v_id;
    RETURN v_id;
END;
$function$;

-- Update category
CREATE OR REPLACE FUNCTION template.update_template_category(
    p_category_id uuid,
    p_name text DEFAULT NULL,
    p_name_en text DEFAULT NULL,
    p_icon text DEFAULT NULL,
    p_color text DEFAULT NULL,
    p_sort_order integer DEFAULT NULL,
    p_is_active boolean DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.conversation_template_categories
    SET
        name = COALESCE(p_name, name),
        name_en = COALESCE(p_name_en, name_en),
        icon = COALESCE(p_icon, icon),
        color = COALESCE(p_color, color),
        sort_order = COALESCE(p_sort_order, sort_order),
        is_active = COALESCE(p_is_active, is_active)
    WHERE id = p_category_id;
    RETURN FOUND;
END;
$function$;

-- Delete category (soft delete)
CREATE OR REPLACE FUNCTION template.delete_template_category(p_category_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    UPDATE template.conversation_template_categories SET is_active = false WHERE id = p_category_id;
    -- Unlink templates from this category
    UPDATE template.conversation_templates SET category_id = NULL WHERE category_id = p_category_id;
    RETURN FOUND;
END;
$function$;

-- =====================================================
-- PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

CREATE OR REPLACE FUNCTION public.list_conversation_templates(
    p_tenant_id uuid,
    p_category_id uuid DEFAULT NULL,
    p_platform text DEFAULT NULL,
    p_search text DEFAULT NULL,
    p_active_only boolean DEFAULT true,
    p_limit integer DEFAULT 100
)
RETURNS TABLE(
    id uuid, name text, content text, content_en text,
    category_id uuid, category_name text, category_icon text, category_color text,
    tags text[], platforms text[], shortcut text, variables text[],
    use_count integer, last_used_at timestamptz, is_active boolean,
    sort_order integer, created_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.list_conversation_templates($1, $2, $3, $4, $5)',
        v_schema
    ) USING p_category_id, p_platform, p_search, p_active_only, p_limit;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_conversation_template(
    p_tenant_id uuid, p_template_id uuid
)
RETURNS TABLE(
    id uuid, name text, content text, content_en text,
    category_id uuid, category_name text,
    tags text[], platforms text[], shortcut text, variables text[],
    use_count integer, is_active boolean, sort_order integer,
    created_by uuid, created_at timestamptz, updated_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_conversation_template($1)', v_schema
    ) USING p_template_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_conversation_template(
    p_tenant_id uuid,
    p_name text, p_content text, p_content_en text DEFAULT NULL,
    p_category_id uuid DEFAULT NULL, p_tags text[] DEFAULT '{}',
    p_platforms text[] DEFAULT '{whatsapp,messenger,instagram,telegram,tiktok}',
    p_shortcut text DEFAULT NULL, p_variables text[] DEFAULT '{}',
    p_sort_order integer DEFAULT 0, p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_conversation_template($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', v_schema
    ) INTO v_id
    USING p_name, p_content, p_content_en, p_category_id, p_tags,
          p_platforms, p_shortcut, p_variables, p_sort_order, p_created_by;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_conversation_template(
    p_tenant_id uuid, p_template_id uuid,
    p_name text DEFAULT NULL, p_content text DEFAULT NULL,
    p_content_en text DEFAULT NULL, p_category_id uuid DEFAULT NULL,
    p_tags text[] DEFAULT NULL, p_platforms text[] DEFAULT NULL,
    p_shortcut text DEFAULT NULL, p_variables text[] DEFAULT NULL,
    p_is_active boolean DEFAULT NULL, p_sort_order integer DEFAULT NULL,
    p_updated_by uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.update_conversation_template($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', v_schema
    ) INTO v_result
    USING p_template_id, p_name, p_content, p_content_en, p_category_id,
          p_tags, p_platforms, p_shortcut, p_variables, p_is_active, p_sort_order, p_updated_by;
    RETURN COALESCE(v_result, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_conversation_template(
    p_tenant_id uuid, p_template_id uuid
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.delete_conversation_template($1)', v_schema)
    INTO v_result USING p_template_id;
    RETURN COALESCE(v_result, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.use_conversation_template(
    p_tenant_id uuid, p_template_id uuid
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_content text;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.use_conversation_template($1)', v_schema)
    INTO v_content USING p_template_id;
    RETURN v_content;
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_template_categories(
    p_tenant_id uuid, p_active_only boolean DEFAULT true
)
RETURNS TABLE(id uuid, name text, name_en text, icon text, color text, sort_order integer, is_active boolean, template_count bigint)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format('SELECT * FROM %I.list_template_categories($1)', v_schema)
    USING p_active_only;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_template_category(
    p_tenant_id uuid, p_name text, p_name_en text DEFAULT NULL,
    p_icon text DEFAULT NULL, p_color text DEFAULT NULL, p_sort_order integer DEFAULT 0
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.create_template_category($1,$2,$3,$4,$5)', v_schema)
    INTO v_id USING p_name, p_name_en, p_icon, p_color, p_sort_order;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_template_category(
    p_tenant_id uuid, p_category_id uuid,
    p_name text DEFAULT NULL, p_name_en text DEFAULT NULL,
    p_icon text DEFAULT NULL, p_color text DEFAULT NULL,
    p_sort_order integer DEFAULT NULL, p_is_active boolean DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.update_template_category($1,$2,$3,$4,$5,$6,$7)', v_schema)
    INTO v_result USING p_category_id, p_name, p_name_en, p_icon, p_color, p_sort_order, p_is_active;
    RETURN COALESCE(v_result, false);
END;
$function$;

CREATE OR REPLACE FUNCTION public.delete_template_category(
    p_tenant_id uuid, p_category_id uuid
)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_result boolean;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format('SELECT %I.delete_template_category($1)', v_schema)
    INTO v_result USING p_category_id;
    RETURN COALESCE(v_result, false);
END;
$function$;

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.list_conversation_templates(uuid, uuid, text, text, boolean, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_conversation_template(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_conversation_template(uuid, text, text, text, uuid, text[], text[], text, text[], integer, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_conversation_template(uuid, uuid, text, text, text, uuid, text[], text[], text, text[], boolean, integer, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_conversation_template(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.use_conversation_template(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_template_categories(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_template_category(uuid, text, text, text, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_template_category(uuid, uuid, text, text, text, text, integer, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.delete_template_category(uuid, uuid) TO authenticated, service_role;

-- =====================================================
-- SEED DEFAULT CATEGORIES
-- =====================================================

INSERT INTO template.conversation_template_categories (name, name_en, icon, color, sort_order) VALUES
    ('ترحيب', 'Welcome', 'hand', 'blue', 1),
    ('دعم فني', 'Technical Support', 'wrench', 'amber', 2),
    ('معلومات', 'Information', 'info', 'sky', 3),
    ('تصعيد', 'Escalation', 'alert-triangle', 'red', 4),
    ('إغلاق', 'Closing', 'check-circle', 'green', 5),
    ('متابعة', 'Follow-up', 'clock', 'purple', 6)
ON CONFLICT DO NOTHING;

-- Seed default templates
DO $$
DECLARE
    v_welcome_id uuid;
    v_support_id uuid;
    v_closing_id uuid;
    v_escalation_id uuid;
BEGIN
    SELECT id INTO v_welcome_id FROM template.conversation_template_categories WHERE name = 'ترحيب' LIMIT 1;
    SELECT id INTO v_support_id FROM template.conversation_template_categories WHERE name = 'دعم فني' LIMIT 1;
    SELECT id INTO v_closing_id FROM template.conversation_template_categories WHERE name = 'إغلاق' LIMIT 1;
    SELECT id INTO v_escalation_id FROM template.conversation_template_categories WHERE name = 'تصعيد' LIMIT 1;

    -- Welcome templates
    INSERT INTO template.conversation_templates (name, content, content_en, category_id, shortcut, variables, tags) VALUES
    ('رسالة ترحيب', 'مرحباً {{customer_name}}! أنا {{agent_name}} من فريق الدعم. سأتولى محادثتك من هنا. كيف يمكنني مساعدتك اليوم؟',
     'Hello {{customer_name}}! I''m {{agent_name}} from the support team. I''ll be taking over this conversation. How can I help you today?',
     v_welcome_id, '/hello', '{customer_name,agent_name}', '{ترحيب,تحية}'),

    ('شكر على التواصل', 'شكراً لتواصلك معنا {{customer_name}}. سنقوم بمراجعة طلبك والرد عليك في أقرب وقت ممكن.',
     'Thank you for reaching out {{customer_name}}. We will review your request and get back to you as soon as possible.',
     v_welcome_id, '/thanks', '{customer_name}', '{شكر,تواصل}')
    ON CONFLICT DO NOTHING;

    -- Support templates
    INSERT INTO template.conversation_templates (name, content, content_en, category_id, shortcut, variables, tags) VALUES
    ('طلب معلومات إضافية', 'شكراً {{customer_name}}. لنتمكن من مساعدتك بشكل أفضل، هل يمكنك تزويدنا بالمعلومات التالية:
1. وصف المشكلة بالتفصيل
2. متى بدأت المشكلة
3. أي لقطات شاشة إن وجدت',
     'Thank you {{customer_name}}. To better assist you, could you please provide:
1. Detailed description of the issue
2. When the issue started
3. Any screenshots if available',
     v_support_id, '/moreinfo', '{customer_name}', '{دعم,معلومات}'),

    ('تأكيد استلام الطلب', 'تم استلام طلبك بنجاح {{customer_name}}. سيقوم فريقنا بمعالجته وسنعلمك بالتحديثات. رقم المرجع: {{ticket_number}}',
     'Your request has been received successfully {{customer_name}}. Our team will process it and keep you updated. Reference number: {{ticket_number}}',
     v_support_id, '/received', '{customer_name,ticket_number}', '{تأكيد,استلام}')
    ON CONFLICT DO NOTHING;

    -- Closing templates
    INSERT INTO template.conversation_templates (name, content, content_en, category_id, shortcut, variables, tags) VALUES
    ('إغلاق المحادثة', 'شكراً لتواصلك معنا {{customer_name}}. نأمل أن نكون قد ساعدناك. لا تتردد في التواصل معنا مرة أخرى إذا احتجت أي مساعدة. نتمنى لك يوماً سعيداً!',
     'Thank you for contacting us {{customer_name}}. We hope we were able to help. Don''t hesitate to reach out again if you need any assistance. Have a great day!',
     v_closing_id, '/close', '{customer_name}', '{إغلاق,وداع}')
    ON CONFLICT DO NOTHING;

    -- Escalation templates
    INSERT INTO template.conversation_templates (name, content, content_en, category_id, shortcut, variables, tags) VALUES
    ('تحويل لفريق متخصص', '{{customer_name}}، سأقوم بتحويل محادثتك إلى فريق متخصص يمكنه مساعدتك بشكل أفضل في هذا الموضوع. سيتواصل معك أحد زملائنا قريباً. شكراً لصبرك.',
     '{{customer_name}}, I''ll transfer your conversation to a specialized team who can better assist you with this matter. A colleague will reach out shortly. Thank you for your patience.',
     v_escalation_id, '/transfer', '{customer_name}', '{تصعيد,تحويل}')
    ON CONFLICT DO NOTHING;
END $$;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  CONVERSATION TEMPLATES CREATED SUCCESSFULLY                ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Tables: conversation_template_categories,                  ║';
    RAISE NOTICE '║          conversation_templates                             ║';
    RAISE NOTICE '║  Template Functions: 10 (CRUD + use + categories)           ║';
    RAISE NOTICE '║  Public Wrappers: 10                                        ║';
    RAISE NOTICE '║  Seed Categories: 6                                         ║';
    RAISE NOTICE '║  Seed Templates: 5                                          ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
