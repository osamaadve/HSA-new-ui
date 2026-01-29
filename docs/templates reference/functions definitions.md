| schema_name | function_name | arguments                                                                                                                                                         | definition                                                                                                                                                                                                        |
| ----------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| public      | clone_schema  | source_schema text, target_schema text, include_data boolean DEFAULT true, data_tables text[] DEFAULT ARRAY['ticket_priorities'::text, 'ticket_categories'::text] | CREATE OR REPLACE FUNCTION public.clone_schema(source_schema text, target_schema text, include_data boolean DEFAULT true, data_tables text[] DEFAULT ARRAY['ticket_priorities'::text, 'ticket_categories'::text]) |

RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
object_record RECORD;
constraint_record RECORD;
trigger_record RECORD;
buffer TEXT;
table_count INTEGER := 0;
index_count INTEGER := 0;
constraint_count INTEGER := 0;
data_copy_count INTEGER := 0;
copied_tables TEXT[] := ARRAY[]::TEXT[];
BEGIN
-- =========================================
-- VALIDATION
-- =========================================

    -- Validate inputs
    IF source_schema IS NULL OR source_schema = '' THEN
        RAISE EXCEPTION 'Source schema name cannot be null or empty';
    END IF;

    IF target_schema IS NULL OR target_schema = '' THEN
        RAISE EXCEPTION 'Target schema name cannot be null or empty';
    END IF;

    -- Check if source schema exists
    IF NOT check_schema_exists(source_schema) THEN
        RAISE EXCEPTION 'Source schema "%" does not exist', source_schema;
    END IF;

    -- Check if target schema already exists
    IF check_schema_exists(target_schema) THEN
        RAISE EXCEPTION 'Target schema "%" already exists. Cannot overwrite existing schema.', target_schema;
    END IF;

    -- =========================================
    -- CREATE TARGET SCHEMA
    -- =========================================

    EXECUTE format('CREATE SCHEMA %I', target_schema);

    RAISE NOTICE 'Created schema: %', target_schema;

    -- =========================================
    -- CLONE TABLES WITH STRUCTURE
    -- =========================================

    -- Clone tables in dependency order (tables without FKs first)
    FOR object_record IN
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = source_schema
        AND table_type = 'BASE TABLE'
        ORDER BY table_name
    LOOP
        -- Create table with full structure including defaults, constraints, and indexes
        buffer := format(
            'CREATE TABLE %I.%I (LIKE %I.%I INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES INCLUDING COMMENTS)',
            target_schema, object_record.table_name,
            source_schema, object_record.table_name
        );

        BEGIN
            EXECUTE buffer;
            table_count := table_count + 1;
            RAISE NOTICE 'Created table: %.%', target_schema, object_record.table_name;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Failed to create table %.%: %', target_schema, object_record.table_name, SQLERRM;
        END;

        -- Copy data for tables in the data_tables array if include_data is true
        IF include_data AND object_record.table_name = ANY(data_tables) THEN
            buffer := format(
                'INSERT INTO %I.%I SELECT * FROM %I.%I',
                target_schema, object_record.table_name,
                source_schema, object_record.table_name
            );

            BEGIN
                EXECUTE buffer;
                data_copy_count := data_copy_count + 1;
                copied_tables := array_append(copied_tables, object_record.table_name);
                RAISE NOTICE 'Copied data to: %.%', target_schema, object_record.table_name;
            EXCEPTION WHEN OTHERS THEN
                RAISE WARNING 'Failed to copy data to %.%: %', target_schema, object_record.table_name, SQLERRM;
            END;
        END IF;
    END LOOP;

    -- =========================================
    -- RECREATE FOREIGN KEY CONSTRAINTS
    -- =========================================

    -- Foreign keys need to be recreated to point to the new schema
    FOR constraint_record IN
        SELECT
            tc.constraint_name,
            tc.table_name,
            kcu.column_name,
            ccu.table_name AS foreign_table_name,
            ccu.column_name AS foreign_column_name,
            COALESCE(rc.update_rule, 'NO ACTION') as update_rule,
            COALESCE(rc.delete_rule, 'NO ACTION') as delete_rule
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu
            ON tc.constraint_name = kcu.constraint_name
            AND tc.table_schema = kcu.table_schema
        LEFT JOIN information_schema.constraint_column_usage AS ccu
            ON ccu.constraint_name = tc.constraint_name
            AND ccu.table_schema = tc.table_schema
        LEFT JOIN information_schema.referential_constraints AS rc
            ON tc.constraint_name = rc.constraint_name
            AND tc.table_schema = rc.constraint_schema
        WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = source_schema
    LOOP
        -- Build FK constraint with proper schema reference
        buffer := format(
            'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I.%I(%I) ON UPDATE %s ON DELETE %s',
            target_schema, constraint_record.table_name,
            constraint_record.constraint_name || '_' || target_schema,
            constraint_record.column_name,
            target_schema, constraint_record.foreign_table_name,
            constraint_record.foreign_column_name,
            constraint_record.update_rule,
            constraint_record.delete_rule
        );

        BEGIN
            EXECUTE buffer;
            constraint_count := constraint_count + 1;
        EXCEPTION
            WHEN duplicate_object THEN
                -- Constraint already exists (from LIKE INCLUDING CONSTRAINTS), skip
                CONTINUE;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create FK constraint %: %', constraint_record.constraint_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;

    -- =========================================
    -- RECREATE TRIGGERS
    -- =========================================

    -- Clone triggers from source schema
    FOR trigger_record IN
        SELECT
            trigger_name,
            event_manipulation,
            event_object_table,
            action_timing,
            action_orientation,
            action_statement
        FROM information_schema.triggers
        WHERE trigger_schema = source_schema
    LOOP
        -- Create trigger in target schema
        -- Note: We use the same trigger function from public schema
        buffer := format(
            'CREATE TRIGGER %I %s %s ON %I.%I FOR EACH %s %s',
            trigger_record.trigger_name,
            trigger_record.action_timing,
            trigger_record.event_manipulation,
            target_schema,
            trigger_record.event_object_table,
            trigger_record.action_orientation,
            trigger_record.action_statement
        );

        BEGIN
            EXECUTE buffer;
            RAISE NOTICE 'Created trigger: % on %.%', trigger_record.trigger_name, target_schema, trigger_record.event_object_table;
        EXCEPTION
            WHEN duplicate_object THEN
                CONTINUE;
            WHEN OTHERS THEN
                RAISE WARNING 'Failed to create trigger %: %', trigger_record.trigger_name, SQLERRM;
                CONTINUE;
        END;
    END LOOP;

    -- =========================================
    -- GRANT PERMISSIONS
    -- =========================================

    -- Grant usage on schema to authenticated role
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO authenticated', target_schema);
    EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO authenticated', target_schema);

    -- Grant to service_role as well
    EXECUTE format('GRANT ALL ON SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL TABLES IN SCHEMA %I TO service_role', target_schema);
    EXECUTE format('GRANT ALL ON ALL SEQUENCES IN SCHEMA %I TO service_role', target_schema);

    RAISE NOTICE 'Granted permissions on schema: %', target_schema;

    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================

    RETURN jsonb_build_object(
        'success', true,
        'source_schema', source_schema,
        'target_schema', target_schema,
        'tables_cloned', table_count,
        'constraints_created', constraint_count,
        'include_data', include_data,
        'data_tables_copied', data_copy_count,
        'copied_tables', to_jsonb(copied_tables),
        'message', format('Successfully cloned schema %s to %s with %s tables and %s data tables copied',
            source_schema, target_schema, table_count, data_copy_count)
    );

