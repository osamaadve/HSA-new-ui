-- ============================================================================
-- CHAT HANDOFF - Human agent handoff from AI chat
-- Created: December 14, 2025
-- ============================================================================

SET search_path TO template;

-- Chat Handoff Requests Table
CREATE TABLE IF NOT EXISTS chat_handoff_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
    assigned_agent_id UUID REFERENCES users(id) ON DELETE SET NULL,
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    declined_at TIMESTAMPTZ,
    expired_at TIMESTAMPTZ,
    summary TEXT,
    priority VARCHAR(10) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    reason TEXT,
    metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_chat_handoff_status ON chat_handoff_requests(status);
CREATE INDEX IF NOT EXISTS idx_chat_handoff_session ON chat_handoff_requests(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_handoff_agent ON chat_handoff_requests(assigned_agent_id);

-- Add chat_session_id to tickets if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = 'template' AND table_name = 'tickets' AND column_name = 'chat_session_id'
    ) THEN
        ALTER TABLE template.tickets ADD COLUMN chat_session_id UUID REFERENCES template.chat_sessions(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_tickets_chat_session ON template.tickets(chat_session_id);
    END IF;
END $$;

SET search_path TO public;

-- ============================================================================
-- RPC FUNCTIONS
-- ============================================================================

-- Create Handoff Request
CREATE OR REPLACE FUNCTION create_handoff_request(
    p_tenant_id UUID,
    p_session_id UUID,
    p_summary TEXT DEFAULT NULL,
    p_priority VARCHAR(10) DEFAULT 'normal',
    p_reason TEXT DEFAULT NULL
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

    -- Check if there's already a pending handoff for this session
    EXECUTE format('
        SELECT id FROM %I.chat_handoff_requests 
        WHERE session_id = $1 AND status = ''pending''
        LIMIT 1
    ', v_schema) INTO v_id USING p_session_id;

    IF v_id IS NOT NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Handoff already pending', 'handoff_id', v_id);
    END IF;

    EXECUTE format('
        INSERT INTO %I.chat_handoff_requests (session_id, summary, priority, reason)
        VALUES ($1, $2, $3, $4)
        RETURNING id
    ', v_schema) INTO v_id USING p_session_id, p_summary, p_priority, p_reason;

    RETURN jsonb_build_object('success', true, 'handoff_id', v_id);
END;
$$;

-- List Pending Handoffs (for agents)
CREATE OR REPLACE FUNCTION list_pending_handoffs(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 20
)
RETURNS TABLE (
    handoff_id UUID,
    session_id UUID,
    status VARCHAR(20),
    priority VARCHAR(10),
    summary TEXT,
    reason TEXT,
    requested_at TIMESTAMPTZ,
    user_name TEXT,
    user_email TEXT,
    message_count BIGINT
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    RETURN QUERY EXECUTE format('
        SELECT 
            hr.id as handoff_id,
            hr.session_id,
            hr.status,
            hr.priority,
            hr.summary,
            hr.reason,
            hr.requested_at,
            u.name as user_name,
            u.email as user_email,
            (SELECT COUNT(*) FROM %I.chat_messages cm WHERE cm.session_id = hr.session_id) as message_count
        FROM %I.chat_handoff_requests hr
        JOIN %I.chat_sessions cs ON cs.id = hr.session_id
        LEFT JOIN %I.users u ON u.id = cs.user_id
        WHERE hr.status = ''pending''
        ORDER BY 
            CASE hr.priority 
                WHEN ''urgent'' THEN 1 
                WHEN ''high'' THEN 2 
                WHEN ''normal'' THEN 3 
                ELSE 4 
            END,
            hr.requested_at ASC
        LIMIT $1
    ', v_schema, v_schema, v_schema, v_schema) USING p_limit;
END;
$$;

-- Accept Handoff
CREATE OR REPLACE FUNCTION accept_handoff(
    p_tenant_id UUID,
    p_handoff_id UUID,
    p_agent_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_session_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.chat_handoff_requests 
        SET status = ''accepted'', assigned_agent_id = $2, accepted_at = NOW()
        WHERE id = $1 AND status = ''pending''
        RETURNING session_id
    ', v_schema) INTO v_session_id USING p_handoff_id, p_agent_id;

    IF v_session_id IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Handoff not found or already processed');
    END IF;

    RETURN jsonb_build_object('success', true, 'session_id', v_session_id);
END;
$$;

-- Decline Handoff
CREATE OR REPLACE FUNCTION decline_handoff(
    p_tenant_id UUID,
    p_handoff_id UUID,
    p_agent_id UUID,
    p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_updated BOOLEAN;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.chat_handoff_requests 
        SET status = ''declined'', declined_at = NOW(), 
            metadata = metadata || jsonb_build_object(''declined_by'', $2::text, ''decline_reason'', $3)
        WHERE id = $1 AND status = ''pending''
        RETURNING true
    ', v_schema) INTO v_updated USING p_handoff_id, p_agent_id, p_reason;

    IF v_updated IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Handoff not found or already processed');
    END IF;

    RETURN jsonb_build_object('success', true);
END;
$$;

-- Get Ticket Chat History
CREATE OR REPLACE FUNCTION get_ticket_chat_history(
    p_tenant_id UUID,
    p_ticket_id UUID
)
RETURNS TABLE (
    message_id UUID,
    role VARCHAR(20),
    content TEXT,
    sources JSONB,
    feedback VARCHAR(10),
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
    v_session_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found'; END IF;

    -- Get chat session linked to ticket
    EXECUTE format('
        SELECT chat_session_id FROM %I.tickets WHERE id = $1
    ', v_schema) INTO v_session_id USING p_ticket_id;

    IF v_session_id IS NULL THEN
        RETURN;
    END IF;

    RETURN QUERY EXECUTE format('
        SELECT cm.id, cm.role, cm.content, cm.sources, cm.feedback, cm.created_at
        FROM %I.chat_messages cm
        WHERE cm.session_id = $1
        ORDER BY cm.created_at ASC
    ', v_schema) USING v_session_id;
END;
$$;

-- ============================================================================
-- Helper: Add handoff tables to existing tenant schemas
-- ============================================================================

CREATE OR REPLACE FUNCTION add_handoff_to_schema(p_schema_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_changes INTEGER := 0;
BEGIN
    -- Create handoff_requests table if not exists
    IF NOT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'chat_handoff_requests'
    ) THEN
        EXECUTE format('
            CREATE TABLE %I.chat_handoff_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                session_id UUID NOT NULL REFERENCES %I.chat_sessions(id) ON DELETE CASCADE,
                status VARCHAR(20) DEFAULT ''pending'' CHECK (status IN (''pending'', ''accepted'', ''declined'', ''expired'', ''cancelled'')),
                assigned_agent_id UUID REFERENCES %I.users(id) ON DELETE SET NULL,
                requested_at TIMESTAMPTZ DEFAULT NOW(),
                accepted_at TIMESTAMPTZ,
                declined_at TIMESTAMPTZ,
                expired_at TIMESTAMPTZ,
                summary TEXT,
                priority VARCHAR(10) DEFAULT ''normal'' CHECK (priority IN (''low'', ''normal'', ''high'', ''urgent'')),
                reason TEXT,
                metadata JSONB DEFAULT ''{}''
            )', p_schema_name, p_schema_name, p_schema_name);
        
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_%s_hr_status ON %I.chat_handoff_requests(status)',
            replace(p_schema_name, 'tenant_', ''), p_schema_name);
        v_changes := v_changes + 1;
    END IF;

    -- Add chat_session_id to tickets if not exists
    IF NOT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = p_schema_name AND table_name = 'tickets' AND column_name = 'chat_session_id'
    ) THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN chat_session_id UUID REFERENCES %I.chat_sessions(id) ON DELETE SET NULL',
            p_schema_name, p_schema_name);
        v_changes := v_changes + 1;
    END IF;

    RETURN jsonb_build_object('success', true, 'schema', p_schema_name, 'changes', v_changes);
END;
$$;

-- Add to all schemas
CREATE OR REPLACE FUNCTION add_handoff_to_all_schemas()
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema RECORD;
    v_results JSONB := '[]'::jsonb;
    v_result JSONB;
BEGIN
    -- Process only schemas that actually exist
    FOR v_schema IN 
        SELECT t.schema_name 
        FROM public.tenants t
        WHERE t.status = 'active'
        AND EXISTS (
            SELECT 1 FROM information_schema.schemata s 
            WHERE s.schema_name = t.schema_name
        )
    LOOP
        v_result := add_handoff_to_schema(v_schema.schema_name);
        v_results := v_results || jsonb_build_array(v_result);
    END LOOP;

    RETURN jsonb_build_object('success', true, 'schemas_processed', v_results);
END;
$$;

-- ============================================================================
-- GRANT PERMISSIONS
-- ============================================================================

GRANT EXECUTE ON FUNCTION create_handoff_request TO authenticated;
GRANT EXECUTE ON FUNCTION list_pending_handoffs TO authenticated;
GRANT EXECUTE ON FUNCTION accept_handoff TO authenticated;
GRANT EXECUTE ON FUNCTION decline_handoff TO authenticated;
GRANT EXECUTE ON FUNCTION get_ticket_chat_history TO authenticated;
GRANT EXECUTE ON FUNCTION add_handoff_to_schema TO service_role;
GRANT EXECUTE ON FUNCTION add_handoff_to_all_schemas TO service_role;

-- ============================================================================
-- RUN: Add handoff tables to all existing schemas
-- ============================================================================

SELECT add_handoff_to_all_schemas();
