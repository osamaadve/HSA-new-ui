# Phase 1: Database Implementation for tenant_taiz

> **Target Schema:** `tenant_taiz` (Single Tenant Pilot)  
> **Estimated Duration:** 1-2 days  
> **Status:** Ready for Implementation  
> **Last Updated:** 2026-01-23

---

## Execution Order

Run migrations in this exact sequence:

1. Create `districts` table
2. Create `service_catalog` table
3. Add `district_id` to `users`
4. Add `district_id` and `service_catalog_id` to `tickets`
5. Add SLA fields to `ticket_categories`
6. Create new RPC functions (public schema)
7. Modify `set_ticket_sla_deadline` trigger function
8. Seed districts data

---

## Migration 1: Create Districts Table

```sql
-- ============================================
-- Create districts table for tenant_taiz
-- ============================================

CREATE TABLE IF NOT EXISTS tenant_taiz.districts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) UNIQUE NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    name_en VARCHAR(100) NOT NULL,
    parent_district_id UUID REFERENCES tenant_taiz.districts(id),
    district_type VARCHAR(20) DEFAULT 'district' CHECK (district_type IN ('governorate', 'district', 'subdistrict')),
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_districts_active ON tenant_taiz.districts(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_districts_code ON tenant_taiz.districts(code);
CREATE INDEX IF NOT EXISTS idx_districts_parent ON tenant_taiz.districts(parent_district_id);
CREATE INDEX IF NOT EXISTS idx_districts_type ON tenant_taiz.districts(district_type);

-- Auto-update trigger
CREATE OR REPLACE FUNCTION tenant_taiz.update_districts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_districts_updated_at ON tenant_taiz.districts;
CREATE TRIGGER tr_districts_updated_at
    BEFORE UPDATE ON tenant_taiz.districts
    FOR EACH ROW
    EXECUTE FUNCTION tenant_taiz.update_districts_updated_at();

-- Comments
COMMENT ON TABLE tenant_taiz.districts IS 'Administrative districts (مديريات) for Taiz';
COMMENT ON COLUMN tenant_taiz.districts.code IS 'URL-safe unique identifier';
COMMENT ON COLUMN tenant_taiz.districts.district_type IS 'Hierarchy: governorate > district > subdistrict';
```

---

## Migration 2: Create Service Catalog Table

```sql
-- ============================================
-- Create service_catalog table for tenant_taiz
-- ============================================

CREATE TABLE IF NOT EXISTS tenant_taiz.service_catalog (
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
    category_id UUID REFERENCES tenant_taiz.ticket_categories(id) ON DELETE SET NULL,
    knowledge_article_id UUID REFERENCES tenant_taiz.knowledge_articles(id) ON DELETE SET NULL,

    -- Meta
    legal_reference TEXT,
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_service_catalog_section ON tenant_taiz.service_catalog(section_code);
CREATE INDEX IF NOT EXISTS idx_service_catalog_category ON tenant_taiz.service_catalog(category_id);
CREATE INDEX IF NOT EXISTS idx_service_catalog_active ON tenant_taiz.service_catalog(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_service_catalog_section_active ON tenant_taiz.service_catalog(section_code, is_active) WHERE is_active = true;

-- Auto-update trigger
CREATE OR REPLACE FUNCTION tenant_taiz.update_service_catalog_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_service_catalog_updated_at ON tenant_taiz.service_catalog;
CREATE TRIGGER tr_service_catalog_updated_at
    BEFORE UPDATE ON tenant_taiz.service_catalog
    FOR EACH ROW
    EXECUTE FUNCTION tenant_taiz.update_service_catalog_updated_at();

-- Comments
COMMENT ON TABLE tenant_taiz.service_catalog IS 'Civil services catalog with requirements, fees, and procedures';
```

---

## Migration 3: Add district_id to Users

```sql
-- ============================================
-- Add district_id column to users table
-- ============================================

ALTER TABLE tenant_taiz.users
ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES tenant_taiz.districts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_users_district ON tenant_taiz.users(district_id);

COMMENT ON COLUMN tenant_taiz.users.district_id IS 'User home district for location-based routing';
```

---

## Migration 4: Add district_id and service_catalog_id to Tickets

