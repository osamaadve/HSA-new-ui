# Requirements Document

## Introduction

This document specifies the requirements for implementing the Schema Isolation Foundation in the HSA (Help Support Application) multi-tenant system. The current system has critical gaps: tenant provisioning creates records but not actual PostgreSQL schemas, core business tables (teams, users, tickets, etc.) do not exist, and Row-Level Security (RLS) policies are not implemented. This feature establishes the database foundation required for true multi-tenant isolation.

## Glossary

- **Template Schema**: A PostgreSQL schema named `template` containing the canonical structure of all business tables, used as the source for cloning when new tenants are provisioned.
- **Tenant Schema**: A PostgreSQL schema named `tenant_{subdomain}` containing isolated copies of business tables for a specific tenant.
- **Schema Cloning**: The process of duplicating all tables, indexes, and constraints from the template schema to a new tenant schema.
- **RLS (Row-Level Security)**: PostgreSQL feature that restricts which rows users can access based on policies.
- **Tenant Context**: Session variables (`app.current_tenant_id`, `app.current_tenant_schema`) that identify the active tenant for database operations.
- **Business Tables**: Core application tables including teams, users, tickets, ticket_priorities, ticket_categories, ticket_messages, and attachments.
- **Subscription Tier**: The service level for a tenant: `starter`, `professional`, or `enterprise`.

## Requirements

### Requirement 1: Template Schema Creation

**User Story:** As a system administrator, I want a template schema with all business tables defined, so that new tenant schemas can be cloned from a consistent source.

#### Acceptance Criteria

1. WHEN the migration is applied THEN the System SHALL create a PostgreSQL schema named `template`.
2. WHEN the template schema is created THEN the System SHALL create a `teams` table with columns for id, name, description, settings, created_at, and updated_at.
3. WHEN the template schema is created THEN the System SHALL create a `users` table with columns for id, auth_user_id, email, full_name, role, team_id, avatar_url, is_active, created_at, and updated_at.
4. WHEN the template schema is created THEN the System SHALL create a `ticket_priorities` table with columns for id, name, level, sla_hours, and color.
5. WHEN the template schema is created THEN the System SHALL create a `ticket_categories` table with columns for id, name, description, and parent_id.
6. WHEN the template schema is created THEN the System SHALL create a `tickets` table with columns for id, subject, description, status, priority_id, category_id, requester_id, assignee_id, team_id, due_date, resolved_at, created_at, and updated_at.
7. WHEN the template schema is created THEN the System SHALL create a `ticket_messages` table with columns for id, ticket_id, sender_id, content, is_internal, created_at.
8. WHEN the template schema is created THEN the System SHALL create an `attachments` table with columns for id, ticket_id, message_id, file_name, file_path, file_size, mime_type, uploaded_by, created_at.
9. WHEN the template schema is created THEN the System SHALL create appropriate indexes on foreign key columns and frequently queried fields.
10. WHEN the template schema is created THEN the System SHALL print the template schema tables to verify structure.

### Requirement 2: Default Data Seeding

**User Story:** As a system administrator, I want default reference data seeded in the template schema, so that new tenants start with standard priorities and categories.

#### Acceptance Criteria

1. WHEN the template schema is created THEN the System SHALL insert four default ticket priorities: Critical (level 1, 4 SLA hours), High (level 2, 8 SLA hours), Medium (level 3, 24 SLA hours), and Low (level 4, 72 SLA hours).
2. WHEN the template schema is created THEN the System SHALL insert three default ticket categories: Technical Support, Billing, and General Inquiry.
3. WHEN default data is seeded THEN the System SHALL use deterministic UUIDs or sequential IDs for reference data to ensure consistency across tenant schemas.

### Requirement 3: Schema Cloning Function

**User Story:** As a system administrator, I want a function that clones the template schema to a new tenant schema, so that tenant provisioning creates isolated database structures.

#### Acceptance Criteria

1. WHEN `clone_schema(source_schema, target_schema)` is called THEN the System SHALL create a new PostgreSQL schema with the target_schema name.
2. WHEN cloning a schema THEN the System SHALL copy all table structures including columns, data types, and constraints from the source schema.
3. WHEN cloning a schema THEN the System SHALL copy all indexes from the source schema to the target schema.
4. WHEN cloning a schema THEN the System SHALL copy all default data (priorities, categories) from the source schema.
5. WHEN cloning a schema THEN the System SHALL preserve foreign key relationships within the cloned schema.
6. IF the target schema already exists THEN the System SHALL raise an exception with a descriptive error message.
7. WHEN cloning completes successfully THEN the System SHALL return a success indicator.
8. WHEN printing the cloned schema THEN the System SHALL produce output equivalent to printing the template schema.

### Requirement 4: Tenant Provisioning Integration

**User Story:** As a system administrator, I want tenant provisioning to create actual PostgreSQL schemas, so that each tenant has isolated data storage.

#### Acceptance Criteria

1. WHEN `create_tenant_with_schema()` is called THEN the System SHALL create the tenant record in `public.tenants`.
2. WHEN the tenant record is created successfully THEN the System SHALL call `clone_schema('template', 'tenant_{subdomain}')` to create the tenant's schema.
3. IF schema cloning fails THEN the System SHALL rollback the tenant record creation and return an error.
4. WHEN tenant provisioning completes THEN the System SHALL update the tenant record's `provisioning_status` to 'completed'.
5. WHEN tenant provisioning fails THEN the System SHALL update the tenant record's `provisioning_status` to 'failed' with error details.
6. WHEN a tenant schema is created THEN the System SHALL log the provisioning action to `public.audit_logs`.

### Requirement 5: Row-Level Security Implementation

**User Story:** As a security administrator, I want RLS policies on all business tables, so that tenants cannot access each other's data.

#### Acceptance Criteria

1. WHEN RLS is implemented THEN the System SHALL enable Row-Level Security on all tables in the template schema.
2. WHEN RLS is enabled THEN the System SHALL create policies that restrict access based on the current tenant context (`app.current_tenant_schema`).
3. WHEN a user queries a table THEN the System SHALL only return rows from the schema matching their tenant context.
4. WHEN a user attempts to insert data THEN the System SHALL only allow inserts into their tenant's schema.
5. WHEN a user attempts to update data THEN the System SHALL only allow updates to rows in their tenant's schema.
6. WHEN a user attempts to delete data THEN the System SHALL only allow deletes of rows in their tenant's schema.
7. WHEN RLS policies are created THEN the System SHALL grant appropriate permissions to the `authenticated` role.

### Requirement 6: Subscription Tier Validation

**User Story:** As a system administrator, I want consistent subscription tier validation across all system components, so that tenant creation does not fail due to validation mismatches.

#### Acceptance Criteria

1. WHEN validating subscription tier THEN the System SHALL accept exactly three values: `starter`, `professional`, and `enterprise`.
2. WHEN the API receives a subscription tier THEN the System SHALL validate against the same set of allowed values as the database function.
3. WHEN the database constraint checks subscription tier THEN the System SHALL use the same set of allowed values as the API.
4. IF an invalid subscription tier is provided THEN the System SHALL return a descriptive error message listing valid options.
