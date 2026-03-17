-- =====================================================
-- Migration: Fix ai_recognized for ALL tenant schemas
-- =====================================================
-- Previous migrations (20260314_add_purpose_to_contact_lists.sql and
-- 20260314_seed_ai_recognized_contact_lists.sql) only applied to 4 
-- hardcoded tenants. This migration dynamically finds ALL tenant 
-- schemas and applies the fix to each.
-- =====================================================

-- 1. Add purpose column to template schema (if not exists)
ALTER TABLE template.contact_lists
    ADD COLUMN IF NOT EXISTS purpose varchar(30) DEFAULT 'general';

-- Add CHECK constraint for template (if not exists)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'contact_lists_purpose_check' 
        AND conrelid = 'template.contact_lists'::regclass
    ) THEN
        ALTER TABLE template.contact_lists
            ADD CONSTRAINT contact_lists_purpose_check 
            CHECK (purpose::text = ANY(ARRAY['general', 'ai_recognized', 'broadcast', 'segment']));
    END IF;
END $$;

-- Seed ai_recognized list in template (if not exists)
INSERT INTO template.contact_lists (name, description, list_type, purpose, is_active)
VALUES (
    'العملاء المعتمدون',
    'العملاء المعتمدون للمساعد الذكي - يتم ترقية مستوى الخدمة تلقائياً',
    'manual',
    'ai_recognized',
    true
)
ON CONFLICT DO NOTHING;

-- 2. Apply to ALL tenant schemas dynamically
DO $$
DECLARE
    v_schema TEXT;
    v_has_table BOOLEAN;
BEGIN
    -- Find all tenant schemas (schemas starting with 'tenant_')
    FOR v_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        ORDER BY schema_name
    LOOP
        -- Check if contact_lists table exists in this schema
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = v_schema 
            AND table_name = 'contact_lists'
        ) INTO v_has_table;
        
        IF NOT v_has_table THEN
            RAISE NOTICE 'Skipping % - no contact_lists table', v_schema;
            CONTINUE;
        END IF;
        
        -- Add purpose column if not exists
        EXECUTE format(
            'ALTER TABLE %I.contact_lists ADD COLUMN IF NOT EXISTS purpose varchar(30) DEFAULT ''general''',
            v_schema
        );
        
        -- Add CHECK constraint if not exists
        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE c.conname = 'contact_lists_purpose_check'
            AND n.nspname = v_schema
        ) THEN
            BEGIN
                EXECUTE format(
                    'ALTER TABLE %I.contact_lists ADD CONSTRAINT contact_lists_purpose_check CHECK (purpose::text = ANY(ARRAY[''general'', ''ai_recognized'', ''broadcast'', ''segment'']))',
                    v_schema
                );
            EXCEPTION WHEN OTHERS THEN
                RAISE NOTICE 'Could not add constraint to % - %', v_schema, SQLERRM;
            END;
        END IF;
        
        -- Seed ai_recognized contact list if not exists
        EXECUTE format('
            INSERT INTO %I.contact_lists (name, description, list_type, purpose, is_active)
            SELECT 
                ''العملاء المعتمدون'',
                ''العملاء المعتمدون للمساعد الذكي - يتم ترقية مستوى الخدمة تلقائياً'',
                ''manual'',
                ''ai_recognized'',
                true
            WHERE NOT EXISTS (
                SELECT 1 FROM %I.contact_lists WHERE purpose = ''ai_recognized''
            )
        ', v_schema, v_schema);
        
        RAISE NOTICE 'Fixed ai_recognized in %', v_schema;
    END LOOP;
END $$;

-- 3. Verify the fix
DO $$
DECLARE
    v_schema TEXT;
    v_count INTEGER;
BEGIN
    RAISE NOTICE '=== Verification ===';
    
    FOR v_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        ORDER BY schema_name
    LOOP
        EXECUTE format('
            SELECT COUNT(*) FROM %I.contact_lists WHERE purpose = ''ai_recognized''
        ', v_schema) INTO v_count;
        
        IF v_count > 0 THEN
            RAISE NOTICE '% has ai_recognized list: OK', v_schema;
        ELSE
            RAISE WARNING '% is MISSING ai_recognized list!', v_schema;
        END IF;
    END LOOP;
END $$;