```sql
-- ============================================
-- Add district and service columns to tickets
-- ============================================

ALTER TABLE tenant_taiz.tickets
ADD COLUMN IF NOT EXISTS district_id UUID REFERENCES tenant_taiz.districts(id) ON DELETE SET NULL;

ALTER TABLE tenant_taiz.tickets
ADD COLUMN IF NOT EXISTS service_catalog_id UUID REFERENCES tenant_taiz.service_catalog(id) ON DELETE SET NULL;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_tickets_district ON tenant_taiz.tickets(district_id);
CREATE INDEX IF NOT EXISTS idx_tickets_service ON tenant_taiz.tickets(service_catalog_id);
CREATE INDEX IF NOT EXISTS idx_tickets_district_status ON tenant_taiz.tickets(district_id, status) WHERE status NOT IN ('closed', 'resolved');

-- Comments
COMMENT ON COLUMN tenant_taiz.tickets.district_id IS 'Ticket location district (inherited from requester or manual)';
COMMENT ON COLUMN tenant_taiz.tickets.service_catalog_id IS 'Linked civil service for auto-routing and context';
```

---

## Migration 5: Add SLA Fields to Ticket Categories

```sql
-- ============================================
-- Add SLA and section fields to ticket_categories
-- ============================================

ALTER TABLE tenant_taiz.ticket_categories
ADD COLUMN IF NOT EXISTS sla_response_hours INTEGER;

ALTER TABLE tenant_taiz.ticket_categories
ADD COLUMN IF NOT EXISTS sla_resolution_hours INTEGER;

ALTER TABLE tenant_taiz.ticket_categories
ADD COLUMN IF NOT EXISTS icon VARCHAR(50);

ALTER TABLE tenant_taiz.ticket_categories
ADD COLUMN IF NOT EXISTS section_code VARCHAR(20);

-- Index
CREATE INDEX IF NOT EXISTS idx_ticket_categories_section ON tenant_taiz.ticket_categories(section_code) WHERE section_code IS NOT NULL;

-- Comments
COMMENT ON COLUMN tenant_taiz.ticket_categories.sla_response_hours IS 'Override response SLA (takes precedence over priority)';
COMMENT ON COLUMN tenant_taiz.ticket_categories.sla_resolution_hours IS 'Override resolution SLA (takes precedence over priority)';
COMMENT ON COLUMN tenant_taiz.ticket_categories.icon IS 'Emoji or icon identifier for UI display';
COMMENT ON COLUMN tenant_taiz.ticket_categories.section_code IS 'Civil service section code for grouping';
```

---

## Migration 6: Create New RPC Functions

These functions go in the `public` schema and will work with `tenant_taiz` when passed its tenant_id.

### 6.1 District Functions

```sql
-- ============================================
-- get_districts
-- ============================================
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

-- ============================================
-- create_district
-- ============================================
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

-- ============================================
-- update_district
-- ============================================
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

-- ============================================
-- delete_district
-- ============================================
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
        EXECUTE format('SELECT COUNT(*) FROM %I.users WHERE district_id = $1', v_schema)
        INTO v_affected USING p_district_id;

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

### 6.2 Service Catalog Functions

```sql
-- ============================================
-- create_service_catalog_entry
-- ============================================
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

-- ============================================
-- search_service_catalog
-- ============================================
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

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found';
    END IF;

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

-- ============================================
-- get_service_catalog_by_id
-- ============================================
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

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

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

-- ============================================
-- update_service_catalog_entry
-- ============================================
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

-- ============================================
-- delete_service_catalog_entry
-- ============================================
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

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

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

## Migration 7: Modify SLA Trigger Function

```sql
-- ============================================
-- Update set_ticket_sla_deadline for tenant_taiz
-- Now checks category SLA before priority SLA
-- ============================================

CREATE OR REPLACE FUNCTION tenant_taiz.set_ticket_sla_deadline()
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
            FROM tenant_taiz.ticket_categories
            WHERE id = NEW.category_id;
        END IF;

        -- Get SLA times from priority (fallback)
        SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6)
        INTO v_response_hours, v_resolution_hours
        FROM tenant_taiz.ticket_priorities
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
$$;
```

