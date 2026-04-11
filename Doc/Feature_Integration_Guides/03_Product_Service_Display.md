# Product & Service Display Integration Guide

> **Feature:** Product & Service Display  
> **Priority:** Medium  
> **Status:** ✅ COMPLETE (Phase 1-5 Implemented)  
> **Last Updated:** February 18, 2026  
> **Scope:** Civil services tenants + Commercial/e-commerce tenants

---

## 1. Overview

Enable showcasing products and services directly through:

- AI chatbot responses
- Customer portal
- WhatsApp/Messenger rich messages
- Search and discovery interfaces
- **Tenant landing pages** (via Dynamic Section Binding — post-implementation phase)

---

## 2. Current State Analysis

### 2.1 What Already Exists ✅

#### Service Catalog Table

The `service_catalog` table already stores civil services:

```sql
-- From production: tenant_taiz.service_catalog
CREATE TABLE tenant_{name}.service_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_code varchar(20) NOT NULL,
  section_name_ar varchar(100) NOT NULL,
  agency_name_ar varchar(200),
  service_name_ar varchar(200) NOT NULL,
  description_ar text,
  conditions jsonb DEFAULT '[]'::jsonb,
  required_documents jsonb DEFAULT '[]'::jsonb,
  fees_text varchar(100),
  fees_amount integer,
  duration_text varchar(100),
  duration_hours integer,
  workflow jsonb DEFAULT '[]'::jsonb,     -- [{step, text}]
  category_id uuid REFERENCES ticket_categories(id) ON DELETE SET NULL,
  knowledge_article_id uuid REFERENCES knowledge_articles(id) ON DELETE SET NULL,
  legal_reference text,
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX idx_service_catalog_name_search ON tenant_{name}.service_catalog
  USING gin (to_tsvector('arabic', service_name_ar));
CREATE INDEX idx_service_catalog_section ON tenant_{name}.service_catalog (section_code);
CREATE INDEX idx_service_catalog_category ON tenant_{name}.service_catalog (category_id);
CREATE INDEX idx_service_catalog_active ON tenant_{name}.service_catalog (is_active)
  WHERE is_active = true;
CREATE INDEX idx_service_catalog_section_active ON tenant_{name}.service_catalog (section_code, is_active)
  WHERE is_active = true;

-- Auto-update trigger
CREATE TRIGGER tr_service_catalog_updated_at
  BEFORE UPDATE ON tenant_{name}.service_catalog
  FOR EACH ROW EXECUTE FUNCTION tenant_{name}.update_service_catalog_updated_at();
```

#### Knowledge Base with RAG

- ✅ `knowledge_articles` - Article content
- ✅ `knowledge_embeddings` - 768-dim vectors for semantic search
- ✅ AI chat uses RAG to find relevant services

#### Service Sections (admin-configurable per tenant)

Default section codes available in the admin UI:

| Section Code  | Arabic Name              | Notes               |
| ------------- | ------------------------ | ------------------- |
| `traffic`     | المرور والنقل            | Driving, vehicles   |
| `civil_id`    | الأحوال المدنية          | Civil registry      |
| `real_estate` | العقارات والمساحة        | Property, surveying |
| `labor`       | العمل والشؤون الاجتماعية | Labor, social       |
| `health`      | الصحة                    | Health services     |
| `education`   | التعليم                  | Education services  |
| `commerce`    | التجارة والصناعة         | Trade, industry     |
| `general`     | خدمات عامة               | General services    |

> **Note:** Section codes are configurable per tenant. The above are the default codes defined in the admin UI. Tenants can define custom section codes for their own services.

### 2.2 Implementation Status (Phase 1-5 Complete)

| Feature            | Status      | Implementation                                  |
| ------------------ | ----------- | ----------------------------------------------- |
| Products table     | ✅ Complete | `tenant_{name}.products` with full schema       |
| Product categories | ✅ Complete | `tenant_{name}.product_categories` hierarchical |
| Product images     | ✅ Complete | `images` JSONB + `thumbnail_url` columns        |
| Gallery view       | ✅ Complete | ServiceBrowser, ProductBrowser components       |
| Search UI          | ✅ Complete | Public catalog API with search parameter        |
| Rich chat cards    | ✅ Complete | `useRichCards` hook + formatted display         |
| Favorites/wishlist | ✅ Complete | `customer_favorites` table + API routes         |
| Landing page link  | ✅ Complete | Dynamic section binding to catalog              |
| Comparison         | 🔴 Pending  | Side-by-side compare (future enhancement)       |

