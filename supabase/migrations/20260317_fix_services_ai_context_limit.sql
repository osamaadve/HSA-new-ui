-- ============================================================
-- FIX: get_services_for_ai_context LIMIT bug
-- ============================================================
-- The previous version applied LIMIT after jsonb_agg, which doesn't 
-- limit the number of services (aggregation returns 1 row).
-- This fix applies LIMIT in a subquery before aggregation.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_services_for_ai_context(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 100,
    p_featured_only BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_query TEXT;
    v_result JSONB;
    v_services JSONB;
    v_count INTEGER;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants
    WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Tenant not found',
            'services', '[]'::jsonb
        );
    END IF;

    -- Build dynamic query for service catalog
    -- FIXED: Apply LIMIT in subquery before aggregation
    v_query := format('
        WITH limited_services AS (
            SELECT 
                sc.id,
                sc.service_name_ar,
                sc.description_ar,
                sc.section_code,
                sc.section_name_ar,
                sc.agency_name_ar,
                sc.fees_amount,
                sc.fees_text,
                sc.duration_hours,
                sc.duration_text,
                sc.conditions,
                sc.required_documents,
                sc.workflow,
                sc.legal_reference,
                sc.is_featured,
                sc.category_id,
                sc.display_order,
                tc.name_ar as category_name
            FROM %I.service_catalog sc
            LEFT JOIN %I.ticket_categories tc ON sc.category_id = tc.id
            WHERE sc.is_active = true
            %s
            ORDER BY 
                CASE WHEN sc.is_featured THEN 0 ELSE 1 END,
                sc.display_order NULLS LAST,
                sc.section_code,
                sc.service_name_ar
            LIMIT %s
        )
        SELECT 
            COALESCE(jsonb_agg(
                jsonb_build_object(
                    ''id'', ls.id,
                    ''name_ar'', ls.service_name_ar,
                    ''name_en'', COALESCE(ls.service_name_ar, ''''),
                    ''description_ar'', COALESCE(ls.description_ar, ''''),
                    ''section_code'', ls.section_code,
                    ''section_name'', ls.section_name_ar,
                    ''agency_name'', COALESCE(ls.agency_name_ar, ''''),
                    ''fee'', ls.fees_amount,
                    ''fee_text'', COALESCE(ls.fees_text, ''''),
                    ''duration_hours'', ls.duration_hours,
                    ''duration_text'', COALESCE(ls.duration_text, ''''),
                    ''conditions'', COALESCE(ls.conditions, ''[]''::jsonb),
                    ''required_documents'', COALESCE(ls.required_documents, ''[]''::jsonb),
                    ''workflow'', COALESCE(ls.workflow, ''[]''::jsonb),
                    ''legal_reference'', COALESCE(ls.legal_reference, ''''),
                    ''is_featured'', COALESCE(ls.is_featured, false),
                    ''category_id'', ls.category_id,
                    ''category_name'', COALESCE(ls.category_name, '''')
                )
            ), ''[]''::jsonb) as services,
            (SELECT COUNT(*) FROM %I.service_catalog WHERE is_active = true %s) as total_count
        FROM limited_services ls
    ', 
        v_schema_name, 
        v_schema_name,
        CASE WHEN p_featured_only THEN 'AND sc.is_featured = true' ELSE '' END,
        p_limit,
        v_schema_name,
        CASE WHEN p_featured_only THEN 'AND is_featured = true' ELSE '' END
    );

    -- Execute with error handling
    BEGIN
        EXECUTE v_query INTO v_services, v_count;
    EXCEPTION WHEN undefined_table THEN
        -- Table doesn't exist - tenant doesn't have service catalog
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Service catalog not available',
            'services', '[]'::jsonb
        );
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM,
            'services', '[]'::jsonb
        );
    END;

    RETURN jsonb_build_object(
        'success', true,
        'services', COALESCE(v_services, '[]'::jsonb),
        'total_count', COALESCE(v_count, 0),
        'limit_applied', p_limit,
        'featured_only', p_featured_only
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_services_for_ai_context(UUID, INTEGER, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_services_for_ai_context(UUID, INTEGER, BOOLEAN) TO authenticated;

COMMENT ON FUNCTION public.get_services_for_ai_context IS 
'Fetches service catalog entries for AI chat context. Returns pre-joined data optimized for LLM processing with sections, fees, and requirements. FIXED: LIMIT now correctly applied before aggregation.';
