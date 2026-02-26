

in public schema i have these : 
create table public.system_admins (
  id uuid not null default gen_random_uuid (),
  auth_user_id uuid not null,
  full_name character varying(255) not null,
  email character varying(255) not null,
  phone character varying(50) null,
  avatar_url text null,
  admin_level character varying(50) not null default 'admin'::character varying,
  permissions jsonb not null default '{"manage_users": true, "create_tenants": true, "delete_tenants": false, "manage_billing": false, "access_all_data": false, "manage_system_settings": true}'::jsonb,
  can_create_tenants boolean not null default true,
  can_delete_tenants boolean not null default false,
  can_manage_billing boolean not null default false,
  can_access_all_data boolean not null default false,
  mfa_enabled boolean not null default false,
  mfa_method character varying(50) null,
  api_key_hash character varying(255) null,
  last_password_change timestamp with time zone null,
  failed_login_attempts integer not null default 0,
  account_locked_until timestamp with time zone null,
  last_login timestamp with time zone null,
  last_active timestamp with time zone null,
  login_count integer not null default 0,
  preferences jsonb not null default '{"theme": "system", "language": "en", "dashboard_layout": "default"}'::jsonb,
  notification_settings jsonb not null default '{"system_alerts": true, "tenant_activity": false, "email_notifications": true}'::jsonb,
  timezone character varying(50) not null default 'UTC'::character varying,
  is_active boolean not null default true,
  status character varying(50) not null default 'active'::character varying,
  notes text null,
  created_by uuid null,
  updated_by uuid null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  deleted_at timestamp with time zone null,
  constraint system_admins_pkey primary key (id),
  constraint system_admins_auth_user_id_key unique (auth_user_id),
  constraint system_admins_email_key unique (email),
  constraint system_admins_updated_by_fkey foreign KEY (updated_by) references auth.users (id),
  constraint system_admins_created_by_fkey foreign KEY (created_by) references auth.users (id),
  constraint system_admins_auth_user_id_fkey foreign KEY (auth_user_id) references auth.users (id) on delete CASCADE,
  constraint system_admins_email_check check (((email)::text ~ '^[^@]+@[^@]+\.[^@]+$'::text)),
  constraint system_admins_admin_level_check check (
    (
      (admin_level)::text = any (
        (
          array[
            'super_admin'::character varying,
            'admin'::character varying,
            'support'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint system_admins_status_check check (
    (
      (status)::text = any (
        (
          array[
            'active'::character varying,
            'suspended'::character varying,
            'inactive'::character varying,
            'pending'::character varying
          ]
        )::text[]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_system_admins_auth_user on public.system_admins using btree (auth_user_id) TABLESPACE pg_default;

create index IF not exists idx_system_admins_email on public.system_admins using btree (email) TABLESPACE pg_default;

create index IF not exists idx_system_admins_active on public.system_admins using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_system_admins_status on public.system_admins using btree (status) TABLESPACE pg_default
where
  (deleted_at is null);

create index IF not exists idx_system_admins_level on public.system_admins using btree (admin_level) TABLESPACE pg_default;

create index IF not exists idx_system_admins_last_login on public.system_admins using btree (last_login desc) TABLESPACE pg_default;

create index IF not exists idx_system_admins_created_at on public.system_admins using btree (created_at desc) TABLESPACE pg_default;

create table public.tenants (
  id uuid not null default gen_random_uuid (),
  name character varying(255) not null,
  subdomain character varying(100) not null,
  schema_name character varying(100) not null,
  mode character varying(20) not null default 'single'::character varying,
  status character varying(20) not null default 'active'::character varying,
  limits jsonb not null default '{"max_users": 10, "max_storage_gb": 10, "max_tickets_per_month": 1000}'::jsonb,
  subscription_tier character varying(50) not null default 'basic'::character varying,
  settings jsonb not null default '{}'::jsonb,
  features jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  deleted_at timestamp with time zone null,
  provisioning_status character varying(50) null default 'pending'::character varying,
  provisioning_error text null,
  template_id uuid null,
  constraint tenants_pkey primary key (id),
  constraint tenants_schema_name_key unique (schema_name),
  constraint tenants_subdomain_key unique (subdomain),
  constraint tenants_template_id_fkey foreign KEY (template_id) references tenant_templates (id) on delete set null,
  constraint tenants_schema_name_check check (
    ((schema_name)::text ~ '^tenant_[a-z0-9_]+$'::text)
  ),
  constraint tenants_provisioning_status_check check (
    (
      (provisioning_status)::text = any (
        (
          array[
            'pending'::character varying,
            'in_progress'::character varying,
            'completed'::character varying,
            'failed'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint tenants_status_check check (
    (
      (status)::text = any (
        (
          array[
            'active'::character varying,
            'suspended'::character varying,
            'archived'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint tenants_subdomain_check check (
    (
      (subdomain)::text ~ '^[a-z0-9]+([a-z0-9\-]*[a-z0-9])?$'::text
    )
  ),
  constraint tenants_name_check check ((length((name)::text) >= 2)),
  constraint tenants_subscription_tier_check check (
    (
      (subscription_tier)::text = any (
        (
          array[
            'starter'::character varying,
            'professional'::character varying,
            'enterprise'::character varying
          ]
        )::text[]
      )
    )
  ),
  constraint tenants_mode_check check (
    (
      (mode)::text = any (
        (
          array[
            'single'::character varying,
            'multi'::character varying
          ]
        )::text[]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_tenants_subdomain on public.tenants using btree (subdomain) TABLESPACE pg_default;

create index IF not exists idx_tenants_status on public.tenants using btree (status) TABLESPACE pg_default;

create index IF not exists idx_tenants_schema_name on public.tenants using btree (schema_name) TABLESPACE pg_default;

create index IF not exists idx_tenants_subdomain_unique on public.tenants using btree (subdomain) TABLESPACE pg_default
where
  (subdomain is not null);

create index IF not exists idx_tenants_deleted on public.tenants using btree (deleted_at) TABLESPACE pg_default
where
  (deleted_at is not null);

create index IF not exists idx_tenants_subscription_tier on public.tenants using btree (subscription_tier) TABLESPACE pg_default
where
  (subscription_tier is not null);

create index IF not exists idx_tenants_provisioning_status on public.tenants using btree (provisioning_status) TABLESPACE pg_default
where
  (
    (provisioning_status)::text = any (
      (
        array[
          'pending'::character varying,
          'in_progress'::character varying,
          'failed'::character varying
        ]
      )::text[]
    )
  );

create index IF not exists idx_tenants_template_id on public.tenants using btree (template_id) TABLESPACE pg_default;

create trigger trg_add_notification_realtime
after INSERT on tenants for EACH row
execute FUNCTION add_notification_realtime_trigger ();

create trigger trg_add_tenant_notifications_realtime
after INSERT on tenants for EACH row
execute FUNCTION add_tenant_notifications_to_realtime ();

create trigger trg_set_notifications_replica_identity
after INSERT on tenants for EACH row
execute FUNCTION set_notifications_replica_identity ();

create trigger update_tenants_updated_at BEFORE
update on tenants for EACH row
execute FUNCTION update_updated_at_column ();

create table public.user_tenant_mapping (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  tenant_id uuid not null,
  role character varying(50) not null default 'customer'::character varying,
  is_active boolean not null default true,
  joined_at timestamp with time zone not null default now(),
  last_login timestamp with time zone null,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint user_tenant_mapping_pkey primary key (id),
  constraint user_tenant_mapping_user_id_tenant_id_key unique (user_id, tenant_id),
  constraint user_tenant_mapping_tenant_id_fkey foreign KEY (tenant_id) references tenants (id) on delete CASCADE,
  constraint user_tenant_mapping_role_check check (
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

create index IF not exists idx_user_tenant_mapping_user_id on public.user_tenant_mapping using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_user_tenant_mapping_tenant_id on public.user_tenant_mapping using btree (tenant_id) TABLESPACE pg_default;

create index IF not exists idx_user_tenant_mapping_active on public.user_tenant_mapping using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_user_tenant_mapping_role on public.user_tenant_mapping using btree (tenant_id, role) TABLESPACE pg_default
where
  (is_active = true);

create trigger update_user_tenant_mapping_updated_at BEFORE
update on user_tenant_mapping for EACH row
execute FUNCTION update_updated_at_column ();

create table public.system_admin_activity (
  id uuid not null default gen_random_uuid (),
  admin_id uuid not null,
  action character varying(100) not null,
  resource_type character varying(100) null,
  resource_id uuid null,
  details jsonb not null default '{}'::jsonb,
  ip_address inet null,
  user_agent text null,
  success boolean not null default true,
  error_message text null,
  created_at timestamp with time zone not null default now(),
  constraint system_admin_activity_pkey primary key (id),
  constraint system_admin_activity_admin_id_fkey foreign KEY (admin_id) references system_admins (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_admin_activity_admin on public.system_admin_activity using btree (admin_id) TABLESPACE pg_default;

create index IF not exists idx_admin_activity_action on public.system_admin_activity using btree (action) TABLESPACE pg_default;

create index IF not exists idx_admin_activity_resource on public.system_admin_activity using btree (resource_type, resource_id) TABLESPACE pg_default;

create index IF not exists idx_admin_activity_created on public.system_admin_activity using btree (created_at desc) TABLESPACE pg_default;


create table public.tenant_templates (
  id uuid not null default gen_random_uuid (),
  name character varying(100) not null,
  slug character varying(50) not null,
  schema_name character varying(100) not null,
  description text null,
  industry character varying(50) not null default 'general'::character varying,
  icon character varying(50) null default 'building-2'::character varying,
  is_default boolean not null default false,
  is_active boolean not null default true,
  seed_data_tables text[] not null default array[
    'teams'::text,
    'ticket_priorities'::text,
    'ticket_categories'::text
  ],
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint tenant_templates_pkey primary key (id),
  constraint tenant_templates_schema_name_key unique (schema_name),
  constraint tenant_templates_slug_key unique (slug),
  constraint chk_schema_name_format check (
    (
      (
        (schema_name)::text ~ '^template_[a-z0-9_]+$'::text
      )
      or ((schema_name)::text = 'template'::text)
    )
  ),
  constraint chk_slug_format check (((slug)::text ~ '^[a-z0-9-]+$'::text))
) TABLESPACE pg_default;

create index IF not exists idx_tenant_templates_slug on public.tenant_templates using btree (slug) TABLESPACE pg_default;

create index IF not exists idx_tenant_templates_industry on public.tenant_templates using btree (industry) TABLESPACE pg_default;

create index IF not exists idx_tenant_templates_is_active on public.tenant_templates using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_tenant_templates_is_default on public.tenant_templates using btree (is_default) TABLESPACE pg_default
where
  (is_default = true);

create trigger trg_ensure_single_default_template BEFORE INSERT
or
update on tenant_templates for EACH row
execute FUNCTION ensure_single_default_template ();

create trigger trigger_ensure_single_default_template BEFORE INSERT
or
update OF is_default on tenant_templates for EACH row when (new.is_default = true)
execute FUNCTION ensure_single_default_template ();

create trigger update_tenant_templates_updated_at BEFORE
update on tenant_templates for EACH row
execute FUNCTION update_updated_at_column ();





rpc functions : 

create_system_admin :

DECLARE
    v_admin_id UUID;
    v_existing_admin UUID;
BEGIN
    -- Validate admin level
    IF admin_level_param NOT IN ('super_admin', 'admin', 'support') THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Invalid admin level. Must be: super_admin, admin, or support'::TEXT;
        RETURN;
    END IF;

    -- Check if auth user exists
    IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = auth_user_id_param) THEN
        RETURN QUERY SELECT false, NULL::UUID, 'Auth user does not exist'::TEXT;
        RETURN;
    END IF;

    -- Check if already a system admin
    SELECT id INTO v_existing_admin
    FROM public.system_admins
    WHERE auth_user_id = auth_user_id_param
    AND deleted_at IS NULL;

    IF v_existing_admin IS NOT NULL THEN
        RETURN QUERY SELECT false, v_existing_admin, 'User is already a system admin'::TEXT;
        RETURN;
    END IF;

    -- Create system admin record
    INSERT INTO public.system_admins (
        auth_user_id,
        full_name,
        email,
        admin_level,
        created_by,
        is_active,
        status
    ) VALUES (
        auth_user_id_param,
        full_name_param,
        email_param,
        admin_level_param,
        created_by_param,
        true,
        'active'
    )
    RETURNING id INTO v_admin_id;

    -- Update auth.users metadata
    UPDATE auth.users
    SET 
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) || 
            jsonb_build_object('role', 'system_admin', 'admin_level', admin_level_param),
        raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || 
            jsonb_build_object('role', 'system_admin', 'is_system_admin', true, 'admin_id', v_admin_id)
    WHERE id = auth_user_id_param;

    -- Log the action
    INSERT INTO public.audit_logs (action, table_name, record_id, changes, user_id)
    VALUES (
        'SYSTEM_ADMIN_CREATED',
        'system_admins',
        v_admin_id,
        jsonb_build_object(
            'admin_level', admin_level_param,
            'email', email_param,
            'created_by', created_by_param
        ),
        created_by_param
    );

    RETURN QUERY SELECT true, v_admin_id, 'System admin created successfully'::TEXT;
END;




get_system_admin_by_auth_user : 


BEGIN
    RETURN QUERY
    SELECT
        sa.id,
        sa.auth_user_id,
        sa.full_name,
        sa.email,
        sa.admin_level,
        sa.permissions,
        sa.is_active,
        sa.status,
        sa.last_login,
        sa.login_count
    FROM public.system_admins sa
    WHERE sa.auth_user_id = auth_user_id_param
        AND sa.deleted_at IS NULL
        AND sa.is_active = true;
END;



list_system_admins :


BEGIN
    RETURN QUERY
    SELECT
        sa.id,
        sa.auth_user_id,
        sa.full_name,
        sa.email,
        sa.admin_level,
        sa.permissions,
        sa.is_active,
        sa.status,
        sa.last_login,
        sa.login_count,
        sa.created_at,
        sa.updated_at
    FROM public.system_admins sa
    WHERE sa.deleted_at IS NULL
        AND (include_inactive = true OR sa.is_active = true)
        AND (admin_level_filter IS NULL OR sa.admin_level = admin_level_filter)
    ORDER BY sa.created_at DESC;
END;



revoke_system_admin :


DECLARE
    v_auth_user_id UUID;
BEGIN
    -- Get auth user ID
    SELECT auth_user_id INTO v_auth_user_id
    FROM public.system_admins
    WHERE id = admin_id_param;

    IF v_auth_user_id IS NULL THEN
        RETURN QUERY SELECT false, 'System admin not found'::TEXT;
        RETURN;
    END IF;

    -- Soft delete
    UPDATE public.system_admins
    SET
        is_active = false,
        status = 'inactive',
        deleted_at = NOW(),
        updated_by = revoked_by_param,
        updated_at = NOW()
    WHERE id = admin_id_param;

    -- Update auth.users metadata
    UPDATE auth.users
    SET 
        raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) - 'role' - 'admin_level',
        raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) - 'role' - 'is_system_admin' - 'admin_id'
    WHERE id = v_auth_user_id;

    -- Log revocation
    INSERT INTO public.audit_logs (action, table_name, record_id, changes, user_id)
    VALUES (
        'SYSTEM_ADMIN_REVOKED',
        'system_admins',
        admin_id_param,
        jsonb_build_object('revoked_by', revoked_by_param),
        revoked_by_param
    );

    RETURN QUERY SELECT true, 'System admin access revoked'::TEXT;
END;



update_system_admin : 


DECLARE
    v_changes JSONB := '{}'::jsonb;
BEGIN
    -- Check if admin exists
    IF NOT EXISTS (SELECT 1 FROM public.system_admins WHERE id = admin_id_param AND deleted_at IS NULL) THEN
        RETURN QUERY SELECT false, 'System admin not found'::TEXT;
        RETURN;
    END IF;

    -- Build changes object and update
    UPDATE public.system_admins
    SET
        full_name = COALESCE(full_name_param, full_name),
        admin_level = COALESCE(admin_level_param, admin_level),
        permissions = COALESCE(permissions_param, permissions),
        is_active = COALESCE(is_active_param, is_active),
        status = COALESCE(status_param, status),
        updated_by = updated_by_param,
        updated_at = NOW()
    WHERE id = admin_id_param;

    -- Build changes for audit
    v_changes := jsonb_build_object(
        'full_name', full_name_param,
        'admin_level', admin_level_param,
        'is_active', is_active_param,
        'status', status_param
    );

    -- Log the update
    INSERT INTO public.audit_logs (action, table_name, record_id, changes, user_id)
    VALUES (
        'SYSTEM_ADMIN_UPDATED',
        'system_admins',
        admin_id_param,
        v_changes,
        updated_by_param
    );

    RETURN QUERY SELECT true, 'System admin updated successfully'::TEXT;
END;