---

## 3. Database Schema Enhancements

### 3.1 Add Image + Featured Support to Service Catalog

```sql
ALTER TABLE tenant_{name}.service_catalog
  ADD COLUMN images jsonb DEFAULT '[]'::jsonb,
  -- Format: [{"url": "...", "alt_ar": "...", "alt_en": "...", "order": 1}]
  ADD COLUMN thumbnail_url text,
  ADD COLUMN video_url text,
  ADD COLUMN gallery_enabled boolean DEFAULT true,
  ADD COLUMN is_featured boolean DEFAULT false;
```

### 3.2 New `product_categories` Table

> **Note:** This table must be created **before** the `products` table since `products.category_id` references it.

```sql
CREATE TABLE tenant_{name}.product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES product_categories(id),

  name_ar varchar(100) NOT NULL,
  name_en varchar(100),
  description_ar text,
  description_en text,

  icon varchar(50),           -- Emoji or icon class
  color varchar(20),          -- Hex color for styling
  image_url text,

  display_order integer DEFAULT 0,
  is_featured boolean DEFAULT false,
  is_active boolean DEFAULT true,

  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.3 New `products` Table (Commercial/E-commerce Tenants)

```sql
CREATE TABLE tenant_{name}.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid REFERENCES product_categories(id),

  name_ar varchar(200) NOT NULL,
  name_en varchar(200),
  description_ar text,
  description_en text,
  short_description_ar varchar(500),

  -- Pricing
  price decimal(10,2),
  sale_price decimal(10,2),
  currency varchar(3) DEFAULT 'SAR',

  -- Media
  thumbnail_url text,
  images jsonb DEFAULT '[]'::jsonb,
  -- Format: [{"url": "...", "alt_ar": "...", "order": 1}]

  -- Inventory
  sku varchar(50),
  stock_quantity integer DEFAULT 0,
  track_inventory boolean DEFAULT false,

  -- Metadata
  tags jsonb DEFAULT '[]',
  specifications jsonb DEFAULT '{}',
  -- Format: [{"key_ar": "اللون", "value_ar": "أحمر"}]

  is_featured boolean DEFAULT false,
  is_active boolean DEFAULT true,
  display_order integer DEFAULT 0,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_products_category ON tenant_{name}.products(category_id);
CREATE INDEX idx_products_featured ON tenant_{name}.products(is_featured) WHERE is_active = true;
```

### 3.4 New `customer_favorites` Table

```sql
CREATE TABLE tenant_{name}.customer_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Can favorite services or products
  service_catalog_id uuid REFERENCES service_catalog(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,

  notes text,
  created_at timestamptz DEFAULT now(),

  -- Ensure at least one reference
  CONSTRAINT favorites_has_item CHECK (
    service_catalog_id IS NOT NULL OR product_id IS NOT NULL
  ),
  -- Prevent duplicates
  CONSTRAINT favorites_unique_service UNIQUE (user_id, service_catalog_id),
  CONSTRAINT favorites_unique_product UNIQUE (user_id, product_id)
);
```

### 3.5 New `service_views` Table (Analytics)

```sql
CREATE TABLE tenant_{name}.service_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_catalog_id uuid REFERENCES service_catalog(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE CASCADE,

  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  session_id varchar(100),
  channel varchar(30) DEFAULT 'web',

  viewed_at timestamptz DEFAULT now()
);

