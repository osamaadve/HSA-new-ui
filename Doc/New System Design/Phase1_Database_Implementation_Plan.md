# Phase 1: Database & Functions Implementation Plan

> **Phase:** 1 of 4  
> **Estimated Duration:** 3-4 days  
> **Status:** Ready for Implementation  
> **Dependencies:** None (First Phase)  
> **Last Updated:** 2026-01-23

---

## Executive Summary

Phase 1 covers all database-level changes required for the Civil Services integration:

- 2 new tables
- 3 table modifications
- 7 new RPC functions
- 37+ function modifications
- 3 schema provisioning function updates
- Seed data for 23 districts

---

## Table of Contents

1. [Migration Order](#1-migration-order)
2. [Migration 1: Districts Table](#2-migration-1-districts-table)
3. [Migration 2: Service Catalog Table](#3-migration-2-service-catalog-table)
4. [Migration 3: Users Table Modification](#4-migration-3-users-table-modification)
5. [Migration 4: Tickets Table Modification](#5-migration-4-tickets-table-modification)
6. [Migration 5: Ticket Categories Modification](#6-migration-5-ticket-categories-modification)
7. [Migration 6: New RPC Functions](#7-migration-6-new-rpc-functions)
8. [Migration 7: Modify Existing Functions](#8-migration-7-modify-existing-functions)
9. [Migration 8: Schema Provisioning Updates](#9-migration-8-schema-provisioning-updates)
10. [Migration 9: Seed Data](#10-migration-9-seed-data)
11. [Testing Checklist](#11-testing-checklist)
12. [Rollback Plan](#12-rollback-plan)

---

## 1. Migration Order

Execute migrations in this exact order to maintain referential integrity:

| Step | Migration                                  | Dependencies                   | Rollback Risk |
| ---- | ------------------------------------------ | ------------------------------ | ------------- |
| 1    | Create `districts` table                   | None                           | Low           |
| 2    | Create `service_catalog` table             | `ticket_categories` exists     | Low           |
| 3    | Alter `users` - add `district_id`          | `districts` table              | Low           |
| 4    | Alter `tickets` - add FK columns           | `districts`, `service_catalog` | Low           |
| 5    | Alter `ticket_categories` - add SLA fields | None                           | Low           |
| 6    | Create new RPC functions                   | All tables ready               | Medium        |
| 7    | Modify existing RPC functions              | New columns exist              | High          |
| 8    | Update schema provisioning functions       | All changes defined            | High          |
| 9    | Seed districts data                        | `districts` table              | Low           |

---

## 2. Migration 1: Districts Table

**File:** `supabase/migrations/YYYYMMDD_001_create_districts_table.sql`

### 2.1 Create Table

```sql
-- ============================================
-- Migration: Create districts table
-- Description: Administrative districts (مديريات)
-- Applies to: All tenant schemas
-- ============================================

-- For template schema
CREATE TABLE IF NOT EXISTS tenant_template.districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    parent_district_id UUID REFERENCES tenant_template.districts(id),
    district_type VARCHAR(20) DEFAULT 'district' CHECK (district_type IN ('governorate', 'district', 'subdistrict')),
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add comment
COMMENT ON TABLE tenant_template.districts IS 'Administrative districts for location tagging';
COMMENT ON COLUMN tenant_template.districts.code IS 'URL-safe unique identifier (e.g., jabal_habashy)';
COMMENT ON COLUMN tenant_template.districts.district_type IS 'Hierarchy level: governorate > district > subdistrict';
```

### 2.2 Create Indexes

```sql
-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_districts_active
    ON tenant_template.districts(is_active)
    WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_districts_code
    ON tenant_template.districts(code);

CREATE INDEX IF NOT EXISTS idx_districts_parent
    ON tenant_template.districts(parent_district_id);

CREATE INDEX IF NOT EXISTS idx_districts_type
    ON tenant_template.districts(district_type);
```

### 2.3 Add Trigger for updated_at

```sql
-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION tenant_template.update_districts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_districts_updated_at
    BEFORE UPDATE ON tenant_template.districts
    FOR EACH ROW
    EXECUTE FUNCTION tenant_template.update_districts_updated_at();
```

### 2.4 Apply to Existing Tenant Schemas

```sql
-- Apply to all existing tenant schemas
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        -- Create table
        EXECUTE format('
            CREATE TABLE IF NOT EXISTS %I.districts (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                code VARCHAR(50) UNIQUE NOT NULL,
                name_ar VARCHAR(100) NOT NULL,
                name_en VARCHAR(100) NOT NULL,
                parent_district_id UUID REFERENCES %I.districts(id),
                district_type VARCHAR(20) DEFAULT ''district'',
                display_order INTEGER DEFAULT 0,
                is_active BOOLEAN DEFAULT true,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            )', r.schema_name, r.schema_name);

        -- Create indexes
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_districts_active ON %I.districts(is_active) WHERE is_active = true', r.schema_name);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_districts_code ON %I.districts(code)', r.schema_name);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_districts_parent ON %I.districts(parent_district_id)', r.schema_name);

        RAISE NOTICE 'Created districts table for schema: %', r.schema_name;
    END LOOP;
END $$;
```

---

## 3. Migration 2: Service Catalog Table

**File:** `supabase/migrations/YYYYMMDD_002_create_service_catalog_table.sql`

### 3.1 Create Table

```sql
-- ============================================
-- Migration: Create service_catalog table
-- Description: Civil services reference data
-- Applies to: All tenant schemas
-- ============================================

CREATE TABLE IF NOT EXISTS tenant_template.service_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Classification
    section_code VARCHAR(20) NOT NULL,
    section_name_ar VARCHAR(100) NOT NULL,
    agency_name_ar VARCHAR(200),

    -- Service Details
    service_name_ar VARCHAR(200) NOT NULL,
    description_ar TEXT,

    -- Requirements (JSON arrays)
    conditions JSONB DEFAULT '[]'::jsonb,
    required_documents JSONB DEFAULT '[]'::jsonb,

    -- Fees & Duration
    fees_text VARCHAR(100),
    fees_amount INTEGER,
    duration_text VARCHAR(100),
    duration_hours INTEGER,

    -- Workflow Steps
    workflow JSONB DEFAULT '[]'::jsonb,

    -- Linking
    category_id UUID REFERENCES tenant_template.ticket_categories(id) ON DELETE SET NULL,
    knowledge_article_id UUID REFERENCES tenant_template.knowledge_articles(id) ON DELETE SET NULL,

    -- Meta
    legal_reference TEXT,
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Comments
COMMENT ON TABLE tenant_template.service_catalog IS 'Civil services catalog with requirements, fees, and procedures';
COMMENT ON COLUMN tenant_template.service_catalog.section_code IS 'Service section: traffic, civil_id, passport, etc.';
COMMENT ON COLUMN tenant_template.service_catalog.conditions IS 'JSON array of eligibility requirements';
COMMENT ON COLUMN tenant_template.service_catalog.required_documents IS 'JSON array of required documents';
COMMENT ON COLUMN tenant_template.service_catalog.workflow IS 'JSON array of procedure steps: [{step:1, text:"..."}]';
```

### 3.2 Create Indexes

```sql
-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_service_catalog_section
    ON tenant_template.service_catalog(section_code);

CREATE INDEX IF NOT EXISTS idx_service_catalog_category
    ON tenant_template.service_catalog(category_id);

CREATE INDEX IF NOT EXISTS idx_service_catalog_active
    ON tenant_template.service_catalog(is_active)
    WHERE is_active = true;

-- Full-text search index for Arabic service names
CREATE INDEX IF NOT EXISTS idx_service_catalog_name_ar
    ON tenant_template.service_catalog
    USING gin(to_tsvector('arabic', service_name_ar));

-- Combined section + active index
CREATE INDEX IF NOT EXISTS idx_service_catalog_section_active
    ON tenant_template.service_catalog(section_code, is_active)
    WHERE is_active = true;
```

### 3.3 Add Trigger for updated_at

```sql
CREATE OR REPLACE FUNCTION tenant_template.update_service_catalog_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_service_catalog_updated_at
    BEFORE UPDATE ON tenant_template.service_catalog
    FOR EACH ROW
    EXECUTE FUNCTION tenant_template.update_service_catalog_updated_at();
```

### 3.4 Apply to Existing Tenant Schemas

```sql
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        EXECUTE format('
            CREATE TABLE IF NOT EXISTS %I.service_catalog (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                section_code VARCHAR(20) NOT NULL,
                section_name_ar VARCHAR(100) NOT NULL,
                agency_name_ar VARCHAR(200),
                service_name_ar VARCHAR(200) NOT NULL,
                description_ar TEXT,
                conditions JSONB DEFAULT ''[]''::jsonb,
                required_documents JSONB DEFAULT ''[]''::jsonb,
                fees_text VARCHAR(100),
                fees_amount INTEGER,
                duration_text VARCHAR(100),
                duration_hours INTEGER,
                workflow JSONB DEFAULT ''[]''::jsonb,
                category_id UUID REFERENCES %I.ticket_categories(id) ON DELETE SET NULL,
                knowledge_article_id UUID REFERENCES %I.knowledge_articles(id) ON DELETE SET NULL,
                legal_reference TEXT,
                display_order INTEGER DEFAULT 0,
                is_active BOOLEAN DEFAULT true,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            )', r.schema_name, r.schema_name, r.schema_name);

        -- Create indexes
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_service_catalog_section ON %I.service_catalog(section_code)', r.schema_name);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_service_catalog_category ON %I.service_catalog(category_id)', r.schema_name);
        EXECUTE format('CREATE INDEX IF NOT EXISTS idx_service_catalog_active ON %I.service_catalog(is_active) WHERE is_active = true', r.schema_name);

        RAISE NOTICE 'Created service_catalog table for schema: %', r.schema_name;
    END LOOP;
END $$;
```

---

## 4. Migration 3: Users Table Modification

**File:** `supabase/migrations/YYYYMMDD_003_alter_users_add_district.sql`

### 4.1 Add Column

```sql
-- ============================================
-- Migration: Add district_id to users table
-- Description: Link users to their district
-- Applies to: All tenant schemas
-- ============================================

-- Template schema
ALTER TABLE tenant_template.users
ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES tenant_template.districts(id) ON DELETE SET NULL;

-- Add index
CREATE INDEX IF NOT EXISTS idx_users_district
    ON tenant_template.users(district_id);

-- Comment
COMMENT ON COLUMN tenant_template.users.district_id IS 'User home district for location-based routing';
```

### 4.2 Apply to Existing Tenant Schemas

```sql
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        -- Check if column exists
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name
            AND table_name = 'users'
            AND column_name = 'district_id'
        ) THEN
            EXECUTE format('
                ALTER TABLE %I.users
                ADD COLUMN district_id UUID REFERENCES %I.districts(id) ON DELETE SET NULL
            ', r.schema_name, r.schema_name);

            EXECUTE format('
                CREATE INDEX IF NOT EXISTS idx_users_district ON %I.users(district_id)
            ', r.schema_name);

            RAISE NOTICE 'Added district_id to users for schema: %', r.schema_name;
        END IF;
    END LOOP;
END $$;
```

---

## 5. Migration 4: Tickets Table Modification

**File:** `supabase/migrations/YYYYMMDD_004_alter_tickets_add_district_service.sql`

### 5.1 Add Columns

```sql
-- ============================================
-- Migration: Add district_id and service_catalog_id to tickets
-- Description: Link tickets to location and service
-- Applies to: All tenant schemas
-- ============================================

-- Template schema
ALTER TABLE tenant_template.tickets
ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES tenant_template.districts(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS service_catalog_id UUID REFERENCES tenant_template.service_catalog(id) ON DELETE SET NULL;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tickets_district
    ON tenant_template.tickets(district_id);

CREATE INDEX IF NOT EXISTS idx_tickets_service
    ON tenant_template.tickets(service_catalog_id);

-- Combined index for common queries
CREATE INDEX IF NOT EXISTS idx_tickets_district_status
    ON tenant_template.tickets(district_id, status)
    WHERE status NOT IN ('closed', 'resolved');

-- Comments
COMMENT ON COLUMN tenant_template.tickets.district_id IS 'Ticket location district (inherited from requester or manual)';
COMMENT ON COLUMN tenant_template.tickets.service_catalog_id IS 'Linked civil service for auto-routing and context';
```

### 5.2 Apply to Existing Tenant Schemas

```sql
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        -- Add district_id if not exists
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name
            AND table_name = 'tickets'
            AND column_name = 'district_id'
        ) THEN
            EXECUTE format('
                ALTER TABLE %I.tickets
                ADD COLUMN district_id UUID REFERENCES %I.districts(id) ON DELETE SET NULL
            ', r.schema_name, r.schema_name);

            EXECUTE format('
                CREATE INDEX IF NOT EXISTS idx_tickets_district ON %I.tickets(district_id)
            ', r.schema_name);
        END IF;

        -- Add service_catalog_id if not exists
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = r.schema_name
            AND table_name = 'tickets'
            AND column_name = 'service_catalog_id'
        ) THEN
            EXECUTE format('
                ALTER TABLE %I.tickets
                ADD COLUMN service_catalog_id UUID REFERENCES %I.service_catalog(id) ON DELETE SET NULL
            ', r.schema_name, r.schema_name);

            EXECUTE format('
                CREATE INDEX IF NOT EXISTS idx_tickets_service ON %I.tickets(service_catalog_id)
            ', r.schema_name);
        END IF;

        RAISE NOTICE 'Added district/service columns to tickets for schema: %', r.schema_name;
    END LOOP;
END $$;
```

---

## 6. Migration 5: Ticket Categories Modification

**File:** `supabase/migrations/YYYYMMDD_005_alter_ticket_categories_add_sla.sql`

### 6.1 Add Columns

```sql
-- ============================================
-- Migration: Add SLA and section fields to ticket_categories
-- Description: Category-level SLA override and section linking
-- Applies to: All tenant schemas
-- ============================================

-- Template schema
ALTER TABLE tenant_template.ticket_categories
ADD COLUMN IF NOT EXISTS sla_response_hours INTEGER,
ADD COLUMN IF NOT EXISTS sla_resolution_hours INTEGER,
ADD COLUMN IF NOT EXISTS icon VARCHAR(50),
ADD COLUMN IF NOT EXISTS section_code VARCHAR(20);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_ticket_categories_section
    ON tenant_template.ticket_categories(section_code)
    WHERE section_code IS NOT NULL;

-- Constraint for valid section codes
ALTER TABLE tenant_template.ticket_categories
ADD CONSTRAINT chk_valid_section_code
CHECK (section_code IS NULL OR section_code IN (
    'local_gov', 'civil_id', 'passport', 'traffic',
    'tax', 'utilities', 'social', 'commercial'
));

-- Comments
COMMENT ON COLUMN tenant_template.ticket_categories.sla_response_hours IS 'Override response SLA (takes precedence over priority)';
COMMENT ON COLUMN tenant_template.ticket_categories.sla_resolution_hours IS 'Override resolution SLA (takes precedence over priority)';
COMMENT ON COLUMN tenant_template.ticket_categories.icon IS 'Emoji or icon identifier for UI display';
COMMENT ON COLUMN tenant_template.ticket_categories.section_code IS 'Civil service section code for grouping';
```

### 6.2 Apply to Existing Tenant Schemas

```sql
DO $$
DECLARE
    r RECORD;
    col_name TEXT;
    cols_to_add TEXT[] := ARRAY['sla_response_hours', 'sla_resolution_hours', 'icon', 'section_code'];
    col_types TEXT[] := ARRAY['INTEGER', 'INTEGER', 'VARCHAR(50)', 'VARCHAR(20)'];
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        FOR i IN 1..array_length(cols_to_add, 1) LOOP
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = r.schema_name
                AND table_name = 'ticket_categories'
                AND column_name = cols_to_add[i]
            ) THEN
                EXECUTE format('
                    ALTER TABLE %I.ticket_categories ADD COLUMN %I %s
                ', r.schema_name, cols_to_add[i], col_types[i]);
            END IF;
        END LOOP;

        -- Create index
        EXECUTE format('
            CREATE INDEX IF NOT EXISTS idx_ticket_categories_section
            ON %I.ticket_categories(section_code)
            WHERE section_code IS NOT NULL
        ', r.schema_name);

        RAISE NOTICE 'Added SLA columns to ticket_categories for schema: %', r.schema_name;
    END LOOP;
END $$;
```

---

## 7. Migration 6: New RPC Functions

**File:** `supabase/migrations/YYYYMMDD_006_create_new_rpc_functions.sql`

### 7.1 District Functions

#### `get_districts`

```sql
CREATE OR REPLACE FUNCTION public.get_districts(
    p_tenant_id UUID,
    p_active_only BOOLEAN DEFAULT true
)
RETURNS TABLE(
    id UUID,
    code VARCHAR,
    name_ar VARCHAR,
    name_en VARCHAR,
    district_type VARCHAR,
    parent_district_id UUID,
    display_order INTEGER,
    is_active BOOLEAN
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found';
    END IF;

    RETURN QUERY EXECUTE format('
        SELECT id, code, name_ar, name_en, district_type,
               parent_district_id, display_order, is_active
        FROM %I.districts
        WHERE ($1 = false OR is_active = true)
        ORDER BY display_order, name_ar
    ', v_schema)
    USING p_active_only;
END;
$$;
```

#### `create_district`

```sql
CREATE OR REPLACE FUNCTION public.create_district(
    p_tenant_id UUID,
    p_code VARCHAR,
    p_name_ar VARCHAR,
    p_name_en VARCHAR,
    p_district_type VARCHAR DEFAULT 'district',
    p_parent_district_id UUID DEFAULT NULL,
    p_display_order INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_district_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.districts (code, name_ar, name_en, district_type, parent_district_id, display_order)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    ', v_schema)
    INTO v_district_id
    USING p_code, p_name_ar, p_name_en, p_district_type, p_parent_district_id, p_display_order;

    RETURN jsonb_build_object('success', true, 'id', v_district_id);
EXCEPTION
    WHEN unique_violation THEN
        RETURN jsonb_build_object('success', false, 'error', 'District code already exists', 'code', 'DUPLICATE_CODE');
    WHEN OTHERS THEN
        RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `update_district`

```sql
CREATE OR REPLACE FUNCTION public.update_district(
    p_tenant_id UUID,
    p_district_id UUID,
    p_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_updated INTEGER;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.districts SET
            code = COALESCE($1->>''code'', code),
            name_ar = COALESCE($1->>''name_ar'', name_ar),
            name_en = COALESCE($1->>''name_en'', name_en),
            district_type = COALESCE($1->>''district_type'', district_type),
            parent_district_id = COALESCE(($1->>''parent_district_id'')::uuid, parent_district_id),
            display_order = COALESCE(($1->>''display_order'')::integer, display_order),
            is_active = COALESCE(($1->>''is_active'')::boolean, is_active),
            updated_at = NOW()
        WHERE id = $2
    ', v_schema)
    USING p_data, p_district_id;

    GET DIAGNOSTICS v_updated = ROW_COUNT;

    IF v_updated = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'District not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'updated', v_updated);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `delete_district`

```sql
CREATE OR REPLACE FUNCTION public.delete_district(
    p_tenant_id UUID,
    p_district_id UUID,
    p_hard_delete BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_affected INTEGER;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    IF p_hard_delete THEN
        -- Check for references
        EXECUTE format('
            SELECT COUNT(*) FROM %I.users WHERE district_id = $1
        ', v_schema)
        INTO v_affected
        USING p_district_id;

        IF v_affected > 0 THEN
            RETURN jsonb_build_object('success', false, 'error', 'District has associated users', 'count', v_affected);
        END IF;

        EXECUTE format('DELETE FROM %I.districts WHERE id = $1', v_schema) USING p_district_id;
    ELSE
        EXECUTE format('UPDATE %I.districts SET is_active = false, updated_at = NOW() WHERE id = $1', v_schema) USING p_district_id;
    END IF;

    GET DIAGNOSTICS v_affected = ROW_COUNT;

    RETURN jsonb_build_object('success', true, 'deleted', v_affected > 0);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

### 7.2 Service Catalog Functions

#### `create_service_catalog_entry`

```sql
CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(
    p_tenant_id UUID,
    p_section_code VARCHAR,
    p_section_name_ar VARCHAR,
    p_service_name_ar VARCHAR,
    p_description_ar TEXT DEFAULT NULL,
    p_conditions JSONB DEFAULT '[]'::jsonb,
    p_required_documents JSONB DEFAULT '[]'::jsonb,
    p_fees_text VARCHAR DEFAULT NULL,
    p_fees_amount INTEGER DEFAULT NULL,
    p_duration_text VARCHAR DEFAULT NULL,
    p_duration_hours INTEGER DEFAULT NULL,
    p_workflow JSONB DEFAULT '[]'::jsonb,
    p_agency_name_ar VARCHAR DEFAULT NULL,
    p_legal_reference TEXT DEFAULT NULL,
    p_category_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_service_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.service_catalog
        (section_code, section_name_ar, service_name_ar, description_ar, conditions,
         required_documents, fees_text, fees_amount, duration_text,
         duration_hours, workflow, agency_name_ar, legal_reference, category_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING id
    ', v_schema)
    INTO v_service_id
    USING p_section_code, p_section_name_ar, p_service_name_ar, p_description_ar,
          p_conditions, p_required_documents, p_fees_text, p_fees_amount,
          p_duration_text, p_duration_hours, p_workflow, p_agency_name_ar,
          p_legal_reference, p_category_id;

    RETURN jsonb_build_object('success', true, 'id', v_service_id);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `search_service_catalog`

```sql
CREATE OR REPLACE FUNCTION public.search_service_catalog(
    p_tenant_id UUID,
    p_search_text VARCHAR DEFAULT NULL,
    p_section_code VARCHAR DEFAULT NULL,
    p_is_active BOOLEAN DEFAULT true,
    p_limit INTEGER DEFAULT 50,
    p_offset INTEGER DEFAULT 0
)
RETURNS TABLE(
    id UUID,
    section_code VARCHAR,
    section_name_ar VARCHAR,
    service_name_ar VARCHAR,
    description_ar TEXT,
    fees_text VARCHAR,
    fees_amount INTEGER,
    duration_text VARCHAR,
    category_id UUID,
    is_active BOOLEAN,
    total_count BIGINT
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    RETURN QUERY EXECUTE format('
        WITH filtered AS (
            SELECT s.*, COUNT(*) OVER() as total_count
            FROM %I.service_catalog s
            WHERE ($1 IS NULL OR s.is_active = $1)
              AND ($2 IS NULL OR s.section_code = $2)
              AND ($3 IS NULL OR s.service_name_ar ILIKE ''%%'' || $3 || ''%%''
                   OR s.description_ar ILIKE ''%%'' || $3 || ''%%'')
            ORDER BY s.section_code, s.display_order, s.service_name_ar
            LIMIT $4 OFFSET $5
        )
        SELECT id, section_code, section_name_ar, service_name_ar,
               description_ar, fees_text, fees_amount, duration_text,
               category_id, is_active, total_count
        FROM filtered
    ', v_schema)
    USING p_is_active, p_section_code, p_search_text, p_limit, p_offset;
END;
$$;
```

#### `get_service_catalog_by_id`

```sql
CREATE OR REPLACE FUNCTION public.get_service_catalog_by_id(
    p_tenant_id UUID,
    p_service_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', s.id,
            ''section_code'', s.section_code,
            ''section_name_ar'', s.section_name_ar,
            ''agency_name_ar'', s.agency_name_ar,
            ''service_name_ar'', s.service_name_ar,
            ''description_ar'', s.description_ar,
            ''conditions'', s.conditions,
            ''required_documents'', s.required_documents,
            ''fees_text'', s.fees_text,
            ''fees_amount'', s.fees_amount,
            ''duration_text'', s.duration_text,
            ''duration_hours'', s.duration_hours,
            ''workflow'', s.workflow,
            ''category_id'', s.category_id,
            ''category_name'', c.name,
            ''legal_reference'', s.legal_reference,
            ''is_active'', s.is_active,
            ''created_at'', s.created_at,
            ''updated_at'', s.updated_at
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories c ON s.category_id = c.id
        WHERE s.id = $1
    ', v_schema, v_schema)
    INTO v_result
    USING p_service_id;

    IF v_result IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

#### `update_service_catalog_entry`

```sql
CREATE OR REPLACE FUNCTION public.update_service_catalog_entry(
    p_tenant_id UUID,
    p_service_id UUID,
    p_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_updated_count INTEGER;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        UPDATE %I.service_catalog SET
            section_code = COALESCE($1->>''section_code'', section_code),
            section_name_ar = COALESCE($1->>''section_name_ar'', section_name_ar),
            service_name_ar = COALESCE($1->>''service_name_ar'', service_name_ar),
            description_ar = COALESCE($1->>''description_ar'', description_ar),
            conditions = COALESCE(($1->''conditions'')::jsonb, conditions),
            required_documents = COALESCE(($1->''required_documents'')::jsonb, required_documents),
            fees_text = COALESCE($1->>''fees_text'', fees_text),
            fees_amount = COALESCE(($1->>''fees_amount'')::integer, fees_amount),
            duration_text = COALESCE($1->>''duration_text'', duration_text),
            duration_hours = COALESCE(($1->>''duration_hours'')::integer, duration_hours),
            workflow = COALESCE(($1->''workflow'')::jsonb, workflow),
            agency_name_ar = COALESCE($1->>''agency_name_ar'', agency_name_ar),
            legal_reference = COALESCE($1->>''legal_reference'', legal_reference),
            category_id = COALESCE(($1->>''category_id'')::uuid, category_id),
            is_active = COALESCE(($1->>''is_active'')::boolean, is_active),
            updated_at = NOW()
        WHERE id = $2
    ', v_schema)
    USING p_data, p_service_id;

    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    RETURN jsonb_build_object('success', true, 'updated', v_updated_count);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

#### `delete_service_catalog_entry`

```sql
CREATE OR REPLACE FUNCTION public.delete_service_catalog_entry(
    p_tenant_id UUID,
    p_service_id UUID,
    p_hard_delete BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_affected INTEGER;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF p_hard_delete THEN
        EXECUTE format('DELETE FROM %I.service_catalog WHERE id = $1', v_schema) USING p_service_id;
    ELSE
        EXECUTE format('UPDATE %I.service_catalog SET is_active = false, updated_at = NOW() WHERE id = $1', v_schema) USING p_service_id;
    END IF;

    GET DIAGNOSTICS v_affected = ROW_COUNT;

    RETURN jsonb_build_object('success', true, 'deleted', v_affected > 0);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

---

## 8. Migration 7: Modify Existing Functions

**File:** `supabase/migrations/YYYYMMDD_007_modify_existing_functions.sql`

### 8.1 Critical: `set_ticket_sla_deadline` (Tenant Trigger)

This function runs on EVERY ticket insert and must check category SLA first.

```sql
-- This must be run for EACH tenant schema
-- Example for tenant_template:

CREATE OR REPLACE FUNCTION tenant_template.set_ticket_sla_deadline()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_response_hours INTEGER;
    v_resolution_hours INTEGER;
    v_cat_response INTEGER;
    v_cat_resolution INTEGER;
BEGIN
    -- Only set deadline if priority is assigned and deadline is null
    IF NEW.priority_id IS NOT NULL THEN
        -- FIRST: Check category-level SLA override
        IF NEW.category_id IS NOT NULL THEN
            SELECT sla_response_hours, sla_resolution_hours
            INTO v_cat_response, v_cat_resolution
            FROM tenant_template.ticket_categories
            WHERE id = NEW.category_id;
        END IF;

        -- Get SLA times from priority (fallback)
        SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6)
        INTO v_response_hours, v_resolution_hours
        FROM tenant_template.ticket_priorities
        WHERE id = NEW.priority_id;

        -- Category SLA takes precedence over priority SLA
        v_response_hours := COALESCE(v_cat_response, v_response_hours);
        v_resolution_hours := COALESCE(v_cat_resolution, v_resolution_hours);

        IF v_response_hours IS NOT NULL THEN
            -- Response SLA
            IF NEW.response_due_at IS NULL THEN
                NEW.response_due_at := public.calculate_business_hours_deadline(
                    COALESCE(NEW.created_at, NOW()),
                    v_response_hours,
                    'tenant_template',
                    NEW.team_id
                );
            END IF;

            -- Resolution SLA
            IF NEW.resolution_due_at IS NULL OR NEW.sla_deadline IS NULL THEN
                NEW.resolution_due_at := public.calculate_business_hours_deadline(
                    COALESCE(NEW.created_at, NOW()),
                    v_resolution_hours,
                    'tenant_template',
                    NEW.team_id
                );
                NEW.sla_deadline := NEW.resolution_due_at;
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
```

### 8.2 Modify Admin Category Functions

#### `admin_create_tenant_category`

Find and update this function to include new parameters:

```sql
-- Add to function parameters:
p_sla_response_hours INTEGER DEFAULT NULL,
p_sla_resolution_hours INTEGER DEFAULT NULL,
p_icon VARCHAR DEFAULT NULL,
p_section_code VARCHAR DEFAULT NULL

-- Add to INSERT columns:
sla_response_hours, sla_resolution_hours, icon, section_code

-- Add to INSERT values:
p_sla_response_hours, p_sla_resolution_hours, p_icon, p_section_code
```

#### `admin_update_tenant_category`

```sql
-- Add to UPDATE SET clause:
sla_response_hours = COALESCE((p_data->>'sla_response_hours')::integer, sla_response_hours),
sla_resolution_hours = COALESCE((p_data->>'sla_resolution_hours')::integer, sla_resolution_hours),
icon = COALESCE(p_data->>'icon', icon),
section_code = COALESCE(p_data->>'section_code', section_code),
```

#### `admin_get_tenant_categories`

```sql
-- Add to SELECT:
c.sla_response_hours,
c.sla_resolution_hours,
c.icon,
c.section_code,
```

### 8.3 Modify Admin User Functions

#### `admin_create_tenant_user`

```sql
-- Add to parameters:
p_district_id UUID DEFAULT NULL

-- Add to INSERT:
district_id

-- Add to values:
p_district_id
```

#### `admin_get_tenant_users`

```sql
-- Add to RETURNS TABLE:
district_id UUID,
district_name VARCHAR,

-- Add to SELECT:
u.district_id,
d.name_ar as district_name,

-- Add JOIN:
LEFT JOIN %I.districts d ON u.district_id = d.id
```

### 8.4 Modify Admin Ticket Functions

#### `admin_create_tenant_ticket`

```sql
-- Add to parameters:
p_district_id UUID DEFAULT NULL,
p_service_catalog_id UUID DEFAULT NULL

-- Add logic to inherit district from requester:
IF p_district_id IS NULL THEN
    SELECT district_id INTO p_district_id
    FROM tenant_schema.users
    WHERE id = p_requester_id;
END IF;

-- Add to INSERT columns:
district_id, service_catalog_id

-- Add to INSERT values:
p_district_id, p_service_catalog_id
```

#### `admin_get_tenant_tickets`

```sql
-- Add to RETURNS TABLE:
district_id UUID,
district_name VARCHAR,
service_catalog_id UUID,
service_name VARCHAR,

-- Add to SELECT:
t.district_id,
d.name_ar as district_name,
t.service_catalog_id,
sc.service_name_ar as service_name,

-- Add JOINs:
LEFT JOIN %I.districts d ON t.district_id = d.id
LEFT JOIN %I.service_catalog sc ON t.service_catalog_id = sc.id
```

### 8.5 Apply Function Updates to All Tenants

```sql
-- Script to update set_ticket_sla_deadline for all tenants
DO $$
DECLARE
    r RECORD;
    v_function_body TEXT;
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        -- Replace tenant_template with actual schema name in function body
        -- Execute CREATE OR REPLACE for each schema
        EXECUTE format('
            CREATE OR REPLACE FUNCTION %I.set_ticket_sla_deadline()
            RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $func$
            DECLARE
                v_response_hours INTEGER;
                v_resolution_hours INTEGER;
                v_cat_response INTEGER;
                v_cat_resolution INTEGER;
            BEGIN
                IF NEW.priority_id IS NOT NULL THEN
                    IF NEW.category_id IS NOT NULL THEN
                        SELECT sla_response_hours, sla_resolution_hours
                        INTO v_cat_response, v_cat_resolution
                        FROM %I.ticket_categories WHERE id = NEW.category_id;
                    END IF;

                    SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6)
                    INTO v_response_hours, v_resolution_hours
                    FROM %I.ticket_priorities WHERE id = NEW.priority_id;

                    v_response_hours := COALESCE(v_cat_response, v_response_hours);
                    v_resolution_hours := COALESCE(v_cat_resolution, v_resolution_hours);

                    IF v_response_hours IS NOT NULL THEN
                        IF NEW.response_due_at IS NULL THEN
                            NEW.response_due_at := public.calculate_business_hours_deadline(
                                COALESCE(NEW.created_at, NOW()), v_response_hours, %L, NEW.team_id);
                        END IF;
                        IF NEW.resolution_due_at IS NULL OR NEW.sla_deadline IS NULL THEN
                            NEW.resolution_due_at := public.calculate_business_hours_deadline(
                                COALESCE(NEW.created_at, NOW()), v_resolution_hours, %L, NEW.team_id);
                            NEW.sla_deadline := NEW.resolution_due_at;
                        END IF;
                    END IF;
                END IF;
                RETURN NEW;
            END;
            $func$
        ', r.schema_name, r.schema_name, r.schema_name, r.schema_name, r.schema_name);

        RAISE NOTICE 'Updated set_ticket_sla_deadline for schema: %', r.schema_name;
    END LOOP;
END $$;
```

---

## 9. Migration 8: Schema Provisioning Updates

**File:** `supabase/migrations/YYYYMMDD_008_update_schema_provisioning.sql`

### 9.1 Update `create_template_schema`

Add the new table creation logic to the template schema creation function.

### 9.2 Update `clone_schema`

```sql
-- Update default data_tables parameter to include districts
-- Change from:
data_tables text[] DEFAULT ARRAY['ticket_priorities', 'ticket_categories']
-- To:
data_tables text[] DEFAULT ARRAY['ticket_priorities', 'ticket_categories', 'districts']
```

### 9.3 Update `sync_template_to_current_schema`

Add checks and creation logic for new tables when syncing existing tenants.

---

## 10. Migration 9: Seed Data

**File:** `supabase/migrations/YYYYMMDD_009_seed_districts.sql`

### 10.1 Taiz Districts (23)

```sql
-- Seed districts for template schema (will be cloned to new tenants)
INSERT INTO tenant_template.districts (code, name_ar, name_en, display_order) VALUES
('al_mukha', 'المخا', 'Al Mukha', 1),
('al_maafer', 'المعافر', 'Al Ma''afer', 2),
('al_mawasit', 'المواسط', 'Al Mawasit', 3),
('al_misrakh', 'المسراخ', 'Al Misrakh', 4),
('al_mudhaffar', 'المظفر', 'Al Mudhaffar', 5),
('al_qahirah', 'القاهرة', 'Al Qahirah', 6),
('al_waziyah', 'الوازعية', 'Al Wazi''iyah', 7),
('as_silw', 'الصلو', 'As Silw', 8),
('ash_shamayatayn', 'الشمايتين', 'Ash Shamayatayn', 9),
('at_taiziyah', 'التعزية', 'At Ta''iziyah', 10),
('dhubab', 'ذباب', 'Dhubab', 11),
('dimnat_khadir', 'خدير', 'Dimnat Khadir', 12),
('hayfan', 'حيفان', 'Hayfan', 13),
('jabal_habashy', 'جبل حبشي', 'Jabal Habashy', 14),
('maqbanah', 'مقبنة', 'Maqbanah', 15),
('mashraa_hadnan', 'مشرعة وحدنان', 'Mashra''a Wa Hadnan', 16),
('mawiyah', 'ماوية', 'Mawiyah', 17),
('mawza', 'موزع', 'Mawza', 18),
('sabir_al_mawadim', 'صبر الموادم', 'Sabir Al Mawadim', 19),
('salh', 'صالة', 'Salh', 20),
('sama', 'سامع', 'Sama', 21),
('sharab_ar_rawnah', 'شرعب الرونة', 'Shara''b Ar Rawnah', 22),
('sharab_as_salam', 'شرعب السلام', 'Shara''b As Salam', 23)
ON CONFLICT (code) DO NOTHING;
```

### 10.2 Seed Districts to Existing Tenants

```sql
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT schema_name
        FROM public.tenants
        WHERE status = 'active'
    LOOP
        EXECUTE format('
            INSERT INTO %I.districts (code, name_ar, name_en, display_order) VALUES
            (''al_mukha'', ''المخا'', ''Al Mukha'', 1),
            (''al_maafer'', ''المعافر'', ''Al Ma''''afer'', 2),
            (''al_mawasit'', ''المواسط'', ''Al Mawasit'', 3),
            (''al_misrakh'', ''المسراخ'', ''Al Misrakh'', 4),
            (''al_mudhaffar'', ''المظفر'', ''Al Mudhaffar'', 5),
            (''al_qahirah'', ''القاهرة'', ''Al Qahirah'', 6),
            (''al_waziyah'', ''الوازعية'', ''Al Wazi''''iyah'', 7),
            (''as_silw'', ''الصلو'', ''As Silw'', 8),
            (''ash_shamayatayn'', ''الشمايتين'', ''Ash Shamayatayn'', 9),
            (''at_taiziyah'', ''التعزية'', ''At Ta''''iziyah'', 10),
            (''dhubab'', ''ذباب'', ''Dhubab'', 11),
            (''dimnat_khadir'', ''خدير'', ''Dimnat Khadir'', 12),
            (''hayfan'', ''حيفان'', ''Hayfan'', 13),
            (''jabal_habashy'', ''جبل حبشي'', ''Jabal Habashy'', 14),
            (''maqbanah'', ''مقبنة'', ''Maqbanah'', 15),
            (''mashraa_hadnan'', ''مشرعة وحدنان'', ''Mashra''''a Wa Hadnan'', 16),
            (''mawiyah'', ''ماوية'', ''Mawiyah'', 17),
            (''mawza'', ''موزع'', ''Mawza'', 18),
            (''sabir_al_mawadim'', ''صبر الموادم'', ''Sabir Al Mawadim'', 19),
            (''salh'', ''صالة'', ''Salh'', 20),
            (''sama'', ''سامع'', ''Sama'', 21),
            (''sharab_ar_rawnah'', ''شرعب الرونة'', ''Shara''''b Ar Rawnah'', 22),
            (''sharab_as_salam'', ''شرعب السلام'', ''Shara''''b As Salam'', 23)
            ON CONFLICT (code) DO NOTHING
        ', r.schema_name);

        RAISE NOTICE 'Seeded districts for schema: %', r.schema_name;
    END LOOP;
END $$;
```

---

## 11. Testing Checklist

### 11.1 Table Creation Tests

- [ ] Verify `districts` table exists in `tenant_template`
- [ ] Verify `districts` table exists in all active tenant schemas
- [ ] Verify `service_catalog` table exists in `tenant_template`
- [ ] Verify `service_catalog` table exists in all active tenant schemas
- [ ] Verify all indexes are created
- [ ] Verify foreign key constraints work correctly

### 11.2 Column Addition Tests

- [ ] Verify `users.district_id` column exists
- [ ] Verify `tickets.district_id` column exists
- [ ] Verify `tickets.service_catalog_id` column exists
- [ ] Verify `ticket_categories.sla_response_hours` column exists
- [ ] Verify `ticket_categories.sla_resolution_hours` column exists
- [ ] Verify `ticket_categories.icon` column exists
- [ ] Verify `ticket_categories.section_code` column exists

### 11.3 Function Tests

```sql
-- Test get_districts
SELECT * FROM public.get_districts('TENANT_ID', true);

-- Test create_district
SELECT * FROM public.create_district('TENANT_ID', 'test_district', 'اختبار', 'Test');

-- Test search_service_catalog
SELECT * FROM public.search_service_catalog('TENANT_ID', 'رخصة');

-- Test create_service_catalog_entry
SELECT * FROM public.create_service_catalog_entry(
    'TENANT_ID',
    'traffic',
    'المرور والنقل',
    'إصدار رخصة قيادة'
);
```

### 11.4 SLA Override Test

```sql
-- Create category with custom SLA
UPDATE tenant_X.ticket_categories
SET sla_response_hours = 4, sla_resolution_hours = 24
WHERE id = 'CATEGORY_ID';

-- Create ticket with that category (priority has 8hr response)
-- Verify ticket gets 4hr response SLA from category, not 8hr from priority
```

### 11.5 Seed Data Tests

- [ ] Verify 23 districts exist in template
- [ ] Verify 23 districts exist in active tenants
- [ ] Verify no duplicate district codes

---

## 12. Rollback Plan

### 12.1 Rollback Order (Reverse of Migration)

Execute in this order if rollback needed:

1. Remove seed data
2. Revert schema provisioning changes
3. Revert function modifications
4. Drop new RPC functions
5. Remove columns from `ticket_categories`
6. Remove columns from `tickets`
7. Remove column from `users`
8. Drop `service_catalog` table
9. Drop `districts` table

### 12.2 Rollback Scripts

#### Drop New Tables

```sql
-- For each tenant schema
DROP TABLE IF EXISTS tenant_X.service_catalog CASCADE;
DROP TABLE IF EXISTS tenant_X.districts CASCADE;
```

#### Remove New Columns

```sql
-- For each tenant schema
ALTER TABLE tenant_X.users DROP COLUMN IF EXISTS district_id;
ALTER TABLE tenant_X.tickets DROP COLUMN IF EXISTS district_id;
ALTER TABLE tenant_X.tickets DROP COLUMN IF EXISTS service_catalog_id;
ALTER TABLE tenant_X.ticket_categories DROP COLUMN IF EXISTS sla_response_hours;
ALTER TABLE tenant_X.ticket_categories DROP COLUMN IF EXISTS sla_resolution_hours;
ALTER TABLE tenant_X.ticket_categories DROP COLUMN IF EXISTS icon;
ALTER TABLE tenant_X.ticket_categories DROP COLUMN IF EXISTS section_code;
```

#### Drop New Functions

```sql
DROP FUNCTION IF EXISTS public.get_districts;
DROP FUNCTION IF EXISTS public.create_district;
DROP FUNCTION IF EXISTS public.update_district;
DROP FUNCTION IF EXISTS public.delete_district;
DROP FUNCTION IF EXISTS public.create_service_catalog_entry;
DROP FUNCTION IF EXISTS public.search_service_catalog;
DROP FUNCTION IF EXISTS public.get_service_catalog_by_id;
DROP FUNCTION IF EXISTS public.update_service_catalog_entry;
DROP FUNCTION IF EXISTS public.delete_service_catalog_entry;
```

---

## Summary

| Item                | Count | Status     |
| ------------------- | ----- | ---------- |
| New Tables          | 2     | ⬜ Pending |
| Table Modifications | 3     | ⬜ Pending |
| New RPC Functions   | 9     | ⬜ Pending |
| Modified Functions  | 10+   | ⬜ Pending |
| Seed Data Records   | 23    | ⬜ Pending |
| Migration Files     | 9     | ⬜ Pending |

---

_Document Version: 1.0 | Created: 2026-01-23 | Phase 1 of 4_