---

## Migration 8: Complete Seed Data

Since `tenant_taiz` is a new/empty tenant, we need complete seed data for all reference tables.

**Seed Data Summary:**
| Table | Records |
|-------|---------|
| Districts | 23 |
| Ticket Priorities | 4 |
| Teams | 8 |
| Parent Categories | 8 |
| Subcategories | 29 |
| Service Catalog | 29 |

### 8.1 Seed Districts (23)

```sql
INSERT INTO tenant_taiz.districts (code, name_ar, name_en, display_order) VALUES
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

### 8.2 Seed Ticket Priorities (4)

```sql
INSERT INTO tenant_taiz.ticket_priorities (
    name,
    level,
    response_time_hours,
    resolution_time_hours,
    color
) VALUES
('عاجل', 1, 1, 4, '#ef4444'),
('مرتفع', 2, 4, 24, '#f97316'),
('متوسط', 3, 8, 48, '#eab308'),
('عادي', 4, 24, 72, '#22c55e')
ON CONFLICT (name) DO NOTHING;
```

### 8.3 Seed Teams (8)

```sql
INSERT INTO tenant_taiz.teams (name, description, is_active) VALUES
('فريق الشكاوى والحكم المحلي', 'معالجة الشكاوى وخدمات الحكم المحلي ورخص البناء والمهن', true),
('فريق الأحوال المدنية', 'البطاقات الشخصية وشهادات الميلاد والوفاة والزواج', true),
('فريق الجوازات والهجرة', 'إصدار وتجديد جوازات السفر وبدل الفاقد', true),
('فريق المرور والنقل', 'رخص القيادة وترقيم المركبات والمخالفات', true),
('فريق الضرائب والجمارك', 'البطاقات الضريبية والإقرارات والتخليص الجمركي', true),
('فريق الخدمات العامة', 'اشتراكات الكهرباء والمياه والاتصالات', true),
('فريق الخدمات الاجتماعية', 'توثيق الشهادات وترخيص المنشآت الطبية والجمعيات', true),
('فريق السجل التجاري', 'تسجيل وتجديد المنشآت والشركات التجارية', true)
ON CONFLICT DO NOTHING;
```

### 8.4 Seed Parent Categories (8 Sections)

```sql
INSERT INTO tenant_taiz.ticket_categories (name, description, icon, section_code, is_active) VALUES
('الحكم المحلي', 'خدمات الحكم المحلي والشكاوى والتراخيص', '🏛️', 'local_gov', true),
('الأحوال المدنية', 'البطاقات والشهادات والوثائق المدنية', '🪪', 'civil_id', true),
('الجوازات والهجرة', 'جوازات السفر وخدمات الهجرة', '🛂', 'passport', true),
('المرور والنقل', 'رخص القيادة وتسجيل المركبات', '🚗', 'traffic', true),
('الضرائب والجمارك', 'الخدمات الضريبية والجمركية', '💰', 'tax', true),
('الخدمات العامة', 'الكهرباء والمياه والاتصالات', '⚡', 'utilities', true),
('الخدمات الاجتماعية', 'التعليم والصحة والجمعيات', '🏥', 'social', true),
('السجل التجاري', 'تسجيل الشركات والمنشآت التجارية', '🏢', 'commercial', true)
ON CONFLICT DO NOTHING;
```

### 8.5 Seed Subcategories with SLA (29)

Run this AFTER priorities, teams, and parent categories are created:

```sql
DO $$
DECLARE
    v_local_gov_id UUID; v_civil_id_id UUID; v_passport_id UUID; v_traffic_id UUID;
    v_tax_id UUID; v_utilities_id UUID; v_social_id UUID; v_commercial_id UUID;
    v_team_local UUID; v_team_civil UUID; v_team_passport UUID; v_team_traffic UUID;
    v_team_tax UUID; v_team_utilities UUID; v_team_social UUID; v_team_commercial UUID;
    v_high UUID; v_medium UUID; v_low UUID;
