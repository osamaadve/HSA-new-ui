i think these are the most relevent tables you need to review :
main tenant table in the public schema :
create table public.tenants (
id uuid not null default gen*random_uuid (),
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
(subdomain)::text ~ '^[a-z0-9]+([a-z0-9\-]\*[a-z0-9])?$'::text
)
),
constraint tenants_schema_name_check check (
((schema_name)::text ~ '^tenant*[a-z0-9_]+$'::text)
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

these are the tables you may need that are excisting in each tenant cloned from template :
create table template.contact_lists (
id uuid not null default gen_random_uuid (),
name character varying(100) not null,
description text null,
list_type character varying(20) null default 'manual'::character varying,
filter_criteria jsonb null default '{}'::jsonb,
contact_count integer null default 0,
last_sync_at timestamp with time zone null,
is_active boolean null default true,
created_by uuid null,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
auto_capture_config jsonb null,
purpose character varying(30) null default 'general'::character varying,
constraint contact_lists_pkey primary key (id),
constraint contact_lists_list_type_check check (
(
(list_type)::text = any (
(
array[
'manual'::character varying,
'dynamic'::character varying,
'import'::character varying
]
)::text[]
)
)
),
constraint contact_lists_purpose_check check (
(
(purpose)::text = any (
array[
'general'::text,
'ai_recognized'::text,
'broadcast'::text,
'segment'::text
]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_contact_lists_active on template.contact_lists using btree (is_active) TABLESPACE pg_default;

create index IF not exists idx_contact_lists_type on template.contact_lists using btree (list_type) TABLESPACE pg_default;

create index IF not exists idx_contact_lists_created_by on template.contact_lists using btree (created_by) TABLESPACE pg_default;

create trigger set_contact_lists_updated_at BEFORE
update on template.contact_lists for EACH row
execute FUNCTION template.set_updated_at ();

create table template.contact_list_members (
id uuid not null default gen_random_uuid (),
list_id uuid not null,
user_id uuid null,
phone_number character varying(20) null,
email character varying(200) null,
display_name character varying(200) null,
whatsapp_contact_id uuid null,
messenger_contact_id uuid null,
instagram_contact_id uuid null,
telegram_contact_id uuid null,
is_subscribed boolean null default true,
unsubscribed_at timestamp with time zone null,
tags jsonb null default '[]'::jsonb,
custom_fields jsonb null default '{}'::jsonb,
created_at timestamp with time zone null default now(),
source_platform character varying(20) null,
tiktok_contact_id uuid null,
constraint contact_list_members_pkey primary key (id),
constraint list_members_email_unique unique (list_id, email),
constraint list_members_instagram_unique unique (list_id, instagram_contact_id),
constraint list_members_messenger_unique unique (list_id, messenger_contact_id),
constraint list_members_phone_unique unique (list_id, phone_number),
constraint list_members_telegram_unique unique (list_id, telegram_contact_id),
constraint list_members_tiktok_unique unique (list_id, tiktok_contact_id),
constraint list_members_user_unique unique (list_id, user_id),
constraint list_members_whatsapp_unique unique (list_id, whatsapp_contact_id),
constraint contact_list_members_list_fk foreign KEY (list_id) references template.contact_lists (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_contact_list_members_list on template.contact_list_members using btree (list_id) TABLESPACE pg_default;

create index IF not exists idx_contact_list_members_subscribed on template.contact_list_members using btree (list_id, is_subscribed) TABLESPACE pg_default;

create index IF not exists idx_contact_list_members_phone on template.contact_list_members using btree (phone_number) TABLESPACE pg_default;

create index IF not exists idx_contact_list_members_email on template.contact_list_members using btree (email) TABLESPACE pg_default;

create index IF not exists idx_contact_list_members_user on template.contact_list_members using btree (user_id) TABLESPACE pg_default;

create table template.media_categories (
id uuid not null default gen_random_uuid (),
name_ar character varying(100) not null,
name_en character varying(100) not null,
slug character varying(50) not null,
description text null,
parent_id uuid null,
icon character varying(50) null,
color character varying(20) null,
is_system boolean not null default false,
display_order integer null default 0,
is_active boolean not null default true,
created_by uuid null,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
constraint media_categories_pkey primary key (id),
constraint media_categories_name_en_unique unique (name_en),
constraint media_categories_slug_unique unique (slug),
constraint media_categories_parent_id_fkey foreign KEY (parent_id) references template.media_categories (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_media_categories_parent on template.media_categories using btree (parent_id) TABLESPACE pg_default;

create index IF not exists idx_media_categories_system on template.media_categories using btree (is_system) TABLESPACE pg_default
where
(is_system = true);

create index IF not exists idx_media_categories_active on template.media_categories using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create table template.media_files (
id uuid not null default gen_random_uuid (),
folder_id uuid null,
category_id uuid null,
file_name character varying(255) not null,
original_file_name character varying(255) not null,
file_path text null,
file_size bigint not null default 0,
mime_type character varying(100) not null,
file_type character varying(20) not null default 'image'::character varying,
width integer null,
height integer null,
duration_seconds integer null,
alt_text_ar text null,
alt_text_en text null,
title_ar character varying(255) null,
title_en character varying(255) null,
source_type character varying(20) not null default 'upload'::character varying,
external_url text null,
tags text[] null default '{}'::text[],
metadata jsonb null default '{}'::jsonb,
is_public boolean not null default false,
is_active boolean not null default true,
uploaded_by uuid not null,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
deleted_at timestamp with time zone null,
constraint media_files_pkey primary key (id),
constraint media_files_folder_id_fkey foreign KEY (folder_id) references template.media_folders (id) on delete set null,
constraint media_files_category_id_fkey foreign KEY (category_id) references template.media_categories (id) on delete set null,
constraint media_files_source_type_check check (
(
(source_type)::text = any (
(
array[
'upload'::character varying,
'external_url'::character varying
]
)::text[]
)
)
),
constraint media_files_file_size_check check ((file_size >= 0)),
constraint media_files_source_check check (
(
(
((source_type)::text = 'upload'::text)
and (file_path is not null)
)
or (
((source_type)::text = 'external_url'::text)
and (external_url is not null)
)
)
),
constraint media_files_file_type_check check (
(
(file_type)::text = any (
(
array[
'image'::character varying,
'video'::character varying,
'document'::character varying,
'audio'::character varying,
'other'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_media_files_folder on template.media_files using btree (folder_id) TABLESPACE pg_default;

create index IF not exists idx_media_files_category on template.media_files using btree (category_id) TABLESPACE pg_default;

create index IF not exists idx_media_files_file_type on template.media_files using btree (file_type) TABLESPACE pg_default;

create index IF not exists idx_media_files_source_type on template.media_files using btree (source_type) TABLESPACE pg_default;

create index IF not exists idx_media_files_uploaded_by on template.media_files using btree (uploaded_by) TABLESPACE pg_default;

create index IF not exists idx_media_files_active on template.media_files using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_media_files_created_at on template.media_files using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_media_files_deleted_at on template.media_files using btree (deleted_at) TABLESPACE pg_default
where
(deleted_at is not null);

create index IF not exists idx_media_files_mime_type on template.media_files using btree (mime_type) TABLESPACE pg_default;

create index IF not exists idx_media_files_tags on template.media_files using gin (tags) TABLESPACE pg_default;

create index IF not exists idx_media_files_name_trgm on template.media_files using gin (original_file_name gin_trgm_ops) TABLESPACE pg_default;

create index IF not exists idx_media_files_title_ar_trgm on template.media_files using gin (title_ar gin_trgm_ops) TABLESPACE pg_default;

create index IF not exists idx_media_files_title_en_trgm on template.media_files using gin (title_en gin_trgm_ops) TABLESPACE pg_default;

create index IF not exists idx_media_files_updated_at on template.media_files using btree (updated_at desc) TABLESPACE pg_default;

create index IF not exists idx_media_files_file_size on template.media_files using btree (file_size) TABLESPACE pg_default;

create index IF not exists idx_media_files_original_name on template.media_files using btree (original_file_name) TABLESPACE pg_default;

create index IF not exists idx_media_files_trashed on template.media_files using btree (deleted_at desc) TABLESPACE pg_default
where
(
(is_active = false)
and (deleted_at is not null)
);

create table template.media_folders (
id uuid not null default gen_random_uuid (),
name character varying(100) not null,
slug character varying(100) not null,
parent_folder_id uuid null,
category_id uuid null,
description text null,
color character varying(20) null,
created_by uuid null,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
constraint media_folders_pkey primary key (id),
constraint media_folders_unique_name_per_parent unique NULLS not distinct (parent_folder_id, slug),
constraint media_folders_category_id_fkey foreign KEY (category_id) references template.media_categories (id) on delete set null,
constraint media_folders_parent_folder_id_fkey foreign KEY (parent_folder_id) references template.media_folders (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_media_folders_parent on template.media_folders using btree (parent_folder_id) TABLESPACE pg_default;

create index IF not exists idx_media_folders_category on template.media_folders using btree (category_id) TABLESPACE pg_default;

create table template.messaging_channels (
id uuid not null default gen_random_uuid (),
channel_type character varying(30) not null,
provider character varying(30) not null,
is_enabled boolean null default false,
config jsonb null default '{}'::jsonb,
webhook_secret text null,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
provider_type character varying(30) null default 'waha'::character varying,
session_name character varying(100) null,
phone_number character varying(20) null,
session_status character varying(20) null default 'disconnected'::character varying,
last_connected_at timestamp with time zone null,
auth_settings jsonb null default '{"max_otp_attempts": 3, "otp_expiry_minutes": 10, "allow_guest_tickets": true, "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟", "require_name_for_guest": true, "session_timeout_minutes": 30, "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟", "prompt_linking_after_messages": 5}'::jsonb,
rate_limits jsonb null default '{"messages_per_day": 1000, "messages_per_hour": 500, "messages_per_minute": 30}'::jsonb
) TABLESPACE pg_default;

create unique INDEX IF not exists messaging_channels_pkey on template.messaging_channels using btree (id) TABLESPACE pg_default;
create table template.product_categories (
id uuid not null default gen_random_uuid (),
parent_id uuid null,
name_ar character varying(100) not null,
name_en character varying(100) null,
description_ar text null,
description_en text null,
icon character varying(50) null,
color character varying(20) null,
display_order integer null default 0,
is_featured boolean null default false,
is_active boolean null default true,
metadata jsonb null default '{}'::jsonb,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
image_media_id uuid null,
constraint product_categories_pkey primary key (id),
constraint product_categories_image_media_id_fkey foreign KEY (image_media_id) references template.media_files (id) on delete set null,
constraint product_categories_parent_id_fkey foreign KEY (parent_id) references template.product_categories (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_product_categories_active on template.product_categories using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_product_categories_featured on template.product_categories using btree (is_featured) TABLESPACE pg_default
where
(
(is_active = true)
and (is_featured = true)
);

create index IF not exists idx_product_categories_parent on template.product_categories using btree (parent_id) TABLESPACE pg_default;

create index IF not exists idx_product_categories_image_media on template.product_categories using btree (image_media_id) TABLESPACE pg_default
where
(image_media_id is not null);

create trigger tr_product_categories_updated_at BEFORE
update on template.product_categories for EACH row
execute FUNCTION template.update_product_categories_updated_at ();

create table template.product_media (
id uuid not null default gen_random_uuid (),
product_id uuid not null,
media_file_id uuid not null,
usage_type character varying(20) not null default 'gallery'::character varying,
display_order integer not null default 0,
is_primary boolean not null default false,
alt_text_ar text null,
alt_text_en text null,
created_at timestamp with time zone not null default now(),
constraint product_media_pkey primary key (id),
constraint product_media_unique unique (product_id, media_file_id, usage_type),
constraint product_media_media_file_id_fkey foreign KEY (media_file_id) references template.media_files (id) on delete CASCADE,
constraint product_media_product_id_fkey foreign KEY (product_id) references template.products (id) on delete CASCADE,
constraint product_media_usage_type_check check (
(
(usage_type)::text = any (
(
array[
'thumbnail'::character varying,
'gallery'::character varying,
'video'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_product_media_product on template.product_media using btree (product_id) TABLESPACE pg_default;

create index IF not exists idx_product_media_file on template.product_media using btree (media_file_id) TABLESPACE pg_default;

create index IF not exists idx_product_media_order on template.product_media using btree (product_id, display_order) TABLESPACE pg_default;

create unique INDEX IF not exists idx_product_media_one_primary on template.product_media using btree (product_id, usage_type) TABLESPACE pg_default
where
(is_primary = true);

create table template.products (
id uuid not null default gen_random_uuid (),
category_id uuid null,
name_ar character varying(200) not null,
name_en character varying(200) null,
description_ar text null,
description_en text null,
short_description_ar character varying(500) null,
price numeric(10, 2) null,
sale_price numeric(10, 2) null,
currency character varying(3) null default 'SAR'::character varying,
sku character varying(50) null,
stock_quantity integer null default 0,
track_inventory boolean null default false,
low_stock_threshold integer null default 5,
tags jsonb null default '[]'::jsonb,
specifications jsonb null default '[]'::jsonb,
is_featured boolean null default false,
is_active boolean null default true,
display_order integer null default 0,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
constraint products_pkey primary key (id),
constraint products_category_id_fkey foreign KEY (category_id) references template.product_categories (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_products_category on template.products using btree (category_id) TABLESPACE pg_default;

create index IF not exists idx_products_active on template.products using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_products_featured on template.products using btree (is_featured) TABLESPACE pg_default
where
(
(is_active = true)
and (is_featured = true)
);

create index IF not exists idx_products_sku on template.products using btree (sku) TABLESPACE pg_default
where
(sku is not null);

create index IF not exists idx_products_name_search on template.products using gin (to_tsvector('arabic'::regconfig, (name_ar)::text)) TABLESPACE pg_default;

create trigger tr_products_updated_at BEFORE
update on template.products for EACH row
execute FUNCTION template.update_products_updated_at ();

create table template.team_members (
id uuid not null default gen_random_uuid (),
team_id uuid not null,
user_id uuid not null,
role_in_team character varying(50) not null default 'agent'::character varying,
is_primary_manager boolean not null default false,
joined_at timestamp with time zone not null default now(),
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
constraint team_members_pkey primary key (id),
constraint team_members_unique_user_team unique (team_id, user_id),
constraint team_members_team_id_fkey foreign KEY (team_id) references template.teams (id) on delete CASCADE,
constraint team_members_user_id_fkey foreign KEY (user_id) references template.users (id) on delete CASCADE,
constraint team_members_role_check check (
(
(role_in_team)::text = any (
(
array[
'manager'::character varying,
'agent'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_team_members_team_id on template.team_members using btree (team_id) TABLESPACE pg_default;

create index IF not exists idx_team_members_user_id on template.team_members using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_team_members_role on template.team_members using btree (role_in_team) TABLESPACE pg_default;

create trigger tr_update_team_members_updated_at BEFORE
update on template.team_members for EACH row
execute FUNCTION template.update_team_members_updated_at ();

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

create table template.tickets (
id uuid not null default gen_random_uuid (),
ticket_number integer not null default nextval('template.tickets_ticket_number_seq'::regclass),
subject character varying(255) not null,
description text null,
status character varying(50) not null default 'open'::character varying,
priority_id uuid null,
category_id uuid null,
requester_id uuid null,
assignee_id uuid null,
team_id uuid null,
source character varying(50) null default 'web'::character varying,
tags text[] null default array[]::text[],
metadata jsonb not null default '{}'::jsonb,
due_date timestamp with time zone null,
first_response_at timestamp with time zone null,
resolved_at timestamp with time zone null,
closed_at timestamp with time zone null,
sla_deadline timestamp with time zone null,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
is_escalated boolean not null default false,
escalation_reason text null,
escalation_type character varying(20) null default 'auto'::character varying,
escalated_at timestamp with time zone null,
chat_session_id uuid null,
response_due_at timestamp with time zone null,
resolution_due_at timestamp with time zone null,
escalated_from_team_id uuid null,
escalated_by_user_id uuid null,
escalation_count integer not null default 0,
needs_manager_review boolean not null default false,
manager_review_reason text null,
manager_review_requested_at timestamp with time zone null,
manager_review_requested_by uuid null,
solved_at timestamp with time zone null,
client_evaluation character varying null,
client_evaluation_at timestamp with time zone null,
client_evaluation_notes text null,
client_evaluation_rating integer null,
whatsapp_contact_id uuid null,
district_id uuid null,
service_catalog_id uuid null,
messenger_contact_id uuid null,
telegram_contact_id uuid null,
instagram_contact_id uuid null,
tiktok_contact_id uuid null,
constraint tickets_pkey_template primary key (id),
constraint tickets_category_id_fkey_tenant_nojomarwa foreign KEY (category_id) references template.ticket_categories (id) on delete set null,
constraint tickets_chat_session_id_fkey foreign KEY (chat_session_id) references template.chat_sessions (id) on delete set null,
constraint tickets_team_id_fkey_tenant_nojomarwa foreign KEY (team_id) references template.teams (id) on delete set null,
constraint tickets_priority_id_fkey_tenant_nojomarwa foreign KEY (priority_id) references template.ticket_priorities (id) on delete set null,
constraint tickets_requester_id_fkey_tenant_nojomarwa foreign KEY (requester_id) references template.users (id) on delete set null,
constraint tickets_service_catalog_id_fkey foreign KEY (service_catalog_id) references template.service_catalog (id) on delete set null,
constraint tickets_assignee_id_fkey_tenant_nojomarwa foreign KEY (assignee_id) references template.users (id) on delete set null,
constraint tickets_district_id_fkey foreign KEY (district_id) references template.districts (id) on delete set null,
constraint tickets_escalated_by_user_id_fkey foreign KEY (escalated_by_user_id) references template.users (id) on delete set null,
constraint tickets_escalated_from_team_id_fkey foreign KEY (escalated_from_team_id) references template.teams (id) on delete set null,
constraint tickets_manager_review_requested_by_fkey foreign KEY (manager_review_requested_by) references template.users (id) on delete set null,
constraint tickets_client_evaluation_rating_check check (
(
(client_evaluation_rating >= 1)
and (client_evaluation_rating <= 5)
)
),
constraint tickets_source_check check (
(
(source)::text = any (
array[
'web'::text,
'email'::text,
'api'::text,
'chat'::text,
'phone'::text,
'whatsapp'::text,
'messenger'::text,
'instagram'::text,
'telegram'::text,
'tiktok'::text
]
)
)
),
constraint tickets_client_evaluation_check check (
(
(client_evaluation)::text = any (
(
array[
'accepted'::character varying,
'rejected'::character varying,
null::character varying
]
)::text[]
)
)
),
constraint tickets_status_check check (
(
(status)::text = any (
array[
('open'::character varying)::text,
('in_progress'::character varying)::text,
('pending'::character varying)::text,
('resolved'::character varying)::text,
('solved'::character varying)::text,
('closed'::character varying)::text
]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_tickets_messenger_contact_id on template.tickets using btree (messenger_contact_id) TABLESPACE pg_default;

create index IF not exists idx_nojomarwa_tickets_is_escalated on template.tickets using btree (is_escalated) TABLESPACE pg_default
where
(is_escalated = true);

create index IF not exists idx_tickets_assignee_id_status on template.tickets using btree (assignee_id, status) TABLESPACE pg_default
where
(assignee_id is not null);

create index IF not exists idx_tickets_created_at on template.tickets using btree (created_at) TABLESPACE pg_default;

create index IF not exists idx_tickets_district on template.tickets using btree (district_id) TABLESPACE pg_default;

create index IF not exists idx_tickets_escalated_from_team on template.tickets using btree (escalated_from_team_id) TABLESPACE pg_default
where
(escalated_from_team_id is not null);

create index IF not exists idx_tickets_escalation_count on template.tickets using btree (escalation_count) TABLESPACE pg_default
where
(escalation_count > 0);

create index IF not exists idx_tickets_needs_manager_review on template.tickets using btree (team_id, needs_manager_review) TABLESPACE pg_default
where
(needs_manager_review = true);

create index IF not exists idx_tickets_requester_id_status on template.tickets using btree (requester_id, status) TABLESPACE pg_default
where
(requester_id is not null);

create index IF not exists idx_tickets_resolution_due_at on template.tickets using btree (resolution_due_at) TABLESPACE pg_default
where
(
(status)::text = any (
array[
('open'::character varying)::text,
('in_progress'::character varying)::text,
('pending'::character varying)::text
]
)
);

create index IF not exists idx_tickets_resolved_at on template.tickets using btree (resolved_at) TABLESPACE pg_default
where
(resolved_at is not null);

create index IF not exists idx_tickets_response_due_at on template.tickets using btree (response_due_at) TABLESPACE pg_default
where
(
(status)::text = any (
array[
('open'::character varying)::text,
('in_progress'::character varying)::text,
('pending'::character varying)::text
]
)
);

create index IF not exists idx_tickets_service on template.tickets using btree (service_catalog_id) TABLESPACE pg_default;

create index IF not exists idx_tickets_source on template.tickets using btree (source) TABLESPACE pg_default;

create index IF not exists tickets_category_id_idx on template.tickets using btree (category_id) TABLESPACE pg_default;

create unique INDEX IF not exists tickets_pkey on template.tickets using btree (id) TABLESPACE pg_default;

create index IF not exists tickets_priority_id_idx on template.tickets using btree (priority_id) TABLESPACE pg_default;

create index IF not exists tickets_status_idx on template.tickets using btree (status) TABLESPACE pg_default;

create index IF not exists idx_tickets_telegram_contact_id on template.tickets using btree (telegram_contact_id) TABLESPACE pg_default;

create index IF not exists idx_tickets_instagram_contact_id on template.tickets using btree (instagram_contact_id) TABLESPACE pg_default;

create index IF not exists idx_tickets_tiktok_contact_id on template.tickets using btree (tiktok_contact_id) TABLESPACE pg_default;

create index IF not exists idx_tickets_district_status on template.tickets using btree (district_id, status) TABLESPACE pg_default
where
(
(status)::text <> all (
array[
('closed'::character varying)::text,
('resolved'::character varying)::text
]
)
);

create trigger tr_auto_assign_escalated BEFORE
update on template.tickets for EACH row when (new.is_escalated = true)
execute FUNCTION template.auto_assign_escalated_ticket ();

create trigger tr_notify_on_escalation
after
update on template.tickets for EACH row when (new.is_escalated = true)
execute FUNCTION template.notify_on_escalation ();

create trigger tr_reset_sla_on_reassignment BEFORE
update on template.tickets for EACH row
execute FUNCTION template.reset_sla_on_reassignment ();

create trigger tr_set_sla_deadline BEFORE INSERT on template.tickets for EACH row
execute FUNCTION template.set_ticket_sla_deadline ();

create trigger tr_set_ticket_sla_deadline BEFORE INSERT on template.tickets for EACH row
execute FUNCTION template.set_ticket_sla_deadline ();

create trigger trigger_auto_cancel_transfer
after
update OF assignee_id on template.tickets for EACH row
execute FUNCTION template.auto_cancel_pending_transfer ();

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
avatar_media_id uuid null,
constraint users_avatar_media_id_fkey foreign KEY (avatar_media_id) references template.media_files (id) on delete set null,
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

create index IF not exists idx_users_avatar_media on template.users using btree (avatar_media_id) TABLESPACE pg_default
where
(avatar_media_id is not null);

create trigger prevent_duplicate_team_manager BEFORE INSERT
or
update on template.users for EACH row when (
new.role::text = 'support_manager'::text
and new.team_id is not null
)
execute FUNCTION template.check_single_team_manager ();

create table template.chat_sessions (
id uuid not null default gen_random_uuid (),
user_id uuid null,
ticket_id uuid null,
title character varying(255) null,
metadata jsonb null default '{}'::jsonb,
started_at timestamp with time zone null default now(),
ended_at timestamp with time zone null,
last_message_at timestamp with time zone null default now(),
channel character varying(30) null default 'web'::character varying,
whatsapp_contact_id uuid null,
external_id character varying(100) null,
messenger_contact_id uuid null,
telegram_contact_id uuid null,
instagram_contact_id uuid null,
tiktok_contact_id uuid null,
mode character varying(20) null default 'ai'::character varying,
mode_changed_at timestamp with time zone null,
mode_changed_by uuid null,
last_template_sent_at timestamp with time zone null,
constraint chat_sessions_pkey_template primary key (id),
constraint chat_sessions_ticket_id_fkey foreign KEY (ticket_id) references template.tickets (id) on delete set null,
constraint chat_sessions_user_id_fkey foreign KEY (user_id) references template.users (id) on delete set null,
constraint chat_sessions_channel_check check (
(
(channel)::text = any (
(
array[
'web'::character varying,
'whatsapp'::character varying,
'telegram'::character varying,
'sms'::character varying,
'messenger'::character varying,
'instagram'::character varying,
'tiktok'::character varying
]
)::text[]
)
)
),
constraint chat_sessions_mode_check check (
(
(mode)::text = any (
(
array[
'ai'::character varying,
'human'::character varying,
'paused'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_messenger_contact_id on template.chat_sessions using btree (messenger_contact_id) TABLESPACE pg_default;

create unique INDEX IF not exists chat_sessions_pkey on template.chat_sessions using btree (id) TABLESPACE pg_default;

create index IF not exists idx_nojomarwa_cs_user on template.chat_sessions using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_telegram_contact_id on template.chat_sessions using btree (telegram_contact_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_instagram_contact_id on template.chat_sessions using btree (instagram_contact_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_tiktok_contact_id on template.chat_sessions using btree (tiktok_contact_id) TABLESPACE pg_default;

create index IF not exists idx_chat_sessions_mode on template.chat_sessions using btree (mode) TABLESPACE pg_default;

create trigger trg_notify_mode_change
after
update OF mode on template.chat_sessions for EACH row
execute FUNCTION template.notify_mode_change ();

create table template.whatsapp_contacts (
id uuid not null default gen_random_uuid (),
phone_number character varying(20) not null,
user_id uuid null,
display_name character varying(100) null,
auth_status character varying(20) not null default 'unauthenticated'::character varying,
verification_code character varying(10) null,
verification_expires_at timestamp with time zone null,
verification_attempts integer null default 0,
pending_email character varying(255) null,
last_verified_at timestamp with time zone null,
preferred_language character varying(10) null default 'ar'::character varying,
last_message_at timestamp with time zone null,
total_messages integer null default 0,
total_sessions integer null default 0,
current_session_id uuid null,
metadata jsonb null default '{}'::jsonb,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
last_user_message_at timestamp with time zone null,
constraint whatsapp_contacts_user_fkey foreign KEY (user_id) references template.users (id) on delete set null,
constraint whatsapp_contacts_auth_status_check check (
(
(auth_status)::text = any (
(
array[
'unauthenticated'::character varying,
'pending_verification'::character varying,
'authenticated'::character varying,
'blocked'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_contacts_auth on template.whatsapp_contacts using btree (auth_status) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_contacts_phone on template.whatsapp_contacts using btree (phone_number) TABLESPACE pg_default;

create index IF not exists idx_whatsapp_contacts_user on template.whatsapp_contacts using btree (user_id) TABLESPACE pg_default
where
(user_id is not null);

create unique INDEX IF not exists whatsapp_contacts_phone_unique on template.whatsapp_contacts using btree (phone_number) TABLESPACE pg_default;

create unique INDEX IF not exists whatsapp_contacts_pkey on template.whatsapp_contacts using btree (id) TABLESPACE pg_default;

create table template.districts (
id uuid not null default gen_random_uuid (),
code character varying(50) not null,
name_ar character varying(100) not null,
name_en character varying(100) not null,
parent_district_id uuid null,
district_type character varying(20) null default 'district'::character varying,
display_order integer null default 0,
is_active boolean null default true,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
constraint districts_parent_district_id_fkey foreign KEY (parent_district_id) references template.districts (id),
constraint districts_district_type_check check (
(
(district_type)::text = any (
(
array[
'governorate'::character varying,
'district'::character varying,
'subdistrict'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create unique INDEX IF not exists districts_code_key on template.districts using btree (code) TABLESPACE pg_default;

create unique INDEX IF not exists districts_pkey on template.districts using btree (id) TABLESPACE pg_default;

create index IF not exists idx_districts_active on template.districts using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_districts_code on template.districts using btree (code) TABLESPACE pg_default;

create index IF not exists idx_districts_parent on template.districts using btree (parent_district_id) TABLESPACE pg_default;

create index IF not exists idx_districts_type on template.districts using btree (district_type) TABLESPACE pg_default;

create trigger tr_districts_updated_at BEFORE
update on template.districts for EACH row
execute FUNCTION template.update_districts_updated_at ();

create table template.service_catalog (
id uuid not null default gen_random_uuid (),
section_code character varying(20) not null,
section_name_ar character varying(100) not null,
agency_name_ar character varying(200) null,
service_name_ar character varying(200) not null,
description_ar text null,
conditions jsonb null default '[]'::jsonb,
required_documents jsonb null default '[]'::jsonb,
fees_text character varying(100) null,
fees_amount integer null,
duration_text character varying(100) null,
duration_hours integer null,
workflow jsonb null default '[]'::jsonb,
category_id uuid null,
knowledge_article_id uuid null,
legal_reference text null,
display_order integer null default 0,
is_active boolean null default true,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
is_featured boolean null default false,
constraint service_catalog_category_id_fkey foreign KEY (category_id) references template.ticket_categories (id) on delete set null,
constraint service_catalog_knowledge_article_id_fkey foreign KEY (knowledge_article_id) references template.knowledge_articles (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_active on template.service_catalog using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_service_catalog_category on template.service_catalog using btree (category_id) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_name_search on template.service_catalog using gin (
to_tsvector('arabic'::regconfig, (service_name_ar)::text)
) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_section on template.service_catalog using btree (section_code) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_section_active on template.service_catalog using btree (section_code, is_active) TABLESPACE pg_default
where
(is_active = true);

create unique INDEX IF not exists service_catalog_pkey on template.service_catalog using btree (id) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_featured on template.service_catalog using btree (is_featured) TABLESPACE pg_default
where
(
(is_active = true)
and (is_featured = true)
);

create trigger tr_service_catalog_updated_at BEFORE
update on template.service_catalog for EACH row
execute FUNCTION template.update_service_catalog_updated_at ();

create table template.service_media (
id uuid not null default gen_random_uuid (),
service_catalog_id uuid not null,
media_file_id uuid not null,
usage_type character varying(20) not null default 'gallery'::character varying,
display_order integer not null default 0,
is_primary boolean not null default false,
alt_text_ar text null,
alt_text_en text null,
created_at timestamp with time zone not null default now(),
constraint service_media_pkey primary key (id),
constraint service_media_unique unique (service_catalog_id, media_file_id, usage_type),
constraint service_media_media_file_id_fkey foreign KEY (media_file_id) references template.media_files (id) on delete CASCADE,
constraint service_media_service_catalog_id_fkey foreign KEY (service_catalog_id) references template.service_catalog (id) on delete CASCADE,
constraint service_media_usage_type_check check (
(
(usage_type)::text = any (
(
array[
'thumbnail'::character varying,
'gallery'::character varying,
'video'::character varying,
'document'::character varying
]
)::text[]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_service_media_service on template.service_media using btree (service_catalog_id) TABLESPACE pg_default;

create index IF not exists idx_service_media_file on template.service_media using btree (media_file_id) TABLESPACE pg_default;

create index IF not exists idx_service_media_order on template.service_media using btree (service_catalog_id, display_order) TABLESPACE pg_default;

create unique INDEX IF not exists idx_service_media_one_primary on template.service_media using btree (service_catalog_id, usage_type) TABLESPACE pg_default
where
(is_primary = true);

create table template.notifications (
id uuid not null default gen_random_uuid (),
user_id uuid not null,
type character varying(50) not null,
title character varying(255) not null,
content text not null,
priority character varying(20) not null default 'medium'::character varying,
is_read boolean not null default false,
data jsonb not null default '{}'::jsonb,
created_at timestamp with time zone not null default now(),
constraint notifications_pkey_template primary key (id),
constraint notifications_user_id_fkey foreign KEY (user_id) references template.users (id) on delete CASCADE,
constraint notifications_priority_check check (
(
(priority)::text = any (
(
array[
'low'::character varying,
'medium'::character varying,
'high'::character varying,
'urgent'::character varying
]
)::text[]
)
)
),
constraint notifications_type_check check (
(
(type)::text = any (
array[
'ticket_created'::text,
'ticket_assigned'::text,
'ticket_updated'::text,
'ticket_status_changed'::text,
'message_received'::text,
'sla_breach'::text,
'sla_warning'::text,
'response_sla_breach'::text,
'response_sla_warning'::text,
'resolution_sla_breach'::text,
'resolution_sla_warning'::text,
'resolution_sla_critical'::text,
'extension_requested'::text,
'extension_approved'::text,
'extension_rejected'::text,
'team_assignment'::text,
'priority_changed'::text,
'ticket_escalated'::text,
'escalation_received'::text,
'manager_review_requested'::text,
'escalation_cancelled'::text,
'mention'::text,
'escalation'::text,
'system'::text,
'escalation_approval_required'::text,
'escalation_approved'::text,
'escalation_rejected'::text,
'ticket_auto_assigned'::text,
'transfer_request_received'::text,
'transfer_approved'::text,
'transfer_rejected'::text,
'pending_rejected'::text,
'ticket_reassigned'::text
]
)
)
)
) TABLESPACE pg_default;

create index IF not exists idx_notifications_created_at on template.notifications using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_notifications_is_read on template.notifications using btree (is_read) TABLESPACE pg_default
where
(is_read = false);

create index IF not exists idx_notifications_priority on template.notifications using btree (priority) TABLESPACE pg_default;

create index IF not exists idx_notifications_type on template.notifications using btree (type) TABLESPACE pg_default;

create index IF not exists idx_notifications_user_id on template.notifications using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_notifications_user_unread on template.notifications using btree (user_id, is_read) TABLESPACE pg_default
where
(is_read = false);

create unique INDEX IF not exists notifications_pkey on template.notifications using btree (id) TABLESPACE pg_default;

create trigger trg_broadcast_notification
after INSERT
or
update on template.notifications for EACH row
execute FUNCTION broadcast_notification_change ();

create table template.business_settings (
id uuid not null default gen_random_uuid (),
working_days integer[] not null default array[0, 1, 2, 3, 4],
working_hours_start time without time zone not null default '08:00:00'::time without time zone,
working_hours_end time without time zone not null default '17:00:00'::time without time zone,
timezone character varying not null default 'Asia/Riyadh'::character varying,
holiday_dates date[] null default array[]::date[],
holiday_names text[] null default array[]::text[],
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
working_hours jsonb null default '{"friday": {"end": "17:00", "start": "09:00", "enabled": true}, "monday": {"end": "17:00", "start": "09:00", "enabled": true}, "sunday": {"end": "17:00", "start": "09:00", "enabled": false}, "tuesday": {"end": "17:00", "start": "09:00", "enabled": true}, "saturday": {"end": "17:00", "start": "09:00", "enabled": false}, "thursday": {"end": "17:00", "start": "09:00", "enabled": true}, "wednesday": {"end": "17:00", "start": "09:00", "enabled": true}}'::jsonb,
holidays jsonb null default '[]'::jsonb
) TABLESPACE pg_default;

create unique INDEX IF not exists business_settings_pkey on template.business_settings using btree (id) TABLESPACE pg_default;

create unique INDEX IF not exists idx_nojomarwa_business_settings_singleton on template.business_settings using btree ((true)) TABLESPACE pg_default;

create table template.company_profile (
id uuid not null default gen_random_uuid (),
description text null,
logo_url text null,
industry character varying(100) null,
website_url text null,
locations jsonb null default '[]'::jsonb,
social_links jsonb null default '[]'::jsonb,
contact_numbers jsonb null default '[]'::jsonb,
created_at timestamp with time zone not null default now(),
updated_at timestamp with time zone not null default now(),
constraint company_profile_pkey primary key (id)
) TABLESPACE pg_default;

create trigger update_company_profile_modtime BEFORE
update on template.company_profile for EACH row
execute FUNCTION template.update_company_profile_modtime ();



create table template.districts (
  id uuid not null default gen_random_uuid (),
  code character varying(50) not null,
  name_ar character varying(100) not null,
  name_en character varying(100) not null,
  parent_district_id uuid null,
  district_type character varying(20) null default 'district'::character varying,
  display_order integer null default 0,
  is_active boolean null default true,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint districts_parent_district_id_fkey foreign KEY (parent_district_id) references template.districts (id),
  constraint districts_district_type_check check (
    (
      (district_type)::text = any (
        (
          array[
            'governorate'::character varying,
            'district'::character varying,
            'subdistrict'::character varying
          ]
        )::text[]
      )
    )
  )
) TABLESPACE pg_default;

create unique INDEX IF not exists districts_code_key on template.districts using btree (code) TABLESPACE pg_default;

create unique INDEX IF not exists districts_pkey on template.districts using btree (id) TABLESPACE pg_default;

create index IF not exists idx_districts_active on template.districts using btree (is_active) TABLESPACE pg_default
where
  (is_active = true);

create index IF not exists idx_districts_code on template.districts using btree (code) TABLESPACE pg_default;

create index IF not exists idx_districts_parent on template.districts using btree (parent_district_id) TABLESPACE pg_default;

create index IF not exists idx_districts_type on template.districts using btree (district_type) TABLESPACE pg_default;

create trigger tr_districts_updated_at BEFORE
update on template.districts for EACH row
execute FUNCTION template.update_districts_updated_at ();