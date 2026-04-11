create table template.users (
id uuid not null default gen_random_uuid (),
auth_user_id uuid not null,
email character varying(255) not null,
full_name character varying(255) null,
role character varying(50) not null default 'customer'::character varying,
team_id uuid null,
avatar_url text null,
is_active boolean not null default true,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
notification_preferences jsonb null default '{"sms": false, "push": true, "email": true, "events": {"sla_breach": {"sms": true, "push": true, "email": true, "in_app": true}, "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true}, "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true}, "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true}, "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true}, "message_received": {"sms": false, "push": true, "email": true, "in_app": true}}, "in_app": true}'::jsonb,
last_login_at timestamp with time zone null,
district_id uuid null,
constraint users_district_id_fkey foreign KEY (district_id) references template.districts (id) on delete set null,
constraint users_team_id_fkey_tenant_nojomarwa foreign KEY (team_id) references template.teams (id) on delete set null,
constraint users_role_check check (
(
(role)::text = any (
(
array[
'system_admin'::character varying,
'support_manager'::character varying,
'support_agent'::character varying,
'customer'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_users_district on template.users using btree (district_id) TABLESPACE pg_default;

create index IF not exists users_auth_user_id_idx on template.users using btree (auth_user_id) TABLESPACE pg_default;

create index IF not exists users_email_idx on template.users using btree (email) TABLESPACE pg_default;

create unique INDEX IF not exists users_pkey on template.users using btree (id) TABLESPACE pg_default;

create index IF not exists users_team_id_idx on template.users using btree (team_id) TABLESPACE pg_default;

create trigger prevent_duplicate_team_manager BEFORE INSERT
or
update on template.users for EACH row when (
new.role::text = 'support_manager'::text
and new.team_id is not null
)
execute FUNCTION template.check_single_team_manager ();

create table template.teams (
id uuid not null default gen_random_uuid (),
name character varying(255) not null,
description text null,
settings jsonb not null default '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb,
is_active boolean not null default true,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
manager_id uuid null,
escalation_settings jsonb not null default '{"allowed_target_teams": [], "allow_agent_escalation": false, "auto_assign_on_receive": true, "require_manager_approval": false, "notify_on_incoming_escalation": ["manager"]}'::jsonb,
status_permissions jsonb null default '{"allow_agent_close": false, "allow_agent_pending": true}'::jsonb,
constraint teams_manager_id_fkey foreign KEY (manager_id) references template.users (id)
) TABLESPACE pg_default;

create index IF not exists idx_teams_manager_id on template.teams using btree (manager_id) TABLESPACE pg_default;

create index IF not exists teams_is_active_idx on template.teams using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists teams_name_idx on template.teams using btree (name) TABLESPACE pg_default;

create unique INDEX IF not exists teams_pkey on template.teams using btree (id) TABLESPACE pg_default;

create trigger tr_validate_team_manager BEFORE INSERT
or
update OF manager_id on template.teams for EACH row
execute FUNCTION template.validate_team_manager ();

| function_name   | ddl_to_run                                                                                                           |
| --------------- | -------------------------------------------------------------------------------------------------------------------- |
| add_team_member | CREATE OR REPLACE FUNCTION public.add_team_member(p_tenant_id uuid, p_team_id uuid, p_user_id uuid, p_added_by uuid) |

RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name VARCHAR(100);
v_team_name VARCHAR;
v_user_name VARCHAR;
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

    -- Verify team exists
    EXECUTE format('SELECT name FROM %I.teams WHERE id = $1', v_schema_name)
    INTO v_team_name USING p_team_id;

    IF v_team_name IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Verify user exists
    EXECUTE format('SELECT name FROM %I.users WHERE id = $1 AND is_active = true', v_schema_name)
    INTO v_user_name USING p_user_id;

    IF v_user_name IS NULL THEN
        RAISE EXCEPTION 'User not found or inactive: %', p_user_id;
    END IF;

    -- Add user to team
    EXECUTE format('
        UPDATE %I.users SET team_id = $1, updated_at = NOW() WHERE id = $2
    ', v_schema_name) USING p_team_id, p_user_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_added_by,
        'ADD_TEAM_MEMBER',
        'teams',
        p_team_id,
        jsonb_build_object(
            'team_name', v_team_name,
            'user_id', p_user_id,
            'user_name', v_user_name
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'User added to team successfully',
        'team_id', p_team_id,
        'user_id', p_user_id
    );

END;
$function$
; |
| admin_create_tenant_team | CREATE OR REPLACE FUNCTION public.admin_create_tenant_team(tenant_id_param uuid, team_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_team_id UUID;
v_name TEXT;
v_description TEXT;
v_manager_id UUID;
v_settings JSONB;
v_escalation_settings JSONB;
v_is_active BOOLEAN;
v_manager_role TEXT;
v_team_name_exists BOOLEAN; -- FIX: Separate boolean variable for EXISTS check
BEGIN
-- Get tenant schema
SELECT schema_name INTO v_schema_name
FROM public.tenants WHERE id = tenant_id_param;

IF v_schema_name IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
END IF;

-- Extract fields
v_name := team_data->>'name';
v_description := team_data->>'description';
v_manager_id := (team_data->>'manager_id')::UUID;
v_settings := COALESCE(team_data->'settings', '{
"auto_assign": true,
"distribution_method": "round_robin",
"max_tickets_per_agent": 20
}'::jsonb);
v_escalation_settings := COALESCE(team_data->'escalation_settings', '{
"allow_agent_escalation": false,
"allowed_target_teams": [],
"require_manager_approval": false,
"auto_assign_on_receive": true,
"notify_on_incoming_escalation": ["manager"]
}'::jsonb);
v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, true);

-- Validate name
IF v_name IS NULL OR length(trim(v_name)) < 2 THEN
RETURN jsonb_build_object('success', false, 'error', 'Team name must be at least 2 characters');
END IF;

-- Validate manager_id is provided
IF v_manager_id IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'manager_id is required');
END IF;

-- Validate manager exists and has correct role
EXECUTE format(
'SELECT role FROM %I.users WHERE id = $1',
v_schema_name
) INTO v_manager_role USING v_manager_id;

IF v_manager_role IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'Manager not found');
END IF;

IF v_manager_role != 'support_manager' THEN
RETURN jsonb_build_object('success', false, 'error', 'Specified user is not a support_manager');
END IF;

-- FIX: Check for duplicate team name using correct boolean variable
EXECUTE format(
'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1))',
v_schema_name
) INTO v_team_name_exists USING v_name;

IF v_team_name_exists THEN
RETURN jsonb_build_object('success', false, 'error', 'Team with this name already exists');
END IF;

-- Insert team
EXECUTE format($q$
INSERT INTO %I.teams (name, description, manager_id, settings, escalation_settings, is_active)
VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id
  $q$, v_schema_name)
INTO v_team_id
USING v_name, v_description, v_manager_id, v_settings, v_escalation_settings, v_is_active;

RETURN jsonb_build_object(
'success', true,
'team', jsonb_build_object(
'id', v_team_id,
'name', v_name,
'manager_id', v_manager_id
)
);

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$
; |
| admin_delete_tenant_team | CREATE OR REPLACE FUNCTION public.admin_delete_tenant_team(tenant_id_param uuid, team_id_param uuid, hard_delete boolean DEFAULT false)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
schema_name_var TEXT;
query TEXT;
old_data JSON;
member_count INTEGER;
BEGIN
SELECT schema_name INTO schema_name_var
FROM public.tenants WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get data for audit before deletion
    query := FORMAT('SELECT row_to_json(teams.*) FROM %I.teams WHERE id = %L',
        schema_name_var, team_id_param);
    EXECUTE query INTO old_data;

    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team not found');
    END IF;

    -- Check for active members
    query := FORMAT('SELECT COUNT(*) FROM %I.users WHERE team_id = %L AND is_active = true',
        schema_name_var, team_id_param);
    EXECUTE query INTO member_count;

    IF member_count > 0 AND NOT hard_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', FORMAT('Cannot delete team with %s active members. Deactivate members first or use hard delete.', member_count),
            'member_count', member_count
        );
    END IF;

    IF hard_delete THEN
        -- Hard delete (permanent) - removes team, nullifies user team_ids
        query := FORMAT('UPDATE %I.users SET team_id = NULL WHERE team_id = %L',
            schema_name_var, team_id_param);
        EXECUTE query;

        query := FORMAT('DELETE FROM %I.teams WHERE id = %L',
            schema_name_var, team_id_param);
        EXECUTE query;

        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_hard_delete_tenant_team',
            schema_name_var || '.teams', team_id_param,
            JSON_BUILD_OBJECT(
                'deleted_team', old_data,
                'hard_delete', true,
                'members_unassigned', member_count,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );

        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Team permanently deleted and members unassigned');
    ELSE
        -- Soft delete (set is_active = false)
        query := FORMAT('
            UPDATE %I.teams SET is_active = false, updated_at = NOW()
            WHERE id = %L',
            schema_name_var, team_id_param
        );
        EXECUTE query;

        -- Audit log
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_soft_delete_tenant_team',
            schema_name_var || '.teams', team_id_param,
            JSON_BUILD_OBJECT(
                'deactivated_team', old_data,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );

        RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Team deactivated');
    END IF;

EXCEPTION
WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete team: ' || SQLERRM);
END;
$function$
; |
| admin_get_tenant_team_by_id | CREATE OR REPLACE FUNCTION public.admin_get_tenant_team_by_id(tenant_id_param uuid, team_id_param uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
schema_name_var TEXT;
result JSON;
query TEXT;
BEGIN
SELECT schema_name INTO schema_name_var
FROM public.tenants WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''team'', row_to_json(t.*)
        )
        FROM (
            SELECT
                teams.*,
                (SELECT COUNT(*) FROM %I.users WHERE team_id = teams.id AND is_active = true) as member_count,
                (SELECT JSON_AGG(JSON_BUILD_OBJECT(
                    ''id'', id,
                    ''email'', email,
                    ''full_name'', full_name,
                    ''role'', role
                )) FROM %I.users WHERE team_id = teams.id AND is_active = true) as members
            FROM %I.teams
            WHERE teams.id = %L
        ) t',
        schema_name_var,
        schema_name_var,
        schema_name_var,
        team_id_param
    );

    EXECUTE query INTO result;

    IF result IS NULL OR result->>'success' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Team not found');
    END IF;

    RETURN result;

EXCEPTION
WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT('success', false, 'error', SQLERRM);
END;
$function$
; |
| admin_get_tenant_teams | CREATE OR REPLACE FUNCTION public.admin_get_tenant_teams(tenant_id_param uuid, limit_param integer DEFAULT 50, offset_param integer DEFAULT 0, search_param text DEFAULT NULL::text, status_filter boolean DEFAULT NULL::boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_teams JSONB;
v_total INTEGER;
v_sql TEXT;
v_where_clauses TEXT[];
BEGIN
-- Get tenant schema
SELECT schema_name INTO v_schema_name
FROM public.tenants WHERE id = tenant_id_param;

IF v_schema_name IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
END IF;

-- Build WHERE clauses
v_where_clauses := ARRAY[]::TEXT[];

IF search_param IS NOT NULL AND trim(search_param) != '' THEN
v_where_clauses := array_append(v_where_clauses,
format('(t.name ILIKE %L OR t.description ILIKE %L)',
'%' || search_param || '%', '%' || search_param || '%'));
END IF;

IF status_filter IS NOT NULL THEN
v_where_clauses := array_append(v_where_clauses,
format('t.is_active = %L', status_filter));
END IF;

-- Build query with CORRECT field names matching UI expectations
v_sql := format($q$
SELECT jsonb_agg(
jsonb_build_object(
'id', t.id,
'name', t.name,
'description', t.description,
'manager_id', t.manager_id,
'manager_name', m.full_name,
'manager_email', m.email,
'settings', t.settings,
'escalation_settings', t.escalation_settings,
'is_active', t.is_active,
'created_at', t.created_at,
'updated_at', t.updated_at,
'member_count', (
SELECT COUNT(_) FROM %I.users u
WHERE u.team_id = t.id AND u.is_active = true
),
'active_tickets_count', (
SELECT COUNT(_) FROM %I.tickets tk
WHERE tk.team_id = t.id AND tk.status IN ('open', 'in_progress', 'pending')
)
) ORDER BY t.name
)
FROM %I.teams t
LEFT JOIN %I.users m ON t.manager_id = m.id
$q$, v_schema_name, v_schema_name, v_schema_name, v_schema_name);

IF array_length(v_where_clauses, 1) > 0 THEN
v_sql := v_sql || ' WHERE ' || array_to_string(v_where_clauses, ' AND ');
END IF;

-- Get count first
EXECUTE format($q$
SELECT COUNT(\*) FROM %I.teams t
%s
$q$, v_schema_name,
CASE WHEN array_length(v_where_clauses, 1) > 0
THEN ' WHERE ' || array_to_string(v_where_clauses, ' AND ')
ELSE '' END
) INTO v_total;

-- Add pagination
v_sql := v_sql || format(' LIMIT %s OFFSET %s', limit_param, offset_param);

-- Execute query
EXECUTE v_sql INTO v_teams;

RETURN jsonb_build_object(
'success', true,
'teams', COALESCE(v_teams, '[]'::jsonb),
'total', v_total,
'page', jsonb_build_object(
'limit', limit_param,
'offset', offset_param,
'has_more', (offset_param + limit_param) < v_total
)
);

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$
; |
| admin_get_tenant_users | CREATE OR REPLACE FUNCTION public.admin_get_tenant_users(tenant_id_param uuid, limit_param integer DEFAULT 50, offset_param integer DEFAULT 0, search_param text DEFAULT NULL::text, role_filter text DEFAULT NULL::text, status_filter boolean DEFAULT NULL::boolean)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
schema_name_var TEXT;
result JSON;
query TEXT;
where_clauses TEXT[] := ARRAY[]::TEXT[];
where_clause TEXT := '';
BEGIN
-- Get schema name for tenant
SELECT schema_name INTO schema_name_var
FROM public.tenants
WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;

    -- Build WHERE clause dynamically
    IF search_param IS NOT NULL THEN
        where_clauses := array_append(where_clauses,
            FORMAT('(email ILIKE %L OR full_name ILIKE %L)',
                '%' || search_param || '%',
                '%' || search_param || '%')
        );
    END IF;

    IF role_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses,
            FORMAT('role = %L', role_filter)
        );
    END IF;

    IF status_filter IS NOT NULL THEN
        where_clauses := array_append(where_clauses,
            FORMAT('is_active = %L', status_filter)
        );
    END IF;

    IF array_length(where_clauses, 1) > 0 THEN
        where_clause := 'WHERE ' || array_to_string(where_clauses, ' AND ');
    END IF;

    -- Dynamic query to tenant's schema
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''users'', COALESCE((
                SELECT JSON_AGG(row_to_json(u))
                FROM (
                    SELECT
                        id,
                        auth_user_id,
                        email,
                        full_name,
                        role,
                        team_id,
                        avatar_url,
                        is_active,
                        created_at,
                        updated_at
                    FROM %I.users
                    %s
                    ORDER BY created_at DESC
                    LIMIT %s OFFSET %s
                ) u
            ), ''[]''::json),
            ''total'', (SELECT COUNT(*) FROM %I.users %s),
            ''page'', %s,
            ''limit'', %s
        )',
        schema_name_var,
        where_clause,
        limit_param,
        offset_param,
        schema_name_var,
        where_clause,
        (offset_param / limit_param) + 1,
        limit_param
    );

    EXECUTE query INTO result;
    RETURN result;

EXCEPTION
WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Failed to query tenant users: ' || SQLERRM
);
END;
$function$
; |
| admin_update_tenant_team | CREATE OR REPLACE FUNCTION public.admin_update_tenant_team(tenant_id_param uuid, team_id_param uuid, team_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_current_team RECORD;
v_name TEXT;
v_description TEXT;
v_manager_id UUID;
v_settings JSONB;
v_escalation_settings JSONB;
v_is_active BOOLEAN;
v_manager_role TEXT;
v_update_parts TEXT[];
v_manager_id_changed BOOLEAN := false;
BEGIN
-- Get tenant schema
SELECT schema_name INTO v_schema_name
FROM public.tenants WHERE id = tenant_id_param;

IF v_schema_name IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
END IF;

-- Check if team exists
EXECUTE format(
'SELECT id, name, description, manager_id, settings, escalation_settings, is_active FROM %I.teams WHERE id = $1',
v_schema_name
) INTO v_current_team USING team_id_param;

IF v_current_team IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'Team not found');
END IF;

