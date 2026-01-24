# Phase 2: Backend & Frontend Implementation Plan

> **Target:** tenant_taiz  
> **Prerequisite:** Phase 1 Complete (Database schema, seed data)  
> **Document Version:** 1.0  
> **Created:** 2025-01-24

---

## Overview

Phase 2 implements the backend RPC functions and API routes to expose the civil services data created in Phase 1, plus modifications to existing functions to support district/service awareness.

**Scope:**

- Modify 15+ existing RPC functions
- Create 10 new admin RPC functions
- Create 4 new API route files
- Modify 6 existing API route files

---

## Part A: Backend RPC Function Modifications

> **IMPORTANT**: Existing functions use `jsonb` parameters and `SELECT *`/`row_to_json()` patterns.
> GET functions automatically return new columns. Only CREATE/UPDATE need INSERT/SET modifications.

### A.1 Category Functions - Add SLA Fields

#### Modify `admin_create_tenant_category`

**Existing signature:** `admin_create_tenant_category(tenant_id_param uuid, category_data jsonb)`

**Change required:** Add new columns to INSERT statement (around line 50 of existing function):

```sql
-- Find this INSERT in the existing function and ADD the new columns:
-- BEFORE (existing):
    query := FORMAT('
        INSERT INTO %I.ticket_categories (
            id, name, description, parent_id, is_active,
            default_priority_id, default_team_id
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(ticket_categories.*)',
        schema_name_var,
        new_category_id,
        category_data->>'name',
        COALESCE(category_data->>'description', ''),
        (category_data->>'parent_id')::UUID,
        COALESCE((category_data->>'is_active')::BOOLEAN, true),
        (category_data->>'default_priority_id')::UUID,
        (category_data->>'default_team_id')::UUID
    );

-- AFTER (with new fields):
    query := FORMAT('
        INSERT INTO %I.ticket_categories (
            id, name, description, parent_id, is_active,
            default_priority_id, default_team_id,
            sla_response_hours, sla_resolution_hours, icon, section_code
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(ticket_categories.*)',
        schema_name_var,
        new_category_id,
        category_data->>'name',
        COALESCE(category_data->>'description', ''),
        (category_data->>'parent_id')::UUID,
        COALESCE((category_data->>'is_active')::BOOLEAN, true),
        (category_data->>'default_priority_id')::UUID,
        (category_data->>'default_team_id')::UUID,
        (category_data->>'sla_response_hours')::INTEGER,
        (category_data->>'sla_resolution_hours')::INTEGER,
        category_data->>'icon',
        category_data->>'section_code'
    );
```

#### Modify `admin_update_tenant_category`

**Existing signature:** `admin_update_tenant_category(tenant_id_param uuid, category_id_param uuid, category_data jsonb)`

**Change required:** Add these blocks to the SET clause building section (after existing field handlers):

```sql
-- ADD these blocks after the existing field handlers in admin_update_tenant_category:

    -- NEW: SLA Response Hours
    IF category_data ? 'sla_response_hours' THEN
        IF category_data->>'sla_response_hours' IS NULL OR category_data->>'sla_response_hours' = 'null' THEN
            set_clauses := array_append(set_clauses, 'sla_response_hours = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('sla_response_hours = %L::INTEGER', category_data->>'sla_response_hours'));
        END IF;
    END IF;

    -- NEW: SLA Resolution Hours
    IF category_data ? 'sla_resolution_hours' THEN
        IF category_data->>'sla_resolution_hours' IS NULL OR category_data->>'sla_resolution_hours' = 'null' THEN
            set_clauses := array_append(set_clauses, 'sla_resolution_hours = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('sla_resolution_hours = %L::INTEGER', category_data->>'sla_resolution_hours'));
        END IF;
    END IF;

    -- NEW: Icon
    IF category_data ? 'icon' THEN
        set_clauses := array_append(set_clauses, FORMAT('icon = %L', category_data->>'icon'));
    END IF;

    -- NEW: Section Code
    IF category_data ? 'section_code' THEN
        set_clauses := array_append(set_clauses, FORMAT('section_code = %L', category_data->>'section_code'));
```

#### `admin_get_tenant_categories` - No Changes Needed

**Reason:** Existing function uses `SELECT cat.*` which automatically returns all columns including new ones (`sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code`).

---

### A.2 User Functions - Add District Support

#### Modify `admin_create_tenant_user`

**Existing signature:** `admin_create_tenant_user(tenant_id_param uuid, user_data jsonb)`

**Change required:** Add `district_id` to the INSERT statement. Find the INSERT and add the new column:

```sql
-- In the INSERT statement, add district_id:
-- BEFORE:
    query := FORMAT('
        INSERT INTO %I.users (
            id, email, full_name, role, team_id, is_active, ...
        ) VALUES (
            %L, %L, %L, %L, %L, %L, ...
        )',
        ...
        (user_data->>'team_id')::UUID,
        ...
    );

-- AFTER (add district_id column and value):
    query := FORMAT('
        INSERT INTO %I.users (
            id, email, full_name, role, team_id, district_id, is_active, ...
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, ...
        )',
        ...
        (user_data->>'team_id')::UUID,
        (user_data->>'district_id')::UUID,
        ...
    );
```

#### Modify `admin_update_tenant_user`

**Existing signature:** `admin_update_tenant_user(tenant_id_param uuid, user_id_param uuid, user_data jsonb)`

