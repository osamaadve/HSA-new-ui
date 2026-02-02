# Product & Service Display Integration Guide

> **Feature:** Product & Service Display  
> **Priority:** Medium  
> **Status:** Partially Implemented (Service Catalog Exists)

---

## 1. Overview

Enable showcasing products and services directly through:

- AI chatbot responses
- Customer portal
- WhatsApp/Messenger rich messages
- Search and discovery interfaces

---

## 2. Current State Analysis

### 2.1 What Already Exists ✅

#### Service Catalog Table

The `service_catalog` table already stores civil services:

```sql
-- From AI_SCHEMA_REFERENCE.sql
CREATE TABLE tenant_{name}.service_catalog (
  id uuid PRIMARY KEY,
  section_code varchar(20) NOT NULL,       -- 'traffic', 'civil_id', etc.
  section_name_ar varchar(100) NOT NULL,   -- 'المرور والنقل'
  service_name_ar varchar(200) NOT NULL,   -- 'إصدار رخصة قيادة جديدة'
  conditions jsonb DEFAULT '[]',           -- Requirements
  required_documents jsonb DEFAULT '[]',   -- Documents needed
  fees_text varchar(100),                  -- 'مجاني' or '2,050 ريال'
  fees_amount integer,                     -- 2050
  duration_text varchar(100),              -- 'يوم واحد'
  workflow jsonb DEFAULT '[]',             -- Procedure steps
  category_id uuid REFERENCES ticket_categories(id),
  knowledge_article_id uuid REFERENCES knowledge_articles(id),
  is_active boolean DEFAULT true
);
```

#### Knowledge Base with RAG

- ✅ `knowledge_articles` - Article content
- ✅ `knowledge_embeddings` - 768-dim vectors for semantic search
- ✅ AI chat uses RAG to find relevant services

#### 8 Service Sections

| Section Code | Arabic Name        | Services Count |
| ------------ | ------------------ | -------------- |
| `local_gov`  | الحكم المحلي       | 4              |
| `civil_id`   | الأحوال المدنية    | 4              |
| `passport`   | الجوازات والهجرة   | 3              |
| `traffic`    | المرور والنقل      | 4              |
| `tax`        | الضرائب والجمارك   | 3              |
| `utilities`  | الخدمات العامة     | 4              |
| `social`     | الخدمات الاجتماعية | 3              |
| `commercial` | السجل التجاري      | 4              |

### 2.2 What's Missing

| Feature            | Status     | Notes                         |
| ------------------ | ---------- | ----------------------------- |
| Product images     | 🔴 Missing | No image storage for services |
| Gallery view       | 🔴 Missing | No visual browsing UI         |
| Search UI          | 🔴 Missing | No customer-facing search     |
| Rich chat cards    | 🔴 Partial | Basic text, no product cards  |
| Favorites/wishlist | 🔴 Missing | No saved items                |
| Comparison         | 🔴 Missing | No side-by-side compare       |

---

## 3. Database Schema Enhancements

### 3.1 Add Image Support to Service Catalog

```sql
ALTER TABLE tenant_{name}.service_catalog
  ADD COLUMN images jsonb DEFAULT '[]'::jsonb,
  -- Format: [{"url": "...", "alt_ar": "...", "alt_en": "...", "order": 1}]
  ADD COLUMN thumbnail_url text,
  ADD COLUMN video_url text,
  ADD COLUMN gallery_enabled boolean DEFAULT true;
```

### 3.2 New `product_categories` Table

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

### 3.3 New `customer_favorites` Table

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

### 3.4 New `service_views` Table (Analytics)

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

### 4.1 Public Service Discovery APIs

```
apps/admin/app/api/
├── public/
│   ├── services/
│   │   ├── route.ts                    # List all active services
│   │   ├── search/route.ts             # Search services
│   │   ├── sections/route.ts           # List sections with counts
│   │   ├── [serviceId]/route.ts        # Service details
│   │   └── featured/route.ts           # Featured services
│   └── products/
│       ├── route.ts                    # List products
│       ├── search/route.ts             # Search products
│       └── [productId]/route.ts        # Product details
└── customer/
    └── favorites/
        ├── route.ts                    # List/add favorites
        └── [id]/route.ts               # Remove favorite
```

### 4.2 RPC Functions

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

-- Get popular services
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

-- Get service recommendations
CREATE OR REPLACE FUNCTION {schema}.get_service_recommendations(
  p_user_id uuid,
  p_limit integer DEFAULT 5
) RETURNS TABLE (
  service_id uuid,
  service_name_ar varchar,
  reason varchar -- 'previously_viewed', 'similar_users', 'popular'
);
```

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

### Phase 1: Schema Updates (3 days)

1. Add image columns to `service_catalog`
2. Create `product_categories` table
3. Create `customer_favorites` table
4. Create `service_views` table

### Phase 2: Admin Management (1 week)

1. Create service image upload UI
2. Create category management UI
3. Create featured services toggle
4. Create service analytics dashboard

### Phase 3: Customer Portal (1 week)

1. Build ServiceBrowser component
2. Build ServiceSearch with autocomplete
3. Build ServiceDetail page
4. Build FavoritesList

### Phase 4: Chat Enhancement (3 days)

1. Update AI response formatting
2. Add rich cards for messaging
3. Add "show more" pagination
4. Add service recommendations

---

## 8. Advantages

### 8.1 Customer Benefits

| Benefit              | Description                       |
| -------------------- | --------------------------------- |
| **Visual Discovery** | Browse services visually          |
| **Quick Search**     | Find services instantly           |
| **Save Favorites**   | Remember frequently used services |
| **Rich Information** | Full details at a glance          |
| **Multi-Channel**    | Same experience across platforms  |

### 8.2 Business Benefits

| Benefit                  | Description                |
| ------------------------ | -------------------------- |
| **Reduced Support Load** | Self-service information   |
| **Analytics**            | Track popular services     |
| **Marketing Insights**   | See what customers want    |
| **Cross-Selling**        | Recommend related services |

---

## 9. Verification Plan

### 9.1 Database Tests

- [ ] Image storage in service catalog
- [ ] Favorites CRUD operations
- [ ] View tracking inserts

### 9.2 API Tests

- [ ] Service search returns relevant results
- [ ] Favorites add/remove works
- [ ] Popular services calculation

### 9.3 UI Tests

- [ ] ServiceCard renders correctly
- [ ] Search autocomplete works
- [ ] Gallery responsive on mobile
- [ ] RTL layout correct

### 9.4 Manual Testing

- [ ] Upload images to service
- [ ] Browse services by section
- [ ] Add service to favorites
- [ ] View service in chat

---

## 10. Related Documentation

- [Service Catalog Schema](../New%20System%20Design/Civil_Services_System_Design.md)
- [Knowledge Base Integration](./05_Chatbot_Integration.md)
- [Booking System](./02_Booking_Order_Management.md)
