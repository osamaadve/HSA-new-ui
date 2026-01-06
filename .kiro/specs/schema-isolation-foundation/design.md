# Design Document: Schema Isolation Foundation

## Overview

This design implements the database foundation for true multi-tenant isolation in the HSA system. The current implementation creates tenant records but lacks actual PostgreSQL schema isolation. This design addresses the critical gaps by:

1. Creating a `template` schema with all business tables
2. Implementing a `clone_schema()` function for tenant provisioning
3. Updating `create_tenant_with_schema()` to create actual PostgreSQL schemas
4. Implementing Row-Level Security (RLS) policies
5. Fixing subscription tier validation consistency

The architecture follows PostgreSQL's schema-based isolation pattern where each tenant gets a dedicated schema cloned from a template, providing strong data isolation while maintaining a single database instance.

## Architecture

```mermaid
graph TB
    subgraph "Public Schema"
        T[tenants]
        UTM[user_tenant_mapping]
        AL[audit_logs]
        TI[tenant_invitations]
        PS[persistent_sessions]
    end
    
    subgraph "Template Schema"
        TT[teams]
        TU[users]
        TK[tickets]
        TP[ticket_priorities]
        TC[ticket_categories]
        TM[ticket_messages]
        TA[attachments]
    end
    
    subgraph "Tenant Schema (tenant_acme)"
        AT[teams]
        AU[users]
        AK[tickets]
        AP[ticket_priorities]
        AC[ticket_categories]
        AM[ticket_messages]
        AA[attachments]
    end
    
    T -->|clone_schema| Template Schema
    Template Schema -->|clone_schema| Tenant Schema
    
    style Template Schema fill:#e1f5fe
    style Tenant Schema fill:#e8f5e9
```

### Schema Isolation Flow

```mermaid
sequenceDiagram
    participant API as API Route
    participant DB as Database
    participant Template as Template Schema
    participant Tenant as Tenant Schema
    
    API->>DB: create_tenant_with_schema()
    DB->>DB: Validate inputs
    DB->>DB: Create tenant record
    DB->>Template: clone_schema('template', 'tenant_xxx')
    Template->>Tenant: Copy tables, indexes, constraints
    Template->>Tenant: Copy seed data
    DB->>DB: Update provisioning_status
    DB->>DB: Log to audit_logs
    DB-->>API: Return success with tenant details
```

## Components and Interfaces

### 1. Template Schema Migration

**File:** `supabase/migrations/20241128000007_template_schema.sql`

Creates the template schema with all business tables:

```sql
-- Schema creation
CREATE SCHEMA IF NOT EXISTS template;

-- Table definitions (teams, users, tickets, etc.)
-- Index definitions
-- Seed data for priorities and categories
```

### 2. Clone Schema Function

**File:** `supabase/migrations/20241128000008_clone_schema_function.sql`

```sql
CREATE OR REPLACE FUNCTION clone_schema(
    source_schema TEXT,
    target_schema TEXT,
    include_data BOOLEAN DEFAULT true
) RETURNS JSON
```

**Parameters:**
- `source_schema`: Name of schema to clone (typically 'template')
- `target_schema`: Name of new schema to create
- `include_data`: Whether to copy data (default: true for seed data)

**Returns:** JSON with success status and details

### 3. Updated Tenant Provisioning

**File:** `supabase/migrations/20241128000009_update_tenant_provisioning.sql`

Updates `create_tenant_with_schema()` to:
1. Create tenant record
2. Call `clone_schema('template', 'tenant_{subdomain}')`
3. Handle rollback on failure
4. Update provisioning status

### 4. RLS Policies Migration

**File:** `supabase/migrations/20241128000010_rls_policies.sql`

Implements Row-Level Security on all template schema tables with policies for:
- Tenant isolation via schema context
- Role-based access control

### 5. Subscription Tier Fix

**File:** `supabase/migrations/20241128000011_fix_subscription_tier.sql`

Aligns subscription tier validation across:
- `public.tenants` table constraint
- `create_tenant_with_schema()` function validation