EXCEPTION WHEN OTHERS THEN
-- Cleanup on failure - drop the partially created schema
IF check_schema_exists(target_schema) THEN
EXECUTE format('DROP SCHEMA %I CASCADE', target_schema);
RAISE NOTICE 'Cleaned up partially created schema: %', target_schema;
END IF;

    RAISE EXCEPTION 'Failed to clone schema: %', SQLERRM;

END;
$function$
|
| public | create_template | name_param text, slug_param text, description_param text DEFAULT NULL::text, industry_param text DEFAULT 'general'::text, icon_param text DEFAULT 'building-2'::text, seed_data_tables_param text[] DEFAULT ARRAY['teams'::text, 'ticket_priorities'::text, 'ticket_categories'::text], metadata_param jsonb DEFAULT '{}'::jsonb, base_template_id uuid DEFAULT NULL::uuid | CREATE OR REPLACE FUNCTION public.create_template(name_param text, slug_param text, description_param text DEFAULT NULL::text, industry_param text DEFAULT 'general'::text, icon_param text DEFAULT 'building-2'::text, seed_data_tables_param text[] DEFAULT ARRAY['teams'::text, 'ticket_priorities'::text, 'ticket_categories'::text], metadata_param jsonb DEFAULT '{}'::jsonb, base_template_id uuid DEFAULT NULL::uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
new_template_id UUID;
new_schema_name TEXT;
base_template RECORD;
clone_result JSONB;
BEGIN
-- Validate inputs
IF name_param IS NULL OR LENGTH(TRIM(name_param)) < 2 THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Template name must be at least 2 characters'
);
END IF;

    IF slug_param IS NULL OR slug_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Slug must contain only lowercase letters, numbers, and hyphens'
        );
    END IF;

    -- Check if slug already exists
    IF EXISTS (SELECT 1 FROM public.tenant_templates WHERE slug = slug_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template slug already exists'
        );
    END IF;

    -- Generate schema name
    new_schema_name := 'template_' || REPLACE(slug_param, '-', '_');

    -- Check if schema name already exists
    IF EXISTS (SELECT 1 FROM public.tenant_templates WHERE schema_name = new_schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema name already exists'
        );
    END IF;

    -- If base template provided, get it and clone the schema
    IF base_template_id IS NOT NULL THEN
        SELECT * INTO base_template
        FROM public.tenant_templates
        WHERE id = base_template_id AND is_active = true;

        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Base template not found or inactive'
            );
        END IF;

        -- Clone the base template schema
        clone_result := clone_schema(
            base_template.schema_name,
            new_schema_name,
            true,
            base_template.seed_data_tables
        );

        IF NOT (clone_result->>'success')::boolean THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to clone schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;
    ELSE
        -- Clone from default 'template' schema
        IF NOT check_schema_exists('template') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Default template schema does not exist'
            );
        END IF;

        clone_result := clone_schema(
            'template',
            new_schema_name,
            true,
            seed_data_tables_param
        );

        IF NOT (clone_result->>'success')::boolean THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to clone schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;
    END IF;

    -- Create template record
    INSERT INTO public.tenant_templates (
        name,
        slug,
        schema_name,
        description,
        industry,
        icon,
        is_default,
        is_active,
        seed_data_tables,
        metadata
    ) VALUES (
        TRIM(name_param),
        LOWER(TRIM(slug_param)),
        new_schema_name,
        description_param,
        COALESCE(industry_param, 'general'),
        COALESCE(icon_param, 'building-2'),
        false,
        true,
        COALESCE(seed_data_tables_param, ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[]),
        COALESCE(metadata_param, '{}'::JSONB) || jsonb_build_object(
            'created_from', COALESCE(base_template_id::TEXT, 'template'),
            'created_at', NOW()
        )
    ) RETURNING id INTO new_template_id;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template_id', new_template_id,
        'schema_name', new_schema_name,
        'message', 'Template created successfully'
    );

EXCEPTION WHEN OTHERS THEN
-- Cleanup schema if it was created
IF check_schema_exists(new_schema_name) THEN
EXECUTE format('DROP SCHEMA %I CASCADE', new_schema_name);
END IF;

    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Template creation failed: ' || SQLERRM
    );

