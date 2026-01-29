-- =====================================================
-- INDUSTRY TEMPLATE CREATOR - BLANK TEMPLATE
-- =====================================================
-- 
-- INSTRUCTIONS:
-- 1. Copy this file and rename for your industry (e.g., create_hospitality_template.sql)
-- 2. Update the CONFIGURATION section below with your industry details
-- 3. Modify the TEAMS, PRIORITIES, and CATEGORIES to match your industry
-- 4. Run the script
--
-- EXAMPLES OF INDUSTRIES:
-- - hospitality (hotels, resorts)
-- - technology (IT companies, software)
-- - education (schools, universities)
-- - retail (stores, e-commerce)
-- - finance (banks, insurance)
-- - manufacturing (factories, production)
-- - realestate (property management)
-- =====================================================

-- =====================================================
-- CONFIGURATION - MODIFY THESE VALUES
-- =====================================================
-- Schema name: template_[slug] (e.g., template_hospitality)
-- =====================================================

DO $$
DECLARE
    -- ========================================
    -- CHANGE THESE VARIABLES FOR YOUR INDUSTRY
    -- ========================================
    v_template_slug TEXT := 'CHANGE_ME';        -- URL-safe slug (e.g., 'hospitality')
    v_template_name TEXT := 'CHANGE_ME Template'; -- Display name (e.g., 'Hospitality Template')
    v_industry TEXT := 'CHANGE_ME';             -- Industry type (e.g., 'hospitality')
    v_description TEXT := 'CHANGE_ME description'; -- Full description
    v_icon TEXT := 'building-2';                -- Icon: building-2, heart-pulse, bed, code-2, graduation-cap, shopping-cart, landmark, factory, home
    v_is_default BOOLEAN := false;              -- Set to true if this should be the default template
    
    -- ========================================
    -- Internal variables (don't modify)
    -- ========================================
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    clone_result JSONB;
BEGIN
    -- Validate configuration
    IF v_template_slug = 'CHANGE_ME' THEN
        RAISE EXCEPTION 'You must configure this template! Edit the CONFIGURATION section above.';
    END IF;
    
    v_schema_name := 'template_' || v_template_slug;
    
    -- ========================================
    -- STEP 1: Drop existing schema if exists
    -- ========================================
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema_name) THEN
        RAISE NOTICE 'Dropping existing schema: %', v_schema_name;
        EXECUTE format('DROP SCHEMA %I CASCADE', v_schema_name);
    END IF;
    
    -- ========================================
    -- STEP 2: Clone base template schema
    -- ========================================
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        RAISE EXCEPTION 'Base template schema does not exist. Run clone_tenant_taiz_as_template.sql first.';
    END IF;
    
    RAISE NOTICE '======================================';
    RAISE NOTICE 'Cloning template to %', v_schema_name;
    RAISE NOTICE '======================================';
    
    clone_result := public.clone_schema(
        'template',
        v_schema_name,
        false,
        ARRAY[]::TEXT[]
    );
    
    IF NOT (clone_result->>'success')::boolean THEN
        RAISE EXCEPTION 'Clone failed: %', clone_result->>'message';
    END IF;
    
    RAISE NOTICE 'Schema cloned: % tables', clone_result->>'tables_cloned';
    
    -- ========================================
    -- STEP 3: Clear existing seed data
    -- ========================================
    EXECUTE format('DELETE FROM %I.ticket_categories', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_priorities', v_schema_name);
    EXECUTE format('DELETE FROM %I.teams', v_schema_name);
    
    -- ========================================
    -- STEP 4: INSERT YOUR TEAMS HERE
    -- ========================================
    -- Modify the INSERT below for your industry teams
    -- ========================================
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, settings, is_active) VALUES
        ('General Support', 'General customer support team', 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb, true),
        ('Technical Support', 'Technical issues and troubleshooting', 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb, true),
        ('Billing Support', 'Billing and payment inquiries', 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb, true),
        ('Escalations', 'Escalated and complex issues', 
            '{"auto_assign": false, "distribution_method": "manual", "max_tickets_per_agent": 5}'::jsonb, true)
        -- ADD MORE TEAMS AS NEEDED
    $sql$, v_schema_name);
    
    -- ========================================
    -- STEP 5: INSERT YOUR PRIORITIES HERE
    -- ========================================
    -- Modify the INSERT below for your industry priorities
    -- ========================================
    EXECUTE format($sql$
        INSERT INTO %I.ticket_priorities (name, level, color, response_time_hours, resolution_time_hours, is_default) VALUES
        ('Critical', 1, '#DC2626', 1, 4, false),     -- 1 hour response, 4 hour resolution
        ('High', 2, '#F59E0B', 4, 24, false),        -- 4 hour response, 24 hour resolution
        ('Normal', 3, '#22C55E', 8, 48, true),       -- 8 hour response, 48 hour resolution (default)
        ('Low', 4, '#6B7280', 24, 72, false)         -- 24 hour response, 72 hour resolution
        -- MODIFY PRIORITIES AS NEEDED FOR YOUR INDUSTRY
    $sql$, v_schema_name);
    
    -- ========================================
    -- STEP 6: INSERT YOUR CATEGORIES HERE
    -- ========================================
    -- This is a simplified example - expand for your industry
    -- ========================================
    DECLARE
        v_general_team_id UUID;
        v_technical_team_id UUID;
        v_billing_team_id UUID;
        v_normal_priority_id UUID;
        v_high_priority_id UUID;
        v_parent_cat_id UUID;
    BEGIN
        -- Get team IDs
        EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) 
            INTO v_general_team_id USING 'General Support';
        EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) 
            INTO v_technical_team_id USING 'Technical Support';
        EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) 
            INTO v_billing_team_id USING 'Billing Support';
        
        -- Get priority IDs
        EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE name = $1', v_schema_name) 
            INTO v_normal_priority_id USING 'Normal';
        EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE name = $1', v_schema_name) 
            INTO v_high_priority_id USING 'High';
        
        -- Parent Category 1: General
        EXECUTE format($cat$
            INSERT INTO %I.ticket_categories (name, description, default_team_id, is_active)
            VALUES ('General Inquiries', 'General questions and information', $1, true)
            RETURNING id
        $cat$, v_schema_name) INTO v_parent_cat_id USING v_general_team_id;
        
        -- Child categories
        EXECUTE format($cat$
            INSERT INTO %I.ticket_categories (name, description, parent_id, default_priority_id, default_team_id, is_active) VALUES
            ('Information Request', 'General information requests', $1, $2, $3, true),
            ('Feedback', 'Customer feedback and suggestions', $1, $2, $3, true),
            ('Complaint', 'Customer complaints', $1, $4, $3, true)
        $cat$, v_schema_name) USING v_parent_cat_id, v_normal_priority_id, v_general_team_id, v_high_priority_id;
        
        -- Parent Category 2: Technical
        EXECUTE format($cat$
            INSERT INTO %I.ticket_categories (name, description, default_team_id, is_active)
            VALUES ('Technical Support', 'Technical issues and help', $1, true)
            RETURNING id
        $cat$, v_schema_name) INTO v_parent_cat_id USING v_technical_team_id;
        
        EXECUTE format($cat$
            INSERT INTO %I.ticket_categories (name, description, parent_id, default_priority_id, default_team_id, is_active) VALUES
            ('Bug Report', 'Report bugs and issues', $1, $2, $3, true),
            ('How-To', 'How to use features', $1, $4, $3, true),
            ('Access Issue', 'Login and access problems', $1, $2, $3, true)
        $cat$, v_schema_name) USING v_parent_cat_id, v_high_priority_id, v_technical_team_id, v_normal_priority_id;
        
        -- Parent Category 3: Billing
        EXECUTE format($cat$
            INSERT INTO %I.ticket_categories (name, description, default_team_id, is_active)
            VALUES ('Billing', 'Billing and payment support', $1, true)
            RETURNING id
        $cat$, v_schema_name) INTO v_parent_cat_id USING v_billing_team_id;
        
        EXECUTE format($cat$
            INSERT INTO %I.ticket_categories (name, description, parent_id, default_priority_id, default_team_id, is_active) VALUES
            ('Invoice Question', 'Questions about invoices', $1, $2, $3, true),
            ('Payment Issue', 'Payment processing problems', $1, $4, $3, true),
            ('Refund Request', 'Request for refunds', $1, $2, $3, true)
        $cat$, v_schema_name) USING v_parent_cat_id, v_normal_priority_id, v_billing_team_id, v_high_priority_id;
        
        -- ADD MORE PARENT CATEGORIES AND CHILDREN AS NEEDED FOR YOUR INDUSTRY
    END;
    
    -- ========================================
    -- STEP 7: Get counts for verification
    -- ========================================
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    
    -- ========================================
    -- STEP 8: Register in tenant_templates
    -- ========================================
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (
        name, slug, schema_name, description, industry, icon,
        is_default, is_active, seed_data_tables, metadata
    ) VALUES (
        v_template_name,
        v_template_slug,
        v_schema_name,
        v_description,
        v_industry,
        v_icon,
        v_is_default,
        true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
        jsonb_build_object(
            'created_at', NOW(),
            'version', '1.0.0',
            'seed_data', jsonb_build_object(
                'teams', v_team_count,
                'priorities', v_priority_count,
                'categories', v_category_count
            )
        )
    ) RETURNING id INTO v_template_id;
    
    -- ========================================
    -- SUCCESS MESSAGE
    -- ========================================
    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║     TEMPLATE CREATED SUCCESSFULLY                            ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Template: %', v_template_name;
    RAISE NOTICE '║  ID: %', v_template_id;
    RAISE NOTICE '║  Schema: %', v_schema_name;
    RAISE NOTICE '║  Industry: %', v_industry;
    RAISE NOTICE '║  Teams: %', v_team_count;
    RAISE NOTICE '║  Priorities: %', v_priority_count;
    RAISE NOTICE '║  Categories: %', v_category_count;
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