BEGIN
    -- Get parent category IDs
    SELECT id INTO v_local_gov_id FROM tenant_taiz.ticket_categories WHERE section_code = 'local_gov' AND parent_id IS NULL;
    SELECT id INTO v_civil_id_id FROM tenant_taiz.ticket_categories WHERE section_code = 'civil_id' AND parent_id IS NULL;
    SELECT id INTO v_passport_id FROM tenant_taiz.ticket_categories WHERE section_code = 'passport' AND parent_id IS NULL;
    SELECT id INTO v_traffic_id FROM tenant_taiz.ticket_categories WHERE section_code = 'traffic' AND parent_id IS NULL;
    SELECT id INTO v_tax_id FROM tenant_taiz.ticket_categories WHERE section_code = 'tax' AND parent_id IS NULL;
    SELECT id INTO v_utilities_id FROM tenant_taiz.ticket_categories WHERE section_code = 'utilities' AND parent_id IS NULL;
    SELECT id INTO v_social_id FROM tenant_taiz.ticket_categories WHERE section_code = 'social' AND parent_id IS NULL;
    SELECT id INTO v_commercial_id FROM tenant_taiz.ticket_categories WHERE section_code = 'commercial' AND parent_id IS NULL;

    -- Get team IDs
    SELECT id INTO v_team_local FROM tenant_taiz.teams WHERE name LIKE '%الشكاوى%';
    SELECT id INTO v_team_civil FROM tenant_taiz.teams WHERE name LIKE '%الأحوال المدنية%';
    SELECT id INTO v_team_passport FROM tenant_taiz.teams WHERE name LIKE '%الجوازات%';
    SELECT id INTO v_team_traffic FROM tenant_taiz.teams WHERE name LIKE '%المرور%';
    SELECT id INTO v_team_tax FROM tenant_taiz.teams WHERE name LIKE '%الضرائب%';
    SELECT id INTO v_team_utilities FROM tenant_taiz.teams WHERE name LIKE '%الخدمات العامة%';
    SELECT id INTO v_team_social FROM tenant_taiz.teams WHERE name LIKE '%الاجتماعية%';
    SELECT id INTO v_team_commercial FROM tenant_taiz.teams WHERE name LIKE '%السجل التجاري%';

    -- Get priority IDs (Arabic names)
    SELECT id INTO v_high FROM tenant_taiz.ticket_priorities WHERE name = 'مرتفع';
    SELECT id INTO v_medium FROM tenant_taiz.ticket_priorities WHERE name = 'متوسط';
    SELECT id INTO v_low FROM tenant_taiz.ticket_priorities WHERE name = 'عادي';

    -- LOCAL GOV (4)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('تقديم شكوى أو تظلم', v_local_gov_id, v_team_local, v_high, 4, 24, 'local_gov'),
    ('رخصة بناء', v_local_gov_id, v_team_local, v_medium, 8, 48, 'local_gov'),
    ('رخصة مهنة', v_local_gov_id, v_team_local, v_medium, 4, 24, 'local_gov'),
    ('طلب مشروع تنموي', v_local_gov_id, v_team_local, v_low, 8, 72, 'local_gov');

    -- CIVIL AFFAIRS (4)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('استخراج البطاقة الشخصية', v_civil_id_id, v_team_civil, v_high, 4, 24, 'civil_id'),
    ('شهادة ميلاد', v_civil_id_id, v_team_civil, v_medium, 2, 8, 'civil_id'),
    ('شهادة وفاة', v_civil_id_id, v_team_civil, v_high, 1, 4, 'civil_id'),
    ('توثيق عقد زواج', v_civil_id_id, v_team_civil, v_medium, 4, 24, 'civil_id');

    -- PASSPORT (3)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('إصدار جواز سفر جديد', v_passport_id, v_team_passport, v_high, 8, 48, 'passport'),
    ('تجديد جواز سفر', v_passport_id, v_team_passport, v_medium, 8, 48, 'passport'),
    ('بدل فاقد أو تالف', v_passport_id, v_team_passport, v_high, 8, 72, 'passport');

    -- TRAFFIC (4)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('إصدار رخصة قيادة جديدة', v_traffic_id, v_team_traffic, v_medium, 4, 24, 'traffic'),
    ('تجديد رخصة قيادة', v_traffic_id, v_team_traffic, v_low, 2, 8, 'traffic'),
    ('ترقيم مركبة جديدة', v_traffic_id, v_team_traffic, v_medium, 8, 48, 'traffic'),
    ('استعلام عن مخالفات', v_traffic_id, v_team_traffic, v_low, 1, 4, 'traffic');

    -- TAX (3)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('استخراج البطاقة الضريبية', v_tax_id, v_team_tax, v_medium, 2, 8, 'tax'),
    ('تقديم الإقرار الضريبي', v_tax_id, v_team_tax, v_high, 4, 24, 'tax'),
    ('التخليص الجمركي', v_tax_id, v_team_tax, v_high, 8, 48, 'tax');

    -- UTILITIES (4)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('اشتراك كهرباء جديد', v_utilities_id, v_team_utilities, v_medium, 8, 72, 'utilities'),
    ('اشتراك مياه جديد', v_utilities_id, v_team_utilities, v_medium, 8, 48, 'utilities'),
    ('خط هاتف أو إنترنت', v_utilities_id, v_team_utilities, v_low, 8, 48, 'utilities'),
    ('خدمات بريدية', v_utilities_id, v_team_utilities, v_low, 4, 24, 'utilities');

    -- SOCIAL (3)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('توثيق شهادة تعليمية', v_social_id, v_team_social, v_medium, 8, 72, 'social'),
    ('ترخيص منشأة طبية', v_social_id, v_team_social, v_high, 24, 120, 'social'),
    ('تسجيل جمعية أهلية', v_social_id, v_team_social, v_low, 24, 240, 'social');

    -- COMMERCIAL (4)
    INSERT INTO tenant_taiz.ticket_categories (name, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('تسجيل منشأة فردية', v_commercial_id, v_team_commercial, v_medium, 8, 48, 'commercial'),
    ('تسجيل شركة محدودة', v_commercial_id, v_team_commercial, v_high, 24, 96, 'commercial'),
    ('تسجيل شركة مساهمة', v_commercial_id, v_team_commercial, v_high, 48, 168, 'commercial'),
    ('تجديد سجل تجاري', v_commercial_id, v_team_commercial, v_low, 4, 24, 'commercial');

    RAISE NOTICE 'All 29 subcategories created';
END $$;
```

### 8.6 Seed Service Catalog (29 Services)

> **Note:** Due to the size of this data, the service catalog seed SQL is provided in a separate file: `seed_service_catalog.sql`

Below are the key services - full SQL in separate file:

```sql
-- ===== SAMPLE: TRAFFIC SERVICES =====
INSERT INTO tenant_taiz.service_catalog
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar,
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours,
 workflow, category_id, is_active)