**Change required:** Add this block to the SET clause building section:

```sql
-- ADD this block after existing field handlers in admin_update_tenant_user:

    IF user_data ? 'district_id' THEN
        IF user_data->>'district_id' IS NULL OR user_data->>'district_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'district_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('district_id = %L::UUID', user_data->>'district_id'));
        END IF;
    END IF;
```

#### `admin_get_tenant_users` - No Changes Needed

**Reason:** Existing function uses `SELECT * FROM users` which automatically returns `district_id`. The new column will be included in the response automatically.

---

### A.3 Ticket Functions - Add District/Service Support

#### Modify `admin_create_tenant_ticket`

**Existing signature:** `admin_create_tenant_ticket(tenant_id_param uuid, ticket_data jsonb)`

**Change required:** Add `district_id` and `service_catalog_id` to the INSERT, with optional auto-inherit from requester:

```sql
-- In admin_create_tenant_ticket, add these fields to INSERT:
-- BEFORE the INSERT, add auto-inherit logic:

    -- Auto-inherit district from requester if not provided
    IF (ticket_data->>'district_id') IS NULL AND (ticket_data->>'requester_id') IS NOT NULL THEN
        EXECUTE format('SELECT district_id FROM %I.users WHERE id = $1', schema_name_var)
        INTO v_district_id USING (ticket_data->>'requester_id')::UUID;
    ELSE
        v_district_id := (ticket_data->>'district_id')::UUID;
    END IF;

-- Then in the INSERT statement, add the columns:
    query := FORMAT('
        INSERT INTO %I.tickets (
            id, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            due_date, sla_deadline, district_id, service_catalog_id
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(tickets.*)',
        schema_name_var,
        ...existing values...,
        v_district_id,  -- Use the computed district_id
        (ticket_data->>'service_catalog_id')::UUID
    );
```

#### Modify `admin_update_tenant_ticket`

**Existing signature:** `admin_update_tenant_ticket(tenant_id_param uuid, ticket_id_param uuid, ticket_data jsonb)`

**Change required:** Add these blocks to the SET clause building section:

```sql
-- ADD these blocks after existing field handlers in admin_update_tenant_ticket:

    IF ticket_data ? 'district_id' THEN
        IF ticket_data->>'district_id' IS NULL OR ticket_data->>'district_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'district_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('district_id = %L::UUID', ticket_data->>'district_id'));
        END IF;
    END IF;

    IF ticket_data ? 'service_catalog_id' THEN
        IF ticket_data->>'service_catalog_id' IS NULL OR ticket_data->>'service_catalog_id' = 'null' THEN
            set_clauses := array_append(set_clauses, 'service_catalog_id = NULL');
        ELSE
            set_clauses := array_append(set_clauses, FORMAT('service_catalog_id = %L::UUID', ticket_data->>'service_catalog_id'));
        END IF;
    END IF;
```

#### `admin_get_tenant_tickets` - No Changes Needed

**Reason:** Existing function uses `SELECT tickets.*` which automatically returns `district_id` and `service_catalog_id`. However, to include district/service names, you may optionally add JOINs:

```sql
-- OPTIONAL enhancement: Add JOINs for related data
LEFT JOIN %I.districts d ON tickets.district_id = d.id
LEFT JOIN %I.service_catalog sc ON tickets.service_catalog_id = sc.id

-- And add to SELECT:
d.name_ar as district_name,
sc.service_name_ar as service_name
```

---

### A.4 Tenant-Specific Trigger Function - SLA Calculation

#### Modify `set_ticket_sla_deadline` (CRITICAL)

**Location:** Each tenant schema (e.g., `tenant_taiz.set_ticket_sla_deadline`)

**Existing behavior:** Gets SLA hours from `ticket_priorities` only.

**Required change:** Check `ticket_categories` SLA hours FIRST, then fall back to priority SLA.

```sql
-- MODIFY the tenant-specific trigger function:
CREATE OR REPLACE FUNCTION tenant_taiz.set_ticket_sla_deadline()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
    v_response_hours INTEGER;
    v_resolution_hours INTEGER;
    v_category_response INTEGER;
    v_category_resolution INTEGER;
BEGIN
    -- Only set deadline if priority is assigned and deadline is null
    IF NEW.priority_id IS NOT NULL THEN

        -- NEW: First check category SLA override (if category is assigned)
        IF NEW.category_id IS NOT NULL THEN
            SELECT sla_response_hours, sla_resolution_hours
            INTO v_category_response, v_category_resolution
            FROM tenant_taiz.ticket_categories
            WHERE id = NEW.category_id;
        END IF;

        -- Get SLA times from priority as fallback
        SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6)
        INTO v_response_hours, v_resolution_hours
        FROM tenant_taiz.ticket_priorities
        WHERE id = NEW.priority_id;

        -- NEW: Use category SLA if set, otherwise use priority SLA
        v_response_hours := COALESCE(v_category_response, v_response_hours);
        v_resolution_hours := COALESCE(v_category_resolution, v_resolution_hours);

        IF v_response_hours IS NOT NULL THEN
            -- Response SLA
            IF NEW.response_due_at IS NULL THEN
                NEW.response_due_at := public.calculate_business_hours_deadline(
                    COALESCE(NEW.created_at, NOW()),
                    v_response_hours,
                    'tenant_taiz',
                    NEW.team_id
                );
            END IF;

            -- Resolution SLA
            IF NEW.resolution_due_at IS NULL OR NEW.sla_deadline IS NULL THEN
                NEW.resolution_due_at := public.calculate_business_hours_deadline(
                    COALESCE(NEW.created_at, NOW()),
                    v_resolution_hours,
                    'tenant_taiz',
                    NEW.team_id
                );
                NEW.sla_deadline := NEW.resolution_due_at;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;
```

