-- =====================================================
-- Database Reset Script - Clean Start
-- =====================================================
-- Purpose: Reset database for fresh start after migrations
-- 
-- Actions:
-- 1. Delete all tenant_* schemas EXCEPT tenant_nojomarwa
-- 2. KEEP all template_* schemas (industry templates)
-- 3. Leave all other schemas alone (auth, public, extensions, etc.)
-- 4. Reset tenant_nojomarwa data (keep users only)
-- =====================================================
-- ⚠️ WARNING: This script is DESTRUCTIVE. Run only in development!
-- =====================================================

-- =====================================================
-- STEP 1: Delete unwanted tenant schemas
-- Only deletes schemas starting with 'tenant_' except tenant_nojomarwa
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'STEP 1: Deleting unwanted tenant schemas';
    RAISE NOTICE '=====================================================';

    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        AND schema_name != 'tenant_nojomarwa'
    LOOP
        RAISE NOTICE 'Dropping schema: %', schema_record.schema_name;
        EXECUTE format('DROP SCHEMA IF EXISTS %I CASCADE', schema_record.schema_name);
    END LOOP;

    RAISE NOTICE 'Tenant schema cleanup complete.';
END $$;

-- =====================================================
-- STEP 2: Delete tenants from public.tenants table
-- Only removes tenant records for deleted schemas
-- =====================================================
DO $$
DECLARE
    deleted_count INTEGER;
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'STEP 2: Cleaning public.tenants table';
    RAISE NOTICE '=====================================================';

    -- Delete tenants that are not nojomarwa
    DELETE FROM public.tenants 
    WHERE schema_name LIKE 'tenant_%'
    AND schema_name != 'tenant_nojomarwa';

    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RAISE NOTICE 'Deleted % tenant records from public.tenants', deleted_count;
END $$;

-- =====================================================
-- STEP 3: Keep ALL template_* schemas (industry templates)
-- No deletion - just listing what exists
-- =====================================================
DO $$
DECLARE
    schema_record RECORD;
    template_count INTEGER := 0;
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'STEP 3: Preserving all template_* schemas';
    RAISE NOTICE '=====================================================';

    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'template_%'
        ORDER BY schema_name
    LOOP
        RAISE NOTICE 'Keeping template: %', schema_record.schema_name;
        template_count := template_count + 1;
    END LOOP;

    RAISE NOTICE 'Total templates preserved: %', template_count;
END $$;

