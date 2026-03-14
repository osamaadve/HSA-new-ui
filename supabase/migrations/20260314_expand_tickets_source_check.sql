-- =====================================================
-- Migration: Expand tickets source CHECK constraint
-- Task: A1 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Problem: The tickets_source_check constraint only allows
-- 'web','email','api','chat','phone','whatsapp'.
-- Ticket creation for Messenger, Instagram, Telegram, and TikTok
-- crashes with a CHECK constraint violation.
--
-- Fix: Drop and re-add the constraint with all platform sources.
-- Applied to: template schema + all 4 tenant schemas.
-- =====================================================

-- Step 1: Update template schema
ALTER TABLE template.tickets DROP CONSTRAINT IF EXISTS tickets_source_check;
ALTER TABLE template.tickets ADD CONSTRAINT tickets_source_check CHECK (
    (source)::text = ANY (ARRAY[
        'web'::text, 'email'::text, 'api'::text, 'chat'::text, 'phone'::text,
        'whatsapp'::text, 'messenger'::text, 'instagram'::text, 'telegram'::text, 'tiktok'::text
    ])
);

-- Step 2: Update all existing tenant schemas
DO $$
DECLARE
    tenant RECORD;
BEGIN
    FOR tenant IN SELECT schema_name FROM public.tenants WHERE schema_name IN ('tenant_taiz', 'tenant_globalagency', 'tenant_noor', 'tenant_athr')
    LOOP
        EXECUTE format(
            'ALTER TABLE %I.tickets DROP CONSTRAINT IF EXISTS tickets_source_check',
            tenant.schema_name
        );
        EXECUTE format(
            'ALTER TABLE %I.tickets ADD CONSTRAINT tickets_source_check CHECK (
                (source)::text = ANY (ARRAY[
                    ''web''::text, ''email''::text, ''api''::text, ''chat''::text, ''phone''::text,
                    ''whatsapp''::text, ''messenger''::text, ''instagram''::text, ''telegram''::text, ''tiktok''::text
                ])
            )',
            tenant.schema_name
        );
    END LOOP;
END;
$$;
