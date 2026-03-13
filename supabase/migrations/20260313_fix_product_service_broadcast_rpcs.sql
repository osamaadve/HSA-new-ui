-- =====================================================
-- FIX: create_product_broadcast & create_service_broadcast
-- =====================================================
--
-- Adds message_template_language support and scheduling
-- params (respect_quiet_hours, quiet_start/end, messages_per_second)
-- directly in the RPC to avoid the follow-up UPDATE workaround.
--
-- Created: 2026-03-13
-- =====================================================

DO $$
DECLARE
    r RECORD;
    schema_name TEXT;
BEGIN
    FOR r IN
        SELECT t.schema_name AS sn
        FROM public.tenants t
        WHERE t.schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        schema_name := r.sn;

        -- =================================================
        -- 1. Updated create_product_broadcast
        --    MUST DROP old 10-param version first (new has 15 params)
        -- =================================================
        EXECUTE format(
            'DROP FUNCTION IF EXISTS %I.create_product_broadcast(uuid[],uuid,jsonb,text,timestamptz,boolean,text,text,jsonb,uuid)',
            schema_name
        );

        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.create_product_broadcast(
                p_product_ids uuid[],
                p_list_id uuid,
                p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
                p_schedule_type text DEFAULT 'immediate',
                p_scheduled_at timestamptz DEFAULT NULL,
                p_include_prices boolean DEFAULT true,
                p_promo_text text DEFAULT NULL,
                p_message_template_id text DEFAULT NULL,
                p_message_template_params jsonb DEFAULT '[]'::jsonb,
                p_created_by uuid DEFAULT NULL,
                p_message_template_language text DEFAULT NULL,
                p_respect_quiet_hours boolean DEFAULT true,
                p_quiet_start_time time DEFAULT '21:00',
                p_quiet_end_time time DEFAULT '08:00',
                p_messages_per_second integer DEFAULT 10
            )
            RETURNS uuid
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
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
                    FROM %I.products p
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

                IF v_product_count = 1 THEN
                    SELECT 'منتج: ' || p.name_ar INTO v_broadcast_name
                    FROM %I.products p WHERE p.id = p_product_ids[1];
                ELSE
                    v_broadcast_name := 'عرض منتجات (' || v_product_count || ' منتجات)';
                END IF;

                INSERT INTO %I.broadcasts (
                    name, description, list_id, audience_type,
                    message_text, channels,
                    message_template_id, message_template_params, message_template_language,
                    schedule_type, scheduled_at, timezone,
                    respect_quiet_hours, quiet_start_time, quiet_end_time, messages_per_second,
                    status, created_by
                ) VALUES (
                    v_broadcast_name,
                    'بث منتجات - تم إنشاؤه تلقائياً',
                    p_list_id, 'list',
                    v_message, p_channels,
                    p_message_template_id, p_message_template_params, p_message_template_language,
                    p_schedule_type, p_scheduled_at, 'Asia/Riyadh',
                    p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_messages_per_second,
                    CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
                    p_created_by
                )
                RETURNING id INTO v_broadcast_id;

                RETURN v_broadcast_id;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name, schema_name);

        -- =================================================
        -- 2. Updated create_service_broadcast
        --    MUST DROP old 10-param version first (new has 15 params)
        -- =================================================
        EXECUTE format(
            'DROP FUNCTION IF EXISTS %I.create_service_broadcast(uuid[],uuid,jsonb,text,timestamptz,boolean,text,text,jsonb,uuid)',
            schema_name
        );

        EXECUTE format($fn$
            CREATE OR REPLACE FUNCTION %I.create_service_broadcast(
                p_service_ids uuid[],
                p_list_id uuid,
                p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
                p_schedule_type text DEFAULT 'immediate',
                p_scheduled_at timestamptz DEFAULT NULL,
                p_include_fees boolean DEFAULT true,
                p_announcement_text text DEFAULT NULL,
                p_message_template_id text DEFAULT NULL,
                p_message_template_params jsonb DEFAULT '[]'::jsonb,
                p_created_by uuid DEFAULT NULL,
                p_message_template_language text DEFAULT NULL,
                p_respect_quiet_hours boolean DEFAULT true,
                p_quiet_start_time time DEFAULT '21:00',
                p_quiet_end_time time DEFAULT '08:00',
                p_messages_per_second integer DEFAULT 10
            )
            RETURNS uuid
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $body$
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
                    FROM %I.service_catalog s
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
                    FROM %I.service_catalog s WHERE s.id = p_service_ids[1];
                ELSE
                    v_broadcast_name := 'إعلان خدمات (' || v_service_count || ' خدمات)';
                END IF;

                INSERT INTO %I.broadcasts (
                    name, description, list_id, audience_type,
                    message_text, channels,
                    message_template_id, message_template_params, message_template_language,
                    schedule_type, scheduled_at, timezone,
                    respect_quiet_hours, quiet_start_time, quiet_end_time, messages_per_second,
                    status, created_by
                ) VALUES (
                    v_broadcast_name,
                    'بث خدمات - تم إنشاؤه تلقائياً',
                    p_list_id, 'list',
                    v_message, p_channels,
                    p_message_template_id, p_message_template_params, p_message_template_language,
                    p_schedule_type, p_scheduled_at, 'Asia/Riyadh',
                    p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_messages_per_second,
                    CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
                    p_created_by
                )
                RETURNING id INTO v_broadcast_id;

                RETURN v_broadcast_id;
            END;
            $body$;
        $fn$, schema_name, schema_name, schema_name, schema_name);

        RAISE NOTICE 'Updated product/service broadcast RPCs for schema: %', schema_name;
    END LOOP;
