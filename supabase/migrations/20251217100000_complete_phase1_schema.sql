-- =====================================================
-- PHASE 1 COMPLETION: Enterprise Ticketing Schema Updates
-- =====================================================
-- Date: December 17, 2025
-- Tasks: 1.3, 1.4, 1.5
-- =====================================================

-- =====================================================
-- TASK 1.3: Add resolution_time_hours to ticket_priorities
-- =====================================================
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    -- 1. Update template_schema
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        EXECUTE 'ALTER TABLE template_schema.ticket_priorities ADD COLUMN IF NOT EXISTS resolution_time_hours INTEGER NOT NULL DEFAULT 24';
        EXECUTE 'COMMENT ON COLUMN template_schema.ticket_priorities.resolution_time_hours IS ''Maximum time (in hours) to fully resolve tickets with this priority''';
    END IF;

    -- 2. Update all existing tenant schemas
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            EXECUTE FORMAT(
                'ALTER TABLE %I.ticket_priorities ADD COLUMN IF NOT EXISTS resolution_time_hours INTEGER NOT NULL DEFAULT 24',
                schema_name_text
            );
            EXECUTE FORMAT(
                'COMMENT ON COLUMN %I.ticket_priorities.resolution_time_hours IS %L',
                schema_name_text,
                'Maximum time (in hours) to fully resolve tickets with this priority'
            );
        ELSE
            RAISE NOTICE 'Skipping tenant %, schema % does not exist', schema_name_text, schema_name_text;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Task 1.3 Complete: resolution_time_hours added to all ticket_priorities tables';
END
$$;


-- =====================================================
-- TASK 1.4: Create business_settings table
-- =====================================================
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    -- 1. Update template_schema
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        EXECUTE '
            CREATE TABLE IF NOT EXISTS template_schema.business_settings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                working_days INTEGER[] NOT NULL DEFAULT ARRAY[0,1,2,3,4],
                working_hours_start TIME NOT NULL DEFAULT ''08:00'',
                working_hours_end TIME NOT NULL DEFAULT ''17:00'',
                timezone VARCHAR NOT NULL DEFAULT ''Asia/Riyadh'',
                holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
                holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[],
                escalation_thresholds JSONB NOT NULL DEFAULT ''{"warning_percent": 50, "critical_percent": 80, "auto_escalate_percent": 100}''::jsonb,
                auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
                escalate_to_manager BOOLEAN NOT NULL DEFAULT true,
                escalate_notify_requester BOOLEAN NOT NULL DEFAULT false,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )';
        
        -- Singleton constraint (only one row per tenant)
        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS idx_template_business_settings_singleton ON template_schema.business_settings ((true))';
        
        -- Insert default row
        EXECUTE 'INSERT INTO template_schema.business_settings DEFAULT VALUES ON CONFLICT DO NOTHING';
    END IF;

    -- 2. Update all existing tenant schemas
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            EXECUTE FORMAT(
                $sql$
                CREATE TABLE IF NOT EXISTS %I.business_settings (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    working_days INTEGER[] NOT NULL DEFAULT ARRAY[0,1,2,3,4],
                    working_hours_start TIME NOT NULL DEFAULT '08:00',
                    working_hours_end TIME NOT NULL DEFAULT '17:00',
                    timezone VARCHAR NOT NULL DEFAULT 'Asia/Riyadh',
                    holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
                    holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[],
                    escalation_thresholds JSONB NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "auto_escalate_percent": 100}'::jsonb,
                    auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
                    escalate_to_manager BOOLEAN NOT NULL DEFAULT true,
                    escalate_notify_requester BOOLEAN NOT NULL DEFAULT false,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
                $sql$,
                schema_name_text
            );

            EXECUTE FORMAT(
                'CREATE UNIQUE INDEX IF NOT EXISTS idx_%s_business_settings_singleton ON %I.business_settings ((true))',
                REPLACE(schema_name_text, 'tenant_', ''), schema_name_text
            );

            EXECUTE FORMAT('INSERT INTO %I.business_settings DEFAULT VALUES ON CONFLICT DO NOTHING', schema_name_text);
        ELSE
            RAISE NOTICE 'Skipping tenant %, schema % does not exist', schema_name_text, schema_name_text;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Task 1.4 Complete: business_settings table created in all schemas';
END
$$;