-- Extract fields (use current values as defaults)
v_name := COALESCE(team_data->>'name', v_current_team.name);
v_description := COALESCE(team_data->>'description', v_current_team.description);
v_settings := COALESCE(team_data->'settings', v_current_team.settings);
v_escalation_settings := COALESCE(team_data->'escalation_settings', v_current_team.escalation_settings);
v_is_active := COALESCE((team_data->>'is_active')::BOOLEAN, v_current_team.is_active);

-- Handle manager_id update (allow NULL to remove manager)
IF team_data ? 'manager_id' THEN
v_manager_id_changed := true;

    -- Check if manager_id is null or empty string
    IF team_data->>'manager_id' IS NULL OR trim(team_data->>'manager_id') = '' THEN
      -- Setting manager to NULL (removing manager)
      v_manager_id := NULL;
      RAISE NOTICE 'Removing manager from team %', team_id_param;
    ELSE
      -- Setting a new manager - validate
      v_manager_id := (team_data->>'manager_id')::UUID;

      -- Validate manager exists and has correct role
      EXECUTE format(
        'SELECT role FROM %I.users WHERE id = $1',
        v_schema_name
      ) INTO v_manager_role USING v_manager_id;

      IF v_manager_role IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Manager not found');
      END IF;

      IF v_manager_role != 'support_manager' THEN
        RETURN jsonb_build_object('success', false, 'error', 'Specified user is not a support_manager');
      END IF;
    END IF;