END;
$function$
|
| public | create_template_schema | schema_name text | CREATE OR REPLACE FUNCTION public.create_template_schema(schema_name text)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
-- Create schema
EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', schema_name);

    -- =========================================
    -- TEAMS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.teams (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL,
            description TEXT,
            settings JSONB NOT NULL DEFAULT ''{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}''::jsonb,
            is_active BOOLEAN NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- USERS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.users (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            auth_user_id UUID NOT NULL,
            email VARCHAR NOT NULL,
            full_name VARCHAR,
            role VARCHAR NOT NULL DEFAULT ''customer'' CHECK (role IN (''system_admin'', ''support_manager'', ''support_agent'', ''customer'')),
            team_id UUID REFERENCES %I.teams(id),
            avatar_url TEXT,
            is_active BOOLEAN NOT NULL DEFAULT true,
            notification_preferences JSONB DEFAULT ''{}''::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- TICKET PRIORITIES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_priorities (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL UNIQUE,
            level INTEGER NOT NULL UNIQUE,
            color VARCHAR,
            response_time_hours INTEGER NOT NULL DEFAULT 4,
            resolution_time_hours INTEGER NOT NULL DEFAULT 24,
            is_default BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- TICKET CATEGORIES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_categories (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL,
            description TEXT,
            parent_id UUID REFERENCES %I.ticket_categories(id),
            is_active BOOLEAN NOT NULL DEFAULT true,
            default_priority_id UUID REFERENCES %I.ticket_priorities(id) ON DELETE RESTRICT,
            default_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT subcategory_requires_priority CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL)
        )', schema_name, schema_name, schema_name, schema_name);

    -- =========================================
    -- CHAT SESSIONS TABLE (before tickets due to FK)
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_sessions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID,
            ticket_id UUID,
            title VARCHAR,
            metadata JSONB DEFAULT ''{}''::jsonb,
            channel VARCHAR DEFAULT ''web'',
            started_at TIMESTAMPTZ DEFAULT now(),
            ended_at TIMESTAMPTZ,
            last_message_at TIMESTAMPTZ DEFAULT now()
        )', schema_name);

    -- =========================================
    -- TICKETS TABLE (WITH 'solved' STATUS)
    -- =========================================
    EXECUTE format('
        CREATE SEQUENCE IF NOT EXISTS %I.tickets_ticket_number_seq', schema_name);

    -- FIXED: Include 'solved' in status CHECK constraint
    EXECUTE format('
        CREATE TABLE %I.tickets (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_number INTEGER NOT NULL DEFAULT nextval(''%I.tickets_ticket_number_seq''),
            subject VARCHAR NOT NULL,
            description TEXT,
            status VARCHAR NOT NULL DEFAULT ''open'' CHECK (status IN (''open'', ''in_progress'', ''pending'', ''solved'', ''resolved'', ''closed'')),
            priority_id UUID REFERENCES %I.ticket_priorities(id),
            category_id UUID REFERENCES %I.ticket_categories(id),
            requester_id UUID REFERENCES %I.users(id),
            assignee_id UUID REFERENCES %I.users(id),
            team_id UUID REFERENCES %I.teams(id),
            source VARCHAR DEFAULT ''web'' CHECK (source IN (''web'', ''email'', ''api'', ''chat'', ''phone'')),
            tags TEXT[] DEFAULT ARRAY[]::TEXT[],
            metadata JSONB NOT NULL DEFAULT ''{}''::jsonb,
            due_date TIMESTAMPTZ,
            first_response_at TIMESTAMPTZ,
            resolved_at TIMESTAMPTZ,
            closed_at TIMESTAMPTZ,
            solved_at TIMESTAMPTZ,
            sla_deadline TIMESTAMPTZ,
            response_due_at TIMESTAMPTZ,
            resolution_due_at TIMESTAMPTZ,
            is_escalated BOOLEAN NOT NULL DEFAULT false,
            escalation_reason TEXT,
            escalation_type VARCHAR DEFAULT ''auto'',
            escalated_at TIMESTAMPTZ,
            chat_session_id UUID REFERENCES %I.chat_sessions(id),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Note: Rest of template function remains the same
    -- This is a partial update focused on the status fix

    RAISE NOTICE 'Template schema % created with solved status support', schema_name;

END;
$function$
|
| public | create_template_schema_ticket_status_updates | schema_name text | CREATE OR REPLACE FUNCTION public.create_template_schema_ticket_status_updates(schema_name text)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
-- Update tickets table status constraint
EXECUTE format('
ALTER TABLE %I.tickets
DROP CONSTRAINT IF EXISTS tickets_status_check;
', schema_name);

    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD CONSTRAINT tickets_status_check
      CHECK (status::text = ANY (ARRAY[
        ''open''::character varying,
        ''in_progress''::character varying,
        ''pending''::character varying,
        ''resolved''::character varying,
        ''solved''::character varying,
        ''closed''::character varying
      ]::text[]));
    ', schema_name);

    -- Add evaluation columns
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS solved_at timestamp with time zone,
      ADD COLUMN IF NOT EXISTS client_evaluation character varying
        CHECK (client_evaluation IN (''accepted'', ''rejected'', NULL)),
      ADD COLUMN IF NOT EXISTS client_evaluation_at timestamp with time zone,
      ADD COLUMN IF NOT EXISTS client_evaluation_notes text,
      ADD COLUMN IF NOT EXISTS client_evaluation_rating integer
        CHECK (client_evaluation_rating >= 1 AND client_evaluation_rating <= 5);
    ', schema_name);

    -- Create status history table
    EXECUTE format('
      CREATE TABLE IF NOT EXISTS %I.ticket_status_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id uuid NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
        from_status character varying NOT NULL,
        to_status character varying NOT NULL,
        changed_by uuid NOT NULL REFERENCES %I.users(id),
        changed_by_role character varying NOT NULL,
        reason text,
        solution_summary text,
        metadata jsonb DEFAULT ''{}''::jsonb,
        created_at timestamp with time zone NOT NULL DEFAULT now(),

        CONSTRAINT valid_status_transition CHECK (
          (from_status = ''open'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''in_progress'' AND to_status IN (''pending'', ''solved'', ''resolved'', ''closed'')) OR
          (from_status = ''pending'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''solved'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''resolved'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''closed'' AND to_status IN (''open'', ''in_progress''))
        )
      );

      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_ticket_id
      ON %I.ticket_status_history(ticket_id);

      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_created_at
      ON %I.ticket_status_history(created_at DESC);
    ', schema_name, schema_name, schema_name, schema_name, schema_name);

    RAISE NOTICE 'Ticket status updates applied to template schema: %', schema_name;

END;
$function$
|
| public | create_tenant_with_schema | tenant_name_param text, tenant_subdomain_param text, owner_user_id_param uuid, owner_email_param text, owner_name_param text, tenant_plan_param text DEFAULT 'professional'::text, company_size_param text DEFAULT NULL::text, industry_param text DEFAULT NULL::text, template_id_param uuid DEFAULT NULL::uuid | CREATE OR REPLACE FUNCTION public.create_tenant_with_schema(tenant_name_param text, tenant_subdomain_param text, owner_user_id_param uuid, owner_email_param text, owner_name_param text, tenant_plan_param text DEFAULT 'professional'::text, company_size_param text DEFAULT NULL::text, industry_param text DEFAULT NULL::text, template_id_param uuid DEFAULT NULL::uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
new_tenant_id UUID;
schema_name TEXT;
provisioning_start TIMESTAMP;
provisioning_end TIMESTAMP;
clone_result JSONB;
result JSON;
template_record RECORD;
effective_template_id UUID;
owner_schema_user_id UUID;
BEGIN
provisioning_start := NOW();

    -- =========================================
    -- INPUT VALIDATION
    -- =========================================

    IF tenant_name_param IS NULL OR LENGTH(TRIM(tenant_name_param)) < 2 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant name must be at least 2 characters'
        );
    END IF;

    IF tenant_subdomain_param IS NULL OR LENGTH(TRIM(tenant_subdomain_param)) < 3 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain must be at least 3 characters'
        );
    END IF;

    IF tenant_subdomain_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain can only contain lowercase letters, numbers, and hyphens'
        );
    END IF;

    -- Validate subscription tier (accepts starter, professional, enterprise)
    IF tenant_plan_param NOT IN ('starter', 'professional', 'enterprise') THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Invalid plan. Must be starter, professional, or enterprise'
        );
    END IF;

    -- Check if subdomain already exists
    IF EXISTS(SELECT 1 FROM public.tenants WHERE subdomain = tenant_subdomain_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Subdomain already exists'
        );
    END IF;

    -- =========================================
    -- RESOLVE TEMPLATE
    -- =========================================

    -- If template_id provided, use it; otherwise get default template
    IF template_id_param IS NOT NULL THEN
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE id = template_id_param AND is_active = true;

        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Template not found or inactive'
            );
        END IF;

        effective_template_id := template_id_param;
    ELSE
        -- Get default template
        SELECT * INTO template_record
        FROM public.tenant_templates
        WHERE is_default = true AND is_active = true;

        IF NOT FOUND THEN
            -- Fallback to 'template' schema if no default configured
            SELECT * INTO template_record
            FROM public.tenant_templates
            WHERE schema_name = 'template' AND is_active = true;

            IF NOT FOUND THEN
                RETURN JSON_BUILD_OBJECT(
                    'success', false,
                    'error', 'No default template configured'
                );
            END IF;
        END IF;

        effective_template_id := template_record.id;
    END IF;

    -- Verify template schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('Template schema "%s" does not exist', template_record.schema_name)
        );
    END IF;

    -- Generate schema name
    schema_name := 'tenant_' || tenant_subdomain_param;

    -- Check if schema already exists (safety check)
    IF check_schema_exists(schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema already exists for this subdomain'
        );
    END IF;

    -- =========================================
    -- CREATE TENANT RECORD
    -- =========================================

    INSERT INTO public.tenants (
        id,
        name,
        subdomain,
        schema_name,
        subscription_tier,
        status,
        provisioning_status,
        template_id,
        settings,
        features
    ) VALUES (
        gen_random_uuid(),
        TRIM(tenant_name_param),
        LOWER(TRIM(tenant_subdomain_param)),
        schema_name,
        tenant_plan_param,
        'active',
        'in_progress',
        effective_template_id,
        JSON_BUILD_OBJECT(
            'company_size', company_size_param,
            'industry', COALESCE(industry_param, template_record.industry),
            'provisioned_at', NOW(),
            'provisioned_by', owner_user_id_param,
            'timezone', 'UTC',
            'currency', 'USD'
        ),
        JSON_BUILD_OBJECT(
            'tickets', true,
            'teams', true,
            'reports', CASE WHEN tenant_plan_param IN ('professional', 'enterprise') THEN true ELSE false END,
            'api_access', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END,
            'ai_features', CASE WHEN tenant_plan_param = 'enterprise' THEN true ELSE false END
        )
    ) RETURNING id INTO new_tenant_id;

    RAISE NOTICE 'Created tenant record: % with schema: % using template: %',
        new_tenant_id, schema_name, template_record.name;

    -- =========================================
    -- CLONE TEMPLATE SCHEMA TO TENANT SCHEMA
    -- =========================================

    BEGIN
        -- Call clone_schema with template's schema and data tables
        clone_result := clone_schema(
            template_record.schema_name,
            schema_name,
            true,
            template_record.seed_data_tables
        );

        IF NOT (clone_result->>'success')::boolean THEN
            -- Schema cloning failed - rollback tenant record
            DELETE FROM public.tenants WHERE id = new_tenant_id;

            -- Log the failure
            INSERT INTO public.audit_logs (
                user_id,
                action,
                table_name,
                changes,
                created_at
            ) VALUES (
                owner_user_id_param,
                'tenant_schema_creation_failed',
                'tenants',
                jsonb_build_object(
                    'tenant_name', tenant_name_param,
                    'subdomain', tenant_subdomain_param,
                    'schema_name', schema_name,
                    'template_id', effective_template_id,
                    'template_name', template_record.name,
                    'error', clone_result->>'message'
                ),
                NOW()
            );

            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to create tenant schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;

        RAISE NOTICE 'Successfully cloned schema: % tables created, % data tables copied',
            clone_result->>'tables_cloned', clone_result->>'data_tables_copied';

    EXCEPTION WHEN OTHERS THEN
        -- Schema cloning threw an exception - rollback tenant record
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        -- Log the failure
        INSERT INTO public.audit_logs (
            user_id,
            action,
            table_name,
            changes,
            created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_schema_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'schema_name', schema_name,
                'template_id', effective_template_id,
                'template_name', template_record.name,
                'error', SQLERRM
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create tenant schema: ' || SQLERRM
        );
    END;

    -- =========================================
    -- CREATE OWNER USER IN TENANT SCHEMA
    -- =========================================
    -- This is the FIX: Create the owner user record in the tenant's
    -- isolated schema users table (tenant_xyz.users)

    owner_schema_user_id := gen_random_uuid();

    BEGIN
        EXECUTE format('
            INSERT INTO %I.users (
                id,
                auth_user_id,
                email,
                full_name,
                role,
                is_active,
                created_at,
                updated_at
            ) VALUES (
                %L,
                %L,
                %L,
                %L,
                %L,
                true,
                NOW(),
                NOW()
            )',
            schema_name,
            owner_schema_user_id,
            owner_user_id_param,
            owner_email_param,
            COALESCE(owner_name_param, ''),
            'support_manager'
        );

        RAISE NOTICE 'Created owner user in schema %.users: id=%, email=%',
            schema_name, owner_schema_user_id, owner_email_param;

    EXCEPTION WHEN OTHERS THEN
        -- Owner user creation failed - cleanup and return error
        DELETE FROM public.tenants WHERE id = new_tenant_id;

        IF check_schema_exists(schema_name) THEN
            EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
        END IF;

        INSERT INTO public.audit_logs (
            user_id,
            action,
            table_name,
            changes,
            created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_owner_user_creation_failed',
            'tenants',
            jsonb_build_object(
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'schema_name', schema_name,
                'owner_email', owner_email_param,
                'error', SQLERRM
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to create owner user in tenant schema: ' || SQLERRM
        );
    END;

    -- =========================================
    -- CREATE USER-TENANT MAPPING
    -- =========================================

    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active,
        joined_at,
        created_at,
        updated_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'support_manager',
        true,
        NOW(),
        NOW(),
        NOW()
    );

    -- =========================================
    -- UPDATE PROVISIONING STATUS TO COMPLETED
    -- =========================================

    UPDATE public.tenants
    SET provisioning_status = 'completed'
    WHERE id = new_tenant_id;

    -- =========================================
    -- LOG SUCCESSFUL TENANT CREATION
    -- =========================================

    INSERT INTO public.audit_logs (
        user_id,
        tenant_id,
        action,
        table_name,
        record_id,
        changes,
        created_at
    ) VALUES (
        owner_user_id_param,
        new_tenant_id,
        'tenant_created',
        'tenants',
        new_tenant_id,
        jsonb_build_object(
            'tenant_name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'subscription_tier', tenant_plan_param,
            'schema_name', schema_name,
            'template_id', effective_template_id,
            'template_name', template_record.name,
            'template_industry', template_record.industry,
            'owner_email', owner_email_param,
            'owner_name', owner_name_param,
            'owner_schema_user_id', owner_schema_user_id,
            'company_size', company_size_param,
            'industry', industry_param,
            'tables_cloned', clone_result->>'tables_cloned',
            'data_tables_copied', clone_result->>'data_tables_copied',
            'copied_tables', clone_result->'copied_tables',
            'schema_creation', 'success'
        ),
        NOW()
    );

    provisioning_end := NOW();

    -- =========================================
    -- RETURN SUCCESS RESULT
    -- =========================================

    result := JSON_BUILD_OBJECT(
        'success', true,
        'tenant', JSON_BUILD_OBJECT(
            'id', new_tenant_id,
            'name', tenant_name_param,
            'subdomain', tenant_subdomain_param,
            'schema_name', schema_name,
            'subscription_tier', tenant_plan_param,
            'status', 'active',
            'provisioning_status', 'completed',
            'created_at', provisioning_start,
            'provisioning_duration_ms', EXTRACT(EPOCH FROM (provisioning_end - provisioning_start)) * 1000
        ),
        'template', JSON_BUILD_OBJECT(
            'id', effective_template_id,
            'name', template_record.name,
            'industry', template_record.industry
        ),
        'schema', JSON_BUILD_OBJECT(
            'name', schema_name,
            'tables_cloned', clone_result->>'tables_cloned',
            'data_tables_copied', clone_result->>'data_tables_copied',
            'copied_tables', clone_result->'copied_tables',
            'seed_data_included', true
        ),
        'owner', JSON_BUILD_OBJECT(
            'auth_user_id', owner_user_id_param,
            'schema_user_id', owner_schema_user_id,
            'email', owner_email_param,
            'name', owner_name_param,
            'role', 'support_manager'
        ),
        'owner_mapping_created', true,
        'owner_schema_user_created', true,
        'audit_logged', true
    );

    RETURN result;

EXCEPTION
WHEN OTHERS THEN
-- Cleanup on any unexpected error
IF new_tenant_id IS NOT NULL THEN
-- Try to clean up the tenant record
DELETE FROM public.tenants WHERE id = new_tenant_id;

            -- Try to clean up the schema if it was created
            IF check_schema_exists(schema_name) THEN
                EXECUTE format('DROP SCHEMA %I CASCADE', schema_name);
            END IF;
        END IF;

        -- Log the error
        INSERT INTO public.audit_logs (
            user_id,
            action,
            table_name,
            changes,
            created_at
        ) VALUES (
            owner_user_id_param,
            'tenant_creation_failed',
            'tenants',
            jsonb_build_object(
                'error', SQLERRM,
                'tenant_name', tenant_name_param,
                'subdomain', tenant_subdomain_param,
                'template_id', template_id_param,
                'owner_email', owner_email_param
            ),
            NOW()
        );

        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant provisioning failed: ' || SQLERRM
        );

END;
$function$
|
| public | delete_template | template_id_param uuid, force_delete boolean DEFAULT false | CREATE OR REPLACE FUNCTION public.delete_template(template_id_param uuid, force_delete boolean DEFAULT false)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
template_record RECORD;
tenant_count INTEGER;
BEGIN
-- Get template
SELECT \* INTO template_record
FROM public.tenant_templates
WHERE id = template_id_param;

    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;

    -- Cannot delete default template
    IF template_record.is_default THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cannot delete the default template. Set another template as default first.'
        );
    END IF;

    -- Check if tenants are using this template
    SELECT COUNT(*) INTO tenant_count
    FROM public.tenants
    WHERE template_id = template_id_param;

    IF tenant_count > 0 AND NOT force_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('%s tenants are using this template. Use force_delete to proceed.', tenant_count),
            'tenant_count', tenant_count
        );
    END IF;

    -- Soft delete: just mark as inactive
    UPDATE public.tenant_templates
    SET is_active = false,
        updated_at = NOW()
    WHERE id = template_id_param;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', 'Template deactivated successfully',
        'template_id', template_id_param
    );

