-- ============================================================================
-- CHAT MESSAGE FEEDBACK - Add feedback tracking to chat messages
-- Created: December 14, 2025
-- ============================================================================

SET search_path TO template;

-- Add feedback columns to chat_messages template table
ALTER TABLE IF EXISTS chat_messages 
    ADD COLUMN IF NOT EXISTS feedback VARCHAR(10) CHECK (feedback IN ('positive', 'negative')),
    ADD COLUMN IF NOT EXISTS feedback_at TIMESTAMPTZ;

-- Create index for feedback analytics
CREATE INDEX IF NOT EXISTS idx_chat_messages_feedback ON chat_messages(feedback) WHERE feedback IS NOT NULL;

SET search_path TO public;

-- ============================================================================
-- Update Message Feedback RPC Function
-- ============================================================================

CREATE OR REPLACE FUNCTION update_message_feedback(
    p_tenant_id UUID,
    p_message_id UUID,
    p_feedback VARCHAR(10)
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_updated BOOLEAN;
BEGIN
    -- Validate feedback value
    IF p_feedback NOT IN ('positive', 'negative') THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid feedback value');
    END IF;

    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.chat_messages 
        SET feedback = $1, feedback_at = NOW()
        WHERE id = $2
        RETURNING true
    ', v_schema) INTO v_updated USING p_feedback, p_message_id;

    IF v_updated IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Message not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'message_id', p_message_id, 'feedback', p_feedback);
END;
$$;

-- ============================================================================
-- Helper: Add feedback columns to existing tenant schemas
-- ============================================================================

CREATE OR REPLACE FUNCTION add_chat_feedback_to_schema(p_schema_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
    -- Add feedback column if it doesn't exist
    IF NOT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
          AND table_name = 'chat_messages' 
          AND column_name = 'feedback'
    ) THEN
        EXECUTE format('
            ALTER TABLE %I.chat_messages 
            ADD COLUMN feedback VARCHAR(10) CHECK (feedback IN (''positive'', ''negative'')),
            ADD COLUMN feedback_at TIMESTAMPTZ
        ', p_schema_name);
        
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_%s_cm_feedback ON %I.chat_messages(feedback) WHERE feedback IS NOT NULL
        ', replace(p_schema_name, 'tenant_', ''), p_schema_name);
        
        RETURN jsonb_build_object('success', true, 'schema', p_schema_name, 'columns_added', true);
    END IF;

    RETURN jsonb_build_object('success', true, 'schema', p_schema_name, 'columns_added', false);
END;
$$;

-- ============================================================================
-- Add feedback columns to ALL existing schemas
-- ============================================================================

CREATE OR REPLACE FUNCTION add_chat_feedback_to_all_schemas()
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
        v_result := add_chat_feedback_to_schema(v_schema.schema_name);
        v_results := v_results || jsonb_build_array(v_result);
    END LOOP;

    -- Process template schema
    v_result := add_chat_feedback_to_schema('template');
    v_results := v_results || jsonb_build_array(v_result);

    RETURN jsonb_build_object('success', true, 'schemas_processed', v_results);
END;
$$;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION update_message_feedback TO authenticated;
GRANT EXECUTE ON FUNCTION add_chat_feedback_to_schema TO service_role;
GRANT EXECUTE ON FUNCTION add_chat_feedback_to_all_schemas TO service_role;

-- ============================================================================
-- RUN: Add feedback columns to all existing schemas
-- ============================================================================

SELECT add_chat_feedback_to_all_schemas();