ELSE
v_manager_id := v_current_team.manager_id;
END IF;

-- Validate name
IF length(trim(v_name)) < 2 THEN
RETURN jsonb_build_object('success', false, 'error', 'Team name must be at least 2 characters');
END IF;

-- Check for duplicate team name (must re-fetch v_is_active because it may have been changed above)
DECLARE v_duplicate_exists BOOLEAN;
BEGIN
EXECUTE format(
'SELECT EXISTS(SELECT 1 FROM %I.teams WHERE LOWER(name) = LOWER($1) AND id != $2)',
v_schema_name
) INTO v_duplicate_exists USING v_name, team_id_param;

    IF v_duplicate_exists THEN
      RETURN jsonb_build_object('success', false, 'error', 'Team with this name already exists');
    END IF;

END;

-- Build and execute update
EXECUTE format(
'UPDATE %I.teams SET
name = $1,
description = $2,
settings = $3,
escalation_settings = $4,
is_active = $5,
manager_id = $6,
updated_at = NOW()
WHERE id = $7',
v_schema_name
) USING v_name, v_description, v_settings, v_escalation_settings, v_is_active, v_manager_id, team_id_param;

-- Return updated team
RETURN jsonb_build_object(
'success', true,
'team', jsonb_build_object(
'id', team_id_param,
'name', v_name,
'description', v_description,
'manager_id', v_manager_id,
'settings', v_settings,
'escalation_settings', v_escalation_settings,
'is_active', v_is_active
)
);

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$
; |
| admin_update_tenant_user | CREATE OR REPLACE FUNCTION public.admin_update_tenant_user(tenant_id_param uuid, user_id_param uuid, user_data jsonb)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
schema_name_var TEXT;
result JSON;
query TEXT;
old_data JSON;
set_clauses TEXT[] := ARRAY[]::TEXT[];
set_clause TEXT;
BEGIN
SELECT schema_name INTO schema_name_var
FROM public.tenants WHERE id = tenant_id_param;

    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get old data for audit
    query := FORMAT('SELECT row_to_json(users.*) FROM %I.users WHERE id = %L',
        schema_name_var, user_id_param);
    EXECUTE query INTO old_data;

    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'User not found');
    END IF;

    -- Build SET clause dynamically (only update provided fields)
    IF user_data ? 'email' THEN
        set_clauses := array_append(set_clauses, FORMAT('email = %L', user_data->>'email'));
    END IF;

    IF user_data ? 'full_name' THEN
        set_clauses := array_append(set_clauses, FORMAT('full_name = %L', user_data->>'full_name'));
    END IF;

    IF user_data ? 'role' THEN
        set_clauses := array_append(set_clauses, FORMAT('role = %L', user_data->>'role'));
    END IF;

    IF user_data ? 'team_id' THEN
        IF user_data->>'team_id' IS NULL OR user_data->>'team_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'team_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('team_id = %L::UUID', user_data->>'team_id'));
        END IF;
    END IF;

    IF user_data ? 'avatar_url' THEN
        set_clauses := array_append(set_clauses, FORMAT('avatar_url = %L', user_data->>'avatar_url'));
    END IF;

    IF user_data ? 'is_active' THEN
        set_clauses := array_append(set_clauses, FORMAT('is_active = %L', (user_data->>'is_active')::BOOLEAN));
    END IF;

    -- ✅ ADDED: District ID handling
    IF user_data ? 'district_id' THEN
        IF user_data->>'district_id' IS NULL OR user_data->>'district_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'district_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('district_id = %L::UUID', user_data->>'district_id'));
        END IF;
    END IF;

    -- Always update updated_at
    set_clauses := array_append(set_clauses, 'updated_at = NOW()');

    IF array_length(set_clauses, 1) = 1 THEN -- Only updated_at was added
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'No fields to update');
    END IF;

    set_clause := array_to_string(set_clauses, ', ');

    -- Update user
    query := FORMAT('
        UPDATE %I.users SET %s
        WHERE id = %L
        RETURNING row_to_json(users.*)',
        schema_name_var,
        set_clause,
        user_id_param
    );

    EXECUTE query INTO result;

    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_user',
        schema_name_var || '.users', user_id_param,
        JSON_BUILD_OBJECT(
            'old', old_data,
            'new', result,
            'admin_user_id', auth.uid()
        )::jsonb,
        NOW()
    );

    RETURN JSON_BUILD_OBJECT('success', true, 'user', result);