SELECT
    'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'إصدار رخصة قيادة جديدة',
    'استخراج رخصة قيادة جديدة للمركبات',
    '["بلوغ 18 سنة", "اجتياز الفحص الطبي", "اجتياز الامتحان العملي"]'::jsonb,
    '["البطاقة الشخصية", "4 صور 4×6", "شهادة فحص نظر"]'::jsonb,
    '2,050 ريال', 2050, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"الفحص الطبي"},{"step":3,"text":"اختبار القيادة"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'إصدار رخصة قيادة جديدة';

-- ===== SAMPLE: CIVIL AFFAIRS =====
INSERT INTO tenant_taiz.service_catalog
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar,
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours,
 workflow, category_id, is_active)
SELECT
    'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية',
    'استخراج البطاقة الشخصية',
    'إصدار بطاقة شخصية جديدة',
    '["بلوغ 16 سنة", "الجنسية اليمنية"]'::jsonb,
    '["شهادة ميلاد", "4 صور شخصية"]'::jsonb,
    '15,000 ريال', 15000, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الوثائق"},{"step":2,"text":"التحقق"},{"step":3,"text":"البصمة والتصوير"},{"step":4,"text":"الدفع"},{"step":5,"text":"الاستلام"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استخراج البطاقة الشخصية';