EXCEPTION WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Delete failed: ' || SQLERRM
);
END;
$function$
|
| public | ensure_single_default_template | | CREATE OR REPLACE FUNCTION public.ensure_single_default_template()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
IF NEW.is_default = true THEN
-- Unset any other default template
UPDATE public.tenant_templates
SET is_default = false
WHERE id != NEW.id AND is_default = true;
END IF;
RETURN NEW;
END;
$function$
|
| public | get_template | template_id_param uuid | CREATE OR REPLACE FUNCTION public.get_template(template_id_param uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
template_result JSON;
tenant_count INTEGER;
schema_exists BOOLEAN;
BEGIN
-- Check if template exists
IF NOT EXISTS (SELECT 1 FROM public.tenant_templates WHERE id = template_id_param) THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Template not found'
);
END IF;

    -- Get tenant count
    SELECT COUNT(*) INTO tenant_count
    FROM public.tenants
    WHERE template_id = template_id_param;

    -- Check if schema exists
    SELECT check_schema_exists(schema_name) INTO schema_exists
    FROM public.tenant_templates
    WHERE id = template_id_param;

    -- Build result
    SELECT JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', t.id,
            'name', t.name,
            'slug', t.slug,
            'schema_name', t.schema_name,
            'description', t.description,
            'industry', t.industry,
            'icon', t.icon,
            'is_default', t.is_default,
            'is_active', t.is_active,
            'seed_data_tables', t.seed_data_tables,
            'metadata', t.metadata,
            'created_at', t.created_at,
            'updated_at', t.updated_at
        ),
        'stats', JSON_BUILD_OBJECT(
            'tenant_count', tenant_count,
            'schema_exists', schema_exists
        )
    ) INTO template_result
    FROM public.tenant_templates t
    WHERE t.id = template_id_param;

    RETURN template_result;

