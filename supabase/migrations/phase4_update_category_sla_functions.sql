-- =====================================================
-- Phase 4: Update Category Listing & SLA Functions
-- Add SLA fields to categories, prioritize category SLA over priority SLA
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Add Civil Services SLA support with category-level SLA priority
-- =====================================================

-- =====================================================
-- DROP existing functions (safe - uses IF EXISTS)
-- =====================================================
DROP FUNCTION IF EXISTS public.list_ticket_categories(UUID, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.calculate_sla_deadline(UUID, UUID, UUID, UUID);
DROP FUNCTION IF EXISTS public.reset_sla_on_reassignment(UUID, UUID, UUID, UUID);
DROP FUNCTION IF EXISTS public.get_effective_sla(UUID, UUID, UUID, UUID);

-- =====================================================
-- 1. UPDATE list_ticket_categories
-- Add SLA fields: sla_response_hours, sla_resolution_hours, icon, section_code
-- =====================================================
CREATE OR REPLACE FUNCTION public.list_ticket_categories(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
  v_is_active BOOLEAN;
  v_parent_id UUID;
  v_section_code TEXT;  -- NEW: section_code filter
  v_page INTEGER;
  v_limit INTEGER;
  v_offset INTEGER;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN '[]'::json;
  END IF;

  -- Parse filters
  v_is_active := COALESCE((p_filters->>'is_active')::BOOLEAN, NULL);
  v_parent_id := (p_filters->>'parent_id')::UUID;
  v_section_code := p_filters->>'section_code';  -- NEW: section_code filter

  -- Parse pagination
  v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
  v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 100), 200);
  v_offset := (v_page - 1) * v_limit;

  -- Execute in tenant schema with SLA fields
  EXECUTE format('
    SELECT COALESCE(json_agg(row_to_json(t)), ''[]''::json)
    FROM (
      SELECT 
        c.id,
        c.name,
        c.description,
        c.parent_id,
        c.is_active,
        c.created_at,
        c.default_priority_id,
        p.name as parent_name,
        -- NEW: SLA and Civil Services fields
        c.sla_response_hours,
        c.sla_resolution_hours,
        c.icon,
        c.section_code,
        -- NEW: Calculated effective SLA (category overrides priority default)
        COALESCE(c.sla_response_hours, pr.response_time_hours, 4) as effective_response_hours,
        COALESCE(c.sla_resolution_hours, pr.resolution_time_hours, 24) as effective_resolution_hours,
        -- NEW: Count of services in this category
        COALESCE(sc_count.service_count, 0) as service_count
      FROM %I.ticket_categories c
      LEFT JOIN %I.ticket_categories p ON c.parent_id = p.id
      LEFT JOIN %I.ticket_priorities pr ON c.default_priority_id = pr.id
      LEFT JOIN (
        SELECT category_id, COUNT(*) as service_count
        FROM %I.service_catalog
        WHERE is_active = true
        GROUP BY category_id
      ) sc_count ON c.id = sc_count.category_id
      WHERE ($1 IS NULL OR c.is_active = $1)
        AND ($2 IS NULL OR c.parent_id = $2 OR ($2::text = ''null'' AND c.parent_id IS NULL))
        AND ($5 IS NULL OR c.section_code = $5)
      ORDER BY c.name ASC
      LIMIT $3 OFFSET $4
    ) t
  ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING v_is_active, v_parent_id, v_limit, v_offset, v_section_code;
  
  RETURN COALESCE(v_result, '[]'::json);
END;
$$;

-- =====================================================
-- 2. UPDATE calculate_sla_deadline
-- Add p_category_id parameter, check category SLA first
-- =====================================================
CREATE OR REPLACE FUNCTION public.calculate_sla_deadline(
    p_start_time TIMESTAMPTZ,
    p_hours INTEGER,
    p_schema_name TEXT DEFAULT 'tenant_taiz',
    p_category_id UUID DEFAULT NULL,  -- NEW: category_id parameter
    p_priority_id UUID DEFAULT NULL,  -- NEW: priority_id parameter
    p_team_id UUID DEFAULT NULL       -- NEW: team_id for business hours
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_effective_hours INTEGER;
    v_category_hours INTEGER;
    v_priority_hours INTEGER;
BEGIN
    -- Priority order for SLA hours:
    -- 1. Explicit p_hours parameter (if provided and > 0)
    -- 2. Category SLA hours (if category_id provided)
    -- 3. Priority SLA hours (if priority_id provided)
    -- 4. Default fallback (24 hours)
    
    v_effective_hours := p_hours;
    
    -- Check category SLA first (NEW: Civil Services requirement)
    IF p_category_id IS NOT NULL THEN
        EXECUTE format('
            SELECT sla_resolution_hours
            FROM %I.ticket_categories
            WHERE id = $1
        ', p_schema_name)
        INTO v_category_hours
        USING p_category_id;
        
        IF v_category_hours IS NOT NULL AND v_category_hours > 0 THEN
            v_effective_hours := v_category_hours;
        END IF;
    END IF;
    
    -- If no category SLA, check priority SLA
    IF v_effective_hours IS NULL OR v_effective_hours <= 0 THEN
        IF p_priority_id IS NOT NULL THEN
            EXECUTE format('
                SELECT resolution_time_hours
                FROM %I.ticket_priorities
                WHERE id = $1
            ', p_schema_name)
            INTO v_priority_hours
            USING p_priority_id;
            
            IF v_priority_hours IS NOT NULL AND v_priority_hours > 0 THEN
                v_effective_hours := v_priority_hours;
            END IF;
        END IF;
    END IF;
    
    -- Final fallback to default
    v_effective_hours := COALESCE(v_effective_hours, 24);
    
    -- Calculate deadline using business hours
    RETURN public.calculate_business_hours_deadline(
        p_start_time, 
        v_effective_hours, 
        p_schema_name,
        p_team_id
    );
END;
$$;

-- =====================================================
-- 3. UPDATE reset_sla_on_reassignment trigger function
-- Check category SLA first before priority SLA
-- =====================================================
-- Note: This is a trigger function specific to tenant_taiz schema
-- For other tenants, replace 'tenant_taiz' with the appropriate schema name

CREATE OR REPLACE FUNCTION tenant_taiz.reset_sla_on_reassignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_response_hours INTEGER;
    v_resolution_hours INTEGER;
    v_category_response_hours INTEGER;
    v_category_resolution_hours INTEGER;
    v_has_extension_table BOOLEAN;
    v_response_due TIMESTAMPTZ;
    v_resolution_due TIMESTAMPTZ;
BEGIN
    -- Only trigger on reassignment of active tickets
    IF NEW.status NOT IN ('resolved', 'solved', 'closed') THEN
        -- Check if assignee or team changed
        IF (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id)
           OR (OLD.team_id IS DISTINCT FROM NEW.team_id) THEN

            -- NEW: Check category SLA first (Civil Services requirement)
            IF NEW.category_id IS NOT NULL THEN
                SELECT sla_response_hours, sla_resolution_hours
                INTO v_category_response_hours, v_category_resolution_hours
                FROM tenant_taiz.ticket_categories
                WHERE id = NEW.category_id;
            END IF;

            -- Get priority SLA hours as fallback
            SELECT response_time_hours, resolution_time_hours
            INTO v_response_hours, v_resolution_hours
            FROM tenant_taiz.ticket_priorities
            WHERE id = NEW.priority_id;

            -- NEW: Use category SLA if available, else priority, else defaults
            -- Category SLA takes precedence over Priority SLA
            v_response_hours := COALESCE(
                NULLIF(v_category_response_hours, 0),  -- Category first
                v_response_hours,                       -- Then priority
                4                                       -- Default fallback
            );
            v_resolution_hours := COALESCE(
                NULLIF(v_category_resolution_hours, 0), -- Category first
                v_resolution_hours,                      -- Then priority
                24                                       -- Default fallback
            );

            -- Calculate new deadlines using BUSINESS HOURS WITH TEAM_ID
            v_response_due := public.calculate_business_hours_deadline(
                NOW(), 
                v_response_hours, 
                'tenant_taiz',
                NEW.team_id  -- Pass team_id for business hours override
            );
            v_resolution_due := public.calculate_business_hours_deadline(
                NOW(), 
                v_resolution_hours, 
                'tenant_taiz',
                NEW.team_id  -- Pass team_id for business hours override
            );

            -- Reset Response SLA (only if not yet responded)
            IF NEW.first_response_at IS NULL THEN
                NEW.response_due_at := v_response_due;
            END IF;

            -- Always reset Resolution SLA
            NEW.resolution_due_at := v_resolution_due;
            NEW.sla_deadline := NEW.resolution_due_at;

            -- Clear legacy escalation state (fresh start for new team/agent)
            NEW.is_escalated := false;
            NEW.escalation_reason := NULL;
            NEW.escalated_at := NULL;

            -- Clear manager review if team changed
            IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
                NEW.needs_manager_review := false;
                NEW.manager_review_reason := NULL;
                NEW.manager_review_requested_at := NULL;
                NEW.manager_review_requested_by := NULL;
                
                -- Cancel pending SLA extension requests if table exists
                SELECT EXISTS (
                    SELECT 1 FROM information_schema.tables 
                    WHERE table_schema = 'tenant_taiz' 
                    AND table_name = 'sla_extension_requests'
                ) INTO v_has_extension_table;
                
                IF v_has_extension_table THEN
                    UPDATE tenant_taiz.sla_extension_requests
                    SET
                        status = 'cancelled',
                        reviewed_at = NOW(),
                        review_notes = 'Cancelled due to ticket reassignment'
                    WHERE ticket_id = NEW.id
                    AND status = 'pending';
                END IF;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

-- =====================================================
-- 4. NEW: Helper function to get effective SLA for a ticket
-- This can be used by other functions to determine SLA
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_effective_sla(
    p_schema_name TEXT,
    p_category_id UUID,
    p_priority_id UUID
)
RETURNS TABLE (
    response_hours INTEGER,
    resolution_hours INTEGER,
    sla_source TEXT  -- 'category', 'priority', or 'default'
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_cat_response INTEGER;
    v_cat_resolution INTEGER;
    v_pri_response INTEGER;
    v_pri_resolution INTEGER;
    v_source TEXT;
BEGIN
    -- Get category SLA
    IF p_category_id IS NOT NULL THEN
        EXECUTE format('
            SELECT sla_response_hours, sla_resolution_hours
            FROM %I.ticket_categories
            WHERE id = $1
        ', p_schema_name)
        INTO v_cat_response, v_cat_resolution
        USING p_category_id;
    END IF;
    
    -- Get priority SLA
    IF p_priority_id IS NOT NULL THEN
        EXECUTE format('
            SELECT response_time_hours, resolution_time_hours
            FROM %I.ticket_priorities
            WHERE id = $1
        ', p_schema_name)
        INTO v_pri_response, v_pri_resolution
        USING p_priority_id;
    END IF;
    
    -- Determine source and effective values
    -- Category SLA takes precedence
    IF v_cat_response IS NOT NULL AND v_cat_response > 0 THEN
        response_hours := v_cat_response;
        resolution_hours := COALESCE(NULLIF(v_cat_resolution, 0), v_pri_resolution, 24);
        sla_source := 'category';
    ELSIF v_pri_response IS NOT NULL AND v_pri_response > 0 THEN
        response_hours := v_pri_response;
        resolution_hours := COALESCE(v_pri_resolution, 24);
        sla_source := 'priority';
    ELSE
        response_hours := 4;  -- Default response
        resolution_hours := 24;  -- Default resolution
        sla_source := 'default';
    END IF;
    
    RETURN NEXT;
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Updated 3 category/SLA functions:';
    RAISE NOTICE '   - list_ticket_categories (added sla_response_hours, sla_resolution_hours, icon, section_code, service_count)';
    RAISE NOTICE '   - calculate_sla_deadline (added p_category_id, p_priority_id, p_team_id parameters)';
    RAISE NOTICE '   - reset_sla_on_reassignment (category SLA now takes precedence over priority SLA)';
    RAISE NOTICE '';
    RAISE NOTICE '✅ Added 1 new helper function:';
    RAISE NOTICE '   - get_effective_sla (returns effective SLA hours and source for a ticket)';
    RAISE NOTICE '';
    RAISE NOTICE '📝 SLA Priority Order:';
    RAISE NOTICE '   1. Category SLA (if set) - Civil Services specific';
    RAISE NOTICE '   2. Priority SLA (if set) - Standard ticket priority';
    RAISE NOTICE '   3. Default (4h response, 24h resolution)';
END $$;