```

**Full Service Catalog seed data includes:**

| Section            | Services                              |
| ------------------ | ------------------------------------- |
| المرور والنقل      | 4 (رخصة قيادة، تجديد، ترقيم، مخالفات) |
| الأحوال المدنية    | 4 (بطاقة، ميلاد، وفاة، زواج)          |
| الجوازات           | 3 (إصدار، تجديد، بدل فاقد)            |
| الضرائب            | 3 (بطاقة ضريبية، إقرار، جمارك)        |
| الخدمات العامة     | 4 (كهرباء، مياه، اتصالات، بريد)       |
| الخدمات الاجتماعية | 3 (توثيق، ترخيص طبي، جمعيات)          |
| السجل التجاري      | 4 (فردية، محدودة، مساهمة، تجديد)      |
| الحكم المحلي       | 4 (شكوى، بناء، مهنة، مشروع)           |

---

## Testing Checklist

### Get tenant_taiz ID first

```sql
SELECT id, name, schema_name FROM public.tenants WHERE schema_name = 'tenant_taiz';
-- Save this ID for testing
```

### Table Verification

```sql
-- Verify tables exist
SELECT table_name FROM information_schema.tables
WHERE table_schema = 'tenant_taiz' AND table_name IN ('districts', 'service_catalog');

-- Verify new columns
SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'tenant_taiz' AND table_name = 'users' AND column_name = 'district_id';

SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'tenant_taiz' AND table_name = 'tickets' AND column_name IN ('district_id', 'service_catalog_id');

SELECT column_name, data_type FROM information_schema.columns
WHERE table_schema = 'tenant_taiz' AND table_name = 'ticket_categories'
AND column_name IN ('sla_response_hours', 'sla_resolution_hours', 'icon', 'section_code');
```

### Function Tests

```sql
-- Replace TENANT_ID with actual tenant_taiz ID

-- Test get_districts
SELECT * FROM public.get_districts('TENANT_ID', true);

-- Test create_district (should fail - duplicate)
SELECT * FROM public.create_district('TENANT_ID', 'test_district', 'اختبار', 'Test District');

-- Test search_service_catalog (empty initially)
SELECT * FROM public.search_service_catalog('TENANT_ID');

-- Test create_service_catalog_entry
SELECT * FROM public.create_service_catalog_entry(
    'TENANT_ID',
    'traffic',
    'المرور والنقل',
    'إصدار رخصة قيادة',
    'خدمة إصدار رخصة قيادة جديدة'
);
```

### SLA Override Test

```sql
-- 1. Get a category ID
SELECT id, name FROM tenant_taiz.ticket_categories LIMIT 1;

-- 2. Set category SLA (4hr response, 24hr resolution)
UPDATE tenant_taiz.ticket_categories
SET sla_response_hours = 4, sla_resolution_hours = 24
WHERE id = 'CATEGORY_ID';

-- 3. Get a priority ID (assume it has 8hr response)
SELECT id, name, response_time_hours FROM tenant_taiz.ticket_priorities LIMIT 1;

-- 4. Create a ticket - should get 4hr SLA from category, not 8hr from priority
-- (Test via your application or direct insert)
```

### Seed Data Verification

```sql
-- Verify all seed data counts
SELECT 'districts' as table_name, COUNT(*) as count FROM tenant_taiz.districts
UNION ALL SELECT 'priorities', COUNT(*) FROM tenant_taiz.ticket_priorities
UNION ALL SELECT 'teams', COUNT(*) FROM tenant_taiz.teams
UNION ALL SELECT 'categories_parent', COUNT(*) FROM tenant_taiz.ticket_categories WHERE parent_id IS NULL
UNION ALL SELECT 'categories_sub', COUNT(*) FROM tenant_taiz.ticket_categories WHERE parent_id IS NOT NULL
UNION ALL SELECT 'service_catalog', COUNT(*) FROM tenant_taiz.service_catalog;

-- Expected:
-- districts        | 23
-- priorities       | 4
-- teams           | 8
-- categories_parent| 8
-- categories_sub  | 29
-- service_catalog | 29

-- Verify category-team-SLA linkage
SELECT
    c.name as category,
    t.name as default_team,
    p.name as default_priority,
    c.sla_response_hours,
    c.sla_resolution_hours
