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
  custom_domain character varying(255) null default null::character varying,
  custom_domain_verified boolean null default false,
  custom_domain_verification_token character varying(64) null default null::character varying,
  custom_domain_verified_at timestamp with time zone null,
  custom_domain_ssl_status character varying(20) null default null::character varying,
  custom_domain_dns_status character varying(20) null default null::character varying,
  constraint tenants_pkey primary key (id),
  constraint tenants_schema_name_key unique (schema_name),
  constraint tenants_subdomain_key unique (subdomain),
  constraint tenants_subscription_tier_fk foreign KEY (subscription_tier) references subscription_tiers (tier) on update CASCADE,
  constraint tenants_template_id_fkey foreign KEY (template_id) references tenant_templates (id) on delete set null,
  constraint tenants_custom_domain_dns_status_check check (
    (
      (custom_domain_dns_status)::text = any (
        (
          array[
            'pending'::character varying,
            'verified'::character varying,
            'failed'::character varying,
            'expired'::character varying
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
  constraint tenants_schema_name_check check (
    ((schema_name)::text ~ '^tenant_[a-z0-9_]+$'::text)
  ),
  constraint tenants_custom_domain_ssl_status_check check (
    (
      (custom_domain_ssl_status)::text = any (
        (
          array[
            'pending'::character varying,
            'active'::character varying,
            'expired'::character varying,
            'error'::character varying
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
  ),
  constraint tenants_name_check check ((length((name)::text) >= 2)),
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

create unique INDEX IF not exists idx_tenants_custom_domain on public.tenants using btree (custom_domain) TABLESPACE pg_default
where
  (custom_domain is not null);

create index IF not exists idx_tenants_custom_domain_lookup on public.tenants using btree (custom_domain, status) TABLESPACE pg_default
where
  (custom_domain is not null);

create trigger trg_add_notification_realtime
after INSERT on tenants for EACH row
execute FUNCTION add_notification_realtime_trigger ();

create trigger trg_add_tenant_notifications_realtime
after INSERT on tenants for EACH row
execute FUNCTION add_tenant_notifications_to_realtime ();

create trigger trg_auto_create_tenant_ai_limits
after INSERT on tenants for EACH row
execute FUNCTION auto_create_tenant_ai_limits ();

create trigger trg_set_notifications_replica_identity
after INSERT on tenants for EACH row
execute FUNCTION set_notifications_replica_identity ();