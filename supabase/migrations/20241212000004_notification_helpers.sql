-- =====================================================
-- NOTIFICATION HELPER RPC FUNCTIONS
-- =====================================================
-- Additional functions for escalation and SLA notifications
-- Date: 2024-12-12
-- =====================================================

-- =====================================================
-- FUNCTION: get_managers_for_notification
-- Gets all managers in a tenant for escalation notifications
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_managers_for_notification(
    p_tenant_id UUID
)
RETURNS TABLE (id UUID, email TEXT, full_name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN;
    END IF;
    
    RETURN QUERY EXECUTE format('
        SELECT u.id, u.email::TEXT, u.full_name::TEXT
        FROM %I.users u
        WHERE u.role = ''support_manager''
        AND u.is_active = true
    ', schema_name);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_managers_for_notification(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_managers_for_notification(UUID) TO service_role;

-- =====================================================
-- FUNCTION: check_sla_deadlines
-- Checks for approaching/breached SLA deadlines
-- Called periodically (by cron job or scheduled function)
-- Returns tickets needing warnings or breach notifications
-- =====================================================
CREATE OR REPLACE FUNCTION public.check_sla_deadlines(
    p_tenant_id UUID,
    p_warning_minutes INT DEFAULT 30
)
RETURNS TABLE (
    ticket_id UUID,
    ticket_number VARCHAR,
    subject VARCHAR,
    assignee_id UUID,
    sla_deadline TIMESTAMPTZ,
    minutes_remaining INT,
    is_breach BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RETURN;
    END IF;
    
    RETURN QUERY EXECUTE format('
        SELECT 
            t.id as ticket_id,
            t.ticket_number,
            t.subject,
            t.assignee_id,
            t.sla_deadline,
            EXTRACT(EPOCH FROM (t.sla_deadline - NOW()))::INT / 60 as minutes_remaining,
            t.sla_deadline <= NOW() as is_breach
        FROM %I.tickets t
        WHERE t.sla_deadline IS NOT NULL
        AND t.status NOT IN (''resolved'', ''closed'')
        AND (
            -- Either breached (past deadline) or warning threshold
            t.sla_deadline <= NOW() + ($1 || '' minutes'')::INTERVAL
        )
        ORDER BY t.sla_deadline ASC
    ', schema_name) USING p_warning_minutes;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_sla_deadlines(UUID, INT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_sla_deadlines(UUID, INT) TO service_role;

-- =====================================================
-- FUNCTION: create_sla_notification
-- Creates SLA warning or breach notification for a ticket
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_sla_notification(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_is_breach BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name TEXT;
    v_ticket RECORD;
    v_notification_id UUID;
    v_title TEXT;
    v_content TEXT;
    v_priority VARCHAR(20);
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';
    
    IF schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;
    
    -- Get ticket details
    EXECUTE format('
        SELECT ticket_number, subject, assignee_id, sla_deadline
        FROM %I.tickets WHERE id = $1
    ', schema_name) INTO v_ticket USING p_ticket_id;
    
    IF v_ticket IS NULL THEN
        RAISE EXCEPTION 'Ticket not found';
    END IF;
    
    IF v_ticket.assignee_id IS NULL THEN
        -- No assignee, skip notification
        RETURN NULL;
    END IF;
    
    -- Set notification content based on breach status
    IF p_is_breach THEN
        v_title := 'خرق SLA: ' || v_ticket.ticket_number;
        v_content := 'تجاوزت التذكرة الموعد النهائي للـ SLA';
        v_priority := 'urgent';
    ELSE
        v_title := 'تحذير SLA: ' || v_ticket.ticket_number;
        v_content := 'الموعد النهائي للتذكرة يقترب';
        v_priority := 'high';
    END IF;
    
    -- Create notification for assignee
    EXECUTE format('
        INSERT INTO %I.notifications (user_id, type, title, content, priority, data)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    ', schema_name) INTO v_notification_id
    USING 
        v_ticket.assignee_id,
        CASE WHEN p_is_breach THEN 'sla_breach' ELSE 'sla_warning' END,
        v_title,
        v_content,
        v_priority,
        jsonb_build_object(
            'ticket_id', p_ticket_id,
            'ticket_number', v_ticket.ticket_number,
            'sla_deadline', v_ticket.sla_deadline,
            'is_breach', p_is_breach
        );
    
    RETURN v_notification_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_sla_notification(UUID, UUID, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_sla_notification(UUID, UUID, BOOLEAN) TO service_role;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Notification helper functions created:';
    RAISE NOTICE '  - get_managers_for_notification';
    RAISE NOTICE '  - check_sla_deadlines';
    RAISE NOTICE '  - create_sla_notification';
END $$;