FROM tenant_taiz.ticket_categories c
LEFT JOIN tenant_taiz.teams t ON c.default_team_id = t.id
LEFT JOIN tenant_taiz.ticket_priorities p ON c.default_priority_id = p.id
WHERE c.parent_id IS NOT NULL
ORDER BY c.section_code, c.name;

-- Verify service catalog linkage
SELECT
    s.service_name_ar,
    s.section_code,
    c.name as category_name,
    s.fees_amount,
    s.duration_hours
FROM tenant_taiz.service_catalog s
LEFT JOIN tenant_taiz.ticket_categories c ON s.category_id = c.id
ORDER BY s.section_code;
```

---

## Rollback Script (If Needed)

```sql
-- ============================================
-- ROLLBACK for tenant_taiz ONLY
-- Run in reverse order if rollback needed
-- ============================================

-- 1. Remove seed data (in dependency order)
DELETE FROM tenant_taiz.service_catalog;
DELETE FROM tenant_taiz.ticket_categories WHERE parent_id IS NOT NULL; -- subcategories first
DELETE FROM tenant_taiz.ticket_categories WHERE parent_id IS NULL;     -- then parents
DELETE FROM tenant_taiz.teams;
DELETE FROM tenant_taiz.ticket_priorities;
DELETE FROM tenant_taiz.districts;

-- 2. Drop new functions (only if not used by other tenants)
-- DROP FUNCTION IF EXISTS public.get_districts;
-- DROP FUNCTION IF EXISTS public.create_district;
-- DROP FUNCTION IF EXISTS public.search_service_catalog;
-- DROP FUNCTION IF EXISTS public.create_service_catalog_entry;
-- ... etc

-- 3. Remove new columns
ALTER TABLE tenant_taiz.ticket_categories DROP COLUMN IF EXISTS sla_response_hours;
ALTER TABLE tenant_taiz.ticket_categories DROP COLUMN IF EXISTS sla_resolution_hours;
ALTER TABLE tenant_taiz.ticket_categories DROP COLUMN IF EXISTS icon;
ALTER TABLE tenant_taiz.ticket_categories DROP COLUMN IF EXISTS section_code;
ALTER TABLE tenant_taiz.ticket_categories DROP COLUMN IF EXISTS default_team_id;
ALTER TABLE tenant_taiz.ticket_categories DROP COLUMN IF EXISTS default_priority_id;

ALTER TABLE tenant_taiz.tickets DROP COLUMN IF EXISTS district_id;
ALTER TABLE tenant_taiz.tickets DROP COLUMN IF EXISTS service_catalog_id;

ALTER TABLE tenant_taiz.users DROP COLUMN IF EXISTS district_id;

-- 4. Drop new tables
DROP TABLE IF EXISTS tenant_taiz.service_catalog;
DROP TABLE IF EXISTS tenant_taiz.districts;
```

---

## Summary

| Item                | Count | Target                                |
| ------------------- | ----- | ------------------------------------- |
| New Tables          | 2     | `tenant_taiz` only                    |
| Table Modifications | 3     | `tenant_taiz` only                    |
| New RPC Functions   | 9     | `public` schema (multi-tenant)        |
| Modified Functions  | 1     | `tenant_taiz.set_ticket_sla_deadline` |

### Seed Data Summary

| Table                        | Records | Description                          |
| ---------------------------- | ------- | ------------------------------------ |
| `districts`                  | 23      | Taiz governorate districts           |
| `ticket_priorities`          | 4       | urgent, high, medium, low            |
| `teams`                      | 8       | One team per service section         |
| `ticket_categories` (parent) | 8       | Main service sections                |
| `ticket_categories` (sub)    | 29      | Subcategories with SLA/team defaults |
| `service_catalog`            | 29      | Complete service definitions         |
| **Total**                    | **101** | Complete tenant setup                |

### Execution Order

1. Run Migrations 1-7 (schema changes)
2. Run Migration 8.1 (districts)
3. Run Migration 8.2 (priorities)
4. Run Migration 8.3 (teams)
5. Run Migration 8.4 (parent categories)
6. Run Migration 8.5 (subcategories with SLA)
7. Run `seed_service_catalog.sql` (complete service catalog)

---

_Document Version: 1.1 | Target: tenant_taiz | Updated: 2025-01-23_