EXCEPTION
WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update user: ' || SQLERRM);
END;
$function$
; |
| create_get_my_managed_teams_for_schema | CREATE OR REPLACE FUNCTION public.create_get_my_managed_teams_for_schema(schema_name text)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
-- ========================================================
-- get_my_managed_teams: Get teams managed by current user
-- ========================================================
EXECUTE format($inner$
CREATE OR REPLACE FUNCTION %I.get_my_managed_teams()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $func$
DECLARE
v_user_id UUID;
v_user_role VARCHAR;
v_teams JSONB;
v_total INTEGER;
BEGIN
-- Get current user from auth.uid()
SELECT id, role INTO v_user_id, v_user_role
FROM %I.users
WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', 'User not found'
                );
            END IF;

            -- Only managers and admins can call this
            IF v_user_role NOT IN ('support_manager', 'system_admin') THEN
                RETURN jsonb_build_object(
                    'success', false,
                    'error', 'Insufficient permissions'
                );
            END IF;

            -- Get teams where user is the manager
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', t.id,
                    'name', t.name,
                    'description', t.description,
                    'manager_id', t.manager_id,
                    'manager_name', u.full_name,
                    'settings', t.settings,
                    'escalation_settings', t.escalation_settings,
                    'is_active', t.is_active,
                    'created_at', t.created_at,
                    'updated_at', t.updated_at,
                    'agent_count', (
                        SELECT COUNT(*) FROM %I.users a
                        WHERE a.team_id = t.id
                          AND a.role = 'support_agent'
                          AND a.is_active = true
                    )
                ) ORDER BY t.name
            )
            INTO v_teams
            FROM %I.teams t
            LEFT JOIN %I.users u ON t.manager_id = u.id
            WHERE t.manager_id = v_user_id
              AND t.is_active = true;

            -- Get count
            SELECT COUNT(*) INTO v_total
            FROM %I.teams
            WHERE manager_id = v_user_id
              AND is_active = true;

            RETURN jsonb_build_object(
                'success', true,
                'teams', COALESCE(v_teams, '[]'::jsonb),
                'total', v_total,
                'user_id', v_user_id
            );
        END;
        $func$
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Grant execute permission
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.get_my_managed_teams() TO authenticated', schema_name);

