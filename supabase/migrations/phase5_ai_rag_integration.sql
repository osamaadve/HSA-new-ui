-- =====================================================
-- PHASE 5: AI/RAG INTEGRATION FUNCTIONS
-- Civil Services AI Context Enhancement
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Enable AI chatbot to answer questions about civil services
-- using service catalog data for enhanced context
--
-- NOTE: These are NEW functions that complement the existing
-- get_categories_for_ai_context and format_categories_for_ai_prompt
-- which remain unchanged in production.
-- =====================================================

-- =====================================================
-- 1. GET SERVICE CATALOG FOR AI CONTEXT (NEW)
-- Returns service catalog entries with full details for AI
-- Complements existing get_categories_for_ai_context
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_services_for_ai_context(
    p_tenant_id UUID,
    p_section_code VARCHAR DEFAULT NULL,
    p_category_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema 
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    -- Build service catalog context
    EXECUTE format('
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    ''id'', sc.id,
                    ''section_code'', sc.section_code,
                    ''section_name'', sc.section_name_ar,
                    ''agency_name'', sc.agency_name_ar,
                    ''service_name'', sc.service_name_ar,
                    ''description'', COALESCE(sc.description_ar, ''''),
                    ''conditions'', COALESCE(sc.conditions, ''[]''::jsonb),
                    ''required_documents'', COALESCE(sc.required_documents, ''[]''::jsonb),
                    ''fees_text'', sc.fees_text,
                    ''fees_amount'', sc.fees_amount,
                    ''duration_text'', sc.duration_text,
                    ''duration_hours'', sc.duration_hours,
                    ''workflow'', COALESCE(sc.workflow, ''[]''::jsonb),
                    ''legal_reference'', sc.legal_reference,
                    ''category_id'', sc.category_id,
                    ''category_name'', tc.name
                )
                ORDER BY sc.section_code, sc.display_order, sc.service_name_ar
            ),
            ''[]''::jsonb
        )
        FROM %I.service_catalog sc
        LEFT JOIN %I.ticket_categories tc ON sc.category_id = tc.id
        WHERE sc.is_active = true
        AND ($1 IS NULL OR sc.section_code = $1)
        AND ($2 IS NULL OR sc.category_id = $2)
    ', v_schema, v_schema)
    INTO v_result
    USING p_section_code, p_category_id;
    
    RETURN v_result;
END;
$$;

-- =====================================================
-- 2. FORMAT SERVICES FOR AI PROMPT (NEW)
-- Returns formatted service catalog text for AI system prompt
-- Complements existing format_categories_for_ai_prompt
-- =====================================================

CREATE OR REPLACE FUNCTION public.format_services_for_ai_prompt(
    p_tenant_id UUID,
    p_max_per_section INTEGER DEFAULT 10,
    p_include_details BOOLEAN DEFAULT true
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result TEXT := '';
    v_section RECORD;
    v_service RECORD;
    v_has_services BOOLEAN := false;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema 
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema IS NULL THEN
        RETURN 'No services available.';
    END IF;

    v_result := E'\n=== الخدمات المدنية المتاحة ===\n';

    -- Loop through sections
    FOR v_section IN EXECUTE format('
        SELECT DISTINCT section_code, section_name_ar
        FROM %I.service_catalog
        WHERE is_active = true
        ORDER BY section_name_ar
    ', v_schema)
    LOOP
        v_has_services := true;
        v_result := v_result || E'\n## ' || v_section.section_name_ar || ' (' || v_section.section_code || ')';
        v_result := v_result || E'\nالخدمات:';
        
        -- Get services for this section
        FOR v_service IN EXECUTE format('
            SELECT 
                service_name_ar,
                description_ar,
                fees_text,
                duration_text
            FROM %I.service_catalog
            WHERE section_code = $1
            AND is_active = true
            ORDER BY display_order, service_name_ar
            LIMIT $2
        ', v_schema)
        USING v_section.section_code, p_max_per_section
        LOOP
            v_result := v_result || E'\n  - **' || v_service.service_name_ar || '**';
            
            IF p_include_details THEN
                IF v_service.fees_text IS NOT NULL THEN
                    v_result := v_result || ' (الرسوم: ' || v_service.fees_text || ')';
                END IF;
                IF v_service.duration_text IS NOT NULL THEN
                    v_result := v_result || ' (المدة: ' || v_service.duration_text || ')';
                END IF;
            END IF;
        END LOOP;
        
        v_result := v_result || E'\n';
    END LOOP;

    IF NOT v_has_services THEN
        RETURN 'No services available.';
    END IF;
    
    RETURN v_result;
END;
$$;

-- =====================================================
-- 3. SEARCH SERVICE CATALOG FOR AI
-- Search services by text for AI context retrieval
-- =====================================================

CREATE OR REPLACE FUNCTION public.search_service_catalog_for_ai(
    p_tenant_id UUID,
    p_search_text VARCHAR,
    p_limit INTEGER DEFAULT 5
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema 
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''success'', true,
            ''query'', $2,
            ''results'', COALESCE((
                SELECT jsonb_agg(
                    jsonb_build_object(
                        ''id'', sc.id,
                        ''service_name'', sc.service_name_ar,
                        ''section_name'', sc.section_name_ar,
                        ''section_code'', sc.section_code,
                        ''description'', sc.description_ar,
                        ''agency'', sc.agency_name_ar,
                        ''fees'', sc.fees_text,
                        ''fees_amount'', sc.fees_amount,
                        ''duration'', sc.duration_text,
                        ''duration_hours'', sc.duration_hours,
                        ''conditions'', sc.conditions,
                        ''required_documents'', sc.required_documents,
                        ''workflow'', sc.workflow,
                        ''legal_reference'', sc.legal_reference,
                        ''category_id'', sc.category_id,
                        ''category_name'', tc.name,
                        ''relevance_score'', ts_rank(
                            to_tsvector(''arabic'', 
                                COALESCE(sc.service_name_ar, '''') || '' '' || 
                                COALESCE(sc.description_ar, '''') || '' '' ||
                                COALESCE(sc.section_name_ar, '''')
                            ),
                            plainto_tsquery(''arabic'', $2)
                        )
                    )
                    ORDER BY ts_rank(
                        to_tsvector(''arabic'', 
                            COALESCE(sc.service_name_ar, '''') || '' '' || 
                            COALESCE(sc.description_ar, '''') || '' '' ||
                            COALESCE(sc.section_name_ar, '''')
                        ),
                        plainto_tsquery(''arabic'', $2)
                    ) DESC
                )
                FROM %I.service_catalog sc
                LEFT JOIN %I.ticket_categories tc ON sc.category_id = tc.id
                WHERE sc.is_active = true
                AND (
                    sc.service_name_ar ILIKE ''%%'' || $2 || ''%%''
                    OR sc.description_ar ILIKE ''%%'' || $2 || ''%%''
                    OR sc.section_name_ar ILIKE ''%%'' || $2 || ''%%''
                    OR to_tsvector(''arabic'', 
                        COALESCE(sc.service_name_ar, '''') || '' '' || 
                        COALESCE(sc.description_ar, '''')
                    ) @@ plainto_tsquery(''arabic'', $2)
                )
                LIMIT $3
            ), ''[]''::jsonb)
        )
    ', v_schema, v_schema)
    INTO v_result
    USING p_tenant_id, p_search_text, p_limit;
    
    RETURN v_result;
END;
$$;

-- =====================================================
-- 4. GET SERVICE DETAILS FOR AI
-- Get full service details for AI response generation
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_service_details_for_ai(
    p_tenant_id UUID,
    p_service_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema 
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''success'', true,
            ''service'', (
                SELECT jsonb_build_object(
                    ''id'', sc.id,
                    ''service_name'', sc.service_name_ar,
                    ''section_name'', sc.section_name_ar,
                    ''section_code'', sc.section_code,
                    ''agency_name'', sc.agency_name_ar,
                    ''description'', sc.description_ar,
                    ''conditions'', sc.conditions,
                    ''required_documents'', sc.required_documents,
                    ''fees'', jsonb_build_object(
                        ''text'', sc.fees_text,
                        ''amount'', sc.fees_amount
                    ),
                    ''duration'', jsonb_build_object(
                        ''text'', sc.duration_text,
                        ''hours'', sc.duration_hours
                    ),
                    ''workflow'', sc.workflow,
                    ''legal_reference'', sc.legal_reference,
                    ''category'', jsonb_build_object(
                        ''id'', tc.id,
                        ''name'', tc.name,
                        ''sla_response_hours'', tc.sla_response_hours,
                        ''sla_resolution_hours'', tc.sla_resolution_hours
                    ),
                    ''team'', jsonb_build_object(
                        ''id'', t.id,
                        ''name'', t.name
                    )
                )
                FROM %I.service_catalog sc
                LEFT JOIN %I.ticket_categories tc ON sc.category_id = tc.id
                LEFT JOIN %I.teams t ON tc.default_team_id = t.id
                WHERE sc.id = $2
            )
        )
    ', v_schema, v_schema, v_schema)
    INTO v_result
    USING p_tenant_id, p_service_id;
    
    RETURN v_result;
END;
$$;

-- =====================================================
-- 5. GET DISTRICT INFO FOR AI
-- Get district information for location-aware AI responses
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_district_info_for_ai(
    p_tenant_id UUID,
    p_district_id UUID DEFAULT NULL,
    p_district_code VARCHAR DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema 
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''success'', true,
            ''district'', (
                SELECT jsonb_build_object(
                    ''id'', d.id,
                    ''code'', d.code,
                    ''name_ar'', d.name_ar,
                    ''name_en'', d.name_en,
                    ''district_type'', d.district_type,
                    ''parent'', (
                        SELECT jsonb_build_object(
                            ''id'', pd.id,
                            ''name_ar'', pd.name_ar
                        )
                        FROM %I.districts pd
                        WHERE pd.id = d.parent_district_id
                    ),
                    ''child_districts'', (
                        SELECT jsonb_agg(
                            jsonb_build_object(
                                ''id'', cd.id,
                                ''code'', cd.code,
                                ''name_ar'', cd.name_ar
                            )
                        )
                        FROM %I.districts cd
                        WHERE cd.parent_district_id = d.id
                        AND cd.is_active = true
                    )
                )
                FROM %I.districts d
                WHERE d.is_active = true
                AND (
                    ($2 IS NOT NULL AND d.id = $2)
                    OR ($3 IS NOT NULL AND d.code = $3)
                )
            ),
            ''all_districts'', CASE 
                WHEN $2 IS NULL AND $3 IS NULL THEN (
                    SELECT jsonb_agg(
                        jsonb_build_object(
                            ''id'', d.id,
                            ''code'', d.code,
                            ''name_ar'', d.name_ar,
                            ''district_type'', d.district_type
                        )
                        ORDER BY d.display_order, d.name_ar
                    )
                    FROM %I.districts d
                    WHERE d.is_active = true
                )
                ELSE NULL
            END
        )
    ', v_schema, v_schema, v_schema, v_schema)
    INTO v_result
    USING p_tenant_id, p_district_id, p_district_code;
    
    RETURN v_result;
END;
$$;

-- =====================================================
-- 6. GENERATE AI SYSTEM PROMPT CONTEXT
-- Combines all context for AI system prompt
-- =====================================================

CREATE OR REPLACE FUNCTION public.generate_ai_system_context(
    p_tenant_id UUID,
    p_user_id UUID DEFAULT NULL,
    p_include_services BOOLEAN DEFAULT true,
    p_include_districts BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_tenant_name TEXT;
    v_user_district JSONB;
    v_result JSONB;
BEGIN
    -- Get tenant info
    SELECT schema_name, name INTO v_schema, v_tenant_name
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get user's district if user provided
    IF p_user_id IS NOT NULL THEN
        EXECUTE format('
            SELECT jsonb_build_object(
                ''id'', d.id,
                ''name_ar'', d.name_ar,
                ''code'', d.code
            )
            FROM %I.users u
            LEFT JOIN %I.districts d ON u.district_id = d.id
            WHERE u.id = $1
        ', v_schema, v_schema)
        INTO v_user_district
        USING p_user_id;
    END IF;

    -- Build comprehensive context combining categories and services
    v_result := jsonb_build_object(
        'success', true,
        'tenant', jsonb_build_object(
            'id', p_tenant_id,
            'name', v_tenant_name
        ),
        'user_context', jsonb_build_object(
            'user_id', p_user_id,
            'district', v_user_district
        ),
        -- Use existing production function for categories
        'categories_context', get_categories_for_ai_context(p_tenant_id),
        -- Use new function for civil services
        'services_context', CASE 
            WHEN p_include_services THEN 
                get_services_for_ai_context(p_tenant_id, NULL, NULL)
            ELSE NULL 
        END,
        'districts_context', CASE 
            WHEN p_include_districts THEN 
                get_district_info_for_ai(p_tenant_id, NULL, NULL)
            ELSE NULL 
        END,
        -- Combine both formatted prompts
        'formatted_categories', format_categories_for_ai_prompt(p_tenant_id),
        'formatted_services', format_services_for_ai_prompt(p_tenant_id, 10, true)
    );
    
    RETURN v_result;
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
DECLARE
    v_func TEXT;
    -- NEW functions created by this migration (don't overwrite existing)
    v_new_funcs TEXT[] := ARRAY[
        'get_services_for_ai_context',
        'format_services_for_ai_prompt',
        'search_service_catalog_for_ai',
        'get_service_details_for_ai',
        'get_district_info_for_ai',
        'generate_ai_system_context'
    ];
    -- Existing production functions (should already exist)
    v_existing_funcs TEXT[] := ARRAY[
        'get_categories_for_ai_context',
        'format_categories_for_ai_prompt'
    ];
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'AI/RAG INTEGRATION FUNCTIONS';
    RAISE NOTICE '========================================';
    
    RAISE NOTICE 'NEW functions created:';
    FOREACH v_func IN ARRAY v_new_funcs LOOP
        IF EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public' AND p.proname = v_func
        ) THEN
            RAISE NOTICE '  ✅ %', v_func;
        ELSE
            RAISE NOTICE '  ❌ MISSING: %', v_func;
        END IF;
    END LOOP;
    
    RAISE NOTICE '';
    RAISE NOTICE 'Existing production functions (unchanged):';
    FOREACH v_func IN ARRAY v_existing_funcs LOOP
        IF EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public' AND p.proname = v_func
        ) THEN
            RAISE NOTICE '  ✅ %', v_func;
        ELSE
            RAISE NOTICE '  ⚠️ NOT FOUND: %', v_func;
        END IF;
    END LOOP;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Civil Services AI integration ready!';
    RAISE NOTICE '========================================';
END $$;
