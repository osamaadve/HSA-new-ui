# Civil Services Integration - Update Specification

> **Generated:** 2026-01-23  
> **Based on:** Civil_Services_System_Design.md  
> **Status:** Implementation Ready  
> **Last Verified:** Schema analysis completed against `schema_export_tenants` and `schema_export_public`

---

## Executive Summary

This document specifies all database and application updates required to implement the Civil Services Integration system. The updates are organized by category: **New Tables**, **Table Modifications**, **New Functions**, **Function Modifications**, **New Indexes**, **UI Components**, and **Seed Data**.

---

## 1. New Tables (Tenant Schema)

### 1.1 `districts` - Administrative Districts Table

**Purpose:** Store governorate districts (مديريات) for location tagging on users and tickets.

```sql
CREATE TABLE tenant_{name}.districts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(50) UNIQUE NOT NULL,              -- 'jabal_habashy' (URL-safe)
    name_ar varchar(100) NOT NULL,                 -- 'جبل حبشي'
    name_en varchar(100) NOT NULL,                 -- 'Jabal Habashy'
    parent_district_id uuid REFERENCES districts(id),  -- For sub-districts
    district_type varchar(20) DEFAULT 'district',  -- 'governorate'|'district'|'subdistrict'
    display_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX idx_districts_active ON tenant_{name}.districts(is_active) WHERE is_active = true;
CREATE INDEX idx_districts_code ON tenant_{name}.districts(code);
CREATE INDEX idx_districts_parent ON tenant_{name}.districts(parent_district_id);
```

**Columns Summary:**

| Column               | Type         | Nullable | Description                             |
| -------------------- | ------------ | -------- | --------------------------------------- |
| `id`                 | uuid         | NO       | Primary key                             |
| `code`               | varchar(50)  | NO       | Unique URL-safe identifier              |
| `name_ar`            | varchar(100) | NO       | Arabic name                             |
| `name_en`            | varchar(100) | NO       | English name                            |
| `parent_district_id` | uuid         | YES      | FK to parent district                   |
| `district_type`      | varchar(20)  | NO       | Level: governorate/district/subdistrict |
| `display_order`      | integer      | NO       | Sort order in dropdowns                 |
| `is_active`          | boolean      | NO       | Soft delete flag                        |
| `created_at`         | timestamptz  | NO       | Creation timestamp                      |

---

### 1.2 `service_catalog` - Civil Services Reference Table

**Purpose:** Store all civil services with requirements, fees, procedures, and routing configuration.

```sql
CREATE TABLE tenant_{name}.service_catalog (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Classification
    section_code varchar(20) NOT NULL,             -- 'traffic', 'civil_id', etc.
    section_name_ar varchar(100) NOT NULL,         -- 'المرور والنقل'
    agency_name_ar varchar(200),                   -- 'الإدارة العامة للمرور'

    -- Service Details
    service_name_ar varchar(200) NOT NULL,         -- 'إصدار رخصة قيادة جديدة'
    description_ar text,                           -- Full description

    -- Requirements (stored as JSON arrays)
    conditions jsonb DEFAULT '[]'::jsonb,          -- ["بلوغ 18 سنة", ...]
    required_documents jsonb DEFAULT '[]'::jsonb,  -- ["البطاقة الشخصية", ...]

    -- Fees & Duration
    fees_text varchar(100),                        -- 'مجاني' or '2,050 ريال'
    fees_amount integer,                           -- 2050 (numeric for filtering)
    duration_text varchar(100),                    -- 'يوم واحد'
    duration_hours integer,                        -- 8 (for SLA calculation)

    -- Workflow Steps (ordered JSON array)
    workflow jsonb DEFAULT '[]'::jsonb,            -- [{"step":1,"text":"تقديم الطلب"},...]

    -- Linking to other entities
    category_id uuid REFERENCES ticket_categories(id),     -- Auto-routing
    knowledge_article_id uuid REFERENCES knowledge_articles(id),  -- AI/RAG

    -- Legal & Meta
    legal_reference text,                          -- 'قانون المرور رقم 46'
    display_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX idx_service_catalog_section ON tenant_{name}.service_catalog(section_code);
CREATE INDEX idx_service_catalog_category ON tenant_{name}.service_catalog(category_id);
CREATE INDEX idx_service_catalog_active ON tenant_{name}.service_catalog(is_active) WHERE is_active = true;
CREATE INDEX idx_service_catalog_name ON tenant_{name}.service_catalog USING gin(to_tsvector('arabic', service_name_ar));
```

**Columns Summary:**

| Column                 | Type         | Nullable | Description                       |
| ---------------------- | ------------ | -------- | --------------------------------- |
| `id`                   | uuid         | NO       | Primary key                       |
| `section_code`         | varchar(20)  | NO       | Service section code              |
| `section_name_ar`      | varchar(100) | NO       | Arabic section name               |
| `agency_name_ar`       | varchar(200) | YES      | Government agency name            |
| `service_name_ar`      | varchar(200) | NO       | Service title in Arabic           |
| `description_ar`       | text         | YES      | Full description                  |
| `conditions`           | jsonb        | NO       | Array of eligibility requirements |
| `required_documents`   | jsonb        | NO       | Array of required documents       |
| `fees_text`            | varchar(100) | YES      | Human-readable fee                |
| `fees_amount`          | integer      | YES      | Numeric fee for filtering         |
| `duration_text`        | varchar(100) | YES      | Human-readable duration           |
| `duration_hours`       | integer      | YES      | Duration in hours for SLA         |
| `workflow`             | jsonb        | NO       | Ordered array of procedure steps  |
| `category_id`          | uuid         | YES      | FK to ticket_categories           |
| `knowledge_article_id` | uuid         | YES      | FK to knowledge_articles          |
| `legal_reference`      | text         | YES      | Legal basis                       |
| `display_order`        | integer      | NO       | Sort order                        |
| `is_active`            | boolean      | NO       | Active flag                       |
| `created_at`           | timestamptz  | NO       | Creation timestamp                |
| `updated_at`           | timestamptz  | NO       | Update timestamp                  |

---

## 2. Table Modifications (Tenant Schema)

### 2.1 `users` Table - Add District Reference

**Current State:** No district_id column exists.

**Required Change:**

