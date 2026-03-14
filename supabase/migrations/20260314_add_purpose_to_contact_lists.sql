-- =====================================================
-- Migration: A2 - Add purpose column to contact_lists
-- Task: A2 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Adds a 'purpose' column to contact_lists table to distinguish
-- between general lists, ai_recognized lists (Layer 2), 
-- broadcast lists, and segment lists.
-- Applied to template + all tenant schemas.
-- =====================================================

-- 1. Template schema
ALTER TABLE template.contact_lists
    ADD COLUMN IF NOT EXISTS purpose varchar(30) DEFAULT 'general';

-- Add CHECK constraint for purpose values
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

-- 2. All tenant schemas
DO $$
DECLARE
    v_schema TEXT;
    v_schemas TEXT[] := ARRAY['tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr'];
BEGIN
    FOREACH v_schema IN ARRAY v_schemas
    LOOP
        -- Add column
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
            EXECUTE format(
                'ALTER TABLE %I.contact_lists ADD CONSTRAINT contact_lists_purpose_check CHECK (purpose::text = ANY(ARRAY[''general'', ''ai_recognized'', ''broadcast'', ''segment'']))',
                v_schema
            );
        END IF;

        RAISE NOTICE 'Added purpose column to %.contact_lists', v_schema;
    END LOOP;
END $$;
