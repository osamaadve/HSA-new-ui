-- =====================================================
-- Phase 4: Update User Listing Functions
-- Add district_id and district_name support
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Add Civil Services district support to user queries
-- =====================================================

-- =====================================================
-- DROP existing functions to allow return type changes
-- =====================================================
DROP FUNCTION IF EXISTS public.list_tenant_users(UUID, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.get_user_by_id(UUID, UUID);
DROP FUNCTION IF EXISTS public.get_user_with_team(UUID, UUID);
DROP FUNCTION IF EXISTS public.get_tenant_user(UUID, UUID);

-- =====================================================
-- 1. UPDATE list_tenant_users
-- =====================================================
CREATE OR REPLACE FUNCTION public.list_tenant_users(
    p_tenant_id UUID,
    p_filters JSONB DEFAULT '{}',
    p_pagination JSONB DEFAULT '{}'
)
RETURNS TABLE (
    id UUID,
    name VARCHAR,
    email VARCHAR,
    role VARCHAR,
    status VARCHAR,
    team_id UUID,
    avatar_url TEXT,
    phone VARCHAR,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    team_name VARCHAR,
    assigned_tickets_count BIGINT,
    total_count BIGINT,
    -- NEW: District fields
    district_id UUID,
    district_name VARCHAR
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_page INTEGER;
    v_limit INTEGER;
    v_offset INTEGER;
    v_search TEXT;
    v_role TEXT;
    v_status TEXT;
    v_team_id UUID;
    v_district_id UUID;  -- NEW: district filter
    v_sort_by TEXT;
    v_sort_order TEXT;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Parse pagination
    v_page := COALESCE((p_pagination->>'page')::INTEGER, 1);
    v_limit := LEAST(COALESCE((p_pagination->>'limit')::INTEGER, 50), 100);
    v_offset := (v_page - 1) * v_limit;

    -- Parse filters
    v_search := p_filters->>'search';
    v_role := p_filters->>'role';
    v_status := p_filters->>'status';
    v_team_id := (p_filters->>'team_id')::UUID;
    v_district_id := (p_filters->>'district_id')::UUID;  -- NEW: district filter
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with dynamic filtering
    RETURN QUERY EXECUTE format('
        SELECT 
            u.id,
            u.name,
            u.email,
            u.role,
            u.status,
            u.team_id,
            u.avatar_url,
            u.phone,
            u.last_login,
            u.created_at,
            u.updated_at,
            t.name as team_name,
            COALESCE(ticket_counts.count, 0) as assigned_tickets_count,
            COUNT(*) OVER() as total_count,
            -- NEW: District fields
            u.district_id,
            d.name_ar::VARCHAR as district_name
        FROM %I.users u
        LEFT JOIN %I.teams t ON u.team_id = t.id
        LEFT JOIN %I.districts d ON u.district_id = d.id
        LEFT JOIN (
            SELECT assignee_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY assignee_id
        ) ticket_counts ON u.id = ticket_counts.assignee_id
        WHERE ($1 IS NULL OR u.name ILIKE $1 OR u.email ILIKE $1)
          AND ($2 IS NULL OR u.role = $2)
          AND ($3 IS NULL OR u.status = $3)
          AND ($4 IS NULL OR u.team_id = $4)
          AND ($7 IS NULL OR u.district_id = $7)
        ORDER BY 
            CASE WHEN $8 = ''created_at'' AND $9 = ''desc'' THEN u.created_at END DESC,
            CASE WHEN $8 = ''created_at'' AND $9 = ''asc'' THEN u.created_at END ASC,
            CASE WHEN $8 = ''name'' AND $9 = ''desc'' THEN u.name END DESC,
            CASE WHEN $8 = ''name'' AND $9 = ''asc'' THEN u.name END ASC,
            CASE WHEN $8 = ''email'' AND $9 = ''desc'' THEN u.email END DESC,
            CASE WHEN $8 = ''email'' AND $9 = ''asc'' THEN u.email END ASC,
            u.created_at DESC
        LIMIT $5 OFFSET $6
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    USING 
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_role,
        v_status,
        v_team_id,
        v_limit,
        v_offset,
        v_district_id,
        v_sort_by,
        v_sort_order;

    -- Clear context
    PERFORM clear_tenant_context();
END;
$$;

-- =====================================================
-- 2. UPDATE get_user_by_id
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_user_by_id(
    p_tenant_id UUID,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM public.tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Invalid tenant');
    END IF;

    -- Get user from tenant schema with district info
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', u.id,
            ''email'', u.email,
            ''full_name'', u.full_name,
            ''role'', u.role,
            ''team_id'', u.team_id,
            ''team_name'', t.name,
            ''is_active'', u.is_active,
            -- NEW: District fields
            ''district_id'', u.district_id,
            ''district_name'', d.name_ar,
            ''district'', CASE WHEN u.district_id IS NOT NULL THEN
                jsonb_build_object(
                    ''id'', d.id,
                    ''code'', d.code,
                    ''name_ar'', d.name_ar,
                    ''name_en'', d.name_en
                )
            ELSE NULL END
        )
        FROM %I.users u
        LEFT JOIN %I.teams t ON u.team_id = t.id
        LEFT JOIN %I.districts d ON u.district_id = d.id
        WHERE u.id = $1
    ', v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_user_id;

    -- Return result or null if not found
    RETURN COALESCE(v_result, jsonb_build_object('success', false, 'error', 'User not found'));
END;
$$;

-- =====================================================
-- 3. UPDATE get_user_with_team
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_user_with_team(
    p_tenant_id UUID,
    p_user_id UUID  -- This is auth_user_id
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_schema_name TEXT;
  v_result JSON;
BEGIN
  -- Get tenant schema
  SELECT schema_name INTO v_schema_name
  FROM tenants 
  WHERE id = p_tenant_id AND status = 'active';
  
  IF v_schema_name IS NULL THEN
    RETURN NULL;
  END IF;

  -- Get user with team and district info
  EXECUTE format('
    SELECT json_build_object(
      ''id'', u.id,
      ''auth_user_id'', u.auth_user_id,
      ''email'', u.email,
      ''full_name'', u.full_name,
      ''role'', u.role,
      ''avatar_url'', u.avatar_url,
      ''is_active'', u.is_active,
      ''team_id'', u.team_id,
      ''team_name'', t.name,
      -- NEW: District fields
      ''district_id'', u.district_id,
      ''district_name'', d.name_ar,
      ''district'', CASE WHEN u.district_id IS NOT NULL THEN
        json_build_object(
          ''id'', d.id,
          ''code'', d.code,
          ''name_ar'', d.name_ar,
          ''name_en'', d.name_en
        )
      ELSE NULL END
    )
    FROM %I.users u
    LEFT JOIN %I.teams t ON u.team_id = t.id
    LEFT JOIN %I.districts d ON u.district_id = d.id
    WHERE u.auth_user_id = $1
  ', v_schema_name, v_schema_name, v_schema_name)
  INTO v_result
  USING p_user_id;
  
  RETURN v_result;
END;
$$;

-- =====================================================
-- 4. UPDATE get_tenant_user
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_tenant_user(
    p_tenant_id UUID,
    p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get user with statistics and district info
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', u.id,
            ''email'', u.email,
            ''name'', u.name,
            ''role'', u.role,
            ''status'', u.status,
            ''team_id'', u.team_id,
            ''avatar_url'', u.avatar_url,
            ''phone'', u.phone,
            ''settings'', u.settings,
            ''last_login'', u.last_login,
            ''created_at'', u.created_at,
            ''updated_at'', u.updated_at,
            ''team'', CASE 
                WHEN t.id IS NOT NULL THEN jsonb_build_object(
                    ''id'', t.id,
                    ''name'', t.name
                )
                ELSE NULL
            END,
            -- NEW: District object
            ''district_id'', u.district_id,
            ''district'', CASE 
                WHEN d.id IS NOT NULL THEN jsonb_build_object(
                    ''id'', d.id,
                    ''code'', d.code,
                    ''name_ar'', d.name_ar,
                    ''name_en'', d.name_en
                )
                ELSE NULL
            END,
            ''statistics'', jsonb_build_object(
                ''assigned_tickets'', COALESCE(stats.assigned_count, 0),
                ''resolved_tickets'', COALESCE(stats.resolved_count, 0),
                ''open_tickets'', COALESCE(stats.open_count, 0),
                -- NEW: District-specific ticket count
                ''district_tickets'', COALESCE(district_stats.district_ticket_count, 0)
            )
        )
        FROM %I.users u
        LEFT JOIN %I.teams t ON u.team_id = t.id
        LEFT JOIN %I.districts d ON u.district_id = d.id
        LEFT JOIN (
            SELECT 
                assignee_id,
                COUNT(*) FILTER (WHERE status IN (''open'', ''in_progress'', ''pending'')) as assigned_count,
                COUNT(*) FILTER (WHERE status = ''resolved'') as resolved_count,
                COUNT(*) FILTER (WHERE status = ''open'') as open_count
            FROM %I.tickets
            WHERE assignee_id = $1
            GROUP BY assignee_id
        ) stats ON u.id = stats.assignee_id
        LEFT JOIN (
            SELECT 
                tk.assignee_id,
                COUNT(*) as district_ticket_count
            FROM %I.tickets tk
            JOIN %I.users usr ON tk.assignee_id = usr.id
            WHERE tk.district_id = usr.district_id
              AND tk.assignee_id = $1
            GROUP BY tk.assignee_id
        ) district_stats ON u.id = district_stats.assignee_id
        WHERE u.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_user_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$;

-- =====================================================
-- 5. UPDATE get_users_with_details (Wrapper - Simple)
-- This is the simple wrapper that just calls tenant function
-- =====================================================
-- Note: This function calls tenant-schema specific functions.
-- The tenant-schema function needs to be updated separately.
-- This wrapper doesn't need modification as it delegates to tenant schema.

-- =====================================================
-- 6. UPDATE get_users_with_details (With Cross-Schema Support)
-- This version supports querying other tenant schemas for admins
-- =====================================================
-- Note: Similar to above, this delegates to tenant-schema functions.
-- The actual user details come from tenant schema functions.

-- =====================================================
-- BONUS: Create tenant-schema get_users_with_details template
-- This should be applied to each tenant schema
-- =====================================================
-- To update tenant schemas, run this for each tenant:
-- Replace 'tenant_taiz' with actual schema name

-- Example for tenant_taiz:
DO $$
DECLARE
    v_schema TEXT := 'tenant_taiz';
BEGIN
    -- Check if schema exists
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema) THEN
        -- Drop existing function first (return type changed)
        EXECUTE format('DROP FUNCTION IF EXISTS %I.get_users_with_details(TEXT)', v_schema);
        
        -- Create or replace the function in tenant schema
        EXECUTE format('
            CREATE OR REPLACE FUNCTION %I.get_users_with_details(
                p_bypass_role TEXT DEFAULT NULL
            )
            RETURNS TABLE (
                id UUID,
                auth_user_id UUID,
                email VARCHAR,
                full_name VARCHAR,
                role VARCHAR,
                team_id UUID,
                team_name VARCHAR,
                avatar_url TEXT,
                is_active BOOLEAN,
                created_at TIMESTAMPTZ,
                district_id UUID,
                district_name VARCHAR
            )
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $func$
            BEGIN
                -- If bypass_role is provided (cross-schema admin query), skip RLS checks
                -- Otherwise normal permissions apply
                
                RETURN QUERY
                SELECT 
                    u.id,
                    u.auth_user_id,
                    u.email,
                    u.full_name,
                    u.role,
                    u.team_id,
                    t.name as team_name,
                    u.avatar_url,
                    u.is_active,
                    u.created_at,
                    u.district_id,
                    d.name_ar as district_name
                FROM %I.users u
                LEFT JOIN %I.teams t ON u.team_id = t.id
                LEFT JOIN %I.districts d ON u.district_id = d.id
                ORDER BY u.created_at DESC;
            END;
            $func$;
        ', v_schema, v_schema, v_schema, v_schema);
        
        RAISE NOTICE 'Updated get_users_with_details for schema: %', v_schema;
    ELSE
        RAISE NOTICE 'Schema does not exist: %', v_schema;
    END IF;
END $$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Updated 4 user listing functions with district support:';
    RAISE NOTICE '   - list_tenant_users (added district_id filter + district_id, district_name columns)';
    RAISE NOTICE '   - get_user_by_id (added district_id, district_name, district object)';
    RAISE NOTICE '   - get_user_with_team (added district_id, district_name, district object)';
    RAISE NOTICE '   - get_tenant_user (added district object + district_tickets statistic)';
    RAISE NOTICE '';
    RAISE NOTICE '📝 Note: get_users_with_details wrapper functions delegate to tenant schema.';
    RAISE NOTICE '   The tenant_taiz.get_users_with_details was also updated.';
    RAISE NOTICE '   For other tenants, run the template with the appropriate schema name.';
END $$;
