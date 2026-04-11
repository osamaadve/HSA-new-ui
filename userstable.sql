create table tenant_taiz.users (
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
  constraint users_district_id_fkey foreign KEY (district_id) references tenant_taiz.districts (id) on delete set null,
  constraint users_team_id_fkey_tenant_nojomarwa foreign KEY (team_id) references tenant_taiz.teams (id) on delete set null,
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

create index IF not exists users_auth_user_id_idx on tenant_taiz.users using btree (auth_user_id) TABLESPACE pg_default;

create index IF not exists users_email_idx on tenant_taiz.users using btree (email) TABLESPACE pg_default;

create index IF not exists users_team_id_idx on tenant_taiz.users using btree (team_id) TABLESPACE pg_default;

create unique INDEX IF not exists users_pkey on tenant_taiz.users using btree (id) TABLESPACE pg_default;

create index IF not exists idx_users_district on tenant_taiz.users using btree (district_id) TABLESPACE pg_default;

create trigger prevent_duplicate_team_manager BEFORE INSERT
or
update on tenant_taiz.users for EACH row when (
  new.role::text = 'support_manager'::text
  and new.team_id is not null
)
execute FUNCTION tenant_taiz.check_single_team_manager ();