END;
$function$
|
| public | get_template_preview | template_id_param uuid | CREATE OR REPLACE FUNCTION public.get_template_preview(template_id_param uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
template_record RECORD;
preview_data JSON;
teams_preview JSON;
priorities_preview JSON;
categories_preview JSON;
BEGIN
-- Get template
SELECT \* INTO template_record
FROM public.tenant_templates
WHERE id = template_id_param AND is_active = true;

    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found or inactive'
        );
    END IF;

    -- Check if schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template schema does not exist'
        );
    END IF;

    -- Get teams preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''description'', description
        ) ORDER BY name), ''[]''::JSON) FROM %I.teams LIMIT 10',
        template_record.schema_name
    ) INTO teams_preview;

    -- Get priorities preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''level'', level,
            ''color'', color,
            ''response_time_hours'', response_time_hours
        ) ORDER BY level), ''[]''::JSON) FROM %I.ticket_priorities',
        template_record.schema_name
    ) INTO priorities_preview;

    -- Get categories preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''description'', description
        ) ORDER BY name), ''[]''::JSON) FROM %I.ticket_categories WHERE parent_id IS NULL LIMIT 10',
        template_record.schema_name
    ) INTO categories_preview;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', template_record.id,
            'name', template_record.name,
            'industry', template_record.industry,
            'icon', template_record.icon
        ),
        'preview', JSON_BUILD_OBJECT(
            'teams', teams_preview,
            'priorities', priorities_preview,
            'categories', categories_preview
        )
    );

