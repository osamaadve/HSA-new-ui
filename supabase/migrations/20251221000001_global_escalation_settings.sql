-- ============================================================
-- Migration: 20251221000001_global_escalation_settings.sql
-- Purpose: Create global escalation settings singleton table
-- Task: 1.3
-- ============================================================

-- ============================================================
-- PART 1: Update create_template_schema function to include global_escalation_settings
-- ============================================================

CREATE OR REPLACE FUNCTION create_global_escalation_settings_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create table
    EXECUTE format($inner$
        CREATE TABLE IF NOT EXISTS %I.global_escalation_settings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            
            -- Master switch
            escalation_enabled BOOLEAN NOT NULL DEFAULT true,
            
            -- Admin-defined escalation matrix
            -- Schema: { "allowed_paths": [{"from": "uuid", "to": ["uuid"]}], "deny_all_except_listed": true }
            allowed_escalation_matrix JSONB NOT NULL DEFAULT '{
                "allowed_paths": [],
                "deny_all_except_listed": true
            }'::jsonb,
            
            -- Guardrails
            require_escalation_reason BOOLEAN NOT NULL DEFAULT true,
            notify_source_manager_on_escalation BOOLEAN NOT NULL DEFAULT true,
            max_escalations_per_ticket INTEGER NOT NULL DEFAULT 3,
            escalation_cooldown_hours INTEGER NOT NULL DEFAULT 1,
            
            -- Audit
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
    $inner$, schema_name);

    -- Singleton constraint - only one row allowed
    EXECUTE format(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_%s_global_escalation_settings_singleton ON %I.global_escalation_settings ((true))',
        REPLACE(schema_name, 'template_', ''), schema_name
    );

    -- Insert default row if not exists
    EXECUTE format(
        'INSERT INTO %I.global_escalation_settings (id) VALUES (gen_random_uuid()) ON CONFLICT DO NOTHING',
        schema_name
    );

    -- Updated_at trigger (reuse existing function if available)
    EXECUTE format(
        'DROP TRIGGER IF EXISTS tr_global_escalation_settings_updated_at ON %I.global_escalation_settings',
        schema_name
    );
    
    -- Create trigger using a simple approach
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.update_global_escalation_settings_updated_at()
        RETURNS TRIGGER AS $func$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql
    $inner$, schema_name);
    
    EXECUTE format(
        'CREATE TRIGGER tr_global_escalation_settings_updated_at BEFORE UPDATE ON %I.global_escalation_settings FOR EACH ROW EXECUTE FUNCTION %I.update_global_escalation_settings_updated_at()',
        schema_name, schema_name
    );

    -- RLS
    EXECUTE format(
        'ALTER TABLE %I.global_escalation_settings ENABLE ROW LEVEL SECURITY',
        schema_name
    );

    -- Policies
    EXECUTE format(
        'DROP POLICY IF EXISTS "Admins can manage global escalation settings" ON %I.global_escalation_settings',
        schema_name
    );
    EXECUTE format($inner$
        CREATE POLICY "Admins can manage global escalation settings"
            ON %I.global_escalation_settings
            FOR ALL
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM %I.users
                    WHERE auth_user_id = auth.uid() AND role = 'system_admin'
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM %I.users
                    WHERE auth_user_id = auth.uid() AND role = 'system_admin'
                )
            )
    $inner$, schema_name, schema_name, schema_name);

    EXECUTE format(
        'DROP POLICY IF EXISTS "Managers can view global escalation settings" ON %I.global_escalation_settings',
        schema_name
    );
    EXECUTE format($inner$
        CREATE POLICY "Managers can view global escalation settings"
            ON %I.global_escalation_settings
            FOR SELECT
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM %I.users
                    WHERE auth_user_id = auth.uid() AND role IN ('system_admin', 'support_manager')
                )
            )
    $inner$, schema_name, schema_name);
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- PART 2: Apply to all template schemas
-- ============================================================

SELECT create_global_escalation_settings_for_schema('template_hotel');
SELECT create_global_escalation_settings_for_schema('template_hospital');
SELECT create_global_escalation_settings_for_schema('template_software');
SELECT create_global_escalation_settings_for_schema('template_education');
SELECT create_global_escalation_settings_for_schema('template_retail');
SELECT create_global_escalation_settings_for_schema('template_realestate');
SELECT create_global_escalation_settings_for_schema('template_manufacturing');
SELECT create_global_escalation_settings_for_schema('template_finance');

-- ============================================================
-- PART 3: Apply to all active tenant schemas
-- ============================================================

DO $$
DECLARE
    tenant_record RECORD;
BEGIN
    FOR tenant_record IN
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        PERFORM create_global_escalation_settings_for_schema(tenant_record.schema_name);
    END LOOP;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON FUNCTION create_global_escalation_settings_for_schema(TEXT) IS 
    'Creates global_escalation_settings table in the specified schema with RLS policies';

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASK 1.3 COMPLETE: global_escalation_settings created';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Table: global_escalation_settings (singleton)';
    RAISE NOTICE 'Applied to: all template schemas + active tenants';
    RAISE NOTICE '=====================================================';
END $$;