-- =====================================================
-- STEP 4: Reset tenant_nojomarwa data (KEEP USERS ONLY)
-- =====================================================
DO $$
DECLARE
    v_schema TEXT := 'tenant_nojomarwa';
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'STEP 4: Resetting tenant_nojomarwa data';
    RAISE NOTICE '=====================================================';

    -- Check if schema exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema) THEN
        RAISE NOTICE 'Schema % does not exist, skipping reset.', v_schema;
        RETURN;
    END IF;

    -- Delete ticket-related data first (respecting foreign keys)
    -- Each wrapped in exception handler for missing tables
    
    BEGIN
        EXECUTE format('DELETE FROM %I.ticket_comments', v_schema);
        RAISE NOTICE 'Deleted ticket_comments';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'ticket_comments does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.ticket_attachments', v_schema);
        RAISE NOTICE 'Deleted ticket_attachments';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'ticket_attachments does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.ticket_activities', v_schema);
        RAISE NOTICE 'Deleted ticket_activities';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'ticket_activities does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.ticket_tags', v_schema);
        RAISE NOTICE 'Deleted ticket_tags';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'ticket_tags does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.tickets', v_schema);
        RAISE NOTICE 'Deleted tickets';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'tickets does not exist, skipping.';
    END;

    -- Delete KB and chat data
    BEGIN
        EXECUTE format('DELETE FROM %I.kb_articles', v_schema);
        RAISE NOTICE 'Deleted kb_articles';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'kb_articles does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.kb_categories', v_schema);
        RAISE NOTICE 'Deleted kb_categories';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'kb_categories does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.chat_messages', v_schema);
        RAISE NOTICE 'Deleted chat_messages';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'chat_messages does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.chat_sessions', v_schema);
        RAISE NOTICE 'Deleted chat_sessions';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'chat_sessions does not exist, skipping.';
    END;

    -- Delete notifications
    BEGIN
        EXECUTE format('DELETE FROM %I.notifications', v_schema);
        RAISE NOTICE 'Deleted notifications';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'notifications does not exist, skipping.';
    END;

    -- Delete SLA and assignment logs if they exist
    BEGIN
        EXECUTE format('DELETE FROM %I.sla_logs', v_schema);
        RAISE NOTICE 'Deleted sla_logs';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'sla_logs does not exist, skipping.';
    END;

    BEGIN
        EXECUTE format('DELETE FROM %I.assignment_logs', v_schema);
        RAISE NOTICE 'Deleted assignment_logs';
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'assignment_logs does not exist, skipping.';
    END;

    -- Reset settings to defaults (don't delete, just reset)
    RAISE NOTICE 'Resetting business_settings to defaults...';
    BEGIN
        EXECUTE format($sql$
            UPDATE %I.business_settings SET
                working_days = ARRAY[0,1,2,3,4],
                working_hours_start = '08:00',
                working_hours_end = '17:00',
                timezone = 'Asia/Riyadh',
                holiday_dates = ARRAY[]::DATE[],
                holiday_names = ARRAY[]::TEXT[],
                auto_escalate_enabled = true,
                updated_at = NOW()
        $sql$, v_schema);
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'business_settings table does not exist, skipping.';
    END;

    RAISE NOTICE 'Resetting ticket_settings to defaults...';
    BEGIN
        EXECUTE format($sql$
            UPDATE %I.ticket_settings SET
                priority_mode = 'auto',
                auto_assign_on_create = true,
                require_category_selection = true,
                allow_customer_priority_selection = false,
                show_sla_preview = true,
                updated_at = NOW()
        $sql$, v_schema);
    EXCEPTION WHEN undefined_table THEN
        RAISE NOTICE 'ticket_settings table does not exist, skipping.';
    END;

    -- Reset categories (remove default mappings but keep categories)
    RAISE NOTICE 'Resetting category default mappings...';
    BEGIN
        EXECUTE format($sql$
            UPDATE %I.ticket_categories SET
                default_priority_id = NULL,
                default_team_id = NULL
        $sql$, v_schema);
    EXCEPTION WHEN undefined_column THEN
        RAISE NOTICE 'Category default columns do not exist, skipping.';
    END;

    -- =====================================================
    -- KEEP these tables intact:
    -- - users (all user accounts)
    -- - teams (team structure)
    -- - team_members (team memberships)
    -- - ticket_priorities (priority definitions)
    -- - ticket_categories (category structure, but reset mappings)
    -- - widget_config (widget settings)
    -- =====================================================

    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'tenant_nojomarwa reset complete!';
    RAISE NOTICE 'Preserved: users, teams, team_members, priorities, categories';
    RAISE NOTICE 'Reset: tickets, KB, chat, notifications, settings';
    RAISE NOTICE '=====================================================';
END $$;

-- =====================================================
-- STEP 5: Clean up orphaned auth users (optional)
-- This removes auth.users that no longer have tenant associations
-- =====================================================
-- UNCOMMENT IF NEEDED:
/*
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'STEP 5: Cleaning orphaned auth users';
    RAISE NOTICE '=====================================================';

    -- Delete auth users who are not in any remaining tenant
    -- Be VERY careful with this!
    DELETE FROM auth.users 
    WHERE id NOT IN (
        SELECT auth_user_id FROM tenant_nojomarwa.users WHERE auth_user_id IS NOT NULL
    )
    AND id NOT IN (
        -- Keep system admin users
        SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'system_admin'
    );

    RAISE NOTICE 'Auth user cleanup complete.';
END $$;
*/

-- =====================================================
-- STEP 6: Vacuum and analyze for performance
-- =====================================================
-- Run these manually after the script:
-- VACUUM ANALYZE;

-- =====================================================
-- SUMMARY
-- =====================================================
DO $$
DECLARE
    template_list TEXT := '';
    schema_record RECORD;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE '✅ DATABASE RESET COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE '';
    RAISE NOTICE 'DELETED:';
    RAISE NOTICE '  - All tenant_* schemas except tenant_nojomarwa';
    RAISE NOTICE '';
    RAISE NOTICE 'PRESERVED:';
    RAISE NOTICE '  - tenant_nojomarwa (data reset, users kept)';
    
    -- List all preserved templates
    FOR schema_record IN 
        SELECT schema_name FROM information_schema.schemata 
        WHERE schema_name LIKE 'template_%'
        ORDER BY schema_name
    LOOP
        RAISE NOTICE '  - % (template)', schema_record.schema_name;
    END LOOP;
    
    RAISE NOTICE '  - All other schemas (auth, public, extensions, etc.)';
    RAISE NOTICE '';
    RAISE NOTICE 'NEXT STEPS:';
    RAISE NOTICE '  1. Run: VACUUM ANALYZE;';
    RAISE NOTICE '  2. Test login with existing users';
    RAISE NOTICE '  3. Reconfigure categories with priority/team defaults';
    RAISE NOTICE '  4. Create test tickets to verify system';
    RAISE NOTICE '=====================================================';
END $$;