EXCEPTION WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Preview failed: ' || SQLERRM
);
END;
$function$
|
| public | list_templates | include_inactive boolean DEFAULT false | CREATE OR REPLACE FUNCTION public.list_templates(include_inactive boolean DEFAULT false)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
templates_result JSON;
BEGIN
SELECT JSON_AGG(
JSON_BUILD_OBJECT(
'id', t.id,
'name', t.name,
'slug', t.slug,
'schema_name', t.schema_name,
'description', t.description,
'industry', t.industry,
'icon', t.icon,
'is_default', t.is_default,
'is_active', t.is_active,
'seed_data_tables', t.seed_data_tables,
'metadata', t.metadata,
'created_at', t.created_at,
'updated_at', t.updated_at,
'tenant_count', COALESCE(tc.count, 0)
) ORDER BY t.is_default DESC, t.name ASC
) INTO templates_result
FROM public.tenant_templates t
LEFT JOIN (
SELECT template_id, COUNT(\*) as count
FROM public.tenants
WHERE template_id IS NOT NULL
GROUP BY template_id
) tc ON tc.template_id = t.id
WHERE include_inactive = true OR t.is_active = true;

    RETURN COALESCE(templates_result, '[]'::JSON);

END;
$function$
|
| public | sync_template_to_current_schema | target_schema text | CREATE OR REPLACE FUNCTION public.sync_template_to_current_schema(target_schema text)
RETURNS void
LANGUAGE plpgsql
AS $function$
BEGIN
-- Check if schema exists
IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = target_schema) THEN
RAISE NOTICE 'Schema % does not exist, skipping', target_schema;
RETURN;
END IF;

    RAISE NOTICE '========================================';
    RAISE NOTICE 'Syncing schema: %', target_schema;
    RAISE NOTICE '========================================';

    -- =========================================
    -- 1. USERS TABLE - Add notification_preferences if missing
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'users'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema
            AND table_name = 'users'
            AND column_name = 'notification_preferences'
        ) THEN
            EXECUTE format($q$
                ALTER TABLE %I.users ADD COLUMN notification_preferences jsonb DEFAULT '{
                    "sms": false, "push": true, "email": true, "in_app": true,
                    "events": {
                        "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
                        "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
                        "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
                        "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true},
                        "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true},
                        "message_received": {"sms": false, "push": true, "email": true, "in_app": true}
                    }
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added notification_preferences to users';
        END IF;
    ELSE
        RAISE NOTICE '  users table not found, skipping';
    END IF;

    -- =========================================
    -- 2. TEAMS TABLE - Add manager_id and escalation_settings
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'teams'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema
            AND table_name = 'teams'
            AND column_name = 'manager_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.teams ADD COLUMN manager_id UUID REFERENCES %I.users(id)', target_schema, target_schema);
            EXECUTE format('CREATE INDEX IF NOT EXISTS idx_teams_manager_id ON %I.teams(manager_id)', target_schema);
            RAISE NOTICE '  Added manager_id to teams';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema
            AND table_name = 'teams'
            AND column_name = 'escalation_settings'
        ) THEN
            EXECUTE format($q$
                ALTER TABLE %I.teams ADD COLUMN escalation_settings jsonb NOT NULL DEFAULT '{
                    "allowed_target_teams": [],
                    "allow_agent_escalation": false,
                    "auto_assign_on_receive": true,
                    "require_manager_approval": false,
                    "notify_on_incoming_escalation": ["manager"]
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added escalation_settings to teams';
        END IF;
    ELSE
        RAISE NOTICE '  teams table not found, skipping';
    END IF;

    -- =========================================
    -- 3. TICKETS TABLE - Add all escalation columns
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'tickets'
    ) THEN
        -- is_escalated
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'is_escalated'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN is_escalated BOOLEAN NOT NULL DEFAULT false', target_schema);
            RAISE NOTICE '  Added is_escalated to tickets';
        END IF;

        -- escalation_reason
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_reason'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalation_reason TEXT', target_schema);
            RAISE NOTICE '  Added escalation_reason to tickets';
        END IF;

        -- escalation_type
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_type'
        ) THEN
            EXECUTE format($q$ALTER TABLE %I.tickets ADD COLUMN escalation_type VARCHAR DEFAULT 'auto'$q$, target_schema);
            RAISE NOTICE '  Added escalation_type to tickets';
        END IF;

        -- escalated_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added escalated_at to tickets';
        END IF;

        -- response_due_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'response_due_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN response_due_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added response_due_at to tickets';
        END IF;

        -- resolution_due_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'resolution_due_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN resolution_due_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added resolution_due_at to tickets';
        END IF;

        -- escalated_from_team_id
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_from_team_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_from_team_id UUID REFERENCES %I.teams(id)', target_schema, target_schema);
            RAISE NOTICE '  Added escalated_from_team_id to tickets';
        END IF;

        -- escalated_by_user_id
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalated_by_user_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalated_by_user_id UUID REFERENCES %I.users(id)', target_schema, target_schema);
            RAISE NOTICE '  Added escalated_by_user_id to tickets';
        END IF;

        -- escalation_count
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'escalation_count'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN escalation_count INTEGER NOT NULL DEFAULT 0', target_schema);
            RAISE NOTICE '  Added escalation_count to tickets';
        END IF;

        -- needs_manager_review
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'needs_manager_review'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN needs_manager_review BOOLEAN NOT NULL DEFAULT false', target_schema);
            RAISE NOTICE '  Added needs_manager_review to tickets';
        END IF;

        -- manager_review_reason
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'manager_review_reason'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN manager_review_reason TEXT', target_schema);
            RAISE NOTICE '  Added manager_review_reason to tickets';
        END IF;

        -- manager_review_requested_at
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'manager_review_requested_at'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN manager_review_requested_at TIMESTAMPTZ', target_schema);
            RAISE NOTICE '  Added manager_review_requested_at to tickets';
        END IF;

        -- manager_review_requested_by
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'manager_review_requested_by'
        ) THEN
            EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN manager_review_requested_by UUID REFERENCES %I.users(id)', target_schema, target_schema);
            RAISE NOTICE '  Added manager_review_requested_by to tickets';
        END IF;

        -- chat_session_id (if missing)
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'tickets' AND column_name = 'chat_session_id'
        ) THEN
            -- Only add if chat_sessions table exists
            IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = target_schema AND table_name = 'chat_sessions') THEN
                EXECUTE format('ALTER TABLE %I.tickets ADD COLUMN chat_session_id UUID REFERENCES %I.chat_sessions(id)', target_schema, target_schema);
                RAISE NOTICE '  Added chat_session_id to tickets';
            END IF;
        END IF;
    ELSE
        RAISE NOTICE '  tickets table not found, skipping';
    END IF;

    -- =========================================
    -- 4. BUSINESS_SETTINGS TABLE - Add working_hours and holidays JSONB
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'business_settings'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'business_settings' AND column_name = 'working_hours'
        ) THEN
            EXECUTE format($q$
                ALTER TABLE %I.business_settings ADD COLUMN working_hours jsonb DEFAULT '{
                    "friday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "monday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "sunday": {"end": "17:00", "start": "09:00", "enabled": false},
                    "tuesday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "saturday": {"end": "17:00", "start": "09:00", "enabled": false},
                    "thursday": {"end": "17:00", "start": "09:00", "enabled": true},
                    "wednesday": {"end": "17:00", "start": "09:00", "enabled": true}
                }'::jsonb
            $q$, target_schema);
            RAISE NOTICE '  Added working_hours JSONB to business_settings';
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'business_settings' AND column_name = 'holidays'
        ) THEN
            EXECUTE format($q$ALTER TABLE %I.business_settings ADD COLUMN holidays jsonb DEFAULT '[]'::jsonb$q$, target_schema);
            RAISE NOTICE '  Added holidays JSONB to business_settings';
        END IF;
    ELSE
        RAISE NOTICE '  business_settings table not found, skipping';
    END IF;

    -- =========================================
    -- 5. GLOBAL_ESCALATION_SETTINGS TABLE
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'global_escalation_settings'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.global_escalation_settings (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                escalation_enabled BOOLEAN NOT NULL DEFAULT true,
                allowed_escalation_matrix JSONB NOT NULL DEFAULT '{"allowed_paths": [], "deny_all_except_listed": true}'::jsonb,
                require_escalation_reason BOOLEAN NOT NULL DEFAULT true,
                notify_source_manager_on_escalation BOOLEAN NOT NULL DEFAULT true,
                max_escalations_per_ticket INTEGER NOT NULL DEFAULT 3,
                escalation_cooldown_hours INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                auto_escalation_enabled BOOLEAN NOT NULL DEFAULT false,
                auto_escalation_thresholds JSONB NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "response_threshold_hours": 24, "resolution_threshold_hours": 72}'::jsonb,
                notify_requester_on_escalation BOOLEAN NOT NULL DEFAULT false
            )
        $q$, target_schema);

        -- Singleton constraint
        EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS idx_global_escalation_settings_singleton ON %I.global_escalation_settings ((true))', target_schema);

        -- Insert default row
        EXECUTE format('INSERT INTO %I.global_escalation_settings (id) VALUES (gen_random_uuid()) ON CONFLICT DO NOTHING', target_schema);

        -- RLS
        EXECUTE format('ALTER TABLE %I.global_escalation_settings ENABLE ROW LEVEL SECURITY', target_schema);

        RAISE NOTICE '  Created global_escalation_settings table';
    ELSE
        -- Ensure all columns exist
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'global_escalation_settings' AND column_name = 'auto_escalation_enabled') THEN
            EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN auto_escalation_enabled BOOLEAN NOT NULL DEFAULT false', target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'global_escalation_settings' AND column_name = 'auto_escalation_thresholds') THEN
            EXECUTE format($q$ALTER TABLE %I.global_escalation_settings ADD COLUMN auto_escalation_thresholds JSONB NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "response_threshold_hours": 24, "resolution_threshold_hours": 72}'::jsonb$q$, target_schema);
        END IF;
        IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = target_schema AND table_name = 'global_escalation_settings' AND column_name = 'notify_requester_on_escalation') THEN
            EXECUTE format('ALTER TABLE %I.global_escalation_settings ADD COLUMN notify_requester_on_escalation BOOLEAN NOT NULL DEFAULT false', target_schema);
        END IF;
        RAISE NOTICE '  global_escalation_settings already exists, ensured columns';
    END IF;

    -- =========================================
    -- 6. TICKET_ESCALATION_HISTORY TABLE
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'ticket_escalation_history'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.ticket_escalation_history (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                escalation_number INTEGER NOT NULL,
                from_team_id UUID REFERENCES %I.teams(id),
                from_team_name VARCHAR,
                to_team_id UUID NOT NULL REFERENCES %I.teams(id),
                to_team_name VARCHAR,
                escalated_by UUID NOT NULL REFERENCES %I.users(id),
                escalated_by_name VARCHAR,
                escalated_by_role VARCHAR,
                reason TEXT NOT NULL,
                previous_response_due_at TIMESTAMPTZ,
                previous_resolution_due_at TIMESTAMPTZ,
                previous_sla_status VARCHAR,
                new_response_due_at TIMESTAMPTZ,
                new_resolution_due_at TIMESTAMPTZ,
                was_pending_extension_cancelled BOOLEAN DEFAULT false,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        $q$, target_schema, target_schema, target_schema, target_schema, target_schema);

        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_escalation_history_ticket_id ON %I.ticket_escalation_history(ticket_id)', target_schema);
        EXECUTE format('ALTER TABLE %I.ticket_escalation_history ENABLE ROW LEVEL SECURITY', target_schema);

        RAISE NOTICE '  Created ticket_escalation_history table';
    END IF;

    -- =========================================
    -- 7. PENDING_ESCALATION_REQUESTS TABLE
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'pending_escalation_requests'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.pending_escalation_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                from_team_id UUID NOT NULL REFERENCES %I.teams(id),
                to_team_id UUID NOT NULL REFERENCES %I.teams(id),
                requested_by UUID NOT NULL REFERENCES %I.users(id),
                reason TEXT NOT NULL,
                status VARCHAR DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
                reviewed_by UUID REFERENCES %I.users(id),
                review_notes TEXT,
                requested_at TIMESTAMPTZ DEFAULT now(),
                reviewed_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ DEFAULT now(),
                updated_at TIMESTAMPTZ DEFAULT now()
            )
        $q$, target_schema, target_schema, target_schema, target_schema, target_schema, target_schema);

        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_ticket ON %I.pending_escalation_requests(ticket_id)', target_schema);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_pending_escalation_status ON %I.pending_escalation_requests(status)', target_schema);
        EXECUTE format('ALTER TABLE %I.pending_escalation_requests ENABLE ROW LEVEL SECURITY', target_schema);

        RAISE NOTICE '  Created pending_escalation_requests table';
    END IF;

    -- =========================================
    -- 8. SLA_EXTENSION_REQUESTS TABLE (if missing)
    -- =========================================
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'sla_extension_requests'
    ) THEN
        EXECUTE format($q$
            CREATE TABLE %I.sla_extension_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
                requested_by UUID NOT NULL REFERENCES %I.users(id),
                extension_type VARCHAR NOT NULL CHECK (extension_type IN ('response', 'resolution')),
                original_deadline TIMESTAMPTZ NOT NULL,
                requested_deadline TIMESTAMPTZ NOT NULL,
                extension_hours INTEGER NOT NULL,
                reason TEXT NOT NULL,
                status VARCHAR NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
                reviewed_by UUID REFERENCES %I.users(id),
                review_notes TEXT,
                reviewed_at TIMESTAMPTZ,
                request_number INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        $q$, target_schema, target_schema, target_schema, target_schema);

        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_sla_extension_ticket ON %I.sla_extension_requests(ticket_id)', target_schema);
        EXECUTE format('ALTER TABLE %I.sla_extension_requests ENABLE ROW LEVEL SECURITY', target_schema);

        RAISE NOTICE '  Created sla_extension_requests table';
    END IF;

    -- =========================================
    -- 9. NOTIFICATIONS TABLE - Update type CHECK constraint
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'notifications'
    ) THEN
        -- Drop and recreate the type constraint with all values
        EXECUTE format('ALTER TABLE %I.notifications DROP CONSTRAINT IF EXISTS notifications_type_check', target_schema);

        EXECUTE format($q$
            ALTER TABLE %I.notifications ADD CONSTRAINT notifications_type_check CHECK (
                type::text = ANY (ARRAY[
                    'ticket_created', 'ticket_assigned', 'ticket_updated', 'ticket_status_changed',
                    'message_received', 'sla_breach', 'sla_warning',
                    'response_sla_breach', 'response_sla_warning',
                    'resolution_sla_breach', 'resolution_sla_warning', 'resolution_sla_critical',
                    'extension_requested', 'extension_approved', 'extension_rejected',
                    'team_assignment', 'priority_changed',
                    'ticket_escalated', 'escalation_received', 'manager_review_requested', 'escalation_cancelled',
                    'mention', 'escalation', 'system',
                    'escalation_approval_required', 'escalation_approved', 'escalation_rejected', 'ticket_auto_assigned'
                ]::text[])
            )
        $q$, target_schema);

        RAISE NOTICE '  Updated notifications type constraint';
    END IF;

    -- =========================================
    -- 10. TICKET_CATEGORIES - Add default_team_id if missing
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'ticket_categories'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'ticket_categories' AND column_name = 'default_team_id'
        ) THEN
            EXECUTE format('ALTER TABLE %I.ticket_categories ADD COLUMN default_team_id UUID REFERENCES %I.teams(id)', target_schema, target_schema);
            RAISE NOTICE '  Added default_team_id to ticket_categories';
        END IF;
    END IF;

    -- =========================================
    -- 11. TICKET_PRIORITIES - Add resolution_time_hours if missing
    -- =========================================
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = target_schema AND table_name = 'ticket_priorities'
    ) THEN
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = target_schema AND table_name = 'ticket_priorities' AND column_name = 'resolution_time_hours'
        ) THEN
            EXECUTE format('ALTER TABLE %I.ticket_priorities ADD COLUMN resolution_time_hours INTEGER NOT NULL DEFAULT 24', target_schema);
            RAISE NOTICE '  Added resolution_time_hours to ticket_priorities';
        END IF;
    END IF;

    RAISE NOTICE '  Schema % sync complete!', target_schema;

