-- ============================================================================
-- Phase 4: Database Indexes & Category Auto-Creation
-- ============================================================================
-- Purpose: 
--   1. Create performance indexes for district/service queries
--   2. Auto-create categories from service catalog entries
--
-- Created: 2026-01-25
-- ============================================================================

-- ============================================================================
-- PART 1: Database Indexes for tenant_taiz
-- ============================================================================

-- Districts indexes
CREATE INDEX IF NOT EXISTS idx_districts_active 
    ON tenant_taiz.districts(is_active) 
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_districts_code 
    ON tenant_taiz.districts(code);

-- Service Catalog indexes
CREATE INDEX IF NOT EXISTS idx_service_catalog_section 
    ON tenant_taiz.service_catalog(section_code);

CREATE INDEX IF NOT EXISTS idx_service_catalog_category 
    ON tenant_taiz.service_catalog(category_id);

CREATE INDEX IF NOT EXISTS idx_service_catalog_active 
    ON tenant_taiz.service_catalog(is_active) 
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_service_catalog_name_search 
    ON tenant_taiz.service_catalog USING gin(to_tsvector('arabic', service_name_ar));

-- Users indexes
CREATE INDEX IF NOT EXISTS idx_users_district 
    ON tenant_taiz.users(district_id);

-- Tickets indexes
CREATE INDEX IF NOT EXISTS idx_tickets_district 
    ON tenant_taiz.tickets(district_id);

CREATE INDEX IF NOT EXISTS idx_tickets_service 
    ON tenant_taiz.tickets(service_catalog_id);

-- ============================================================================
-- PART 2: Category Auto-Creation Function
-- ============================================================================
-- Syncs ticket_categories with service_catalog entries
-- Creates parent categories from sections and child categories from services