## Data Models

### Template Schema Tables

#### teams
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Team identifier |
| name | VARCHAR(255) | NOT NULL | Team name |
| description | TEXT | | Team description |
| settings | JSONB | DEFAULT '{}' | Team configuration |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | Last update timestamp |

#### users
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | User identifier |
| auth_user_id | UUID | NOT NULL | Reference to auth.users |
| email | VARCHAR(255) | NOT NULL | User email |
| full_name | VARCHAR(255) | | User's full name |
| role | VARCHAR(50) | CHECK (role IN (...)) | User role in tenant |
| team_id | UUID | FK teams(id) | Assigned team |
| avatar_url | TEXT | | Profile image URL |
| is_active | BOOLEAN | DEFAULT true | Active status |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | Last update timestamp |

#### ticket_priorities
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Priority identifier |
| name | VARCHAR(50) | NOT NULL UNIQUE | Priority name |
| level | INTEGER | NOT NULL UNIQUE | Sort order (1=highest) |
| sla_hours | INTEGER | NOT NULL | SLA response time |
| color | VARCHAR(7) | | Hex color code |

#### ticket_categories
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Category identifier |
| name | VARCHAR(100) | NOT NULL | Category name |
| description | TEXT | | Category description |
| parent_id | UUID | FK ticket_categories(id) | Parent category |

#### tickets
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Ticket identifier |
| subject | VARCHAR(255) | NOT NULL | Ticket subject |
| description | TEXT | | Ticket description |
| status | VARCHAR(50) | CHECK (status IN (...)) | Ticket status |
| priority_id | UUID | FK ticket_priorities(id) | Priority reference |
| category_id | UUID | FK ticket_categories(id) | Category reference |
| requester_id | UUID | FK users(id) | Requester reference |
| assignee_id | UUID | FK users(id) | Assignee reference |
| team_id | UUID | FK teams(id) | Assigned team |
| due_date | TIMESTAMPTZ | | Due date |
| resolved_at | TIMESTAMPTZ | | Resolution timestamp |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Creation timestamp |
| updated_at | TIMESTAMPTZ | DEFAULT NOW() | Last update timestamp |

#### ticket_messages
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Message identifier |
| ticket_id | UUID | FK tickets(id) NOT NULL | Parent ticket |
| sender_id | UUID | FK users(id) NOT NULL | Message sender |
| content | TEXT | NOT NULL | Message content |
| is_internal | BOOLEAN | DEFAULT false | Internal note flag |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Creation timestamp |

#### attachments
| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, DEFAULT gen_random_uuid() | Attachment identifier |
| ticket_id | UUID | FK tickets(id) | Parent ticket |
| message_id | UUID | FK ticket_messages(id) | Parent message |
| file_name | VARCHAR(255) | NOT NULL | Original filename |
| file_path | TEXT | NOT NULL | Storage path |
| file_size | BIGINT | NOT NULL | File size in bytes |
| mime_type | VARCHAR(100) | NOT NULL | MIME type |
| uploaded_by | UUID | FK users(id) NOT NULL | Uploader reference |
| created_at | TIMESTAMPTZ | DEFAULT NOW() | Upload timestamp |

### Default Seed Data

#### ticket_priorities
| name | level | sla_hours | color |
|------|-------|-----------|-------|
| Critical | 1 | 4 | #DC2626 |
| High | 2 | 8 | #F59E0B |
| Medium | 3 | 24 | #3B82F6 |
| Low | 4 | 72 | #6B7280 |

#### ticket_categories
| name | description |
|------|-------------|
| Technical Support | Technical issues and troubleshooting |
| Billing | Billing and payment inquiries |
| General Inquiry | General questions and information |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Schema Clone Fidelity
*For any* source schema and valid target schema name, cloning should produce a target schema with identical table structures, column definitions, indexes, and constraints as the source schema.
**Validates: Requirements 3.2, 3.3, 3.5, 3.8**

