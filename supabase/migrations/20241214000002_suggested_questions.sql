-- ============================================================================
-- SUGGESTED QUESTIONS - Configurable FAQ prompts for chat widget
-- Created: December 14, 2025
-- ============================================================================

SET search_path TO template;

-- Suggested Questions Table
CREATE TABLE IF NOT EXISTS suggested_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question TEXT NOT NULL,
    category VARCHAR(100),
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suggested_questions_active ON suggested_questions(is_active, display_order);
CREATE INDEX IF NOT EXISTS idx_suggested_questions_category ON suggested_questions(category);

-- Add trigger for updated_at
CREATE OR REPLACE TRIGGER update_suggested_questions_updated_at
    BEFORE UPDATE ON suggested_questions
    FOR EACH ROW
    EXECUTE FUNCTION template.update_updated_at_column();

SET search_path TO public;

-- ============================================================================
-- RPC FUNCTIONS
-- ============================================================================

-- Get Suggested Questions
CREATE OR REPLACE FUNCTION get_suggested_questions(
    p_tenant_id UUID,
    p_category VARCHAR(100) DEFAULT NULL,
    p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
    id UUID,
    question TEXT,
    category VARCHAR(100),
    display_order INTEGER
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT sq.id, sq.question, sq.category, sq.display_order
        FROM %I.suggested_questions sq
        WHERE sq.is_active = true
          AND ($1 IS NULL OR sq.category = $1)
        ORDER BY sq.display_order ASC, sq.created_at DESC
        LIMIT $2
    ', v_schema) USING p_category, p_limit;
END;
$$;

-- Create Suggested Question
CREATE OR REPLACE FUNCTION create_suggested_question(
    p_tenant_id UUID,
    p_question TEXT,
    p_category VARCHAR(100) DEFAULT NULL,
    p_display_order INTEGER DEFAULT 0,
    p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.suggested_questions (question, category, display_order, created_by)
        VALUES ($1, $2, $3, $4)
        RETURNING id
    ', v_schema) INTO v_id USING p_question, p_category, p_display_order, p_user_id;

    RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

-- Update Suggested Question
CREATE OR REPLACE FUNCTION update_suggested_question(
    p_tenant_id UUID,
    p_question_id UUID,
    p_updates JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.suggested_questions SET
            question = COALESCE($1->>''question'', question),
            category = COALESCE($1->>''category'', category),
            display_order = COALESCE(($1->>''display_order'')::INTEGER, display_order),
            is_active = COALESCE(($1->>''is_active'')::BOOLEAN, is_active),
            updated_at = NOW()
        WHERE id = $2 RETURNING id
    ', v_schema) INTO v_id USING p_updates, p_question_id;

    IF v_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Question not found');
    END IF;
    RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

-- Delete Suggested Question
CREATE OR REPLACE FUNCTION delete_suggested_question(p_tenant_id UUID, p_question_id UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_deleted BOOLEAN;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('DELETE FROM %I.suggested_questions WHERE id = $1 RETURNING true', v_schema)
    INTO v_deleted USING p_question_id;

    IF v_deleted IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Question not found');
    END IF;
    RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================================================
-- Helper: Add suggested_questions table to existing tenant schemas
-- ============================================================================

CREATE OR REPLACE FUNCTION add_suggested_questions_to_schema(p_schema_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    -- Create table if it doesn't exist
    IF NOT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'suggested_questions'
    ) THEN
        EXECUTE format('
            CREATE TABLE %I.suggested_questions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                question TEXT NOT NULL,
                category VARCHAR(100),
                display_order INTEGER DEFAULT 0,
                is_active BOOLEAN DEFAULT true,
                created_by UUID,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            )', p_schema_name);
        
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_sq_active ON %I.suggested_questions(is_active, display_order)',
            replace(p_schema_name, 'tenant_', ''), p_schema_name);
        
        RETURN jsonb_build_object('success', true, 'schema', p_schema_name, 'table_created', true);
    END IF;

    RETURN jsonb_build_object('success', true, 'schema', p_schema_name, 'table_created', false);
END;
$$;

-- ============================================================================
-- Add to ALL existing schemas
-- ============================================================================

CREATE OR REPLACE FUNCTION add_suggested_questions_to_all_schemas()
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema RECORD;
    v_results JSONB := '[]'::jsonb;
    v_result JSONB;
BEGIN
    -- Process all tenant schemas (only if schema actually exists)
    FOR v_schema IN 
        SELECT t.schema_name 
        FROM public.tenants t
        WHERE t.status = 'active'
        AND EXISTS (
            SELECT 1 FROM information_schema.schemata s 
            WHERE s.schema_name = t.schema_name
        )
    LOOP
        v_result := add_suggested_questions_to_schema(v_schema.schema_name);
        v_results := v_results || jsonb_build_array(v_result);
    END LOOP;

    RETURN jsonb_build_object('success', true, 'schemas_processed', v_results);
END;
$$;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION get_suggested_questions TO authenticated;
GRANT EXECUTE ON FUNCTION create_suggested_question TO authenticated;
GRANT EXECUTE ON FUNCTION update_suggested_question TO authenticated;
GRANT EXECUTE ON FUNCTION delete_suggested_question TO authenticated;
GRANT EXECUTE ON FUNCTION add_suggested_questions_to_schema TO service_role;
GRANT EXECUTE ON FUNCTION add_suggested_questions_to_all_schemas TO service_role;

-- ============================================================================
-- RUN: Add suggested_questions to all existing schemas
-- ============================================================================

SELECT add_suggested_questions_to_all_schemas();