CREATE OR REPLACE FUNCTION sync_categories_from_services(
    p_schema_name TEXT,
    p_dry_run BOOLEAN DEFAULT true
)
RETURNS TABLE (
    action TEXT,
    category_name TEXT,
    parent_name TEXT,
    team_name TEXT,
    status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_parent_id UUID;
    v_team_id UUID;
    v_section RECORD;
    v_service RECORD;
    v_created_parents INTEGER := 0;
    v_created_children INTEGER := 0;
    v_skipped INTEGER := 0;
BEGIN
    -- ========================================================================
    -- Step 1: Create parent categories from service sections
    -- ========================================================================
    
    FOR v_section IN EXECUTE format('
        SELECT DISTINCT 
            section_code,
            section_name_ar
        FROM %I.service_catalog
        WHERE is_active = true
        ORDER BY section_code
    ', p_schema_name)
    LOOP
        -- Check if parent category exists
        EXECUTE format('
            SELECT id FROM %I.ticket_categories
            WHERE name = $1 AND parent_id IS NULL
        ', p_schema_name)
        INTO v_parent_id
        USING v_section.section_name_ar;
        
        IF v_parent_id IS NULL THEN
            IF NOT p_dry_run THEN
                -- Create parent category
                EXECUTE format('
                    INSERT INTO %I.ticket_categories (name, description, is_active, created_at, updated_at)
                    VALUES ($1, $2, true, NOW(), NOW())
                    RETURNING id
                ', p_schema_name)
                INTO v_parent_id
                USING v_section.section_name_ar, 
                      'قسم ' || v_section.section_name_ar || ' - تم إنشاؤه تلقائياً من كتالوج الخدمات';
            END IF;
            
            v_created_parents := v_created_parents + 1;
            
            RETURN QUERY SELECT 
                'CREATE_PARENT'::TEXT,
                v_section.section_name_ar::TEXT,
                NULL::TEXT,
                NULL::TEXT,
                CASE WHEN p_dry_run THEN 'DRY_RUN' ELSE 'CREATED' END::TEXT;
        ELSE
            v_skipped := v_skipped + 1;
            
            RETURN QUERY SELECT 
                'SKIP_PARENT'::TEXT,
                v_section.section_name_ar::TEXT,
                NULL::TEXT,
                NULL::TEXT,
                'EXISTS'::TEXT;
        END IF;
    END LOOP;

    -- ========================================================================
    -- Step 2: Create child categories from services
    -- ========================================================================
    
    FOR v_service IN EXECUTE format('
        SELECT 
            s.id AS service_id,
            s.section_code,
            s.section_name_ar,
            s.service_name_ar,
            s.description_ar,
            s.category_id AS existing_category_id
        FROM %I.service_catalog s
        WHERE s.is_active = true
        ORDER BY s.section_code, s.service_name_ar
    ', p_schema_name)
    LOOP
        -- Get parent category ID
        EXECUTE format('
            SELECT id FROM %I.ticket_categories
            WHERE name = $1 AND parent_id IS NULL
        ', p_schema_name)
        INTO v_parent_id
        USING v_service.section_name_ar;
        
        -- Skip if service already has a category linked
        IF v_service.existing_category_id IS NOT NULL THEN
            v_skipped := v_skipped + 1;
            
            RETURN QUERY SELECT 
                'SKIP_SERVICE'::TEXT,
                v_service.service_name_ar::TEXT,
                v_service.section_name_ar::TEXT,
                NULL::TEXT,
                'ALREADY_LINKED'::TEXT;
            CONTINUE;
        END IF;
        
        -- Check if child category already exists
        EXECUTE format('
            SELECT id FROM %I.ticket_categories
            WHERE name = $1 AND parent_id = $2
        ', p_schema_name)
        INTO v_team_id  -- reusing variable
        USING v_service.service_name_ar, v_parent_id;
        
        IF v_team_id IS NOT NULL THEN
            -- Category exists, link it to service
            IF NOT p_dry_run THEN
                EXECUTE format('
                    UPDATE %I.service_catalog 
                    SET category_id = $1, updated_at = NOW()
                    WHERE id = $2
                ', p_schema_name)
                USING v_team_id, v_service.service_id;
            END IF;
            
            RETURN QUERY SELECT 
                'LINK_EXISTING'::TEXT,
                v_service.service_name_ar::TEXT,
                v_service.section_name_ar::TEXT,
                NULL::TEXT,
                CASE WHEN p_dry_run THEN 'DRY_RUN' ELSE 'LINKED' END::TEXT;
        ELSE
            -- Try to find matching team
            EXECUTE format('
                SELECT id, name FROM %I.teams
                WHERE name ILIKE ''%%'' || $1 || ''%%''
                   OR name ILIKE ''%%'' || $2 || ''%%''
                LIMIT 1
            ', p_schema_name)
            INTO v_team_id
            USING v_service.section_name_ar, v_service.section_code;
            
            IF NOT p_dry_run THEN
                -- Create child category
                EXECUTE format('
                    INSERT INTO %I.ticket_categories 
                    (name, description, parent_id, default_team_id, is_active, created_at, updated_at)
                    VALUES ($1, $2, $3, $4, true, NOW(), NOW())
                    RETURNING id
                ', p_schema_name)
                INTO v_team_id  -- category id
                USING v_service.service_name_ar,
                      COALESCE(v_service.description_ar, 'خدمة ' || v_service.service_name_ar),
                      v_parent_id,
                      v_team_id;  -- team_id or NULL
                
                -- Link category to service
                EXECUTE format('
                    UPDATE %I.service_catalog 
                    SET category_id = $1, updated_at = NOW()
                    WHERE id = $2
                ', p_schema_name)
                USING v_team_id, v_service.service_id;
            END IF;
            
            v_created_children := v_created_children + 1;
            
            RETURN QUERY SELECT 
                'CREATE_CHILD'::TEXT,
                v_service.service_name_ar::TEXT,
                v_service.section_name_ar::TEXT,
                NULL::TEXT,
                CASE WHEN p_dry_run THEN 'DRY_RUN' ELSE 'CREATED' END::TEXT;
        END IF;
    END LOOP;

    -- ========================================================================
    -- Summary row
    -- ========================================================================
    RETURN QUERY SELECT 
        'SUMMARY'::TEXT,
        ('Parents: ' || v_created_parents || ', Children: ' || v_created_children)::TEXT,
        ('Skipped: ' || v_skipped)::TEXT,
        NULL::TEXT,
        CASE WHEN p_dry_run THEN 'DRY_RUN_COMPLETE' ELSE 'SYNC_COMPLETE' END::TEXT;
END;
$$;

COMMENT ON FUNCTION sync_categories_from_services IS 
'Syncs ticket_categories with service_catalog. Use p_dry_run=true to preview changes.';

-- ============================================================================
-- PART 3: Add SLA columns to categories if missing
-- ============================================================================

DO $$
BEGIN
    -- Add sla_response_hours if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_taiz' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'sla_response_hours'
    ) THEN
        ALTER TABLE tenant_taiz.ticket_categories 
        ADD COLUMN sla_response_hours INTEGER;
    END IF;

    -- Add sla_resolution_hours if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_taiz' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'sla_resolution_hours'
    ) THEN
        ALTER TABLE tenant_taiz.ticket_categories 
        ADD COLUMN sla_resolution_hours INTEGER;
    END IF;

    -- Add icon if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_taiz' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'icon'
    ) THEN
        ALTER TABLE tenant_taiz.ticket_categories 
        ADD COLUMN icon VARCHAR(50);
    END IF;

    -- Add section_code if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_taiz' 
        AND table_name = 'ticket_categories' 
        AND column_name = 'section_code'
    ) THEN
        ALTER TABLE tenant_taiz.ticket_categories 
        ADD COLUMN section_code VARCHAR(20);
    END IF;
END $$;

-- ============================================================================
-- Verification Queries
-- ============================================================================
/*
-- List all indexes on district/service columns:
SELECT schemaname, tablename, indexname 
FROM pg_indexes 
WHERE schemaname = 'tenant_taiz' 
  AND (indexname LIKE '%district%' OR indexname LIKE '%service%');

-- Preview category sync (dry run):
SELECT * FROM sync_categories_from_services('tenant_taiz', true);

-- Apply category sync:
SELECT * FROM sync_categories_from_services('tenant_taiz', false);

-- Check service-category links:
SELECT 
    sc.service_name_ar,
    sc.section_name_ar,
    c.name AS category_name,
    p.name AS parent_category
FROM tenant_taiz.service_catalog sc
LEFT JOIN tenant_taiz.ticket_categories c ON sc.category_id = c.id
LEFT JOIN tenant_taiz.ticket_categories p ON c.parent_id = p.id
ORDER BY sc.section_code, sc.service_name_ar;
*/