> **Note:** This function exists in each tenant schema. Update `tenant_taiz` first, then apply to other tenants.

---

### A.5 New Admin Functions for Districts

#### `admin_get_tenant_districts`

```sql
CREATE OR REPLACE FUNCTION public.admin_get_tenant_districts(
    p_tenant_id uuid,
    p_active_only boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_result jsonb;
    v_where text := '';
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    IF p_active_only THEN
        v_where := 'WHERE is_active = true';
    END IF;

    EXECUTE format('
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                ''id'', id,
                ''code'', code,
                ''name_ar'', name_ar,
                ''name_en'', name_en,
                ''display_order'', display_order,
                ''is_active'', is_active,
                ''created_at'', created_at
            ) ORDER BY display_order, name_ar
        ), ''[]''::jsonb)
        FROM %I.districts %s
    ', v_schema, v_where)
    INTO v_result;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `admin_create_tenant_district`

```sql
CREATE OR REPLACE FUNCTION public.admin_create_tenant_district(
    p_tenant_id uuid,
    p_code varchar,
    p_name_ar varchar,
    p_name_en varchar DEFAULT NULL,
    p_display_order integer DEFAULT 0,
    p_is_active boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_district_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.districts (code, name_ar, name_en, display_order, is_active)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
    ', v_schema)
    INTO v_district_id
    USING p_code, p_name_ar, p_name_en, p_display_order, p_is_active;

    RETURN jsonb_build_object('success', true, 'id', v_district_id);
EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'District code already exists');
WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `admin_update_tenant_district`