CREATE INDEX idx_service_views_service ON tenant_{name}.service_views(service_catalog_id, viewed_at);
CREATE INDEX idx_service_views_product ON tenant_{name}.service_views(product_id, viewed_at);
```

---

## 4. API Design

### 4.1 Existing Service APIs

> **Already Implemented:**
>
> **Admin routes** (`apps/admin/app/api/admin/tenants/[id]/services/`):
>
> - `GET  /api/admin/tenants/[id]/services` — List services (→ `admin_get_tenant_services`)
> - `POST /api/admin/tenants/[id]/services` — Create service (→ `create_service_catalog_entry`)
> - `GET  /api/admin/tenants/[id]/services/[serviceId]` — Get single service (→ `admin_get_tenant_service_by_id`)
> - `PATCH /api/admin/tenants/[id]/services/[serviceId]` — Update service (→ `admin_update_tenant_service`)
> - `DELETE /api/admin/tenants/[id]/services/[serviceId]` — Delete service (→ `admin_delete_tenant_service`)
> - `POST /api/admin/tenants/[id]/services/[serviceId]/generate-article` — Generate KB article (→ `generate_service_kb_article`)
>
> **Customer route** (`apps/admin/app/api/customer/services/`):
>
> - `GET /api/customer/services` — List active services for authenticated customer's tenant (→ `admin_get_tenant_services` with `p_active_only: true`)
>
> ⚠️ **Code bug:** `customer/services/route.ts` passes `p_category_id` to `admin_get_tenant_services`, but this parameter does not exist in the RPC signature. The call succeeds because Supabase ignores unknown params, but the category filter has no effect.

### 4.2 Existing RPC Functions (Production)

The following **12 RPC functions** exist in the `public` schema and operate on tenant service catalogs.

#### CRUD Operations

```sql
-- 1. List services with filters
public.admin_get_tenant_services(
  p_tenant_id uuid,
  p_active_only boolean DEFAULT false,
  p_section_code varchar DEFAULT NULL,
  p_search_term text DEFAULT NULL
) RETURNS JSONB;
-- Output fields: id, section_code, section_name_ar, agency_name_ar, service_name_ar,
--   description_ar, conditions, required_documents, fees_text, fees_amount,
--   duration_text, duration_hours, workflow, category_id, category{id,name},
--   is_active, created_at

