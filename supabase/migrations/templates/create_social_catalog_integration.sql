-- =====================================================
-- SOCIAL CATALOG INTEGRATION - TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- Purpose: Creates database objects for integrating the product catalog
-- and service catalog with social media contacts and broadcasts.
--
-- Migration C of the Social Contacts & Broadcast Integration Plan.
--
-- Features Supported:
--   - Contact interest tracking (auto-tagged from AI or manual)
--   - Product formatting for social channel messages
--   - Service formatting for social channel messages
--   - Product-based broadcast creation
--   - Service-based broadcast creation
--   - Interest-based contact queries for segmentation
--
-- Dependencies:
--   - template.products, template.product_categories tables
--   - template.service_catalog table
--   - template.social_contacts view (from create_social_contacts_integration.sql)
--   - template.broadcasts, template.contact_lists (from create_mass_messaging_tables_and_rpcs.sql)
-- =====================================================

-- =====================================================
-- 1. CREATE TABLE: contact_interests
-- =====================================================

CREATE TABLE IF NOT EXISTS template.contact_interests (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    platform character varying(20) NOT NULL,
    contact_id uuid NOT NULL,
    interest_type character varying(20) NOT NULL
        CHECK (interest_type IN ('product', 'service', 'category', 'topic')),
    reference_id uuid,                          -- product_id, service_id, or category_id
    reference_name character varying(300),       -- cached name for quick access
    confidence numeric(3,2) DEFAULT 0.80,       -- AI confidence score (0.00 - 1.00)
    source character varying(30) DEFAULT 'ai_chat'
        CHECK (source IN ('ai_chat', 'manual', 'broadcast_click', 'catalog_view', 'agent_tag')),
    session_id uuid,                            -- which conversation generated this interest
    created_at timestamp with time zone DEFAULT now(),
    CONSTRAINT contact_interests_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_contact_interests_contact
    ON template.contact_interests(platform, contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_interests_type_ref
    ON template.contact_interests(interest_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_contact_interests_reference
    ON template.contact_interests(reference_id)
    WHERE reference_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_contact_interests_source
    ON template.contact_interests(source);
CREATE INDEX IF NOT EXISTS idx_contact_interests_created
    ON template.contact_interests(created_at DESC);

-- =====================================================
-- 2. TEMPLATE SCHEMA FUNCTIONS - Interest Tracking
-- =====================================================

-- Function: Tag a contact with an interest
CREATE OR REPLACE FUNCTION template.tag_contact_interest(
    p_platform text,
    p_contact_id uuid,
    p_interest_type text,
    p_reference_id uuid DEFAULT NULL,
    p_reference_name text DEFAULT NULL,
    p_confidence numeric DEFAULT 0.80,
    p_source text DEFAULT 'ai_chat',
    p_session_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_id uuid;
    v_ref_name text;
BEGIN
    -- Auto-resolve reference_name if not provided
    IF p_reference_name IS NULL AND p_reference_id IS NOT NULL THEN
        CASE p_interest_type
            WHEN 'product' THEN
                SELECT p.name_ar::text INTO v_ref_name FROM template.products p WHERE p.id = p_reference_id;
            WHEN 'service' THEN
                SELECT s.service_name_ar::text INTO v_ref_name FROM template.service_catalog s WHERE s.id = p_reference_id;
            WHEN 'category' THEN
                SELECT c.name_ar::text INTO v_ref_name FROM template.product_categories c WHERE c.id = p_reference_id;
            ELSE
                v_ref_name := NULL;
        END CASE;
    ELSE
        v_ref_name := p_reference_name;
    END IF;

    -- Check for existing similar interest (same contact + type + reference) within last 24h
    -- to avoid duplicate tags from the same conversation
    SELECT ci.id INTO v_id
    FROM template.contact_interests ci
    WHERE ci.platform = p_platform
    AND ci.contact_id = p_contact_id
    AND ci.interest_type = p_interest_type
    AND (ci.reference_id = p_reference_id OR (ci.reference_id IS NULL AND p_reference_id IS NULL))
    AND ci.created_at > now() - interval '24 hours'
    LIMIT 1;

    IF v_id IS NOT NULL THEN
        -- Update confidence if higher
        UPDATE template.contact_interests
        SET confidence = GREATEST(confidence, p_confidence),
            session_id = COALESCE(p_session_id, session_id)
        WHERE id = v_id;
        RETURN v_id;
    END IF;

    INSERT INTO template.contact_interests (
        platform, contact_id, interest_type, reference_id,
        reference_name, confidence, source, session_id
    ) VALUES (
        p_platform, p_contact_id, p_interest_type, p_reference_id,
        v_ref_name, p_confidence, p_source, p_session_id
    )
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$function$;

-- Function: Get interests for a specific contact
CREATE OR REPLACE FUNCTION template.get_contact_interests(
    p_platform text,
    p_contact_id uuid,
    p_interest_type text DEFAULT NULL,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid,
    interest_type text,
    reference_id uuid,
    reference_name text,
    confidence numeric,
    source text,
    session_id uuid,
    created_at timestamptz
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT
        ci.id,
        ci.interest_type::text,
        ci.reference_id,
        ci.reference_name::text,
        ci.confidence,
        ci.source::text,
        ci.session_id,
        ci.created_at
    FROM template.contact_interests ci
    WHERE ci.platform = p_platform
    AND ci.contact_id = p_contact_id
    AND (p_interest_type IS NULL OR ci.interest_type = p_interest_type)
    ORDER BY ci.created_at DESC
    LIMIT p_limit;
END;
$function$;

-- Function: Get contacts by interest (for building segments)
CREATE OR REPLACE FUNCTION template.get_contacts_by_interest(
    p_interest_type text DEFAULT NULL,
    p_reference_id uuid DEFAULT NULL,
    p_min_confidence numeric DEFAULT 0.50,
    p_platform text DEFAULT NULL,
    p_limit integer DEFAULT 100,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    platform text,
    contact_id uuid,
    display_name text,
    interest_type text,
    reference_name text,
    confidence numeric,
    total_messages integer,
    last_message_at timestamptz,
    user_id uuid
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT DISTINCT ON (ci.platform, ci.contact_id)
        ci.platform::text,
        ci.contact_id,
        sc.display_name::text,
        ci.interest_type::text,
        ci.reference_name::text,
        ci.confidence,
        sc.total_messages,
        sc.last_message_at,
        sc.user_id
    FROM template.contact_interests ci
    JOIN template.social_contacts sc ON sc.platform = ci.platform AND sc.contact_id = ci.contact_id
    WHERE
        (p_interest_type IS NULL OR ci.interest_type = p_interest_type)
        AND (p_reference_id IS NULL OR ci.reference_id = p_reference_id)
        AND ci.confidence >= p_min_confidence
        AND (p_platform IS NULL OR ci.platform = p_platform)
    ORDER BY ci.platform, ci.contact_id, ci.confidence DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$function$;

-- Function: Count contacts by interest
CREATE OR REPLACE FUNCTION template.count_contacts_by_interest(
    p_interest_type text DEFAULT NULL,
    p_reference_id uuid DEFAULT NULL,
    p_min_confidence numeric DEFAULT 0.50,
    p_platform text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_count bigint;
BEGIN
    SELECT COUNT(DISTINCT (ci.platform, ci.contact_id))
    INTO v_count
    FROM template.contact_interests ci
    WHERE
        (p_interest_type IS NULL OR ci.interest_type = p_interest_type)
        AND (p_reference_id IS NULL OR ci.reference_id = p_reference_id)
        AND ci.confidence >= p_min_confidence
        AND (p_platform IS NULL OR ci.platform = p_platform);

    RETURN v_count;
END;
$function$;

-- =====================================================
-- 3. TEMPLATE SCHEMA FUNCTIONS - Product/Service Formatting
-- =====================================================

-- Function: Format a product for social media messaging
CREATE OR REPLACE FUNCTION template.format_product_for_social(
    p_product_id uuid,
    p_platform text DEFAULT 'whatsapp',
    p_language text DEFAULT 'ar',
    p_include_price boolean DEFAULT true,
    p_include_image boolean DEFAULT true
)
RETURNS TABLE(
    message_text text,
    image_url text,
    product_name text,
    product_price text,
    template_data jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_product RECORD;
    v_msg text;
    v_price_text text;
BEGIN
    SELECT * INTO v_product FROM template.products p WHERE p.id = p_product_id AND p.is_active = true;

    IF v_product IS NULL THEN
        RETURN;
    END IF;

    -- Build price text
    IF p_include_price AND v_product.price IS NOT NULL THEN
        IF v_product.sale_price IS NOT NULL AND v_product.sale_price < v_product.price THEN
            IF p_language = 'ar' THEN
                v_price_text := '~' || v_product.price::text || '~ ' || v_product.sale_price::text || ' ' || COALESCE(v_product.currency, 'SAR');
            ELSE
                v_price_text := '~' || v_product.price::text || '~ ' || v_product.sale_price::text || ' ' || COALESCE(v_product.currency, 'SAR');
            END IF;
        ELSE
            v_price_text := v_product.price::text || ' ' || COALESCE(v_product.currency, 'SAR');
        END IF;
    END IF;

    -- Build message based on platform
    IF p_language = 'ar' THEN
        v_msg := '*' || v_product.name_ar || '*';
        IF v_product.short_description_ar IS NOT NULL THEN
            v_msg := v_msg || E'\n' || v_product.short_description_ar;
        END IF;
        IF v_price_text IS NOT NULL THEN
            v_msg := v_msg || E'\n\n' || '💰 السعر: ' || v_price_text;
        END IF;
        IF v_product.sale_price IS NOT NULL AND v_product.sale_price < v_product.price THEN
            v_msg := v_msg || ' 🏷️';
        END IF;
    ELSE
        v_msg := '*' || COALESCE(v_product.name_en, v_product.name_ar) || '*';
        IF v_product.description_en IS NOT NULL THEN
            v_msg := v_msg || E'\n' || LEFT(v_product.description_en, 200);
        END IF;
        IF v_price_text IS NOT NULL THEN
            v_msg := v_msg || E'\n\n' || '💰 Price: ' || v_price_text;
        END IF;
    END IF;

    -- Platform-specific formatting
    IF p_platform = 'telegram' THEN
        -- Telegram supports markdown natively
        NULL; -- keep as-is
    ELSIF p_platform IN ('messenger', 'instagram') THEN
        -- Remove WhatsApp-style bold markers for Meta platforms
        v_msg := replace(v_msg, '*', '');
    END IF;

    RETURN QUERY SELECT
        v_msg,
        CASE WHEN p_include_image THEN v_product.thumbnail_url ELSE NULL END,
        COALESCE(v_product.name_ar, v_product.name_en)::text,
        v_price_text,
        jsonb_build_object(
            'product_id', v_product.id,
            'product_name', v_product.name_ar,
            'product_name_en', v_product.name_en,
            'price', v_product.price,
            'sale_price', v_product.sale_price,
            'currency', v_product.currency,
            'sku', v_product.sku,
            'thumbnail_url', v_product.thumbnail_url,
            'category_id', v_product.category_id
        );
END;
$function$;

-- Function: Format a service for social media messaging
CREATE OR REPLACE FUNCTION template.format_service_for_social(
    p_service_id uuid,
    p_platform text DEFAULT 'whatsapp',
    p_language text DEFAULT 'ar',
    p_include_fees boolean DEFAULT true,
    p_include_requirements boolean DEFAULT false
)
RETURNS TABLE(
    message_text text,
    image_url text,
    service_name text,
    fees_text text,
    template_data jsonb
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
AS $function$
DECLARE
    v_service RECORD;
    v_msg text;
    v_fees text;
BEGIN
    SELECT * INTO v_service FROM template.service_catalog s WHERE s.id = p_service_id AND s.is_active = true;

    IF v_service IS NULL THEN
        RETURN;
    END IF;

    -- Build fees text
    IF p_include_fees THEN
        IF v_service.fees_text IS NOT NULL THEN
            v_fees := v_service.fees_text;
        ELSIF v_service.fees_amount IS NOT NULL THEN
            v_fees := v_service.fees_amount::text || ' SAR';
        END IF;
    END IF;

    -- Build message (Arabic primary)
    v_msg := '*' || v_service.service_name_ar || '*';

    IF v_service.section_name_ar IS NOT NULL THEN
        v_msg := v_msg || E'\n' || '📋 ' || v_service.section_name_ar;
    END IF;

    IF v_service.description_ar IS NOT NULL THEN
        v_msg := v_msg || E'\n\n' || LEFT(v_service.description_ar, 300);
    END IF;

    IF v_fees IS NOT NULL THEN
        v_msg := v_msg || E'\n\n' || '💰 الرسوم: ' || v_fees;
    END IF;

    IF v_service.duration_text IS NOT NULL THEN
        v_msg := v_msg || E'\n' || '⏱️ المدة: ' || v_service.duration_text;
    END IF;

    -- Include requirements if requested
    IF p_include_requirements AND v_service.required_documents IS NOT NULL
       AND jsonb_array_length(v_service.required_documents) > 0 THEN
        v_msg := v_msg || E'\n\n' || '📄 المستندات المطلوبة:';
        -- Add first 5 documents
        SELECT v_msg || E'\n' || string_agg('• ' || doc::text, E'\n')
        INTO v_msg
        FROM (
            SELECT jsonb_array_elements_text(v_service.required_documents) AS doc
            LIMIT 5
        ) docs;
    END IF;

    -- Platform-specific cleanup
    IF p_platform IN ('messenger', 'instagram') THEN
        v_msg := replace(v_msg, '*', '');
    END IF;

    RETURN QUERY SELECT
        v_msg,
        v_service.thumbnail_url::text,
        v_service.service_name_ar::text,
        v_fees,
        jsonb_build_object(
            'service_id', v_service.id,
            'service_name', v_service.service_name_ar,
            'section_code', v_service.section_code,
            'section_name', v_service.section_name_ar,
            'fees_amount', v_service.fees_amount,
            'duration_hours', v_service.duration_hours,
            'category_id', v_service.category_id,
            'thumbnail_url', v_service.thumbnail_url
        );
END;
$function$;

-- =====================================================
-- 4. TEMPLATE SCHEMA FUNCTIONS - Product/Service Broadcasts
-- =====================================================

-- Function: Create a product broadcast
CREATE OR REPLACE FUNCTION template.create_product_broadcast(
    p_product_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true,
    p_promo_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_broadcast_id UUID;
    v_message TEXT := '';
    v_product RECORD;
    v_price_text TEXT;
    v_product_count INTEGER := 0;
    v_broadcast_name TEXT;
BEGIN
    -- Build message from products
    IF p_promo_text IS NOT NULL THEN
        v_message := p_promo_text || E'\n\n' || '━━━━━━━━━━━━━━' || E'\n\n';
    END IF;

    FOR v_product IN
        SELECT p.id, p.name_ar, p.name_en, p.short_description_ar,
               p.price, p.sale_price, p.currency, p.thumbnail_url
        FROM template.products p
        WHERE p.id = ANY(p_product_ids) AND p.is_active = true
        ORDER BY p.display_order
    LOOP
        v_product_count := v_product_count + 1;

        IF v_product_count > 1 THEN
            v_message := v_message || E'\n' || '━━━━━━━━━━━━━━' || E'\n\n';
        END IF;

        v_message := v_message || '🛍️ *' || v_product.name_ar || '*';

        IF v_product.short_description_ar IS NOT NULL THEN
            v_message := v_message || E'\n' || v_product.short_description_ar;
        END IF;

        IF p_include_prices AND v_product.price IS NOT NULL THEN
            IF v_product.sale_price IS NOT NULL AND v_product.sale_price < v_product.price THEN
                v_price_text := '~' || v_product.price::text || '~ ' || v_product.sale_price::text || ' ' || COALESCE(v_product.currency, 'SAR') || ' 🏷️';
            ELSE
                v_price_text := v_product.price::text || ' ' || COALESCE(v_product.currency, 'SAR');
            END IF;
            v_message := v_message || E'\n' || '💰 ' || v_price_text;
        END IF;

        v_message := v_message || E'\n';
    END LOOP;

    IF v_product_count = 0 THEN
        RAISE EXCEPTION 'No active products found for the given IDs';
    END IF;

    -- Generate broadcast name
    IF v_product_count = 1 THEN
        SELECT 'منتج: ' || p.name_ar INTO v_broadcast_name
        FROM template.products p WHERE p.id = p_product_ids[1];
    ELSE
        v_broadcast_name := 'عرض منتجات (' || v_product_count || ' منتجات)';
    END IF;

    -- Create the broadcast
    INSERT INTO template.broadcasts (
        name, description, list_id, audience_type,
        message_text, channels,
        message_template_id, message_template_params,
        schedule_type, scheduled_at, timezone,
        status, created_by
    ) VALUES (
        v_broadcast_name,
        'بث منتجات - تم إنشاؤه تلقائياً',
        p_list_id,
        'list',
        v_message,
        p_channels,
        p_message_template_id,
        p_message_template_params,
        p_schedule_type,
        p_scheduled_at,
        'Asia/Riyadh',
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$function$;

-- Function: Create a service announcement broadcast
CREATE OR REPLACE FUNCTION template.create_service_broadcast(
    p_service_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true,
    p_announcement_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_broadcast_id UUID;
    v_message TEXT := '';
    v_service RECORD;
    v_service_count INTEGER := 0;
    v_broadcast_name TEXT;
BEGIN
    IF p_announcement_text IS NOT NULL THEN
        v_message := p_announcement_text || E'\n\n' || '━━━━━━━━━━━━━━' || E'\n\n';
    END IF;

    FOR v_service IN
        SELECT s.id, s.service_name_ar, s.section_name_ar,
               s.description_ar, s.fees_text, s.fees_amount, s.duration_text
        FROM template.service_catalog s
        WHERE s.id = ANY(p_service_ids) AND s.is_active = true
        ORDER BY s.display_order
    LOOP
        v_service_count := v_service_count + 1;

        IF v_service_count > 1 THEN
            v_message := v_message || E'\n' || '━━━━━━━━━━━━━━' || E'\n\n';
        END IF;

        v_message := v_message || '📋 *' || v_service.service_name_ar || '*';

        IF v_service.section_name_ar IS NOT NULL THEN
            v_message := v_message || E'\n' || v_service.section_name_ar;
        END IF;

        IF v_service.description_ar IS NOT NULL THEN
            v_message := v_message || E'\n' || LEFT(v_service.description_ar, 200);
        END IF;

        IF p_include_fees THEN
            IF v_service.fees_text IS NOT NULL THEN
                v_message := v_message || E'\n' || '💰 الرسوم: ' || v_service.fees_text;
            ELSIF v_service.fees_amount IS NOT NULL THEN
                v_message := v_message || E'\n' || '💰 الرسوم: ' || v_service.fees_amount::text || ' SAR';
            END IF;
        END IF;

        IF v_service.duration_text IS NOT NULL THEN
            v_message := v_message || E'\n' || '⏱️ المدة: ' || v_service.duration_text;
        END IF;

        v_message := v_message || E'\n';
    END LOOP;

    IF v_service_count = 0 THEN
        RAISE EXCEPTION 'No active services found for the given IDs';
    END IF;

    IF v_service_count = 1 THEN
        SELECT 'خدمة: ' || s.service_name_ar INTO v_broadcast_name
        FROM template.service_catalog s WHERE s.id = p_service_ids[1];
    ELSE
        v_broadcast_name := 'إعلان خدمات (' || v_service_count || ' خدمات)';
    END IF;

    INSERT INTO template.broadcasts (
        name, description, list_id, audience_type,
        message_text, channels,
        message_template_id, message_template_params,
        schedule_type, scheduled_at, timezone,
        status, created_by
    ) VALUES (
        v_broadcast_name,
        'بث خدمات - تم إنشاؤه تلقائياً',
        p_list_id,
        'list',
        v_message,
        p_channels,
        p_message_template_id,
        p_message_template_params,
        p_schedule_type,
        p_scheduled_at,
        'Asia/Riyadh',
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$function$;

-- =====================================================
-- 5. PUBLIC SCHEMA WRAPPER FUNCTIONS
-- =====================================================

-- Public wrapper: tag_contact_interest
CREATE OR REPLACE FUNCTION public.tag_contact_interest(
    p_tenant_id uuid,
    p_platform text, p_contact_id uuid, p_interest_type text,
    p_reference_id uuid DEFAULT NULL, p_reference_name text DEFAULT NULL,
    p_confidence numeric DEFAULT 0.80, p_source text DEFAULT 'ai_chat',
    p_session_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.tag_contact_interest($1,$2,$3,$4,$5,$6,$7,$8)', v_schema
    ) INTO v_id
    USING p_platform, p_contact_id, p_interest_type, p_reference_id,
          p_reference_name, p_confidence, p_source, p_session_id;
    RETURN v_id;
END;
$function$;

-- Public wrapper: get_contact_interests
CREATE OR REPLACE FUNCTION public.get_contact_interests(
    p_tenant_id uuid, p_platform text, p_contact_id uuid,
    p_interest_type text DEFAULT NULL, p_limit integer DEFAULT 50
)
RETURNS TABLE(
    id uuid, interest_type text, reference_id uuid, reference_name text,
    confidence numeric, source text, session_id uuid, created_at timestamptz
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contact_interests($1,$2,$3,$4)', v_schema
    ) USING p_platform, p_contact_id, p_interest_type, p_limit;
END;
$function$;

-- Public wrapper: get_contacts_by_interest
CREATE OR REPLACE FUNCTION public.get_contacts_by_interest(
    p_tenant_id uuid,
    p_interest_type text DEFAULT NULL, p_reference_id uuid DEFAULT NULL,
    p_min_confidence numeric DEFAULT 0.50, p_platform text DEFAULT NULL,
    p_limit integer DEFAULT 100, p_offset integer DEFAULT 0
)
RETURNS TABLE(
    platform text, contact_id uuid, display_name text,
    interest_type text, reference_name text, confidence numeric,
    total_messages integer, last_message_at timestamptz, user_id uuid
)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_contacts_by_interest($1,$2,$3,$4,$5,$6)', v_schema
    ) USING p_interest_type, p_reference_id, p_min_confidence, p_platform, p_limit, p_offset;
END;
$function$;

-- Public wrapper: count_contacts_by_interest
CREATE OR REPLACE FUNCTION public.count_contacts_by_interest(
    p_tenant_id uuid,
    p_interest_type text DEFAULT NULL, p_reference_id uuid DEFAULT NULL,
    p_min_confidence numeric DEFAULT 0.50, p_platform text DEFAULT NULL
)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_count bigint;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.count_contacts_by_interest($1,$2,$3,$4)', v_schema
    ) INTO v_count
    USING p_interest_type, p_reference_id, p_min_confidence, p_platform;
    RETURN COALESCE(v_count, 0);
END;
$function$;

-- Public wrapper: format_product_for_social
CREATE OR REPLACE FUNCTION public.format_product_for_social(
    p_tenant_id uuid, p_product_id uuid,
    p_platform text DEFAULT 'whatsapp', p_language text DEFAULT 'ar',
    p_include_price boolean DEFAULT true, p_include_image boolean DEFAULT true
)
RETURNS TABLE(message_text text, image_url text, product_name text, product_price text, template_data jsonb)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.format_product_for_social($1,$2,$3,$4,$5)', v_schema
    ) USING p_product_id, p_platform, p_language, p_include_price, p_include_image;
END;
$function$;

-- Public wrapper: format_service_for_social
CREATE OR REPLACE FUNCTION public.format_service_for_social(
    p_tenant_id uuid, p_service_id uuid,
    p_platform text DEFAULT 'whatsapp', p_language text DEFAULT 'ar',
    p_include_fees boolean DEFAULT true, p_include_requirements boolean DEFAULT false
)
RETURNS TABLE(message_text text, image_url text, service_name text, fees_text text, template_data jsonb)
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.format_service_for_social($1,$2,$3,$4,$5)', v_schema
    ) USING p_service_id, p_platform, p_language, p_include_fees, p_include_requirements;
END;
$function$;

-- Public wrapper: create_product_broadcast
CREATE OR REPLACE FUNCTION public.create_product_broadcast(
    p_tenant_id uuid, p_product_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true, p_promo_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_product_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', v_schema
    ) INTO v_id
    USING p_product_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
          p_include_prices, p_promo_text, p_message_template_id, p_message_template_params, p_created_by;
    RETURN v_id;
END;
$function$;

-- Public wrapper: create_service_broadcast
CREATE OR REPLACE FUNCTION public.create_service_broadcast(
    p_tenant_id uuid, p_service_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true, p_announcement_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,
    p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_service_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', v_schema
    ) INTO v_id
    USING p_service_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
          p_include_fees, p_announcement_text, p_message_template_id, p_message_template_params, p_created_by;
    RETURN v_id;
END;
$function$;

-- =====================================================
-- 6. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.tag_contact_interest(uuid, text, uuid, text, uuid, text, numeric, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_contact_interests(uuid, text, uuid, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_contacts_by_interest(uuid, text, uuid, numeric, text, integer, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.count_contacts_by_interest(uuid, text, uuid, numeric, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.format_product_for_social(uuid, uuid, text, text, boolean, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.format_service_for_social(uuid, uuid, text, text, boolean, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_product_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, text, jsonb, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_service_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, text, jsonb, uuid) TO authenticated, service_role;

-- =====================================================
-- 7. SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  SOCIAL CATALOG INTEGRATION CREATED SUCCESSFULLY            ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Table Created:                                              ║';
    RAISE NOTICE '║    - template.contact_interests                              ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Template Functions Created:                                  ║';
    RAISE NOTICE '║    - tag_contact_interest(platform, contact, type, ...)     ║';
    RAISE NOTICE '║    - get_contact_interests(platform, contact_id)            ║';
    RAISE NOTICE '║    - get_contacts_by_interest(type, ref_id, ...)           ║';
    RAISE NOTICE '║    - count_contacts_by_interest(type, ref_id, ...)         ║';
    RAISE NOTICE '║    - format_product_for_social(product_id, platform, ...)  ║';
    RAISE NOTICE '║    - format_service_for_social(service_id, platform, ...)  ║';
    RAISE NOTICE '║    - create_product_broadcast(product_ids, list, ...)      ║';
    RAISE NOTICE '║    - create_service_broadcast(service_ids, list, ...)      ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  Public Wrappers: 8 (all with p_tenant_id routing)          ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