```sql
CREATE OR REPLACE FUNCTION public.admin_update_tenant_district(
    p_tenant_id uuid,
    p_district_id uuid,
    p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_set_clauses text[] := ARRAY[]::text[];
    v_sql text;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    IF p_data ? 'code' THEN
        v_set_clauses := array_append(v_set_clauses, format('code = %L', p_data->>'code'));
    END IF;
    IF p_data ? 'name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_ar = %L', p_data->>'name_ar'));
    END IF;
    IF p_data ? 'name_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_en = %L', p_data->>'name_en'));
    END IF;
    IF p_data ? 'display_order' THEN
        v_set_clauses := array_append(v_set_clauses, format('display_order = %L::integer', p_data->>'display_order'));
    END IF;
    IF p_data ? 'is_active' THEN
        v_set_clauses := array_append(v_set_clauses, format('is_active = %L::boolean', p_data->>'is_active'));
    END IF;

    IF array_length(v_set_clauses, 1) = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;

    v_sql := format('UPDATE %I.districts SET %s WHERE id = %L',
        v_schema, array_to_string(v_set_clauses, ', '), p_district_id);
    EXECUTE v_sql;

    RETURN jsonb_build_object('success', true);
EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'District code already exists');
WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `admin_delete_tenant_district`

```sql
CREATE OR REPLACE FUNCTION public.admin_delete_tenant_district(
    p_tenant_id uuid,
    p_district_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_in_use boolean;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Check if district is in use
    EXECUTE format('
        SELECT EXISTS(
            SELECT 1 FROM %I.users WHERE district_id = $1
            UNION ALL
            SELECT 1 FROM %I.tickets WHERE district_id = $1
        )
    ', v_schema, v_schema)
    INTO v_in_use USING p_district_id;

    IF v_in_use THEN
        RETURN jsonb_build_object('success', false, 'error', 'District is in use and cannot be deleted');
    END IF;

    EXECUTE format('DELETE FROM %I.districts WHERE id = $1', v_schema)
    USING p_district_id;

    RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

---

### A.6 New Admin Functions for Service Catalog

#### `admin_get_tenant_services`

```sql
CREATE OR REPLACE FUNCTION public.admin_get_tenant_services(
    p_tenant_id uuid,
    p_section_code varchar DEFAULT NULL,
    p_search_term varchar DEFAULT NULL,
    p_active_only boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_result jsonb;
    v_where_clauses text[] := ARRAY[]::text[];
    v_where text := '';
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    IF p_active_only THEN
        v_where_clauses := array_append(v_where_clauses, 'sc.is_active = true');
    END IF;
    IF p_section_code IS NOT NULL THEN
        v_where_clauses := array_append(v_where_clauses, format('sc.section_code = %L', p_section_code));
    END IF;
    IF p_search_term IS NOT NULL AND p_search_term != '' THEN
        v_where_clauses := array_append(v_where_clauses, format('sc.service_name_ar ILIKE %L', '%' || p_search_term || '%'));
    END IF;

    IF array_length(v_where_clauses, 1) > 0 THEN
        v_where := 'WHERE ' || array_to_string(v_where_clauses, ' AND ');
    END IF;

    EXECUTE format('
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                ''id'', sc.id,
                ''section_code'', sc.section_code,
                ''section_name_ar'', sc.section_name_ar,
                ''agency_name_ar'', sc.agency_name_ar,
                ''service_name_ar'', sc.service_name_ar,
                ''description_ar'', sc.description_ar,
                ''conditions'', sc.conditions,
                ''required_documents'', sc.required_documents,
                ''fees_text'', sc.fees_text,
                ''fees_amount'', sc.fees_amount,
                ''duration_text'', sc.duration_text,
                ''duration_hours'', sc.duration_hours,
                ''workflow'', sc.workflow,
                ''category_id'', sc.category_id,
                ''category'', CASE WHEN c.id IS NOT NULL THEN
                    jsonb_build_object(''id'', c.id, ''name'', c.name)
                ELSE NULL END,
                ''is_active'', sc.is_active,
                ''created_at'', sc.created_at
            ) ORDER BY sc.section_code, sc.service_name_ar
        ), ''[]''::jsonb)
        FROM %I.service_catalog sc
        LEFT JOIN %I.ticket_categories c ON sc.category_id = c.id
        %s
    ', v_schema, v_schema, v_where)
    INTO v_result;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `admin_get_tenant_service_by_id`

```sql
CREATE OR REPLACE FUNCTION public.admin_get_tenant_service_by_id(
    p_tenant_id uuid,
    p_service_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_result jsonb;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', sc.id,
            ''section_code'', sc.section_code,
            ''section_name_ar'', sc.section_name_ar,
            ''agency_name_ar'', sc.agency_name_ar,
            ''service_name_ar'', sc.service_name_ar,
            ''description_ar'', sc.description_ar,
            ''conditions'', sc.conditions,
            ''required_documents'', sc.required_documents,
            ''fees_text'', sc.fees_text,
            ''fees_amount'', sc.fees_amount,
            ''duration_text'', sc.duration_text,
            ''duration_hours'', sc.duration_hours,
            ''workflow'', sc.workflow,
            ''legal_reference'', sc.legal_reference,
            ''category_id'', sc.category_id,
            ''category'', CASE WHEN c.id IS NOT NULL THEN
                jsonb_build_object(''id'', c.id, ''name'', c.name)
            ELSE NULL END,
            ''is_active'', sc.is_active,
            ''created_at'', sc.created_at,
            ''updated_at'', sc.updated_at
        )
        FROM %I.service_catalog sc
        LEFT JOIN %I.ticket_categories c ON sc.category_id = c.id
        WHERE sc.id = $1
    ', v_schema, v_schema)
    INTO v_result USING p_service_id;

    IF v_result IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `admin_update_tenant_service`

```sql
CREATE OR REPLACE FUNCTION public.admin_update_tenant_service(
    p_tenant_id uuid,
    p_service_id uuid,
    p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_set_clauses text[] := ARRAY[]::text[];
    v_sql text;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Handle all updatable fields
    IF p_data ? 'section_code' THEN v_set_clauses := array_append(v_set_clauses, format('section_code = %L', p_data->>'section_code')); END IF;
    IF p_data ? 'section_name_ar' THEN v_set_clauses := array_append(v_set_clauses, format('section_name_ar = %L', p_data->>'section_name_ar')); END IF;
    IF p_data ? 'agency_name_ar' THEN v_set_clauses := array_append(v_set_clauses, format('agency_name_ar = %L', p_data->>'agency_name_ar')); END IF;
    IF p_data ? 'service_name_ar' THEN v_set_clauses := array_append(v_set_clauses, format('service_name_ar = %L', p_data->>'service_name_ar')); END IF;
    IF p_data ? 'description_ar' THEN v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar')); END IF;
    IF p_data ? 'conditions' THEN v_set_clauses := array_append(v_set_clauses, format('conditions = %L::jsonb', p_data->'conditions')); END IF;
    IF p_data ? 'required_documents' THEN v_set_clauses := array_append(v_set_clauses, format('required_documents = %L::jsonb', p_data->'required_documents')); END IF;
    IF p_data ? 'fees_text' THEN v_set_clauses := array_append(v_set_clauses, format('fees_text = %L', p_data->>'fees_text')); END IF;
    IF p_data ? 'fees_amount' THEN v_set_clauses := array_append(v_set_clauses, format('fees_amount = %L::integer', p_data->>'fees_amount')); END IF;
    IF p_data ? 'duration_text' THEN v_set_clauses := array_append(v_set_clauses, format('duration_text = %L', p_data->>'duration_text')); END IF;
    IF p_data ? 'duration_hours' THEN v_set_clauses := array_append(v_set_clauses, format('duration_hours = %L::integer', p_data->>'duration_hours')); END IF;
    IF p_data ? 'workflow' THEN v_set_clauses := array_append(v_set_clauses, format('workflow = %L::jsonb', p_data->'workflow')); END IF;
    IF p_data ? 'legal_reference' THEN v_set_clauses := array_append(v_set_clauses, format('legal_reference = %L', p_data->>'legal_reference')); END IF;
    IF p_data ? 'category_id' THEN
        IF p_data->>'category_id' IS NULL OR p_data->>'category_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'category_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('category_id = %L::uuid', p_data->>'category_id'));
        END IF;
    END IF;
    IF p_data ? 'is_active' THEN v_set_clauses := array_append(v_set_clauses, format('is_active = %L::boolean', p_data->>'is_active')); END IF;

    -- Always update updated_at
    v_set_clauses := array_append(v_set_clauses, 'updated_at = NOW()');

    v_sql := format('UPDATE %I.service_catalog SET %s WHERE id = %L',
        v_schema, array_to_string(v_set_clauses, ', '), p_service_id);
    EXECUTE v_sql;

    RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `admin_delete_tenant_service`

```sql
CREATE OR REPLACE FUNCTION public.admin_delete_tenant_service(
    p_tenant_id uuid,
    p_service_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_in_use boolean;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Check if service is in use by tickets
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.tickets WHERE service_catalog_id = $1)', v_schema)
    INTO v_in_use USING p_service_id;

    IF v_in_use THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service is linked to tickets and cannot be deleted');
    END IF;

    EXECUTE format('DELETE FROM %I.service_catalog WHERE id = $1', v_schema)
    USING p_service_id;

    RETURN jsonb_build_object('success', true);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

---

## Part B: API Routes

### B.1 Districts Routes (NEW)

#### `apps/admin/app/api/admin/tenants/[id]/districts/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { z } from "zod";

const createDistrictSchema = z.object({
  code: z.string().min(2).max(50),
  name_ar: z.string().min(2).max(100),
  name_en: z.string().max(100).optional().nullable(),
  display_order: z.number().int().optional().default(0),
  is_active: z.boolean().optional().default(true),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const searchParams = request.nextUrl.searchParams;
    const activeOnly = searchParams.get("active_only") === "true";

    const { data, error } = await supabase.rpc("admin_get_tenant_districts", {
      p_tenant_id: params.id,
      p_active_only: activeOnly,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const body = await request.json();
    const validated = createDistrictSchema.parse(body);

    const { data, error } = await supabase.rpc("admin_create_tenant_district", {
      p_tenant_id: params.id,
      p_code: validated.code,
      p_name_ar: validated.name_ar,
      p_name_en: validated.name_en,
      p_display_order: validated.display_order,
      p_is_active: validated.is_active,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

#### `apps/admin/app/api/admin/tenants/[id]/districts/[districtId]/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { z } from "zod";

const updateDistrictSchema = z.object({
  code: z.string().min(2).max(50).optional(),
  name_ar: z.string().min(2).max(100).optional(),
  name_en: z.string().max(100).optional().nullable(),
  display_order: z.number().int().optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; districtId: string } }
) {
  try {
    const supabase = await createClient();
    const body = await request.json();
    const validated = updateDistrictSchema.parse(body);

    const { data, error } = await supabase.rpc("admin_update_tenant_district", {
      p_tenant_id: params.id,
      p_district_id: params.districtId,
      p_data: validated,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; districtId: string } }
) {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("admin_delete_tenant_district", {
      p_tenant_id: params.id,
      p_district_id: params.districtId,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

### B.2 Services Routes (NEW)

#### `apps/admin/app/api/admin/tenants/[id]/services/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { z } from "zod";

const createServiceSchema = z.object({
  section_code: z.string().min(2).max(20),
  section_name_ar: z.string().min(2).max(100),
  service_name_ar: z.string().min(2).max(200),
  description_ar: z.string().optional().nullable(),
  agency_name_ar: z.string().max(200).optional().nullable(),
  conditions: z.array(z.string()).optional().default([]),
  required_documents: z.array(z.string()).optional().default([]),
  fees_text: z.string().max(100).optional().nullable(),
  fees_amount: z.number().int().optional().nullable(),
  duration_text: z.string().max(100).optional().nullable(),
  duration_hours: z.number().int().optional().nullable(),
  workflow: z
    .array(z.object({ step: z.number(), text: z.string() }))
    .optional()
    .default([]),
  legal_reference: z.string().optional().nullable(),
  category_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().optional().default(true),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const searchParams = request.nextUrl.searchParams;

    const { data, error } = await supabase.rpc("admin_get_tenant_services", {
      p_tenant_id: params.id,
      p_section_code: searchParams.get("section_code"),
      p_search_term: searchParams.get("search"),
      p_active_only: searchParams.get("active_only") === "true",
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createClient();
    const body = await request.json();
    const validated = createServiceSchema.parse(body);

    const { data, error } = await supabase.rpc("create_service_catalog_entry", {
      p_tenant_id: params.id,
      p_section_code: validated.section_code,
      p_section_name_ar: validated.section_name_ar,
      p_service_name_ar: validated.service_name_ar,
      p_description_ar: validated.description_ar,
      p_conditions: validated.conditions,
      p_required_documents: validated.required_documents,
      p_fees_text: validated.fees_text,
      p_fees_amount: validated.fees_amount,
      p_duration_text: validated.duration_text,
      p_duration_hours: validated.duration_hours,
      p_workflow: validated.workflow,
      p_agency_name_ar: validated.agency_name_ar,
      p_legal_reference: validated.legal_reference,
      p_category_id: validated.category_id,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

#### `apps/admin/app/api/admin/tenants/[id]/services/[serviceId]/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { z } from "zod";

const updateServiceSchema = z.object({
  section_code: z.string().max(20).optional(),
  section_name_ar: z.string().max(100).optional(),
  service_name_ar: z.string().max(200).optional(),
  description_ar: z.string().optional().nullable(),
  agency_name_ar: z.string().max(200).optional().nullable(),
  conditions: z.array(z.string()).optional(),
  required_documents: z.array(z.string()).optional(),
  fees_text: z.string().max(100).optional().nullable(),
  fees_amount: z.number().int().optional().nullable(),
  duration_text: z.string().max(100).optional().nullable(),
  duration_hours: z.number().int().optional().nullable(),
  workflow: z
    .array(z.object({ step: z.number(), text: z.string() }))
    .optional(),
  legal_reference: z.string().optional().nullable(),
  category_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().optional(),
});

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string; serviceId: string } }
) {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.rpc(
      "admin_get_tenant_service_by_id",
      {
        p_tenant_id: params.id,
        p_service_id: params.serviceId,
      }
    );

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; serviceId: string } }
) {
  try {
    const supabase = await createClient();
    const body = await request.json();
    const validated = updateServiceSchema.parse(body);

    const { data, error } = await supabase.rpc("admin_update_tenant_service", {
      p_tenant_id: params.id,
      p_service_id: params.serviceId,
      p_data: validated,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string; serviceId: string } }
) {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("admin_delete_tenant_service", {
      p_tenant_id: params.id,
      p_service_id: params.serviceId,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

---

## Part C: Existing API Route Modifications

### C.1 Categories Route Updates

**File:** `apps/admin/app/api/admin/tenants/[id]/categories/route.ts`

```typescript
// Update createCategorySchema
const createCategorySchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional().nullable(),
  parent_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().optional().default(true),
  default_priority_id: z.string().uuid().optional().nullable(),
  default_team_id: z.string().uuid().optional().nullable(),
  // NEW FIELDS
  sla_response_hours: z.number().int().positive().optional().nullable(),
  sla_resolution_hours: z.number().int().positive().optional().nullable(),
  icon: z.string().max(50).optional().nullable(),
  section_code: z.string().max(20).optional().nullable(),
});

// Update POST handler to pass new fields to RPC
```

**File:** `apps/admin/app/api/admin/tenants/[id]/categories/[categoryId]/route.ts`

```typescript
// Update updateCategorySchema
const updateCategorySchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().optional().nullable(),
  is_active: z.boolean().optional(),
  default_priority_id: z.string().uuid().optional().nullable(),
  default_team_id: z.string().uuid().optional().nullable(),
  // NEW FIELDS
  sla_response_hours: z.number().int().positive().optional().nullable(),
  sla_resolution_hours: z.number().int().positive().optional().nullable(),
  icon: z.string().max(50).optional().nullable(),
  section_code: z.string().max(20).optional().nullable(),
});
```

### C.2 Users Route Updates

**File:** `apps/admin/app/api/admin/tenants/[id]/users/route.ts`

```typescript
// Update createUserSchema
const createUserSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(1).max(255).optional(),
  role: z.enum(["customer", "support_agent", "support_manager"]),
  team_id: z.string().uuid().optional().nullable(),
  // NEW FIELD
  district_id: z.string().uuid().optional().nullable(),
});
```

**File:** `apps/admin/app/api/admin/tenants/[id]/users/[userId]/route.ts`

```typescript
// Update updateUserSchema
const updateUserSchema = z.object({
  full_name: z.string().min(1).max(255).optional(),
  role: z.enum(["customer", "support_agent", "support_manager"]).optional(),
  team_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().optional(),
  // NEW FIELD
  district_id: z.string().uuid().optional().nullable(),
});
```

### C.3 Tickets Route Updates

**File:** `apps/admin/app/api/admin/tenants/[id]/tickets/route.ts`

```typescript
// Update createTicketSchema
const createTicketSchema = z.object({
  subject: z.string().min(3).max(255),
  description: z.string().optional(),
  category_id: z.string().uuid().optional().nullable(),
  priority_id: z.string().uuid().optional().nullable(),
  requester_id: z.string().uuid().optional().nullable(),
  assigned_to: z.string().uuid().optional().nullable(),
  // NEW FIELDS
  district_id: z.string().uuid().optional().nullable(),
  service_catalog_id: z.string().uuid().optional().nullable(),
});
```

**File:** `apps/admin/app/api/admin/tenants/[id]/tickets/[ticketId]/route.ts`

```typescript
// Update updateTicketSchema
const updateTicketSchema = z.object({
  subject: z.string().min(3).max(255).optional(),
  description: z.string().optional(),
  category_id: z.string().uuid().optional().nullable(),
  priority_id: z.string().uuid().optional().nullable(),
  assigned_to: z.string().uuid().optional().nullable(),
  status: z.string().optional(),
  // NEW FIELDS
  district_id: z.string().uuid().optional().nullable(),
  service_catalog_id: z.string().uuid().optional().nullable(),
});
```

---

## Part D: Additional Missing Functions

### D.1 `admin_get_tenant_district_by_id`

```sql
CREATE OR REPLACE FUNCTION public.admin_get_tenant_district_by_id(
    p_tenant_id uuid,
    p_district_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_result jsonb;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', id,
            ''code'', code,
            ''name_ar'', name_ar,
            ''name_en'', name_en,
            ''display_order'', display_order,
            ''is_active'', is_active,
            ''created_at'', created_at
        )
        FROM %I.districts WHERE id = $1
    ', v_schema)
    INTO v_result USING p_district_id;

    IF v_result IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'District not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

### D.2 `admin_get_tenant_category_by_id` (Modify to include SLA fields)

```sql
-- Ensure this function returns the new SLA fields
CREATE OR REPLACE FUNCTION public.admin_get_tenant_category_by_id(
    p_tenant_id uuid,
    p_category_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema text;
    v_result jsonb;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', c.id,
            ''name'', c.name,
            ''description'', c.description,
            ''parent_id'', c.parent_id,
            ''is_active'', c.is_active,
            ''default_priority_id'', c.default_priority_id,
            ''default_team_id'', c.default_team_id,
            ''sla_response_hours'', c.sla_response_hours,
            ''sla_resolution_hours'', c.sla_resolution_hours,
            ''icon'', c.icon,
            ''section_code'', c.section_code,
            ''created_at'', c.created_at,
            ''priority'', CASE WHEN p.id IS NOT NULL THEN
                jsonb_build_object(''id'', p.id, ''name'', p.name)
            ELSE NULL END,
            ''team'', CASE WHEN t.id IS NOT NULL THEN
                jsonb_build_object(''id'', t.id, ''name'', t.name)
            ELSE NULL END
        )
        FROM %I.ticket_categories c
        LEFT JOIN %I.ticket_priorities p ON c.default_priority_id = p.id
        LEFT JOIN %I.teams t ON c.default_team_id = t.id
        WHERE c.id = $1
    ', v_schema, v_schema, v_schema)
    INTO v_result USING p_category_id;

    IF v_result IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

### D.3 `generate_service_kb_article` (For RAG/AI Integration)

```sql
CREATE OR REPLACE FUNCTION public.generate_service_kb_article(
    p_tenant_id uuid,
    p_service_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_service RECORD;
    v_content TEXT;
    v_article_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get service details
    EXECUTE format('SELECT * FROM %I.service_catalog WHERE id = $1', v_schema)
    INTO v_service USING p_service_id;

    IF v_service IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;

    -- Generate markdown content
    v_content := '# ' || v_service.service_name_ar || E'\n\n';

    IF v_service.description_ar IS NOT NULL THEN
        v_content := v_content || '## الوصف' || E'\n' || v_service.description_ar || E'\n\n';
    END IF;

    IF v_service.conditions IS NOT NULL AND jsonb_array_length(v_service.conditions) > 0 THEN
        v_content := v_content || '## الشروط' || E'\n';
        SELECT v_content || string_agg('- ' || value::text, E'\n')
        INTO v_content
        FROM jsonb_array_elements_text(v_service.conditions);
        v_content := v_content || E'\n\n';
    END IF;

    IF v_service.required_documents IS NOT NULL AND jsonb_array_length(v_service.required_documents) > 0 THEN
        v_content := v_content || '## الوثائق المطلوبة' || E'\n';
        SELECT v_content || string_agg('- ' || value::text, E'\n')
        INTO v_content
        FROM jsonb_array_elements_text(v_service.required_documents);
        v_content := v_content || E'\n\n';
    END IF;

    IF v_service.fees_text IS NOT NULL THEN
        v_content := v_content || '## الرسوم' || E'\n' || v_service.fees_text || E'\n\n';
    END IF;

    IF v_service.duration_text IS NOT NULL THEN
        v_content := v_content || '## المدة المتوقعة' || E'\n' || v_service.duration_text || E'\n\n';
    END IF;

    IF v_service.workflow IS NOT NULL AND jsonb_array_length(v_service.workflow) > 0 THEN
        v_content := v_content || '## خطوات الإجراء' || E'\n';
        SELECT v_content || string_agg(
            (row_number() OVER())::text || '. ' || (value->>'text')::text, E'\n'
        )
        INTO v_content
        FROM jsonb_array_elements(v_service.workflow) value;
        v_content := v_content || E'\n\n';
    END IF;

    IF v_service.legal_reference IS NOT NULL THEN
        v_content := v_content || '## المرجع القانوني' || E'\n' || v_service.legal_reference || E'\n\n';
    END IF;

    v_content := v_content || '---' || E'\n';
    v_content := v_content || 'القسم: ' || v_service.section_name_ar || E'\n';
    IF v_service.agency_name_ar IS NOT NULL THEN
        v_content := v_content || 'الجهة: ' || v_service.agency_name_ar || E'\n';
    END IF;

    -- Insert or update knowledge article
    EXECUTE format('
        INSERT INTO %I.knowledge_articles (title, content, category, tags, is_published)
        VALUES ($1, $2, $3, $4, true)
        ON CONFLICT (title) DO UPDATE SET
            content = EXCLUDED.content,
            updated_at = now()
        RETURNING id
    ', v_schema)
    INTO v_article_id
    USING v_service.service_name_ar, v_content, v_service.section_name_ar,
          ARRAY[v_service.section_code, 'civil_service'];

    -- Link article to service
    EXECUTE format('
        UPDATE %I.service_catalog SET knowledge_article_id = $1, updated_at = NOW() WHERE id = $2
    ', v_schema)
    USING v_article_id, p_service_id;

    RETURN jsonb_build_object('success', true, 'article_id', v_article_id, 'content_preview', left(v_content, 500));
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

### D.4 Districts [districtId] Route - Add GET handler

**Update:** `apps/admin/app/api/admin/tenants/[id]/districts/[districtId]/route.ts`

```typescript
// Add GET handler to the existing file
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string; districtId: string } }
) {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.rpc(
      "admin_get_tenant_district_by_id",
      {
        p_tenant_id: params.id,
        p_district_id: params.districtId,
      }
    );

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

### D.5 Service Generate Article Route (NEW)

**Create:** `apps/admin/app/api/admin/tenants/[id]/services/[serviceId]/generate-article/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string; serviceId: string } }
) {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.rpc("generate_service_kb_article", {
      p_tenant_id: params.id,
      p_service_id: params.serviceId,
    });

    if (error) throw error;
    return NextResponse.json(data);
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
```

---

## Summary

| Category          | Item                            | Count |
| ----------------- | ------------------------------- | ----- |
| **RPC Functions** | New admin functions (districts) | 5     |
| **RPC Functions** | New admin functions (services)  | 5     |
| **RPC Functions** | New utility functions (KB)      | 1     |
| **RPC Functions** | Modified category functions     | 4     |
| **RPC Functions** | Modified user functions         | 3     |
| **RPC Functions** | Modified ticket functions       | 3     |
| **API Routes**    | New route files                 | 5     |
| **API Routes**    | Modified route files            | 6     |
| **Zod Schemas**   | New/updated schemas             | 8     |

**Total RPC Functions:** 21

### Execution Order

1. Deploy RPC function modifications (Part A)
2. Create new RPC functions (A.4, A.5, D.1-D.3)
3. Create new API routes (Part B, D.4-D.5)
4. Modify existing API routes (Part C)
5. Test all endpoints

---

## Testing Checklist

```bash
# Districts API
GET    /api/admin/tenants/{id}/districts
GET    /api/admin/tenants/{id}/districts/{districtId}
POST   /api/admin/tenants/{id}/districts
PATCH  /api/admin/tenants/{id}/districts/{districtId}
DELETE /api/admin/tenants/{id}/districts/{districtId}

# Services API
GET    /api/admin/tenants/{id}/services
GET    /api/admin/tenants/{id}/services?section_code=traffic
GET    /api/admin/tenants/{id}/services?search=رخصة
POST   /api/admin/tenants/{id}/services
GET    /api/admin/tenants/{id}/services/{serviceId}
PATCH  /api/admin/tenants/{id}/services/{serviceId}
DELETE /api/admin/tenants/{id}/services/{serviceId}
POST   /api/admin/tenants/{id}/services/{serviceId}/generate-article

# Categories API (verify new fields)
GET    /api/admin/tenants/{id}/categories (verify SLA fields returned)
GET    /api/admin/tenants/{id}/categories/{categoryId} (verify SLA fields)
POST   /api/admin/tenants/{id}/categories (with sla_response_hours, etc.)
PATCH  /api/admin/tenants/{id}/categories/{categoryId} (update SLA)

# Users API (verify district)
GET    /api/admin/tenants/{id}/users (verify district in response)
POST   /api/admin/tenants/{id}/users (with district_id)
PATCH  /api/admin/tenants/{id}/users/{userId} (update district)

# Tickets API (verify district/service)
GET    /api/admin/tenants/{id}/tickets (verify district/service in response)
POST   /api/admin/tenants/{id}/tickets (with district_id, service_catalog_id)
PATCH  /api/admin/tenants/{id}/tickets/{ticketId} (update district/service)
```

---

## Appendix: File Structure

### New Files to Create

```
apps/admin/app/api/admin/tenants/[id]/
├── districts/
│   ├── route.ts                    # GET (list), POST (create)
│   └── [districtId]/
│       └── route.ts                # GET, PATCH, DELETE
├── services/
│   ├── route.ts                    # GET (list/search), POST (create)
│   └── [serviceId]/
│       ├── route.ts                # GET, PATCH, DELETE
│       └── generate-article/
│           └── route.ts            # POST (generate KB article)
```

### Existing Files to Modify

```
apps/admin/app/api/admin/tenants/[id]/
├── categories/
│   ├── route.ts                    # Add SLA fields to schema
│   └── [categoryId]/
│       └── route.ts                # Add SLA fields to schema
├── users/
│   ├── route.ts                    # Add district_id to schema
│   └── [userId]/
│       └── route.ts                # Add district_id to schema
├── tickets/
│   ├── route.ts                    # Add district_id, service_catalog_id
│   └── [ticketId]/
│       └── route.ts                # Add district_id, service_catalog_id
```

---

## Verification Notes

### Function Signature Patterns Used

All modifications follow the existing codebase patterns:

| Pattern                                              | Used In          |
| ---------------------------------------------------- | ---------------- |
| `(tenant_id_param uuid, data jsonb)`                 | CREATE functions |
| `(tenant_id_param uuid, entity_id uuid, data jsonb)` | UPDATE functions |
| `(tenant_id_param uuid)` with `SELECT *`             | GET functions    |
| Dynamic `set_clauses` array building                 | UPDATE functions |
| `FORMAT()` with `%I` for schema, `%L` for values     | All dynamic SQL  |

### Key Observations

1. **GET functions auto-return new columns** - Because they use `SELECT *` or `row_to_json(table.*)`, no changes needed
2. **CREATE functions need INSERT column additions** - Add new columns to INSERT statement, extract from jsonb
3. **UPDATE functions need SET clause blocks** - Add `IF data ? 'field'` blocks for new fields
4. **Parameter names use `_param` suffix** - e.g., `tenant_id_param`, not `p_tenant_id`

### Reference Files

- `AI_CONTEXT_DB/schema_export_public/07_functions/07_functions.md` - All public functions
- `AI_CONTEXT_DB/schema_export_tenants/07_functions/07_functions.md` - Tenant-specific functions

---

_Document Version: 1.2 | Target: tenant_taiz | Updated: 2025-01-24 | Verified against schema exports_
