-- ============================================================
-- Migration: 20251222170000_fix_template_vector_dimensions.sql
-- Purpose: Update industry template vector columns from 1536 to 768 dimensions
--          to match Gemini text-embedding-004 output
-- ============================================================

-- ============================================================
-- Function to fix vector dimensions in a schema
-- ============================================================

CREATE OR REPLACE FUNCTION fix_vector_dimensions_for_schema(p_schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Check if schema exists
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.schemata s
        WHERE s.schema_name = p_schema_name
    ) THEN
        RAISE NOTICE 'Schema % does not exist, skipping', p_schema_name;
        RETURN;
    END IF;

    -- Fix knowledge_embeddings.embedding if exists
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns c
        WHERE c.table_schema = p_schema_name
          AND c.table_name = 'knowledge_embeddings'
          AND c.column_name = 'embedding'
    ) THEN
        EXECUTE format(
            'ALTER TABLE %I.knowledge_embeddings ALTER COLUMN embedding TYPE vector(768)',
            p_schema_name
        );
        RAISE NOTICE '  Fixed knowledge_embeddings.embedding to vector(768) in %', p_schema_name;
    END IF;

    -- Fix chat_messages.embedding if exists
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns c
        WHERE c.table_schema = p_schema_name
          AND c.table_name = 'chat_messages'
          AND c.column_name = 'embedding'
    ) THEN
        EXECUTE format(
            'ALTER TABLE %I.chat_messages ALTER COLUMN embedding TYPE vector(768)',
            p_schema_name
        );
        RAISE NOTICE '  Fixed chat_messages.embedding to vector(768) in %', p_schema_name;
    END IF;

    RAISE NOTICE 'Vector dimensions fixed for schema: %', p_schema_name;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- Apply to all industry templates
-- ============================================================

SELECT fix_vector_dimensions_for_schema('template_hotel');
SELECT fix_vector_dimensions_for_schema('template_hospital');
SELECT fix_vector_dimensions_for_schema('template_software');
SELECT fix_vector_dimensions_for_schema('template_education');
SELECT fix_vector_dimensions_for_schema('template_retail');
SELECT fix_vector_dimensions_for_schema('template_realestate');
SELECT fix_vector_dimensions_for_schema('template_manufacturing');
SELECT fix_vector_dimensions_for_schema('template_finance');

-- Also fix default templates if they exist
SELECT fix_vector_dimensions_for_schema('template');
SELECT fix_vector_dimensions_for_schema('tenant_template');

-- ============================================================
-- Cleanup helper function
-- ============================================================

DROP FUNCTION IF EXISTS fix_vector_dimensions_for_schema(TEXT);

-- ============================================================
-- Verification
-- ============================================================

DO $$
DECLARE
    schema_rec RECORD;
    dim INTEGER;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '=================================================';
    RAISE NOTICE 'VECTOR DIMENSION VERIFICATION';
    RAISE NOTICE '=================================================';

    FOR schema_rec IN 
        SELECT nspname FROM pg_namespace 
        WHERE nspname LIKE 'template%'
        ORDER BY nspname
    LOOP
        -- Check knowledge_embeddings
        SELECT pa.atttypmod INTO dim
        FROM pg_attribute pa
        JOIN pg_class pc ON pa.attrelid = pc.oid
        JOIN pg_namespace pn ON pc.relnamespace = pn.oid
        WHERE pn.nspname = schema_rec.nspname
        AND pc.relname = 'knowledge_embeddings'
        AND pa.attname = 'embedding';
        
        IF dim IS NOT NULL THEN
            IF dim = 768 THEN
                RAISE NOTICE '✅ %.knowledge_embeddings.embedding = 768', schema_rec.nspname;
            ELSE
                RAISE NOTICE '❌ %.knowledge_embeddings.embedding = % (expected 768)', schema_rec.nspname, dim;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=================================================';
END $$;