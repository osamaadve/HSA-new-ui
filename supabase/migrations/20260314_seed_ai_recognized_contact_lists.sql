-- =====================================================
-- Migration: G1 - Seed default ai_recognized contact lists
-- Task: G1 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Creates one default 'ai_recognized' contact list per schema
-- (template + all tenants). Uses ON CONFLICT to be idempotent.
-- =====================================================

-- 1. Template schema
INSERT INTO template.contact_lists (name, description, list_type, purpose, is_active)
VALUES (
    'العملاء المعتمدون',
    'العملاء المعتمدون للمساعد الذكي - يتم ترقية مستوى الخدمة تلقائياً',
    'manual',
    'ai_recognized',
    true
)
ON CONFLICT DO NOTHING;

-- 2. All tenant schemas
DO $$
DECLARE
    v_schema TEXT;
    v_schemas TEXT[] := ARRAY['tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr'];
BEGIN
    FOREACH v_schema IN ARRAY v_schemas
    LOOP
        EXECUTE format('
            INSERT INTO %I.contact_lists (name, description, list_type, purpose, is_active)
            VALUES (
                ''العملاء المعتمدون'',
                ''العملاء المعتمدون للمساعد الذكي - يتم ترقية مستوى الخدمة تلقائياً'',
                ''manual'',
                ''ai_recognized'',
                true
            )
            ON CONFLICT DO NOTHING
        ', v_schema);

        RAISE NOTICE 'Seeded ai_recognized contact list in %', v_schema;
    END LOOP;
END $$;