END;
$function$
|
| public | update_template | template_id_param uuid, name_param text DEFAULT NULL::text, description_param text DEFAULT NULL::text, industry_param text DEFAULT NULL::text, icon_param text DEFAULT NULL::text, is_active_param boolean DEFAULT NULL::boolean, is_default_param boolean DEFAULT NULL::boolean, seed_data_tables_param text[] DEFAULT NULL::text[], metadata_param jsonb DEFAULT NULL::jsonb | CREATE OR REPLACE FUNCTION public.update_template(template_id_param uuid, name_param text DEFAULT NULL::text, description_param text DEFAULT NULL::text, industry_param text DEFAULT NULL::text, icon_param text DEFAULT NULL::text, is_active_param boolean DEFAULT NULL::boolean, is_default_param boolean DEFAULT NULL::boolean, seed_data_tables_param text[] DEFAULT NULL::text[], metadata_param jsonb DEFAULT NULL::jsonb)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
updated_template RECORD;
BEGIN
-- Check if template exists
IF NOT EXISTS (SELECT 1 FROM public.tenant_templates WHERE id = template_id_param) THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Template not found'
);
END IF;

    -- Update template
    UPDATE public.tenant_templates
    SET
        name = COALESCE(name_param, name),
        description = COALESCE(description_param, description),
        industry = COALESCE(industry_param, industry),
        icon = COALESCE(icon_param, icon),
        is_active = COALESCE(is_active_param, is_active),
        is_default = COALESCE(is_default_param, is_default),
        seed_data_tables = COALESCE(seed_data_tables_param, seed_data_tables),
        metadata = COALESCE(metadata_param, metadata),
        updated_at = NOW()
    WHERE id = template_id_param
    RETURNING * INTO updated_template;

    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', updated_template.id,
            'name', updated_template.name,
            'slug', updated_template.slug,
            'schema_name', updated_template.schema_name,
            'description', updated_template.description,
            'industry', updated_template.industry,
            'icon', updated_template.icon,
            'is_default', updated_template.is_default,
            'is_active', updated_template.is_active,
            'updated_at', updated_template.updated_at
        )
    );

EXCEPTION WHEN OTHERS THEN
RETURN JSON_BUILD_OBJECT(
'success', false,
'error', 'Update failed: ' || SQLERRM
);
END;
$function$
|