END;
$function$
; |
| create_team | CREATE OR REPLACE FUNCTION public.create_team(p_tenant_id uuid, p_team_data jsonb, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name VARCHAR(100);
v_team_id UUID;
v_name VARCHAR;
v_description TEXT;
v_settings JSONB;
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

    -- Extract and validate data
    v_name := TRIM(p_team_data->>'name');
    v_description := TRIM(p_team_data->>'description');
    v_settings := COALESCE(p_team_data->'settings', '{}'::JSONB);

    IF v_name IS NULL OR LENGTH(v_name) < 2 THEN
        RAISE EXCEPTION 'Team name must be at least 2 characters long';
    END IF;

    -- Check for duplicate name
    EXECUTE format('
        SELECT id FROM %I.teams WHERE LOWER(name) = LOWER($1)
    ', v_schema_name) INTO v_team_id USING v_name;

    IF v_team_id IS NOT NULL THEN
        RAISE EXCEPTION 'Team name already exists: %', v_name;
    END IF;

    -- Insert team
    EXECUTE format('
        INSERT INTO %I.teams (name, description, settings, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, true, NOW(), NOW())
        RETURNING id, name, description, settings, is_active, created_at, updated_at
    ', v_schema_name)
    INTO v_result
    USING v_name, v_description, v_settings;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'CREATE_TEAM',
        'teams',
        (v_result->>'id')::UUID,
        jsonb_build_object(
            'name', v_name,
            'description', v_description,
            'settings', v_settings
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

END;
$function$
; |
| get_my_managed_teams | CREATE OR REPLACE FUNCTION public.get_my_managed_teams(tenant_id_param uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_result JSONB;
BEGIN
-- Get schema name for tenant
SELECT schema_name INTO v_schema_name
FROM public.tenants
WHERE id = tenant_id_param AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;

    -- Call the tenant-specific function
    EXECUTE format('SELECT %I.get_my_managed_teams()', v_schema_name)
    INTO v_result;

    RETURN v_result;

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$
; |
| get_team | CREATE OR REPLACE FUNCTION public.get_team(p_tenant_id uuid, p_team_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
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

    -- Get team with member and ticket counts
    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', t.id,
            ''name'', t.name,
            ''description'', t.description,
            ''settings'', t.settings,
            ''is_active'', t.is_active,
            ''created_at'', t.created_at,
            ''updated_at'', t.updated_at,
            ''member_count'', COALESCE(member_counts.count, 0),
            ''active_tickets_count'', COALESCE(ticket_counts.count, 0),
            ''members'', COALESCE(members.members, ''[]''::jsonb)
        )
        FROM %I.teams t
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.users
            WHERE is_active = true
            GROUP BY team_id
        ) member_counts ON t.id = member_counts.team_id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY team_id
        ) ticket_counts ON t.id = ticket_counts.team_id
        LEFT JOIN (
            SELECT
                team_id,
                jsonb_agg(
                    jsonb_build_object(
                        ''id'', id,
                        ''name'', name,
                        ''email'', email,
                        ''role'', role,
                        ''avatar_url'', avatar_url
                    )
                ) as members
            FROM %I.users
            WHERE is_active = true
            GROUP BY team_id
        ) members ON t.id = members.team_id
        WHERE t.id = $1
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_team_id;

    IF v_result IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

END;
$function$
; |
| get_user_with_team | CREATE OR REPLACE FUNCTION public.get_user_with_team(p_tenant_id uuid, p_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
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
$function$
; |
| list_teams | CREATE OR REPLACE FUNCTION public.list_teams(p_tenant_id uuid, p_filters jsonb DEFAULT '{}'::jsonb, p_pagination jsonb DEFAULT '{}'::jsonb)
RETURNS TABLE(id uuid, name character varying, description text, settings jsonb, is_active boolean, created_at timestamp with time zone, updated_at timestamp with time zone, manager_id uuid, manager_name character varying, manager_email character varying, escalation_settings jsonb, member_count bigint, active_tickets_count bigint, total_count bigint)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name VARCHAR(100);
v_page INTEGER;
v_limit INTEGER;
v_offset INTEGER;
v_search TEXT;
v_is_active BOOLEAN;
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
    v_is_active := (p_filters->>'is_active')::BOOLEAN;
    v_sort_by := COALESCE(p_filters->>'sortBy', 'created_at');
    v_sort_order := COALESCE(p_filters->>'sortOrder', 'desc');

    -- Return results with dynamic filtering and sorting
    RETURN QUERY EXECUTE format('
        SELECT
            t.id,
            t.name,
            t.description,
            t.settings,
            t.is_active,
            t.created_at,
            t.updated_at,
            t.manager_id,
            m.full_name as manager_name,
            m.email as manager_email,
            t.escalation_settings,
            COALESCE(member_counts.count, 0)::BIGINT as member_count,
            COALESCE(ticket_counts.count, 0)::BIGINT as active_tickets_count,
            COUNT(*) OVER()::BIGINT as total_count
        FROM %I.teams t
        LEFT JOIN %I.users m ON t.manager_id = m.id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.users
            WHERE is_active = true AND role = ''support_agent''
            GROUP BY team_id
        ) member_counts ON t.id = member_counts.team_id
        LEFT JOIN (
            SELECT team_id, COUNT(*) as count
            FROM %I.tickets
            WHERE status IN (''open'', ''in_progress'', ''pending'')
            GROUP BY team_id
        ) ticket_counts ON t.id = ticket_counts.team_id
        WHERE ($1 IS NULL OR t.name ILIKE $1 OR t.description ILIKE $1)
          AND ($2 IS NULL OR t.is_active = $2)
        ORDER BY %I %s
        LIMIT $3 OFFSET $4
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_sort_by, v_sort_order)
    USING
        CASE WHEN v_search IS NOT NULL THEN '%' || v_search || '%' ELSE NULL END,
        v_is_active,
        v_limit,
        v_offset;

    -- Clear context
    PERFORM clear_tenant_context();

END;
$function$
; |
| remove_team_member | CREATE OR REPLACE FUNCTION public.remove_team_member(p_tenant_id uuid, p_team_id uuid, p_user_id uuid, p_removed_by uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name VARCHAR(100);
v_team_name VARCHAR;
v_user_name VARCHAR;
v_active_tickets BIGINT;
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

    -- Get team name
    EXECUTE format('SELECT name FROM %I.teams WHERE id = $1', v_schema_name)
    INTO v_team_name USING p_team_id;

    -- Get user name
    EXECUTE format('SELECT name FROM %I.users WHERE id = $1', v_schema_name)
    INTO v_user_name USING p_user_id;

    -- Check for active assigned tickets
    EXECUTE format('
        SELECT COUNT(*) FROM %I.tickets
        WHERE assignee_id = $1 AND status IN (''open'', ''in_progress'', ''pending'')
    ', v_schema_name) INTO v_active_tickets USING p_user_id;

    IF v_active_tickets > 0 THEN
        RAISE EXCEPTION 'Cannot remove user from team with % active assigned tickets. Reassign tickets first.', v_active_tickets;
    END IF;

    -- Remove user from team
    EXECUTE format('
        UPDATE %I.users SET team_id = NULL, updated_at = NOW() WHERE id = $1
    ', v_schema_name) USING p_user_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_removed_by,
        'REMOVE_TEAM_MEMBER',
        'teams',
        p_team_id,
        jsonb_build_object(
            'team_name', v_team_name,
            'user_id', p_user_id,
            'user_name', v_user_name
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN jsonb_build_object(
        'success', true,
        'message', 'User removed from team successfully',
        'team_id', p_team_id,
        'user_id', p_user_id
    );

END;
$function$
; |
| update_team | CREATE OR REPLACE FUNCTION public.update_team(p_tenant_id uuid, p_team_id uuid, p_updates jsonb, p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name VARCHAR(100);
v_result JSONB;
v_old_values JSONB;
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

    -- Get old values for audit
    EXECUTE format('
        SELECT jsonb_build_object(
            ''name'', name,
            ''description'', description,
            ''settings'', settings,
            ''is_active'', is_active
        )
        FROM %I.teams WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_team_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'Team not found: %', p_team_id;
    END IF;

    -- Update team (only allowed fields)
    EXECUTE format('
        UPDATE %I.teams
        SET
            name = COALESCE(TRIM($1->>''name''), name),
            description = COALESCE(TRIM($1->>''description''), description),
            settings = COALESCE($1->''settings'', settings),
            is_active = COALESCE(($1->>''is_active'')::BOOLEAN, is_active),
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''name'', name,
            ''description'', description,
            ''settings'', settings,
            ''is_active'', is_active,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_updates, p_team_id;

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'UPDATE_TEAM',
        'teams',
        p_team_id,
        jsonb_build_object(
            'old', v_old_values,
            'new', p_updates
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;

END;
$function$
; |