-- =====================================================
-- TASK 1.5: Create ticket_settings table
-- =====================================================
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    -- 1. Update template_schema
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        EXECUTE '
            CREATE TABLE IF NOT EXISTS template_schema.ticket_settings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                priority_mode VARCHAR NOT NULL DEFAULT ''auto'' CHECK (priority_mode IN (''auto'', ''semi_auto'', ''manual'')),
                allow_priority_override_roles VARCHAR[] DEFAULT ARRAY[''support_manager'', ''system_admin''],
                require_category_selection BOOLEAN NOT NULL DEFAULT true,
                show_sla_preview BOOLEAN NOT NULL DEFAULT true,
                show_priority_to_customer BOOLEAN NOT NULL DEFAULT false,
                default_source VARCHAR DEFAULT ''web'',
                auto_assign_on_create BOOLEAN NOT NULL DEFAULT true,
                require_description BOOLEAN NOT NULL DEFAULT true,
                min_description_length INTEGER DEFAULT 20,
                allow_customer_priority_selection BOOLEAN NOT NULL DEFAULT false,
                allow_customer_team_selection BOOLEAN NOT NULL DEFAULT false,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )';
        
        -- Singleton constraint
        EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS idx_template_ticket_settings_singleton ON template_schema.ticket_settings ((true))';
        
        -- Insert default row
        EXECUTE 'INSERT INTO template_schema.ticket_settings DEFAULT VALUES ON CONFLICT DO NOTHING';
    END IF;

    -- 2. Update all existing tenant schemas
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            EXECUTE FORMAT(
                $sql$
                CREATE TABLE IF NOT EXISTS %I.ticket_settings (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    priority_mode VARCHAR NOT NULL DEFAULT 'auto' CHECK (priority_mode IN ('auto', 'semi_auto', 'manual')),
                    allow_priority_override_roles VARCHAR[] DEFAULT ARRAY['support_manager', 'system_admin'],
                    require_category_selection BOOLEAN NOT NULL DEFAULT true,
                    show_sla_preview BOOLEAN NOT NULL DEFAULT true,
                    show_priority_to_customer BOOLEAN NOT NULL DEFAULT false,
                    default_source VARCHAR DEFAULT 'web',
                    auto_assign_on_create BOOLEAN NOT NULL DEFAULT true,
                    require_description BOOLEAN NOT NULL DEFAULT true,
                    min_description_length INTEGER DEFAULT 20,
                    allow_customer_priority_selection BOOLEAN NOT NULL DEFAULT false,
                    allow_customer_team_selection BOOLEAN NOT NULL DEFAULT false,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
                $sql$,
                schema_name_text
            );

            EXECUTE FORMAT(
                'CREATE UNIQUE INDEX IF NOT EXISTS idx_%s_ticket_settings_singleton ON %I.ticket_settings ((true))',
                REPLACE(schema_name_text, 'tenant_', ''), schema_name_text
            );

            EXECUTE FORMAT('INSERT INTO %I.ticket_settings DEFAULT VALUES ON CONFLICT DO NOTHING', schema_name_text);
        ELSE
            RAISE NOTICE 'Skipping tenant %, schema % does not exist', schema_name_text, schema_name_text;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'Task 1.5 Complete: ticket_settings table created in all schemas';
END
$$;


-- =====================================================
-- GRANT PERMISSIONS (with existence checks for policies)
-- =====================================================
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
    exists_policy BOOLEAN;
BEGIN
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;

        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            EXECUTE FORMAT('ALTER TABLE %I.business_settings ENABLE ROW LEVEL SECURITY', schema_name_text);
            EXECUTE FORMAT('ALTER TABLE %I.ticket_settings ENABLE ROW LEVEL SECURITY', schema_name_text);

            -- business_settings_read_policy
            IF NOT EXISTS (
                SELECT 1
                FROM pg_policy p
                JOIN pg_class c ON p.polrelid = c.oid
                JOIN pg_namespace n ON c.relnamespace = n.oid
                WHERE n.nspname = schema_name_text
                  AND c.relname = 'business_settings'
                  AND p.polname = 'business_settings_read_policy'
            ) THEN
                EXECUTE FORMAT(
                    'CREATE POLICY business_settings_read_policy ON %I.business_settings FOR SELECT TO authenticated USING (true)',
                    schema_name_text
                );
            END IF;

            -- business_settings_write_policy
            IF NOT EXISTS (
                SELECT 1
                FROM pg_policy p
                JOIN pg_class c ON p.polrelid = c.oid
                JOIN pg_namespace n ON c.relnamespace = n.oid
                WHERE n.nspname = schema_name_text
                  AND c.relname = 'business_settings'
                  AND p.polname = 'business_settings_write_policy'
            ) THEN
                EXECUTE FORMAT(
                    'CREATE POLICY business_settings_write_policy ON %I.business_settings FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN (''system_admin'', ''support_manager'')))',
                    schema_name_text, schema_name_text
                );
            END IF;

            -- ticket_settings_read_policy
            IF NOT EXISTS (
                SELECT 1
                FROM pg_policy p
                JOIN pg_class c ON p.polrelid = c.oid
                JOIN pg_namespace n ON c.relnamespace = n.oid
                WHERE n.nspname = schema_name_text
                  AND c.relname = 'ticket_settings'
                  AND p.polname = 'ticket_settings_read_policy'
            ) THEN
                EXECUTE FORMAT(
                    'CREATE POLICY ticket_settings_read_policy ON %I.ticket_settings FOR SELECT TO authenticated USING (true)',
                    schema_name_text
                );
            END IF;

            -- ticket_settings_write_policy
            IF NOT EXISTS (
                SELECT 1
                FROM pg_policy p
                JOIN pg_class c ON p.polrelid = c.oid
                JOIN pg_namespace n ON c.relnamespace = n.oid
                WHERE n.nspname = schema_name_text
                  AND c.relname = 'ticket_settings'
                  AND p.polname = 'ticket_settings_write_policy'
            ) THEN
                EXECUTE FORMAT(
                    'CREATE POLICY ticket_settings_write_policy ON %I.ticket_settings FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM %I.users WHERE auth_user_id = auth.uid() AND role IN (''system_admin'', ''support_manager'')))',
                    schema_name_text, schema_name_text
                );
            END IF;

        ELSE
            RAISE NOTICE 'Skipping policies for tenant %, schema % does not exist', schema_name_text, schema_name_text;
        END IF;
    END LOOP;
    
    RAISE NOTICE 'RLS policies created for new tables';
END
$$;


-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'PHASE 1 SCHEMA UPDATES COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Task 1.3: resolution_time_hours added to ticket_priorities';
    RAISE NOTICE 'Task 1.4: business_settings table created';
    RAISE NOTICE 'Task 1.5: ticket_settings table created';
    RAISE NOTICE '=====================================================';
END
$$;