```sql
ALTER TABLE tenant_{name}.users
ADD COLUMN district_id uuid REFERENCES districts(id);

-- Add index for district-based queries
CREATE INDEX idx_users_district ON tenant_{name}.users(district_id);
```

**Impact:**

- Customer registration flow needs to include district selection
- User profile display should show district
- District can be used for filtering and reporting

---

### 2.2 `tickets` Table - Add District and Service Reference

**Current State:** No district_id or service_catalog_id columns exist.

**Required Changes:**

```sql
ALTER TABLE tenant_{name}.tickets
ADD COLUMN district_id uuid REFERENCES districts(id),
ADD COLUMN service_catalog_id uuid REFERENCES service_catalog(id);

-- Indexes for filtering
CREATE INDEX idx_tickets_district ON tenant_{name}.tickets(district_id);
CREATE INDEX idx_tickets_service ON tenant_{name}.tickets(service_catalog_id);
```

**Impact:**

- Ticket creation can auto-inherit district from customer profile
- Tickets can be linked to specific civil services
- Manager dashboard can filter by district
- Reports can aggregate by district and service

---

### 2.3 `ticket_categories` Table - Add SLA Fields

**Current State (Verified):**

- `id` (uuid, PK)
- `name` (varchar 100)
- `description` (text)
- `parent_id` (uuid, FK to self)
- `is_active` (boolean)
- `created_at` (timestamptz)
- `default_priority_id` (uuid, FK to ticket_priorities)
- `default_team_id` (uuid, FK to teams)

**Missing Columns - Required Changes:**

```sql
ALTER TABLE tenant_{name}.ticket_categories
ADD COLUMN sla_response_hours integer,
ADD COLUMN sla_resolution_hours integer,
ADD COLUMN icon varchar(50),
ADD COLUMN section_code varchar(20);

-- Index for section-based filtering
CREATE INDEX idx_ticket_categories_section ON tenant_{name}.ticket_categories(section_code) WHERE section_code IS NOT NULL;
```

**New Columns:**

| Column                 | Type        | Nullable | Description                                                  |
| ---------------------- | ----------- | -------- | ------------------------------------------------------------ |
| `sla_response_hours`   | integer     | YES      | Override response SLA hours (takes precedence over priority) |
| `sla_resolution_hours` | integer     | YES      | Override resolution SLA hours                                |
| `icon`                 | varchar(50) | YES      | Emoji or icon identifier for UI                              |
| `section_code`         | varchar(20) | YES      | Link to service section (traffic, civil_id, etc.)            |

**Impact:**

- Categories can have custom SLA settings independent of priority
- UI can display section icons

---

## 3. New RPC Functions (Public Schema)

### 3.1 `create_service_catalog_entry`

**Purpose:** Create a new service catalog entry with proper tenant isolation.

