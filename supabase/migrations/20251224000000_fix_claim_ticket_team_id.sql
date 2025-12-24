-- ============================================================
-- Migration: 20251224000000_fix_claim_ticket_team_id.sql
-- Purpose: Fix claim_ticket to also set team_id from agent's team
-- Issue: Tickets claimed by agents have team_id: null, breaking escalation
-- ============================================================

-- Drop and recreate the claim_ticket function
CREATE OR REPLACE FUNCTION public.claim_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_agent_id UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSON;
    v_ticket_number TEXT;
    v_current_assignee UUID;
    v_agent_team_id UUID;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants 
    WHERE id = p_tenant_id AND status = 'active';
  
    IF v_schema_name IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Invalid or inactive tenant');
    END IF;

    -- Check if ticket is already assigned
    EXECUTE format('
        SELECT assignee_id, ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0'')
        FROM %I.tickets 
        WHERE id = $1
    ', v_schema_name)
    INTO v_current_assignee, v_ticket_number
    USING p_ticket_id;
  
    IF v_ticket_number IS NULL THEN
        RETURN json_build_object('success', false, 'error', 'Ticket not found');
    END IF;
  
    IF v_current_assignee IS NOT NULL THEN
        RETURN json_build_object('success', false, 'error', 'التذكرة مسندة بالفعل لوكيل آخر');
    END IF;

    -- Get the agent's team_id
    EXECUTE format('
        SELECT team_id FROM %I.users WHERE id = $1
    ', v_schema_name)
    INTO v_agent_team_id
    USING p_agent_id;

    -- Claim the ticket (atomic update) - NOW INCLUDES team_id!
    EXECUTE format('
        UPDATE %I.tickets 
        SET 
            assignee_id = $1,
            team_id = $2,
            status = ''in_progress'',
            updated_at = NOW()
        WHERE id = $3
        AND assignee_id IS NULL
        RETURNING json_build_object(
            ''id'', id,
            ''ticket_number'', ''TKT-'' || LPAD(ticket_number::TEXT, 6, ''0''),
            ''status'', status,
            ''assignee_id'', assignee_id,
            ''team_id'', team_id
        )
    ', v_schema_name)
    INTO v_result
    USING p_agent_id, v_agent_team_id, p_ticket_id;
  
    IF v_result IS NULL THEN
        -- Race condition: someone else claimed it
        RETURN json_build_object('success', false, 'error', 'التذكرة مسندة بالفعل لوكيل آخر');
    END IF;

    -- Return success with ticket data
    RETURN json_build_object(
        'success', true,
        'message', 'تم استلام التذكرة بنجاح',
        'data', v_result
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.claim_ticket(UUID, UUID, UUID) TO authenticated;

-- ============================================================
-- COMPLETION NOTICE
-- ============================================================

DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'FIX COMPLETE: claim_ticket now sets team_id';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Changes:';
    RAISE NOTICE '  - Gets agent team_id from users table';
    RAISE NOTICE '  - Sets ticket.team_id = agent.team_id on claim';
    RAISE NOTICE '  - Returns team_id in response';
    RAISE NOTICE '=====================================================';
END $$;