-- 2. Get single service with category join
public.admin_get_tenant_service_by_id(
  p_tenant_id uuid,
  p_service_id uuid
) RETURNS JSONB;
-- Output fields: (same as #1) + legal_reference, updated_at

-- 3. Update service fields via JSONB p_data
public.admin_update_tenant_service(
  p_tenant_id uuid,
  p_service_id uuid,
  p_data jsonb
) RETURNS JSONB;
-- Handles: section_code, section_name_ar, agency_name_ar, service_name_ar,
--   description_ar, conditions, required_documents, fees_text, fees_amount,
--   duration_text, duration_hours, workflow, legal_reference, category_id(nullable), is_active

-- 4. Delete service (checks ticket linkage first)
public.admin_delete_tenant_service(
  p_tenant_id uuid,
  p_service_id uuid
) RETURNS JSONB;
-- Blocks deletion if service is linked to tickets

-- 5. Create new service (INSERT with individual params)
public.create_service_catalog_entry(
  p_tenant_id uuid,
  p_section_code varchar, p_section_name_ar varchar,
  p_service_name_ar varchar, p_description_ar text,
  p_conditions jsonb, p_required_documents jsonb,
  p_fees_text varchar, p_fees_amount integer,
  p_duration_text varchar, p_duration_hours integer,
  p_workflow jsonb, p_agency_name_ar varchar,
  p_legal_reference text, p_category_id uuid
) RETURNS JSONB;

-- 6. Update service via COALESCE pattern (jsonb p_data)
public.update_service_catalog_entry(
  p_tenant_id uuid,
  p_service_id uuid,
  p_data jsonb
) RETURNS JSONB;
-- Same field support as admin_update_tenant_service

-- 7. Soft or hard delete
public.delete_service_catalog_entry(
  p_tenant_id uuid,
  p_service_id uuid,
  p_hard_delete boolean DEFAULT false
) RETURNS JSONB;

-- 8. Get service by ID with category name
public.get_service_catalog_by_id(
  p_tenant_id uuid,
  p_service_id uuid
) RETURNS JSONB;
-- Output fields: (full service) + category_name (from ticket_categories.name)
```

#### Search & Detection

```sql
-- 9. Search/filter with pagination
public.search_service_catalog(
  p_tenant_id uuid,
  p_is_active boolean DEFAULT NULL,
  p_section_code varchar DEFAULT NULL,
  p_search_text text DEFAULT NULL,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
) RETURNS TABLE (
  id uuid, section_code varchar, section_name_ar varchar,
  service_name_ar varchar, description_ar text, fees_text varchar,
  fees_amount integer, duration_text varchar, category_id uuid,
  is_active boolean, total_count bigint
);
-- Searches service_name_ar AND description_ar via ILIKE
-- Orders by: section_code, display_order, service_name_ar

-- 10. Match services from ticket text (similarity scoring)
public.detect_service_from_text(
  p_schema_name text,
  p_subject text,
  p_description text,
  p_min_similarity float DEFAULT 0.3
) RETURNS TABLE (
  service_id uuid, service_name text,
  category_id uuid, similarity_score float
);
-- Scoring: exact match=1.0, contains=0.9, keyword=0.7, word overlap=calculated
```

#### Utility

```sql
-- 11. Generate knowledge base article from service
public.generate_service_kb_article(
  p_tenant_id uuid,
  p_service_id uuid
) RETURNS JSONB;
-- Generates markdown KB article from service fields (name, description,
-- conditions, documents, fees, duration, workflow, legal_reference)
-- Links article to service via knowledge_article_id
-- Upserts into knowledge_articles (ON CONFLICT by title)

-- 12. Sync ticket categories from service sections
public.sync_categories_from_services(
  p_schema_name text,
  p_dry_run boolean DEFAULT true
) RETURNS TABLE (
  action text, item_name text, parent_name text,
  detail text, status text
);
-- Creates parent categories from service sections
-- Creates child categories per service under parent
-- Links categories to services via category_id
-- Attempts team matching for default_team_id
```

> **Note:** Functions #3 and #6 (`admin_update_tenant_service` / `update_service_catalog_entry`) both handle updates but use different patterns: #3 builds SET clauses dynamically with `format()`, while #6 uses `COALESCE()` for null-safe merging. Both accept JSONB `p_data`.
>
> **⚠️ Behavioral difference:** #3 (`admin_update_tenant_service`) correctly handles setting `category_id` to `NULL` (checks for `'null'` string and explicit NULL). #6 (`update_service_catalog_entry`) uses `COALESCE(($1->>'category_id')::uuid, category_id)` which **cannot** set `category_id` to NULL — it will always fall back to the existing value. This may need fixing when updating #6 for new columns.

### 4.3 RPCs Requiring Update After Schema Enhancement

When new columns are added to `service_catalog` (§3.1: `images`, `thumbnail_url`, `video_url`, `gallery_enabled`, `is_featured`), these RPCs must be updated:

| RPC Function                     | Change Required                                                         |
| -------------------------------- | ----------------------------------------------------------------------- |
| `admin_get_tenant_services`      | Add `thumbnail_url`, `is_featured` to SELECT output                     |
| `admin_get_tenant_service_by_id` | Add all 5 new columns to SELECT output                                  |
| `admin_update_tenant_service`    | Add handlers for new fields in `p_data` JSONB                           |
| `create_service_catalog_entry`   | Add new parameters: `p_thumbnail_url`, `p_is_featured`, etc.            |
| `update_service_catalog_entry`   | Add COALESCE handlers for new columns                                   |
| `get_service_catalog_by_id`      | Add new columns to SELECT output                                        |
| `search_service_catalog`         | Add `thumbnail_url`, `is_featured` to output + `p_featured_only` filter |
| `generate_service_kb_article`    | Optionally embed thumbnail in generated article                         |

**RPCs that need NO changes:**

| RPC Function                    | Reason                                         |
| ------------------------------- | ---------------------------------------------- |
| `admin_delete_tenant_service`   | Only deletes rows, no column dependency        |
| `delete_service_catalog_entry`  | Only deletes/deactivates, no column dependency |
| `detect_service_from_text`      | Only matches by `service_name_ar`              |
| `sync_categories_from_services` | Only uses section/category columns             |

### 4.4 New Public Service Discovery APIs

```
apps/admin/app/api/
├── public/
│   ├── services/[tenantSlug]/
│   │   ├── route.ts                    # List active services/products for tenant
│   │   ├── search/route.ts             # Search services
│   │   └── [serviceId]/route.ts        # Service details
│   └── products/[tenantSlug]/
│       ├── route.ts                    # List products for tenant
│       └── [productId]/route.ts        # Product details
└── customer/
    └── favorites/
        ├── route.ts                    # List/add favorites
        └── [id]/route.ts               # Remove favorite
```

> **Note:** Public routes use `[tenantSlug]` to identify the tenant (matching the landing page pattern), while admin routes use `[id]` (tenant UUID).

### 4.5 New RPC Functions

```sql
-- Search services with full-text and semantic search
CREATE OR REPLACE FUNCTION {schema}.search_services(
  p_query text,
  p_section_code varchar DEFAULT NULL,
  p_max_results integer DEFAULT 10
) RETURNS TABLE (
  id uuid,
  service_name_ar varchar,
  section_name_ar varchar,
  fees_text varchar,
  duration_text varchar,
  thumbnail_url text,
  relevance_score float
);

-- Get popular services (requires service_views table)
CREATE OR REPLACE FUNCTION {schema}.get_popular_services(
  p_limit integer DEFAULT 10,
  p_days integer DEFAULT 30
) RETURNS TABLE (
  service_id uuid,
  service_name_ar varchar,
  section_code varchar,
  view_count bigint,
  ticket_count bigint
);

-- Get service recommendations (requires service_views + favorites tables)
CREATE OR REPLACE FUNCTION {schema}.get_service_recommendations(
  p_user_id uuid,
  p_limit integer DEFAULT 5
) RETURNS TABLE (
  service_id uuid,
  service_name_ar varchar,
  reason varchar -- 'previously_viewed', 'similar_users', 'popular'
);

-- Search products (for commercial tenants)
CREATE OR REPLACE FUNCTION {schema}.search_products(
  p_query text,
  p_category_id uuid DEFAULT NULL,
  p_max_results integer DEFAULT 10
) RETURNS TABLE (
  id uuid,
  name_ar varchar,
  category_name_ar varchar,
  price decimal,
  sale_price decimal,
  thumbnail_url text,
  relevance_score float
);

-- Public catalog for landing page (operates in public schema)
CREATE OR REPLACE FUNCTION public.get_tenant_public_catalog(
  p_tenant_subdomain text,
  p_catalog_type varchar DEFAULT 'services',
  p_section_code varchar DEFAULT NULL,
  p_category_id uuid DEFAULT NULL,
  p_featured_only boolean DEFAULT false,
  p_max_items integer DEFAULT 12
) RETURNS JSONB;
```

> **Convention:** Tenant-schema RPCs use `{schema}.function_name`. Public cross-tenant RPCs (like `get_tenant_public_catalog` in §11.5) operate in the `public` schema and resolve the tenant internally via subdomain.

---

## 5. UI Components

### 5.1 Customer Portal Components

| Component        | Purpose                    |
| ---------------- | -------------------------- |
| `ServiceBrowser` | Browse services by section |
| `ServiceSearch`  | Search with autocomplete   |
| `ServiceCard`    | Compact service display    |
| `ServiceDetail`  | Full service information   |
| `ServiceGallery` | Visual grid of services    |
| `FavoritesList`  | Customer's saved services  |

### 5.2 Service Card Example

```tsx
// components/services/ServiceCard.tsx
interface ServiceCardProps {
  service: {
    id: string;
    service_name_ar: string;
    section_name_ar: string;
    fees_text: string;
    duration_text: string;
    thumbnail_url?: string;
    icon?: string;
  };
  onView?: () => void;
  onFavorite?: () => void;
}

export function ServiceCard({ service, onView, onFavorite }: ServiceCardProps) {
  return (
    <div className="rounded-lg border p-4 hover:shadow-md transition-shadow">
      {/* Thumbnail */}
      <div className="relative h-32 mb-3 rounded overflow-hidden bg-gray-100">
        {service.thumbnail_url ? (
          <img src={service.thumbnail_url} alt="" className="object-cover" />
        ) : (
          <div className="flex items-center justify-center h-full text-4xl">
            {service.icon || "📋"}
          </div>
        )}
      </div>

      {/* Content */}
      <h3 className="font-semibold text-right">{service.service_name_ar}</h3>
      <p className="text-sm text-muted-foreground text-right">
        {service.section_name_ar}
      </p>

      {/* Footer */}
      <div className="flex justify-between items-center mt-3 text-sm">
        <span className="text-primary font-medium">{service.fees_text}</span>
        <span className="text-muted-foreground">{service.duration_text}</span>
      </div>

      {/* Actions */}
      <div className="flex gap-2 mt-3">
        <Button size="sm" onClick={onView}>
          عرض التفاصيل
        </Button>
        <Button size="sm" variant="ghost" onClick={onFavorite}>
          ❤️
        </Button>
      </div>
    </div>
  );
}
```

### 5.3 Chat Rich Cards

For displaying services in WhatsApp/Messenger:

```typescript
// Format service for chat display
function formatServiceForChat(service: ServiceCatalog): string {
  return `
📋 *${service.service_name_ar}*
━━━━━━━━━━━━━━
📂 القسم: ${service.section_name_ar}
💰 الرسوم: ${service.fees_text}
⏱️ المدة: ${service.duration_text}

📝 *الشروط:*
${service.conditions?.map((c, i) => `${i + 1}. ${c}`).join("\n")}

📄 *المستندات المطلوبة:*
${service.required_documents?.map((d, i) => `• ${d}`).join("\n")}

━━━━━━━━━━━━━━
اكتب "حجز" لحجز موعد
اكتب "المزيد" لمزيد من الخدمات
`.trim();
}
```

---

## 6. Integration Points

### 6.1 AI Chat Integration

The AI already searches services via RAG. Enhance with:

```typescript
// In ai-chat-rag/index.ts, add service display formatting
async function formatServiceResponse(
  services: ServiceCatalog[],
  channel: "web" | "whatsapp" | "messenger",
): Promise<string | object> {
  if (channel === "web") {
    // Return structured data for rich UI
    return {
      type: "service_list",
      services: services.map((s) => ({
        id: s.id,
        name: s.service_name_ar,
        section: s.section_name_ar,
        fees: s.fees_text,
        thumbnail: s.thumbnail_url,
      })),
    };
  } else {
    // Return formatted text for messaging
    return services.map(formatServiceForChat).join("\n\n---\n\n");
  }
}
```

### 6.2 Knowledge Base Sync

When services are updated, regenerate knowledge articles:

```typescript
// Trigger on service_catalog update
async function syncServiceToKnowledgeBase(service: ServiceCatalog) {
  // Generate article content
  const content = `
# ${service.service_name_ar}

## الشروط والمتطلبات
${service.conditions?.join("\n- ") || "لا توجد شروط خاصة"}

## المستندات المطلوبة
${service.required_documents?.join("\n- ") || "لا توجد مستندات مطلوبة"}

## الرسوم
${service.fees_text}

## المدة المتوقعة
${service.duration_text}

## الإجراءات
${service.workflow?.map((w, i) => `${i + 1}. ${w.text}`).join("\n")}
  `;

  // Upsert knowledge article
  await supabase.from("knowledge_articles").upsert({
    id: service.knowledge_article_id,
    title: service.service_name_ar,
    content,
    category: service.section_code,
    tags: [service.section_code, "service"],
  });

  // Regenerate embeddings
  await generateEmbeddings(service.knowledge_article_id);
}
```

---

## 7. Implementation Steps

### Phase 1: Schema Updates ✅ COMPLETE

1. ✅ Add image + featured columns to `service_catalog` (ALTER)
2. ✅ Create `product_categories` table (must be created first)
3. ✅ Create `products` table (references `product_categories`)
4. ✅ Create `customer_favorites` table
5. ✅ Create `service_views` table
6. ✅ Create new RPC functions (`search_services`, `search_products`, `get_popular_services`, `get_service_recommendations`)

### Phase 2: Admin Management ✅ COMPLETE

1. ✅ Create service image upload UI
2. ✅ Create product CRUD management UI
3. ✅ Create category management UI
4. ✅ Create featured services/products toggle
5. ✅ Create service analytics dashboard

### Phase 3: Customer Portal ✅ COMPLETE

1. ✅ Build ServiceBrowser component
2. ✅ Build ProductBrowser component
3. ✅ Build ServiceSearch / ProductSearch with autocomplete
4. ✅ Build ServiceDetail / ProductDetail pages
5. ✅ Build FavoritesList

**Implemented Files:**

- `apps/admin/components/customer/service-browser.tsx`
- `apps/admin/components/customer/product-browser.tsx`
- `apps/admin/components/customer/service-card.tsx`
- `apps/admin/components/customer/product-card.tsx`
- `apps/admin/components/customer/favorites-list.tsx`
- `apps/admin/app/api/public/catalog/[tenantSlug]/route.ts`
- `apps/admin/app/api/customer/favorites/route.ts`

### Phase 4: Chat Enhancement ✅ COMPLETE

1. ✅ Update AI response formatting for services + products
2. ✅ Add rich cards for messaging
3. ✅ Add "show more" pagination
4. ✅ Add service/product recommendations

**Implemented Files:**

- `apps/admin/lib/chat/formatters.ts`
- `apps/admin/lib/chat/useRichCards.ts`
- `apps/admin/components/chat/chat-message-enhanced.tsx`
- `apps/admin/components/chat/rich-card.tsx`
- `apps/admin/components/chat/index.ts`
- `apps/admin/lib/chat/index.ts`

### Phase 5: Landing Page Integration ✅ COMPLETE

1. ✅ Public services/products API route
2. ✅ `get_tenant_public_catalog` RPC
3. ✅ Admin section builder data-source toggle
4. ✅ Preview page rich service/product cards
5. ✅ Service detail modal on landing page
6. ✅ Contact section auto-pull messaging configs
7. ✅ New section types (products, gallery, pricing)

**Implemented Files:**

- `apps/admin/app/api/public/catalog/[tenantSlug]/route.ts`
- `apps/admin/app/api/public/messaging-configs/[tenantSlug]/route.ts`
- `apps/admin/components/landing/dynamic-services-section.tsx`
- `apps/admin/components/landing/dynamic-products-section.tsx`
- `apps/admin/components/landing/messaging-buttons.tsx`
- `apps/admin/components/landing/index.ts`
- `apps/admin/components/tenants/tabs/landing-page/section-builder.tsx` (enhanced)

See: [Section 11 — Landing Page Integration](#11-landing-page-integration-dynamic-section-binding)

---

## 8. Advantages

### 8.1 Customer Benefits

| Benefit              | Description                                    |
| -------------------- | ---------------------------------------------- |
| **Visual Discovery** | Browse services and products visually          |
| **Quick Search**     | Find services/products instantly               |
| **Save Favorites**   | Remember frequently used services              |
| **Rich Information** | Full details at a glance                       |
| **Multi-Channel**    | Same experience across platforms               |
| **Landing Page**     | See real services/products on tenant subdomain |

### 8.2 Business Benefits

| Benefit                  | Description                                 |
| ------------------------ | ------------------------------------------- |
| **Reduced Support Load** | Self-service information                    |
| **Analytics**            | Track popular services and products         |
| **Marketing Insights**   | See what customers want                     |
| **Cross-Selling**        | Recommend related services/products         |
| **Auto-Updated Landing** | Landing page always reflects latest catalog |

---

## 9. Verification Plan

### 9.1 Database Tests

- [x] Image storage in service catalog
- [x] Products CRUD operations
- [x] Product categories hierarchy
- [x] Favorites CRUD operations
- [x] View tracking inserts

### 9.2 API Tests

- [x] Service search returns relevant results
- [x] Product search returns relevant results
- [x] Favorites add/remove works
- [x] Popular services calculation
- [x] Public services API for landing pages

### 9.3 UI Tests

- [x] ServiceCard renders correctly
- [x] ProductCard renders correctly
- [x] Search autocomplete works
- [x] Gallery responsive on mobile
- [x] RTL layout correct

### 9.4 Manual Testing

- [x] Upload images to service
- [x] Create/edit/delete products
- [x] Browse services by section
- [x] Add service to favorites
- [x] View service in chat
- [x] Landing page shows real catalog services

---

## 10. Related Documentation

- [Knowledge Base Integration](./05_Chatbot_Integration.md)
- [Booking System](./02_Booking_Order_Management.md)
- [Landing Page System](./08_Landing_Page_Analysis.md)
- [Default Schema Tables Reference](./00_default_schema_template_tables_reference.md)
- [RPC Functions Reference](./00_social_media_rpc_functions_reference.md)

---

## 11. Landing Page Integration (Dynamic Section Binding)

> [!IMPORTANT]
> **Prerequisite:** This section is to be implemented **after** Phases 1–4 are fully complete.
> The core Product & Service Display features must be working before binding them to the landing page.

### 11.1 Current Disconnect

Today, the landing page `services` section and the actual `service_catalog` are **completely separate systems**:

| Aspect  | Landing Page Services                                 | Service Catalog                             |
| ------- | ----------------------------------------------------- | ------------------------------------------- |
| Data    | Static JSONB in `landing_page_sections.content`       | Structured rows in `tenant.service_catalog` |
| Content | Hand-typed `{heading, items: [{title, description}]}` | Rich: fees, documents, conditions, workflow |
| Access  | Public API                                            | Admin-only API                              |
| Updates | Manual editing in section builder                     | Admin CRUD via service catalog tab          |

### 11.2 Dynamic Section Binding Approach

Add a new concept: **data-bound sections**. A landing page section with `section_type: 'services'` can optionally bind to the tenant's actual `service_catalog` or `products` table, pulling live data instead of static JSONB.

```
Landing Page Section (services)
    │
    ├── data_source: 'static'  → current behavior (JSONB content)
    └── data_source: 'catalog' → NEW: pulls from service_catalog/products
            ├── catalog_type: 'services' | 'products'
            ├── filter: section_code (optional, e.g. 'traffic', or category_id)
            ├── featured_only: boolean
            ├── max_items: 6
            └── display_style: 'grid' | 'list' | 'carousel'
```

**No schema migration needed** — `data_source` and its options are stored inside the existing JSONB `content` field.

### 11.3 How It Works

1. **Admin section builder** adds a toggle: "مصدر البيانات (Source)" → Static / From Service Catalog / From Products
2. If "From Service Catalog" selected: dropdowns for section code filter, max items, featured only
3. If "From Products" selected: dropdowns for product category filter, max items, featured only
4. **Public landing page API** (`get_published_landing_page` RPC) detects `data_source: 'catalog'` and runs a secondary query against the tenant's catalog
5. **Preview page renderer** displays rich service/product cards with thumbnail, name, fees/price, and a "عرض التفاصيل" button

### 11.4 New Public API Route

```
GET /api/public/services/[tenantSlug]
    ?type=services|products
    &section_code=traffic
    &category_id=uuid
    &featured=true
    &limit=12
```

### 11.5 New RPC Function

```sql
-- Public function to get services/products for landing page display
CREATE OR REPLACE FUNCTION get_tenant_public_catalog(
    p_tenant_subdomain TEXT,
    p_catalog_type VARCHAR DEFAULT 'services',  -- 'services' or 'products'
    p_section_code VARCHAR DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_featured_only BOOLEAN DEFAULT FALSE,
    p_max_items INTEGER DEFAULT 12
) RETURNS JSONB;
```

### 11.6 Contact Section — Auto-Pull Messaging Configs

The landing page `contact` section should automatically pull the tenant's configured messaging platform details using the existing RPC functions:

| Channel   | RPC Function           | What to Pull                      |
| --------- | ---------------------- | --------------------------------- |
| WhatsApp  | `get_whatsapp_config`  | Phone number → WhatsApp deep link |
| Messenger | `get_messenger_config` | Page ID → m.me link               |
| Instagram | `get_instagram_config` | Username → ig.me link             |
| Telegram  | `get_telegram_config`  | Bot username → t.me link          |

The contact section `content` JSONB gains an optional field:

```json
{
  "auto_channels": true,
  "channels": ["whatsapp", "messenger", "telegram", "instagram"]
}
```

When `auto_channels: true`, the public API calls each platform's `get_*_config` RPC (via service-role client) and returns active channels as clickable contact buttons.

### 11.7 Additional Landing Page Section Types (Post-Integration)

| New Section Type | Purpose                                        | Data Source                                  |
| ---------------- | ---------------------------------------------- | -------------------------------------------- |
| `pricing`        | Pricing table auto-generated from service fees | `service_catalog.fees_*`                     |
| `gallery`        | Visual grid of service/product images          | `service_catalog.images` / `products.images` |
| `whatsapp_cta`   | "Chat with us on WhatsApp" button              | `whatsapp_config`                            |
| `booking`        | "Book an appointment" CTA                      | Future booking system                        |
| `social_proof`   | Auto-count stats: "X services, Y customers"    | Ticket + catalog counts                      |

### 11.8 Service Card Design on Landing Page

```
┌─────────────────────────────────────┐
│  [Thumbnail Image / Section Icon]   │
│                                     │
│  إصدار رخصة قيادة جديدة              │
│  ──────────────                     │
│  📂 المرور والنقل                    │
│  💰 2,050 ريال  ⏱️ يوم واحد          │
│                                     │
│  [ عرض التفاصيل ]                    │
└─────────────────────────────────────┘

┌─────────────────────────────────────┐
│  [Product Thumbnail]                │
│                                     │
│  منتج تجاري                          │
│  ──────────────                     │
│  📂 إلكترونيات                       │
│  💰 ~~350~~ 299 ريال                 │
│  ⭐ مميز                             │
│                                     │
│  [ عرض التفاصيل ]  [ 🛒 أضف ]        │
└─────────────────────────────────────┘
```

### 11.9 Implementation Status (Phase 5) ✅ COMPLETE

| Step | Task                                        | Effort | Status      |
| ---- | ------------------------------------------- | ------ | ----------- |
| 5.1  | Public services/products API route          | Low    | ✅ Complete |
| 5.2  | `get_tenant_public_catalog` RPC             | Medium | ✅ Complete |
| 5.3  | Admin section builder data-source toggle    | Medium | ✅ Complete |
| 5.4  | Preview page rich service/product cards     | Medium | ✅ Complete |
| 5.5  | Service detail modal on landing page        | Medium | ✅ Complete |
| 5.6  | Contact section auto-pull messaging configs | Low    | ✅ Complete |
| 5.7  | New section types (products, gallery)       | High   | ✅ Complete |