END;
$$;

-- =====================================================
-- TEMPLATE SCHEMA UPDATES
-- =====================================================

-- Drop old template functions (10 params → 15 params)
DROP FUNCTION IF EXISTS template.create_product_broadcast(uuid[],uuid,jsonb,text,timestamptz,boolean,text,text,jsonb,uuid);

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
    p_created_by uuid DEFAULT NULL,
    p_message_template_language text DEFAULT NULL,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_messages_per_second integer DEFAULT 10
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
DECLARE
    v_broadcast_id UUID;
    v_message TEXT := '';
    v_product RECORD;
    v_price_text TEXT;
    v_product_count INTEGER := 0;
    v_broadcast_name TEXT;
BEGIN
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

    IF v_product_count = 1 THEN
        SELECT 'منتج: ' || p.name_ar INTO v_broadcast_name
        FROM template.products p WHERE p.id = p_product_ids[1];
    ELSE
        v_broadcast_name := 'عرض منتجات (' || v_product_count || ' منتجات)';
    END IF;

    INSERT INTO template.broadcasts (
        name, description, list_id, audience_type,
        message_text, channels,
        message_template_id, message_template_params, message_template_language,
        schedule_type, scheduled_at, timezone,
        respect_quiet_hours, quiet_start_time, quiet_end_time, messages_per_second,
        status, created_by
    ) VALUES (
        v_broadcast_name, 'بث منتجات - تم إنشاؤه تلقائياً',
        p_list_id, 'list',
        v_message, p_channels,
        p_message_template_id, p_message_template_params, p_message_template_language,
        p_schedule_type, p_scheduled_at, 'Asia/Riyadh',
        p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_messages_per_second,
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$body$;

DROP FUNCTION IF EXISTS template.create_service_broadcast(uuid[],uuid,jsonb,text,timestamptz,boolean,text,text,jsonb,uuid);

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
    p_created_by uuid DEFAULT NULL,
    p_message_template_language text DEFAULT NULL,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_messages_per_second integer DEFAULT 10
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $body$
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
        message_template_id, message_template_params, message_template_language,
        schedule_type, scheduled_at, timezone,
        respect_quiet_hours, quiet_start_time, quiet_end_time, messages_per_second,
        status, created_by
    ) VALUES (
        v_broadcast_name, 'بث خدمات - تم إنشاؤه تلقائياً',
        p_list_id, 'list',
        v_message, p_channels,
        p_message_template_id, p_message_template_params, p_message_template_language,
        p_schedule_type, p_scheduled_at, 'Asia/Riyadh',
        p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_messages_per_second,
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$body$;

-- =====================================================
-- PUBLIC WRAPPERS (updated with new params)
-- Drop old 11-param public wrappers (now 16 params)
-- =====================================================
DROP FUNCTION IF EXISTS public.create_product_broadcast(uuid,uuid[],uuid,jsonb,text,timestamptz,boolean,text,text,jsonb,uuid);
DROP FUNCTION IF EXISTS public.create_service_broadcast(uuid,uuid[],uuid,jsonb,text,timestamptz,boolean,text,text,jsonb,uuid);

CREATE OR REPLACE FUNCTION public.create_product_broadcast(
    p_tenant_id uuid, p_product_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true, p_promo_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL, p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_created_by uuid DEFAULT NULL,
    p_message_template_language text DEFAULT NULL,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_messages_per_second integer DEFAULT 10
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id UUID;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_product_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)', v_schema
    ) INTO v_id
    USING p_product_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
          p_include_prices, p_promo_text, p_message_template_id, p_message_template_params,
          p_created_by, p_message_template_language,
          p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_messages_per_second;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_service_broadcast(
    p_tenant_id uuid, p_service_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true, p_announcement_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL, p_message_template_params jsonb DEFAULT '[]'::jsonb,
    p_created_by uuid DEFAULT NULL,
    p_message_template_language text DEFAULT NULL,
    p_respect_quiet_hours boolean DEFAULT true,
    p_quiet_start_time time DEFAULT '21:00',
    p_quiet_end_time time DEFAULT '08:00',
    p_messages_per_second integer DEFAULT 10
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id UUID;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_service_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)', v_schema
    ) INTO v_id
    USING p_service_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
          p_include_fees, p_announcement_text, p_message_template_id, p_message_template_params,
          p_created_by, p_message_template_language,
          p_respect_quiet_hours, p_quiet_start_time, p_quiet_end_time, p_messages_per_second;
    RETURN v_id;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.create_product_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, text, jsonb, uuid, text, boolean, time, time, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_service_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, text, jsonb, uuid, text, boolean, time, time, integer) TO authenticated, service_role;

DO $$ BEGIN RAISE NOTICE '✅ Product/service broadcast RPCs updated with template language + scheduling params'; END $$;
