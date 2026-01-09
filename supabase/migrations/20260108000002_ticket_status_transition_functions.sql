-- =====================================================
-- TICKET STATUS SYSTEM REDESIGN - RPC FUNCTIONS
-- =====================================================
-- Migration: 20260108000002_ticket_status_transition_functions.sql
-- Date: 2026-01-08
-- Purpose: Create RPC functions for validated status transitions with client evaluation
-- =====================================================

-- =====================================================
-- FUNCTION: transition_ticket_status (Tenant-Scoped)
-- =====================================================
-- Main function to transition ticket status with full validation

CREATE OR REPLACE FUNCTION create_transition_ticket_status_function(schema_name TEXT)
RETURNS void AS $$
BEGIN
  EXECUTE format('
    CREATE OR REPLACE FUNCTION %I.transition_ticket_status(
      p_ticket_id uuid,
      p_new_status character varying,
      p_reason text DEFAULT NULL,
      p_solution_summary text DEFAULT NULL,
      p_client_evaluation character varying DEFAULT NULL,
      p_client_evaluation_notes text DEFAULT NULL,
      p_client_evaluation_rating integer DEFAULT NULL
    )
    RETURNS jsonb
    LANGUAGE plpgsql
    SECURITY DEFINER
    AS $func$
    DECLARE
      v_ticket RECORD;
      v_user RECORD;
      v_can_transition boolean := false;
      v_old_status character varying;
      v_result jsonb;
    BEGIN
      -- Get current user info
      SELECT * INTO v_user FROM %I.users WHERE auth_user_id = auth.uid();
      
      IF v_user IS NULL THEN
        RAISE EXCEPTION ''User not found or not authenticated'';
      END IF;
      
      -- Get ticket with current status (with row lock)
      SELECT * INTO v_ticket FROM %I.tickets WHERE id = p_ticket_id FOR UPDATE;
      
      IF v_ticket IS NULL THEN
        RAISE EXCEPTION ''Ticket not found'';
      END IF;
      
      v_old_status := v_ticket.status;
      
      -- Normalize: treat ''resolved'' and ''solved'' as equivalent
      IF v_old_status = ''resolved'' THEN
        v_old_status := ''solved'';
      END IF;
      IF p_new_status = ''resolved'' THEN
        p_new_status := ''solved'';
      END IF;
      
      -- Skip if status is already the target
      IF v_ticket.status = p_new_status THEN
        RETURN jsonb_build_object(
          ''success'', true,
          ''message'', ''Status already set to '' || p_new_status,
          ''ticket_id'', p_ticket_id,
          ''status'', p_new_status
        );
      END IF;
      
      -- ====================================
      -- VALIDATION: Check transition rules
      -- ====================================
      
      CASE
        -- open → in_progress
        WHEN v_old_status = ''open'' AND p_new_status = ''in_progress'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF v_ticket.assignee_id IS NULL THEN
            RAISE EXCEPTION ''Ticket must have an assignee before moving to in_progress'';
          END IF;
          
        -- in_progress → pending
        WHEN v_old_status = ''in_progress'' AND p_new_status = ''pending'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF p_reason IS NULL OR trim(p_reason) = '''' THEN
            RAISE EXCEPTION ''Reason required when moving ticket to pending status'';
          END IF;
          
        -- pending → in_progress
        WHEN v_old_status = ''pending'' AND p_new_status = ''in_progress'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          
        -- in_progress → solved
        WHEN v_old_status = ''in_progress'' AND p_new_status = ''solved'' THEN
          v_can_transition := v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'');
          IF p_solution_summary IS NULL OR trim(p_solution_summary) = '''' THEN
            RAISE EXCEPTION ''Solution summary required when marking ticket as solved'';
          END IF;
          IF length(trim(p_solution_summary)) < 30 THEN
            RAISE EXCEPTION ''Solution summary must be at least 30 characters'';
          END IF;
          
        -- solved → closed (client accepts)
        WHEN v_old_status = ''solved'' AND p_new_status = ''closed'' THEN
          -- Only requester can accept solution
          IF v_user.id = v_ticket.requester_id THEN
            v_can_transition := true;
            IF p_client_evaluation IS NULL OR p_client_evaluation != ''accepted'' THEN
              RAISE EXCEPTION ''Client evaluation must be set to accepted'';
            END IF;
          -- Managers can force close with override
          ELSIF v_user.role IN (''support_manager'', ''system_admin'') AND p_reason IS NOT NULL THEN
            v_can_transition := true;
          ELSE
            RAISE EXCEPTION ''Only the ticket requester can mark a solved ticket as closed via evaluation'';
          END IF;
          
        -- solved → in_progress (client rejects)
        WHEN v_old_status = ''solved'' AND p_new_status = ''in_progress'' THEN
          -- Only requester can reject solution
          IF v_user.id = v_ticket.requester_id THEN
            v_can_transition := true;
            IF p_client_evaluation IS NULL OR p_client_evaluation != ''rejected'' THEN
              RAISE EXCEPTION ''Client evaluation must be set to rejected'';
            END IF;
            IF p_client_evaluation_notes IS NULL OR trim(p_client_evaluation_notes) = '''' THEN
              RAISE EXCEPTION ''Rejection reason required'';
            END IF;
            IF length(trim(p_client_evaluation_notes)) < 20 THEN
              RAISE EXCEPTION ''Rejection reason must be at least 20 characters'';
            END IF;
          -- Agents can move back to in_progress to work on it again
          ELSIF v_user.role IN (''support_agent'', ''support_manager'', ''system_admin'') THEN
            v_can_transition := true;
          ELSE
            RAISE EXCEPTION ''Permission denied for this transition'';
          END IF;
          
        -- Force close (manager override)
        WHEN p_new_status = ''closed'' THEN
          v_can_transition := v_user.role IN (''support_manager'', ''system_admin'');
          IF v_old_status = ''solved'' THEN
            RAISE EXCEPTION ''Cannot force close a ticket awaiting client evaluation. Resolve evaluation first or move back to in_progress.'';
          END IF;
          IF p_reason IS NULL OR trim(p_reason) = '''' THEN
            RAISE EXCEPTION ''Reason required when force closing a ticket'';
          END IF;
          
        -- Reopen closed ticket
        WHEN v_ticket.status = ''closed'' AND p_new_status IN (''open'', ''in_progress'') THEN
          v_can_transition := true;  -- Anyone can reopen
          IF p_reason IS NULL OR trim(p_reason) = '''' THEN
            RAISE EXCEPTION ''Reason required when reopening a ticket'';
          END IF;
          
        ELSE
          RAISE EXCEPTION ''Invalid status transition: %% → %%'', v_ticket.status, p_new_status;
      END CASE;
      
      IF NOT v_can_transition THEN
        RAISE EXCEPTION ''Permission denied for transition: %% → %% (role: %%)'', v_ticket.status, p_new_status, v_user.role;
      END IF;
      
      -- ====================================
      -- UPDATE: Apply status change
      -- ====================================
      
      UPDATE %I.tickets
      SET 
        status = p_new_status,
        updated_at = now(),
        -- Set solved_at when moving to solved
        solved_at = CASE 
          WHEN p_new_status = ''solved'' THEN now()
          WHEN p_new_status = ''in_progress'' AND v_ticket.status IN (''solved'', ''resolved'') THEN NULL  -- Clear on rejection
          ELSE solved_at 
        END,
        -- Set resolved_at for backward compatibility
        resolved_at = CASE 
          WHEN p_new_status = ''solved'' THEN now()
          WHEN p_new_status = ''in_progress'' AND v_ticket.status IN (''solved'', ''resolved'') THEN NULL
          ELSE resolved_at 
        END,
        -- Set closed_at timestamp
        closed_at = CASE 
          WHEN p_new_status = ''closed'' THEN now()
          WHEN p_new_status != ''closed'' THEN NULL  -- Clear when reopening
          ELSE closed_at 
        END,
        -- Update client evaluation fields
        client_evaluation = COALESCE(p_client_evaluation, client_evaluation),
        client_evaluation_at = CASE 
          WHEN p_client_evaluation IS NOT NULL THEN now()
          ELSE client_evaluation_at 
        END,
        client_evaluation_notes = COALESCE(p_client_evaluation_notes, client_evaluation_notes),
        client_evaluation_rating = COALESCE(p_client_evaluation_rating, client_evaluation_rating)
      WHERE id = p_ticket_id;
      
      -- ====================================
      -- LOG: Record status transition
      -- ====================================
      
      INSERT INTO %I.ticket_status_history (
        ticket_id, 
        from_status, 
        to_status, 
        changed_by, 
        changed_by_role, 
        reason, 
        solution_summary,
        metadata
      ) VALUES (
        p_ticket_id, 
        v_ticket.status,  -- Original DB status
        p_new_status, 
        v_user.id, 
        v_user.role, 
        p_reason,
        p_solution_summary,
        jsonb_build_object(
          ''client_evaluation'', p_client_evaluation,
          ''client_evaluation_notes'', p_client_evaluation_notes,
          ''client_evaluation_rating'', p_client_evaluation_rating
        )
      );
      
      -- ====================================
      -- RETURN: Success response
      -- ====================================
      
      v_result := jsonb_build_object(
        ''success'', true,
        ''ticket_id'', p_ticket_id,
        ''old_status'', v_ticket.status,
        ''new_status'', p_new_status,
        ''changed_by'', v_user.id,
        ''changed_by_name'', v_user.full_name,
        ''changed_at'', now(),
        ''requires_client_action'', (p_new_status IN (''solved'', ''resolved''))
      );
      
      RETURN v_result;
    END;
    $func$;
  ', schema_name, schema_name, schema_name, schema_name, schema_name);
  
  RAISE NOTICE 'Created transition_ticket_status function for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tenant schemas
DO $$
DECLARE
  schema_rec RECORD;
BEGIN
  FOR schema_rec IN 
    SELECT schema_name 
    FROM information_schema.schemata 
    WHERE schema_name LIKE 'tenant_%'
  LOOP
    PERFORM create_transition_ticket_status_function(schema_rec.schema_name);
  END LOOP;
END $$;

-- Apply to template schemas
SELECT create_transition_ticket_status_function('tenant_nojomarwa');
SELECT create_transition_ticket_status_function('template_hotel');
SELECT create_transition_ticket_status_function('template_hospital');
SELECT create_transition_ticket_status_function('template_software');
SELECT create_transition_ticket_status_function('template_education');
SELECT create_transition_ticket_status_function('template_retail');
SELECT create_transition_ticket_status_function('template_realestate');
SELECT create_transition_ticket_status_function('template_manufacturing');
SELECT create_transition_ticket_status_function('template_finance');

-- =====================================================
-- FUNCTION: get_ticket_status_history (Tenant-Scoped)
-- =====================================================

CREATE OR REPLACE FUNCTION create_get_status_history_function(schema_name TEXT)
RETURNS void AS $$
BEGIN
  EXECUTE format('
    CREATE OR REPLACE FUNCTION %I.get_ticket_status_history(p_ticket_id uuid)
    RETURNS TABLE (
      id uuid,
      from_status character varying,
      to_status character varying,
      changed_by_id uuid,
      changed_by_name character varying,
      changed_by_role character varying,
      reason text,
      solution_summary text,
      client_evaluation character varying,
      client_evaluation_notes text,
      client_evaluation_rating integer,
      created_at timestamp with time zone
    )
    LANGUAGE plpgsql
    SECURITY DEFINER
    AS $func$
    BEGIN
      RETURN QUERY
      SELECT 
        h.id,
        h.from_status,
        h.to_status,
        u.id as changed_by_id,
        u.full_name as changed_by_name,
        h.changed_by_role,
        h.reason,
        h.solution_summary,
        (h.metadata->>''client_evaluation'')::character varying as client_evaluation,
        (h.metadata->>''client_evaluation_notes'')::text as client_evaluation_notes,
        (h.metadata->>''client_evaluation_rating'')::integer as client_evaluation_rating,
        h.created_at
      FROM %I.ticket_status_history h
      JOIN %I.users u ON h.changed_by = u.id
      WHERE h.ticket_id = p_ticket_id
      ORDER BY h.created_at DESC;
    END;
    $func$;
  ', schema_name, schema_name, schema_name);
  
  RAISE NOTICE 'Created get_ticket_status_history function for schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all schemas
DO $$
DECLARE
  schema_rec RECORD;
BEGIN
  FOR schema_rec IN 
    SELECT schema_name 
    FROM information_schema.schemata 
    WHERE schema_name LIKE 'tenant_%' OR schema_name LIKE 'template_%'
  LOOP
    PERFORM create_get_status_history_function(schema_rec.schema_name);
  END LOOP;
END $$;

-- =====================================================
-- PUBLIC WRAPPER FUNCTIONS (Multi-Tenant)
-- =====================================================

-- Public wrapper for transition_ticket_status
CREATE OR REPLACE FUNCTION public.transition_ticket_status(
  p_tenant_id uuid,
  p_ticket_id uuid,
  p_new_status character varying,
  p_reason text DEFAULT NULL,
  p_solution_summary text DEFAULT NULL,
  p_client_evaluation character varying DEFAULT NULL,
  p_client_evaluation_notes text DEFAULT NULL,
  p_client_evaluation_rating integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name text;
  v_result jsonb;
BEGIN
  -- Get schema name for tenant
  SELECT schema_name INTO v_schema_name 
  FROM public.tenants 
  WHERE id = p_tenant_id;
  
  IF v_schema_name IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Call tenant-specific function
  EXECUTE format('SELECT %I.transition_ticket_status($1, $2, $3, $4, $5, $6, $7)', v_schema_name)
  INTO v_result
  USING p_ticket_id, p_new_status, p_reason, p_solution_summary, 
        p_client_evaluation, p_client_evaluation_notes, p_client_evaluation_rating;
  
  RETURN v_result;
END;
$$;

-- Public wrapper for get_ticket_status_history
CREATE OR REPLACE FUNCTION public.get_ticket_status_history(
  p_tenant_id uuid,
  p_ticket_id uuid
)
RETURNS TABLE (
  id uuid,
  from_status character varying,
  to_status character varying,
  changed_by_id uuid,
  changed_by_name character varying,
  changed_by_role character varying,
  reason text,
  solution_summary text,
  client_evaluation character varying,
  client_evaluation_notes text,
  client_evaluation_rating integer,
  created_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name text;
BEGIN
  -- Get schema name for tenant (using alias to avoid ambiguity with RETURNS TABLE id column)
  SELECT t.schema_name INTO v_schema_name 
  FROM public.tenants t
  WHERE t.id = p_tenant_id;
  
  IF v_schema_name IS NULL THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
  
  -- Call tenant-specific function
  RETURN QUERY EXECUTE format('SELECT * FROM %I.get_ticket_status_history($1)', v_schema_name)
  USING p_ticket_id;
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
DECLARE
  func_count integer;
BEGIN
  -- Check transition function exists
  SELECT COUNT(*) INTO func_count
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE p.proname = 'transition_ticket_status'
    AND n.nspname LIKE 'tenant_%';
  
  IF func_count > 0 THEN
    RAISE NOTICE '✓ transition_ticket_status function created in % tenant schemas', func_count;
  ELSE
    RAISE WARNING '✗ transition_ticket_status function not found';
  END IF;
  
  -- Check history function exists
  SELECT COUNT(*) INTO func_count
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE p.proname = 'get_ticket_status_history'
    AND n.nspname LIKE 'tenant_%';
  
  IF func_count > 0 THEN
    RAISE NOTICE '✓ get_ticket_status_history function created in % tenant schemas', func_count;
  ELSE
    RAISE WARNING '✗ get_ticket_status_history function not found';
  END IF;
  
  -- Check public wrappers exist
  SELECT COUNT(*) INTO func_count
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE n.nspname = 'public'
    AND p.proname IN ('transition_ticket_status', 'get_ticket_status_history');
  
  IF func_count = 2 THEN
    RAISE NOTICE '✓ Public wrapper functions created';
  ELSE
    RAISE WARNING '✗ Public wrapper functions incomplete (found %/2)', func_count;
  END IF;
END $$;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- Summary:
-- ✓ Created transition_ticket_status() function with full validation
-- ✓ Created get_ticket_status_history() function
-- ✓ Applied to all tenant and template schemas
-- ✓ Created public wrapper functions
-- ✓ Added verification checks
-- =====================================================