```sql
CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(
    p_tenant_id uuid,
    p_section_code varchar,
    p_section_name_ar varchar,
    p_service_name_ar varchar,
    p_description_ar text DEFAULT NULL,
    p_conditions jsonb DEFAULT '[]'::jsonb,
    p_required_documents jsonb DEFAULT '[]'::jsonb,
    p_fees_text varchar DEFAULT NULL,
    p_fees_amount integer DEFAULT NULL,
    p_duration_text varchar DEFAULT NULL,
    p_duration_hours integer DEFAULT NULL,
    p_workflow jsonb DEFAULT '[]'::jsonb,
    p_agency_name_ar varchar DEFAULT NULL,
    p_legal_reference text DEFAULT NULL,
    p_category_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_service_id uuid;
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

---

### 3.2 `update_service_catalog_entry`

**Purpose:** Update an existing service catalog entry.

```sql
CREATE OR REPLACE FUNCTION public.update_service_catalog_entry(
    p_tenant_id uuid,
    p_service_id uuid,
    p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_updated_count integer;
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
            updated_at = now()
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

---

### 3.3 `search_service_catalog`

**Purpose:** Search and filter services with pagination.

```sql
CREATE OR REPLACE FUNCTION public.search_service_catalog(
    p_tenant_id uuid,
    p_search_text varchar DEFAULT NULL,
    p_section_code varchar DEFAULT NULL,
    p_is_active boolean DEFAULT true,
    p_limit integer DEFAULT 50,
    p_offset integer DEFAULT 0
)
RETURNS TABLE(
    id uuid,
    section_code varchar,
    section_name_ar varchar,
    service_name_ar varchar,
    description_ar text,
    fees_text varchar,
    fees_amount integer,
    duration_text varchar,
    category_id uuid,
    is_active boolean,
    total_count bigint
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

---

### 3.4 `get_service_catalog_by_id`

**Purpose:** Get full service details by ID.

```sql
CREATE OR REPLACE FUNCTION public.get_service_catalog_by_id(
    p_tenant_id uuid,
    p_service_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_result jsonb;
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

---

### 3.5 `get_districts`

**Purpose:** Get all districts for a tenant.

```sql
CREATE OR REPLACE FUNCTION public.get_districts(
    p_tenant_id uuid,
    p_active_only boolean DEFAULT true
)
RETURNS TABLE(
    id uuid,
    code varchar,
    name_ar varchar,
    name_en varchar,
    district_type varchar,
    parent_district_id uuid,
    display_order integer,
    is_active boolean
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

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

---

### 3.6 `create_district`

**Purpose:** Create a new district.

```sql
CREATE OR REPLACE FUNCTION public.create_district(
    p_tenant_id uuid,
    p_code varchar,
    p_name_ar varchar,
    p_name_en varchar,
    p_district_type varchar DEFAULT 'district',
    p_parent_district_id uuid DEFAULT NULL,
    p_display_order integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_district_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    EXECUTE format('
        INSERT INTO %I.districts (code, name_ar, name_en, district_type, parent_district_id, display_order)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    ', v_schema)
    INTO v_district_id
    USING p_code, p_name_ar, p_name_en, p_district_type, p_parent_district_id, p_display_order;

    RETURN jsonb_build_object('success', true, 'id', v_district_id);
EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'District code already exists');
WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

---

### 3.7 `generate_service_kb_article`

**Purpose:** Auto-generate knowledge article from service catalog entry.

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

    IF jsonb_array_length(v_service.conditions) > 0 THEN
        v_content := v_content || '## الشروط' || E'\n';
        SELECT v_content || string_agg('- ' || value::text, E'\n')
        INTO v_content
        FROM jsonb_array_elements_text(v_service.conditions);
        v_content := v_content || E'\n\n';
    END IF;

    IF jsonb_array_length(v_service.required_documents) > 0 THEN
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

    IF jsonb_array_length(v_service.workflow) > 0 THEN
        v_content := v_content || '## خطوات الإجراء' || E'\n';
        SELECT v_content || string_agg(
            (row_number() OVER())::text || '. ' || (value->>'text')::text, E'\n'
        )
        INTO v_content
        FROM jsonb_array_elements(v_service.workflow) value;
        v_content := v_content || E'\n\n';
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
        UPDATE %I.service_catalog SET knowledge_article_id = $1 WHERE id = $2
    ', v_schema)
    USING v_article_id, p_service_id;

    RETURN jsonb_build_object('success', true, 'article_id', v_article_id);
EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;
```

---

## 4. Function Modifications (Tenant Schema)

### 4.1 Ticket Creation Auto-Routing Enhancement

**Current:** Basic ticket creation with category-based team assignment.

**Required Enhancement:** Add service detection and district inheritance.

The existing ticket creation trigger/function should be enhanced to:

1. Auto-detect service from ticket subject/description
2. Inherit district from customer profile if not specified
3. Set `service_catalog_id` when service is detected
4. Use service's linked category for routing

---

## 5. Seed Data Requirements

### 5.1 Districts Seed (Taiz - 23 Districts)

```sql
INSERT INTO tenant_{name}.districts (code, name_ar, name_en, display_order) VALUES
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
('sharab_as_salam', 'شرعب السلام', 'Shara''b As Salam', 23);
```

### 5.2 Service Sections Reference

| Code         | Arabic             | English                 | Icon |
| ------------ | ------------------ | ----------------------- | ---- |
| `local_gov`  | الحكم المحلي       | Local Governance        | 🏛️   |
| `civil_id`   | الأحوال المدنية    | Civil Affairs           | 🪪    |
| `passport`   | الجوازات والهجرة   | Passports & Immigration | 🛂   |
| `traffic`    | المرور والنقل      | Traffic & Transport     | 🚗   |
| `tax`        | الضرائب والجمارك   | Tax & Customs           | 💰   |
| `utilities`  | الخدمات العامة     | Utilities               | ⚡   |
| `social`     | الخدمات الاجتماعية | Social Services         | 🏥   |
| `commercial` | السجل التجاري      | Commercial Registration | 🏢   |

---

## 6. UI Components Required

### 6.1 Admin Panel - New Tabs (Verified Path Structure)

**Existing tabs in `apps/admin/components/tenants/tabs/`:**

- `business-settings-tab.tsx`
- `escalation-settings-tab.tsx`
- `integrations-tab.tsx`
- `knowledge-base-tab.tsx`
- `landing-page-tab.tsx`
- `notification-settings-tab.tsx`
- `team-management-tab.tsx`
- `ticket-management-tab.tsx`
- `ticket-settings-tab.tsx`
- `user-management-tab.tsx`

**New Components Required:**

| Component                   | Location                              | Description           |
| --------------------------- | ------------------------------------- | --------------------- |
| `service-catalog-tab.tsx`   | `apps/admin/components/tenants/tabs/` | List/manage services  |
| `districts-tab.tsx`         | `apps/admin/components/tenants/tabs/` | List/manage districts |
| `create-service-modal.tsx`  | `apps/admin/components/tenants/`      | Add service dialog    |
| `edit-service-modal.tsx`    | `apps/admin/components/tenants/`      | Edit service dialog   |
| `create-district-modal.tsx` | `apps/admin/components/tenants/`      | Add district dialog   |
| `edit-district-modal.tsx`   | `apps/admin/components/tenants/`      | Edit district dialog  |

**Update Required in `apps/admin/app/tenants/[id]/page.tsx`:**

- Add imports for new tabs
- Add two new `TabsTrigger` entries: "كتالوج الخدمات" (services), "المديريات" (districts)
- Add corresponding `TabsContent` sections

### 6.2 Customer Portal - Updates

| Component         | Change Required                  |
| ----------------- | -------------------------------- |
| Registration Form | Add district dropdown selection  |
| Ticket Creation   | Add service selection (optional) |
| Profile Page      | Display/edit district            |

### 6.3 Support Portal - Updates

| Component         | Change Required            |
| ----------------- | -------------------------- |
| Ticket Detail     | Show linked service info   |
| Ticket List       | Add district filter column |
| Manager Dashboard | Add "By District" widget   |

---

## 7. API Routes Required

### 7.1 Existing API Route Pattern (Reference)

Location: `apps/admin/app/api/admin/tenants/[id]/`

Existing routes:

- `categories/route.ts` - Uses `admin_create_tenant_category`, `admin_get_tenant_categories`
- `priorities/route.ts` - Uses `admin_create_tenant_priority`, `admin_get_tenant_priorities`
- `teams/route.ts` - Uses `admin_create_tenant_team`, `admin_get_tenant_teams`
- `users/route.ts` - Uses `admin_create_tenant_user`

### 7.2 New API Endpoints Required

**Services Routes (Create: `apps/admin/app/api/admin/tenants/[id]/services/`):**

| Method | Route                                                           | RPC Function                     |
| ------ | --------------------------------------------------------------- | -------------------------------- |
| GET    | `/api/admin/tenants/[id]/services`                              | `admin_get_tenant_services`      |
| POST   | `/api/admin/tenants/[id]/services`                              | `admin_create_tenant_service`    |
| GET    | `/api/admin/tenants/[id]/services/[serviceId]`                  | `admin_get_tenant_service_by_id` |
| PUT    | `/api/admin/tenants/[id]/services/[serviceId]`                  | `admin_update_tenant_service`    |
| DELETE | `/api/admin/tenants/[id]/services/[serviceId]`                  | `admin_delete_tenant_service`    |
| POST   | `/api/admin/tenants/[id]/services/[serviceId]/generate-article` | `generate_service_kb_article`    |

**Districts Routes (Create: `apps/admin/app/api/admin/tenants/[id]/districts/`):**

| Method | Route                                            | RPC Function                     |
| ------ | ------------------------------------------------ | -------------------------------- |
| GET    | `/api/admin/tenants/[id]/districts`              | `admin_get_tenant_districts`     |
| POST   | `/api/admin/tenants/[id]/districts`              | `admin_create_tenant_district`   |
| PUT    | `/api/admin/tenants/[id]/districts/[districtId]` | `admin_update_tenant_district`   |
| DELETE | `/api/admin/tenants/[id]/districts/[districtId]` | `admin_delete_tenant_district`   |
| POST   | `/api/admin/tenants/[id]/districts/reorder`      | `admin_reorder_tenant_districts` |

---

## 8. Migration File Structure

### Recommended Migration Order

1. **Migration 1:** Create `districts` table + seed Taiz districts
2. **Migration 2:** Create `service_catalog` table
3. **Migration 3:** Add columns to `users` table (`district_id`)
4. **Migration 4:** Add columns to `tickets` table (`district_id`, `service_catalog_id`)
5. **Migration 5:** Add columns to `ticket_categories` table (SLA fields)
6. **Migration 6:** Create all RPC functions
7. **Migration 7:** Seed parent categories (8 sections)
8. **Migration 8:** Seed sample services

---

## 9. Implementation Checklist

### Phase 1: Database (2 days)

- [ ] Create `districts` table migration
- [ ] Create `service_catalog` table migration
- [ ] Alter `users` table - add `district_id`
- [ ] Alter `tickets` table - add `district_id`, `service_catalog_id`
- [ ] Alter `ticket_categories` table - add SLA fields
- [ ] Seed Taiz districts (23)
- [ ] Create RPC functions (7 functions)
- [ ] Test migrations on dev

### Phase 2: Knowledge Base (2 days)

- [ ] Parse service reference data
- [ ] Create service catalog entries (29+ services)
- [ ] Generate KB articles from services
- [ ] Create embeddings for RAG
- [ ] Test AI chat with service queries

### Phase 3: Categories (1 day)

- [ ] Create 8 parent categories
- [ ] Create ~29 subcategories
- [ ] Link categories to teams
- [ ] Set SLA configurations
- [ ] Link services to categories

### Phase 4: Admin UI (3 days)

- [ ] `ServiceCatalogTab` component
- [ ] `ServiceDialog` component
- [ ] `DistrictsTab` component
- [ ] `DistrictDialog` component
- [ ] API routes for services
- [ ] API routes for districts

### Phase 5: Testing (2 days)

- [ ] E2E: CRUD services
- [ ] E2E: AI chat integration
- [ ] E2E: Ticket auto-routing
- [ ] E2E: District filtering
- [ ] Performance testing

---

## 10. Success Metrics

| Metric               | Target                    |
| -------------------- | ------------------------- |
| Services imported    | 29+                       |
| Categories created   | 37 (8 parent + 29 sub)    |
| Districts seeded     | 23 (Taiz)                 |
| RAG accuracy         | >80% correct answers      |
| Auto-routing success | 100% for known services   |
| Admin UI response    | <500ms for all operations |

---

---

## 11. Existing Functions to Modify (Complete List)

### 11.1 Tenant Schema Functions

#### `set_ticket_sla_deadline()` - **CRITICAL**

**Trigger:** `tr_set_sla_deadline` (BEFORE INSERT on tickets)

**Current:** Gets SLA from `ticket_priorities` only

**Required Enhancement:**

```sql
-- First check category-level SLA override
SELECT sla_response_hours, sla_resolution_hours
INTO v_cat_response, v_cat_resolution
FROM tenant_{name}.ticket_categories WHERE id = NEW.category_id;

-- Use category if available, else priority
v_response_hours := COALESCE(v_cat_response, v_pri_response);
v_resolution_hours := COALESCE(v_cat_resolution, v_pri_resolution);
```

#### `reset_sla_on_reassignment()` - **HIGH**

Same category SLA override logic needed.

---

### 11.2 Public Admin Functions - Categories

| Function                          | Change Required                                                           |
| --------------------------------- | ------------------------------------------------------------------------- |
| `admin_create_tenant_category`    | Add: `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` |
| `admin_get_tenant_categories`     | Include new columns in SELECT                                             |
| `admin_get_tenant_category_by_id` | Include new columns                                                       |
| `admin_update_tenant_category`    | Handle new column updates                                                 |

---

### 11.3 Public Admin Functions - Tickets

| Function                        | Change Required                                                                |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `admin_create_tenant_ticket`    | Add: `district_id`, `service_catalog_id`; Auto-inherit district from requester |
| `admin_get_tenant_tickets`      | JOIN districts & service_catalog; Include district_name, service_name          |
| `admin_get_tenant_ticket_by_id` | Same JOINs as above                                                            |

---

### 11.4 Public Admin Functions - Users

| Function                   | Change Required                       |
| -------------------------- | ------------------------------------- |
| `admin_create_tenant_user` | Add: `district_id`                    |
| `admin_get_tenant_users`   | JOIN districts; Include district_name |

---

### 11.5 SLA Calculation

#### `calculate_sla_deadline` (public) - **HIGH**

**Add parameter:** `p_category_id uuid DEFAULT NULL`

Check category SLA first, then fall back to priority.

---

### 11.6 Functions Priority Summary

| Priority     | Functions                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Critical** | `set_ticket_sla_deadline`                                                                                                                           |
| **High**     | `reset_sla_on_reassignment`, `admin_create_tenant_category`, `admin_update_tenant_category`, `admin_create_tenant_ticket`, `calculate_sla_deadline` |
| **Medium**   | `admin_get_tenant_*` functions (categories, tickets, users)                                                                                         |

---

## 11.7 Additional RPC Functions - District/Service Awareness

The following functions query tickets/users and may benefit from district/service filtering for civil services reporting.

### Dashboard & Stats Functions (Optional Enhancement)

| Function                        | Purpose                    | Enhancement                       |
| ------------------------------- | -------------------------- | --------------------------------- |
| `get_manager_dashboard_stats`   | Manager dashboard overview | Add `tickets_by_district` count   |
| `get_ticket_trends`             | Ticket trend analysis      | Add optional `district_id` filter |
| `get_ticket_stats_comparison`   | Period comparison          | Add district breakdown            |
| `get_queue_stats`               | Queue monitoring           | Add district filter parameter     |
| `get_enhanced_team_performance` | Agent performance          | Include district distribution     |

### Ticket Listing Functions (Recommended Enhancement)

| Function                   | Current                 | Enhancement                                               |
| -------------------------- | ----------------------- | --------------------------------------------------------- |
| `list_agent_tickets`       | Lists tickets for agent | Add `district_name`, `service_name` in response           |
| `get_ticket`               | Single ticket detail    | Include `district`, `service_catalog` objects in response |
| `get_queue_tickets`        | Unassigned queue        | Add district filter, include district_name                |
| `get_customer_all_tickets` | Customer tickets        | Include district/service info                             |
| `check_similar_tickets`    | Duplicate detection     | Consider district in similarity                           |

### User Functions (Recommended Enhancement)

| Function                 | Current            | Enhancement                 |
| ------------------------ | ------------------ | --------------------------- |
| `get_user_by_id`         | User detail        | Include district info       |
| `get_user_with_team`     | User + team        | Include district_name       |
| `get_users_with_details` | Detailed user list | Join districts table        |
| `get_tenant_user`        | Tenant user detail | Include district assignment |

### AI/Chat Functions (Enhancement for RAG)

| Function                          | Purpose              | Enhancement                  |
| --------------------------------- | -------------------- | ---------------------------- |
| `get_categories_for_ai_context`   | AI category context  | Include service catalog data |
| `format_categories_for_ai_prompt` | AI prompt formatting | Add section_code, SLA info   |

### Sample Enhancement - `get_ticket` Response

**Current Response Structure:**

```json
{
  "id": "...",
  "subject": "...",
  "category": { "id": "...", "name": "..." },
  "priority": { "id": "...", "name": "...", "level": 2 }
}
```

**Enhanced Response Structure:**

````json
{
  "id": "...",
  "subject": "...",
  "category": {
    "id": "...",
    "name": "...",
    "section_code": "traffic",
    "sla_response_hours": 24
  },
  "priority": { "id": "...", "name": "...", "level": 2 },
  "district": { "id": "...", "name_ar": "المظفر", "code": "MUZ" },
  "service": {
    "id": "...",
    "service_name_ar": "رخصة قيادة",
    "section_code": "traffic"
  }
}
```

### Implementation Priority for Additional Functions

| Phase | Functions | Reason |
|-------|-----------|--------|
| **Phase 1** | `get_ticket`, `list_agent_tickets` | Core ticket viewing |
| **Phase 2** | `get_manager_dashboard_stats`, `get_queue_tickets` | Manager workflows |
| **Phase 3** | Stats/analytics functions | Reporting needs |
| **Phase 4** | AI context functions | RAG enhancement |

---

## 11.8 Schema Provisioning Functions - **CRITICAL**

These functions create/clone tenant schemas and must be updated to include new tables.

### `create_template_schema` - **MUST MODIFY**

**Location:** `public.create_template_schema(schema_name text)`

**Purpose:** Creates base schema structure for templates and new tenants.

**Add to function:**
```sql
-- Create districts table
EXECUTE format('
    CREATE TABLE %I.districts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(10) NOT NULL,
        name_ar VARCHAR(100) NOT NULL,
        name_en VARCHAR(100),
        display_order INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
    )', schema_name);

-- Create service_catalog table
EXECUTE format('
    CREATE TABLE %I.service_catalog (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        service_code VARCHAR(20),
        service_name_ar VARCHAR(200) NOT NULL,
        service_name_en VARCHAR(200),
        section_code VARCHAR(20),
        description TEXT,
        requirements JSONB DEFAULT ''[]'',
        fees JSONB DEFAULT ''[]'',
        processing_time VARCHAR(50),
        category_id UUID REFERENCES %I.ticket_categories(id),
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
    )', schema_name, schema_name);

-- Add columns to users table
EXECUTE format('
    ALTER TABLE %I.users ADD COLUMN district_id UUID REFERENCES %I.districts(id)
', schema_name, schema_name);

-- Add columns to tickets table
EXECUTE format('
    ALTER TABLE %I.tickets
    ADD COLUMN district_id UUID REFERENCES %I.districts(id),
    ADD COLUMN service_catalog_id UUID REFERENCES %I.service_catalog(id)
', schema_name, schema_name, schema_name);

-- Add SLA columns to ticket_categories
EXECUTE format('
    ALTER TABLE %I.ticket_categories
    ADD COLUMN sla_response_hours INTEGER,
    ADD COLUMN sla_resolution_hours INTEGER,
    ADD COLUMN icon VARCHAR(50),
    ADD COLUMN section_code VARCHAR(20)
', schema_name);
````

### `clone_schema` - **MUST MODIFY**

**Location:** `public.clone_schema(source_schema, target_schema, include_data, data_tables)`

**Current Default:** `data_tables DEFAULT ARRAY['ticket_priorities', 'ticket_categories']`

**New Default:** Add `districts` to cloned data tables:

```sql
data_tables text[] DEFAULT ARRAY['ticket_priorities', 'ticket_categories', 'districts']
```

### `sync_template_to_current_schema` - **MUST MODIFY**

**Purpose:** Syncs schema changes to existing tenant schemas.

**Add migration logic for existing tenants:**

```sql
-- Check and add districts table if not exists
IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = target_schema AND table_name = 'districts'
) THEN
    -- Create districts table
    EXECUTE format('CREATE TABLE %I.districts ...', target_schema);
    RAISE NOTICE 'Created districts table for schema: %', target_schema;
END IF;

-- Check and add service_catalog table if not exists
-- Similar pattern...

-- Add missing columns to users if not exist
IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = target_schema
    AND table_name = 'users'
    AND column_name = 'district_id'
) THEN
    EXECUTE format('ALTER TABLE %I.users ADD COLUMN district_id UUID REFERENCES %I.districts(id)', target_schema, target_schema);
END IF;
```

### Other Affected Provisioning Functions

| Function                       | Change Required                       |
| ------------------------------ | ------------------------------------- |
| `create_tenant_with_schema`    | Call updated `create_template_schema` |
| `validate_tenant_provisioning` | Add validation for new tables         |
| `cleanup_failed_provisioning`  | Handle new tables in cleanup          |

---

## 11.9 Major Ticket Listing Functions

### `list_tickets` - **IMPORTANT**

**Current Return Table:** Does not include district/service

**Enhancement:**

```sql
-- Add to RETURNS TABLE:
district_id uuid,
district_name character varying,
service_catalog_id uuid,
service_name character varying,

-- Add to SELECT:
t.district_id,
d.name_ar as district_name,
t.service_catalog_id,
sc.service_name_ar as service_name,

-- Add JOINs:
LEFT JOIN %I.districts d ON t.district_id = d.id
LEFT JOIN %I.service_catalog sc ON t.service_catalog_id = sc.id
```

### `list_ticket_categories` - **MODIFY**

**Add to SELECT:**

```sql
c.sla_response_hours,
c.sla_resolution_hours,
c.icon,
c.section_code
```

### `list_tenant_users` - **MODIFY**

**Add to RETURNS TABLE and SELECT:**

```sql
district_id uuid,
district_name character varying,

-- JOIN:
LEFT JOIN %I.districts d ON u.district_id = d.id
```

### `create_ticket` (Customer Portal) - **MODIFY**

**Add parameter:** `p_district_id uuid DEFAULT NULL`

**Auto-inherit district if not provided:**

```sql
IF p_district_id IS NULL THEN
    EXECUTE format('SELECT district_id FROM %I.users WHERE id = $1', v_schema)
    INTO v_district_id USING p_requester_id;
END IF;
```

---

## 11.10 Update Functions - Support District/Service Fields

### User Update Functions

| Function                   | Change Required                                                  |
| -------------------------- | ---------------------------------------------------------------- |
| `update_tenant_user`       | Add `district_id` to allowed update fields in SET clause         |
| `admin_update_tenant_user` | Add `IF user_data ? 'district_id'` handling for district updates |

**Enhancement for `admin_update_tenant_user`:**

```sql
IF user_data ? 'district_id' THEN
    IF user_data->>'district_id' IS NULL OR user_data->>'district_id' = 'null' THEN
        set_clauses := array_append(set_clauses, 'district_id = NULL');
    ELSE
        set_clauses := array_append(set_clauses, FORMAT('district_id = %L::UUID', user_data->>'district_id'));
    END IF;
END IF;
```

### Ticket Update Functions

| Function                     | Change Required                                             |
| ---------------------------- | ----------------------------------------------------------- |
| `update_ticket`              | Add `district_id`, `service_catalog_id` to SET clause       |
| `admin_update_tenant_ticket` | Add handling for district_id, service_catalog_id in updates |

**Enhancement for `admin_update_tenant_ticket`:**

```sql
IF ticket_data ? 'district_id' THEN
    set_clauses := array_append(set_clauses, FORMAT('district_id = %L::UUID', ticket_data->>'district_id'));
END IF;

IF ticket_data ? 'service_catalog_id' THEN
    set_clauses := array_append(set_clauses, FORMAT('service_catalog_id = %L::UUID', ticket_data->>'service_catalog_id'));
END IF;
```

### Assignment Functions (Optional Enhancement)

| Function               | Enhancement                                 |
| ---------------------- | ------------------------------------------- |
| `assign_ticket`        | Could add district-based team matching      |
| `list_eligible_agents` | Could filter by agents assigned to district |

---

## 11.11 Complete Function Modification Summary

### By Priority

| Priority         | Count | Functions                                                                                                                                                                                                                                 |
| ---------------- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Critical**     | 4     | `create_template_schema`, `clone_schema`, `sync_template_to_current_schema`, `set_ticket_sla_deadline`                                                                                                                                    |
| **High**         | 8     | `admin_create_tenant_category`, `admin_update_tenant_category`, `admin_create_tenant_ticket`, `admin_update_tenant_ticket`, `admin_create_tenant_user`, `admin_update_tenant_user`, `reset_sla_on_reassignment`, `calculate_sla_deadline` |
| **Medium**       | 10    | `list_tickets`, `list_ticket_categories`, `list_tenant_users`, `create_ticket`, `update_ticket`, `update_tenant_user`, `get_ticket`, `list_agent_tickets`, `get_queue_tickets`, `get_customer_all_tickets`                                |
| **Low/Optional** | 15+   | Dashboard stats, user detail functions, AI context functions, assignment functions                                                                                                                                                        |

### By Category

| Category                  | Functions                                                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Schema Infrastructure** | `create_template_schema`, `clone_schema`, `sync_template_to_current_schema`, `create_tenant_with_schema`, `validate_tenant_provisioning`                                                          |
| **SLA/Trigger Functions** | `set_ticket_sla_deadline`, `reset_sla_on_reassignment`, `calculate_sla_deadline`, `calculate_business_hours_deadline`                                                                             |
| **Category Management**   | `admin_create_tenant_category`, `admin_update_tenant_category`, `admin_get_tenant_categories`, `admin_get_tenant_category_by_id`, `list_ticket_categories`                                        |
| **Ticket Management**     | `admin_create_tenant_ticket`, `admin_update_tenant_ticket`, `create_ticket`, `update_ticket`, `list_tickets`, `get_ticket`, `list_agent_tickets`, `get_queue_tickets`, `get_customer_all_tickets` |
| **User Management**       | `admin_create_tenant_user`, `admin_update_tenant_user`, `update_tenant_user`, `list_tenant_users`, `get_user_by_id`, `get_user_with_team`, `get_users_with_details`, `get_tenant_user`            |
| **Dashboard/Stats**       | `get_manager_dashboard_stats`, `get_ticket_trends`, `get_ticket_stats_comparison`, `get_queue_stats`, `get_enhanced_team_performance`                                                             |
| **AI/Chat**               | `get_categories_for_ai_context`, `format_categories_for_ai_prompt`                                                                                                                                |

### Total Functions Requiring Updates: **37+**

---

## 11.12 Full-Stack Mapping: Function → API Route → UI Component

### Category Management Stack (Verified)

| RPC Function                      | API Route                                         | HTTP Method | UI Component                                                  | Changes Required                                                         |
| --------------------------------- | ------------------------------------------------- | ----------- | ------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `admin_get_tenant_categories`     | `/api/admin/tenants/[id]/categories`              | GET         | `ticket-settings-tab.tsx`, `hierarchical-categories-view.tsx` | Return new SLA/section fields                                            |
| `admin_create_tenant_category`    | `/api/admin/tenants/[id]/categories`              | POST        | `create-category-modal.tsx`                                   | Add `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` |
| `admin_get_tenant_category_by_id` | `/api/admin/tenants/[id]/categories/[categoryId]` | GET         | `edit-category-modal.tsx` (fetch)                             | Return new SLA/section fields                                            |
| `admin_update_tenant_category`    | `/api/admin/tenants/[id]/categories/[categoryId]` | PATCH       | `edit-category-modal.tsx`                                     | Add SLA fields to updateCategorySchema                                   |
| `admin_delete_tenant_category`    | `/api/admin/tenants/[id]/categories/[categoryId]` | DELETE      | `ticket-settings-tab.tsx` (delete action)                     | No changes needed                                                        |

**Route Update Example (`categories/route.ts`):**

```typescript
const createCategorySchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().optional(),
  parent_id: z.string().uuid().optional().nullable(),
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

**UI Update Example (`create-category-modal.tsx`):**

```tsx
// Add to form fields
<FormField name="sla_response_hours" label="SLA Response (Hours)" type="number" />
<FormField name="sla_resolution_hours" label="SLA Resolution (Hours)" type="number" />
<Select name="section_code" options={SECTION_CODES} label="Service Section" />
<IconPicker name="icon" label="Category Icon" />
```

---

### User Management Stack (Verified)

| RPC Function                  | API Route                                | HTTP Method | UI Component                              | Changes Required                                           |
| ----------------------------- | ---------------------------------------- | ----------- | ----------------------------------------- | ---------------------------------------------------------- |
| `admin_get_tenant_users`      | `/api/admin/tenants/[id]/users`          | GET         | `user-management-tab.tsx`                 | Return `district_id`, `district_name`; Add district filter |
| `admin_create_tenant_user`    | `/api/admin/tenants/[id]/users`          | POST        | `create-user-modal.tsx`                   | Add `district_id` to createUserSchema                      |
| `admin_get_tenant_user_by_id` | `/api/admin/tenants/[id]/users/[userId]` | GET         | `edit-user-modal.tsx` (fetch)             | Return district info                                       |
| `admin_update_tenant_user`    | `/api/admin/tenants/[id]/users/[userId]` | PATCH       | `edit-user-modal.tsx`                     | Add `district_id` to updateUserSchema                      |
| `admin_delete_tenant_user`    | `/api/admin/tenants/[id]/users/[userId]` | DELETE      | `user-management-tab.tsx` (delete action) | No changes needed                                          |

**Route Update Example (`users/route.ts`):**

```typescript
const createUserSchema = z.object({
  email: z.string().email(),
  full_name: z.string().min(1).max(255).optional(),
  role: z.enum(["customer", "support_agent", "support_manager"]),
  team_id: z.string().uuid().optional().nullable(),
  // NEW FIELD
  district_id: z.string().uuid().optional().nullable(),
});
```

**UI Update Example (`create-user-modal.tsx`):**

```tsx
// Add district selector
<DistrictSelect
  name="district_id"
  label="المديرية (District)"
  tenantId={tenantId}
/>
```

---

### Ticket Management Stack (Verified)

| RPC Function                    | API Route                                    | HTTP Method | UI Component                                | Changes Required                                                                         |
| ------------------------------- | -------------------------------------------- | ----------- | ------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `admin_get_tenant_tickets`      | `/api/admin/tenants/[id]/tickets`            | GET         | `ticket-management-tab.tsx`                 | Return `district_id`, `district_name`, `service_catalog_id`, `service_name`; Add filters |
| `admin_create_tenant_ticket`    | `/api/admin/tenants/[id]/tickets`            | POST        | `create-ticket-modal.tsx`                   | Add `district_id`, `service_catalog_id` to createTicketSchema                            |
| `admin_get_tenant_ticket_by_id` | `/api/admin/tenants/[id]/tickets/[ticketId]` | GET         | `ticket-detail-view.tsx`                    | Return district/service objects in response                                              |
| `admin_update_tenant_ticket`    | `/api/admin/tenants/[id]/tickets/[ticketId]` | PATCH       | `edit-ticket-modal.tsx`                     | Add `district_id`, `service_catalog_id` to updateTicketSchema                            |
| `admin_delete_tenant_ticket`    | `/api/admin/tenants/[id]/tickets/[ticketId]` | DELETE      | `ticket-management-tab.tsx` (delete action) | No changes needed                                                                        |

**Route Update Example (`tickets/route.ts`):**

```typescript
const createTicketSchema = z.object({
  subject: z.string().min(3).max(255),
  description: z.string().optional(),
  category_id: z.string().uuid().optional().nullable(),
  priority_id: z.string().uuid().optional().nullable(),
  // NEW FIELDS
  district_id: z.string().uuid().optional().nullable(),
  service_catalog_id: z.string().uuid().optional().nullable(),
});
```

---

### NEW Routes Required (Districts & Services) - To Be Created

#### Districts Routes (NEW)

| RPC Function                 | API Route                                        | HTTP Method | UI Component                        | Notes                                     |
| ---------------------------- | ------------------------------------------------ | ----------- | ----------------------------------- | ----------------------------------------- |
| `admin_get_tenant_districts` | `/api/admin/tenants/[id]/districts`              | GET         | `districts-tab.tsx`                 | List all districts, support search/filter |
| `admin_create_district`      | `/api/admin/tenants/[id]/districts`              | POST        | `create-district-modal.tsx`         | Create new district                       |
| `admin_get_district_by_id`   | `/api/admin/tenants/[id]/districts/[districtId]` | GET         | `edit-district-modal.tsx` (fetch)   | Get single district                       |
| `admin_update_district`      | `/api/admin/tenants/[id]/districts/[districtId]` | PATCH       | `edit-district-modal.tsx`           | Update district                           |
| `admin_delete_district`      | `/api/admin/tenants/[id]/districts/[districtId]` | DELETE      | `districts-tab.tsx` (delete action) | Delete district                           |

#### Service Catalog Routes (NEW)

| RPC Function                   | API Route                                      | HTTP Method | UI Component                              | Notes                |
| ------------------------------ | ---------------------------------------------- | ----------- | ----------------------------------------- | -------------------- |
| `search_service_catalog`       | `/api/admin/tenants/[id]/services`             | GET         | `service-catalog-tab.tsx`                 | List/search services |
| `create_service_catalog_entry` | `/api/admin/tenants/[id]/services`             | POST        | `create-service-modal.tsx`                | Create new service   |
| `get_service_catalog_entry`    | `/api/admin/tenants/[id]/services/[serviceId]` | GET         | `edit-service-modal.tsx` (fetch)          | Get single service   |
| `update_service_catalog_entry` | `/api/admin/tenants/[id]/services/[serviceId]` | PATCH       | `edit-service-modal.tsx`                  | Update service       |
| `delete_service_catalog_entry` | `/api/admin/tenants/[id]/services/[serviceId]` | DELETE      | `service-catalog-tab.tsx` (delete action) | Delete service       |

---

### Complete New Files Required

**API Routes (8 files):**

```
apps/admin/app/api/admin/tenants/[id]/districts/route.ts          # GET, POST
apps/admin/app/api/admin/tenants/[id]/districts/[districtId]/route.ts  # GET, PATCH, DELETE
apps/admin/app/api/admin/tenants/[id]/services/route.ts           # GET, POST
apps/admin/app/api/admin/tenants/[id]/services/[serviceId]/route.ts    # GET, PATCH, DELETE
```

**UI Components (6 files):**

```
apps/admin/components/tenants/tabs/districts-tab.tsx
apps/admin/components/tenants/tabs/service-catalog-tab.tsx
apps/admin/components/tenants/create-district-modal.tsx
apps/admin/components/tenants/edit-district-modal.tsx
apps/admin/components/tenants/create-service-modal.tsx
apps/admin/components/tenants/edit-service-modal.tsx
```

**Shared Components (2 files):**

```
apps/admin/components/tenants/district-select.tsx    # Reusable district dropdown
apps/admin/components/tenants/service-select.tsx     # Reusable service dropdown
```

---

### Existing Files Requiring Modification

| File                                                                     | Type      | Changes                            |
| ------------------------------------------------------------------------ | --------- | ---------------------------------- |
| `apps/admin/app/tenants/[id]/page.tsx`                                   | Page      | Add Districts and Services tabs    |
| `apps/admin/components/tenants/tabs/ticket-settings-tab.tsx`             | Component | Add SLA fields to category display |
| `apps/admin/components/tenants/hierarchical-categories-view.tsx`         | Component | Show SLA/section info              |
| `apps/admin/components/tenants/create-category-modal.tsx`                | Component | Add SLA fields                     |
| `apps/admin/components/tenants/edit-category-modal.tsx`                  | Component | Add SLA fields                     |
| `apps/admin/components/tenants/create-user-modal.tsx`                    | Component | Add district selector              |
| `apps/admin/components/tenants/edit-user-modal.tsx`                      | Component | Add district selector              |
| `apps/admin/components/tenants/tabs/user-management-tab.tsx`             | Component | Show district column               |
| `apps/admin/components/tenants/create-ticket-modal.tsx`                  | Component | Add district/service               |
| `apps/admin/components/tenants/edit-ticket-modal.tsx`                    | Component | Add district/service               |
| `apps/admin/components/tenants/tabs/ticket-management-tab.tsx`           | Component | Show district/service columns      |
| `apps/admin/components/tenants/ticket-detail-view.tsx`                   | Component | Show district/service info         |
| `apps/admin/app/api/admin/tenants/[id]/categories/route.ts`              | Route     | Add SLA fields to schema           |
| `apps/admin/app/api/admin/tenants/[id]/categories/[categoryId]/route.ts` | Route     | Add SLA fields                     |
| `apps/admin/app/api/admin/tenants/[id]/users/route.ts`                   | Route     | Add district_id                    |
| `apps/admin/app/api/admin/tenants/[id]/users/[userId]/route.ts`          | Route     | Add district_id                    |
| `apps/admin/app/api/admin/tenants/[id]/tickets/route.ts`                 | Route     | Add district/service               |
| `apps/admin/app/api/admin/tenants/[id]/tickets/[ticketId]/route.ts`      | Route     | Add district/service               |

---

### Full-Stack Implementation Checklist

#### Phase 1: Database & Functions (Backend)

- [ ] Create migrations for new tables
- [ ] Create new RPC functions (districts, services)
- [ ] Modify existing RPC functions (37+ functions)

#### Phase 2: API Routes (Backend)

- [ ] Create 2 new route files for districts (`route.ts`, `[districtId]/route.ts`)
- [ ] Create 2 new route files for services (`route.ts`, `[serviceId]/route.ts`)
- [ ] Modify 6 existing route files (categories×2, users×2, tickets×2)
- [ ] Update zod validation schemas in all route files

#### Phase 3: UI Components (Frontend)

- [ ] Create 2 new tab components (`districts-tab.tsx`, `service-catalog-tab.tsx`)
- [ ] Create 4 new modal components (create/edit for districts and services)
- [ ] Create 2 shared selector components (`district-select.tsx`, `service-select.tsx`)
- [ ] Modify 12 existing UI components (see table above)
- [ ] Update tenant page with new tabs

#### Phase 4: Integration Testing

- [ ] Test district CRUD flow
- [ ] Test service catalog CRUD flow
- [ ] Test category with SLA fields
- [ ] Test user with district assignment
- [ ] Test ticket with district/service

---

## 12. Existing Triggers (No Changes Needed)

Verified compatible triggers on `tickets` table:

- `tr_auto_assign_escalated` - Auto-assign on escalation
- `tr_notify_on_escalation` - Send notifications
- `tr_reset_sla_on_reassignment` - Reset SLA on reassignment
- `tr_set_sla_deadline` - Set initial SLA (needs enhancement)
- `trigger_auto_cancel_transfer` - Cancel pending transfers
- `update_hotel_tickets_updated_at` - Timestamp update

---

## 13. Consistency Notes

### Naming Conventions (Follow Existing Patterns)

- **Tables:** Lowercase with underscores (`service_catalog`, `districts`)
- **Functions:** Prefix with `admin_` for system admin functions
- **Indexes:** `idx_{table}_{column}` pattern
- **Triggers:** `tr_{action}_{target}` or `trigger_{action}_{target}`

### Data Types Consistency

- Use `uuid` for all IDs (with `gen_random_uuid()` default)
- Use `timestamptz` for all timestamps
- Use `jsonb` for complex structured data (conditions, workflow, etc.)
- Use `boolean` with `DEFAULT true` for active flags

### API Response Format (Match Existing)

```json
{
  "success": true,
  "data": { ... },
  "error": null
}
```

---

_Document Version: 2.1 (Verified) | Generated: 2026-01-23 | Full-Stack Coverage: 37+ RPC Functions, 4 New Route Files, 6 Modified Route Files, 8 New UI Components, 12 Modified UI Components_