### Property 2: Seed Data Consistency
*For any* cloned tenant schema, the reference data (priorities, categories) should have identical values and IDs as the template schema.
**Validates: Requirements 2.3, 3.4**

### Property 3: Tenant Provisioning Completeness
*For any* successful tenant creation, the system should have: a tenant record in public.tenants, a corresponding PostgreSQL schema named tenant_{subdomain}, provisioning_status set to 'completed', and an audit log entry.
**Validates: Requirements 4.1, 4.2, 4.4, 4.6**

### Property 4: Tenant Isolation
*For any* user with a tenant context set, database operations (SELECT, INSERT, UPDATE, DELETE) should only affect data within their tenant's schema and never access or modify data in other tenant schemas.
**Validates: Requirements 5.3, 5.4, 5.5, 5.6**

### Property 5: Subscription Tier Consistency
*For any* subscription tier value, the API validation, database function validation, and table constraint should all accept or reject the value identically, with the valid set being exactly: `starter`, `professional`, `enterprise`.
**Validates: Requirements 6.1, 6.2, 6.3**

## Error Handling

### Clone Schema Errors
| Error Condition | Response | Recovery |
|-----------------|----------|----------|
| Target schema exists | Raise exception with message | Caller should use different name |
| Source schema missing | Raise exception with message | Verify template exists |
| Permission denied | Raise exception with message | Check database roles |

### Tenant Provisioning Errors
| Error Condition | Response | Recovery |
|-----------------|----------|----------|
| Schema cloning fails | Rollback tenant record, return error JSON | Cleanup via `cleanup_failed_provisioning()` |
| Invalid subdomain | Return error JSON before any changes | Validate input format |
| Duplicate subdomain | Return error JSON | Choose different subdomain |

### RLS Policy Errors
| Error Condition | Response | Recovery |
|-----------------|----------|----------|
| No tenant context | Query returns empty set | Set context before query |
| Invalid tenant context | Raise exception | Clear and re-set context |

## Testing Strategy

### Dual Testing Approach

This implementation uses both unit tests and property-based tests:

- **Unit tests**: Verify specific examples, edge cases, and error conditions
- **Property-based tests**: Verify universal properties that should hold across all inputs

### Property-Based Testing Framework

**Framework:** [fast-check](https://github.com/dubzzz/fast-check) for TypeScript/JavaScript tests

**Configuration:** Each property test runs a minimum of 100 iterations.

### Test Categories

#### 1. Schema Structure Tests (Unit)
- Verify template schema exists after migration
- Verify all 7 tables exist with correct columns
- Verify indexes are created
- Verify seed data is inserted

#### 2. Clone Schema Tests (Property-Based)
- **Property 1**: Schema Clone Fidelity
  - Generate random valid schema names
  - Clone template to target
  - Compare table structures, indexes, constraints

#### 3. Tenant Provisioning Tests (Property-Based)
- **Property 3**: Tenant Provisioning Completeness
  - Generate random valid tenant data
  - Create tenant
  - Verify all components exist

#### 4. Tenant Isolation Tests (Property-Based)
- **Property 4**: Tenant Isolation
  - Create multiple tenants
  - Set context for one tenant
  - Verify operations only affect that tenant's schema

#### 5. Subscription Tier Tests (Property-Based)
- **Property 5**: Subscription Tier Consistency
  - Generate valid and invalid tier values
  - Test API, function, and constraint
  - Verify consistent acceptance/rejection

### Test File Structure
```
tests/
├── integration/
│   ├── schema-isolation/
│   │   ├── template-schema.test.ts
│   │   ├── clone-schema.property.test.ts
│   │   ├── tenant-provisioning.property.test.ts
│   │   ├── tenant-isolation.property.test.ts
│   │   └── subscription-tier.property.test.ts
```

### Property Test Annotation Format
Each property-based test must include:
```typescript
/**
 * **Feature: schema-isolation-foundation, Property 1: Schema Clone Fidelity**
 * **Validates: Requirements 3.2, 3.3, 3.5, 3.8**
 */
```
