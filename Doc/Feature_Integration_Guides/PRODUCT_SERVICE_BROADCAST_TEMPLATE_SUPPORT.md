# Product/Service Broadcast — WhatsApp Template Support

> **Scope:** Close the template-field gap in product/service broadcast paths so window-closed WhatsApp recipients receive template messages instead of being silently skipped.

---

## Table of Contents

1. [Problem Statement](#problem-statement)
2. [Architecture Context](#architecture-context)
3. [Current RPC Definitions (Remote — Deployed)](#current-rpc-definitions-remote--deployed)
4. [Files Affected](#files-affected)
5. [Detailed Changes](#detailed-changes)
6. [Edge Cases & Gotchas](#edge-cases--gotchas)
7. [Implementation Order](#implementation-order)
8. [Verification Checklist](#verification-checklist)
9. [What Already Works (No Changes Needed)](#what-already-works-no-changes-needed)

---

## Problem Statement

Product and service broadcast modes have **three critical gaps** that cause window-closed recipients to be silently skipped:

### Gap 1: Product/Service RPCs Don't Pass Template Fields

The `create_product_broadcast` and `create_service_broadcast` SQL RPCs insert into the `broadcasts` table but **never set** `message_template_id` or `message_template_params`. This means `broadcast-sender` sees `message_template_id = NULL` and skips all window-closed recipients.

**Root cause:** Both RPCs (tenant schema + public wrapper) were created with 8 params (excluding `p_tenant_id`) and the INSERT never includes the two template columns that already exist in the `broadcasts` table.

### Gap 2: UI Submit Path Bypasses Template Fields

When the user selects products/services **without** an AI-generated message, `handleSubmit()` calls the product/service-specific API routes which don't accept or forward template fields:

```
Product mode (no AI msg) → POST /api/broadcasts/product-broadcast → create_product_broadcast RPC → NO template fields → window-closed skipped ❌
Product mode (with AI msg) → POST /api/broadcasts with ...draft  → create_broadcast RPC          → template fields included → works ✅
Custom mode              → POST /api/broadcasts with ...draft  → create_broadcast RPC          → template fields included → works ✅
```

The `handleSubmit()` function uses `hasAiMessage = draft.message_text.trim().length > 0` to decide which path. When no AI message exists, the product/service API routes are called and they do **not** forward `message_template_id` or `message_template_params`.

### Gap 3: Setup Guide Missing Product/Service Template Examples

The template setup guide in `manager-whatsapp-templates/page.tsx` only shows three template types:

1. Broadcast Promo (generic marketing)
2. Conversation Re-engage (support)
3. Notification (order updates)

No guidance exists for **product catalog** or **service catalog** template structures specifically designed for product/service broadcast modes.

---

## Architecture Context

### Data Flow: Broadcast Creation → Sending

```
┌─────────────────────────────────────────────────────────────────────────┐
│ UI: manager-broadcasts/new/page.tsx (handleSubmit)                      │
│                                                                         │
│   broadcastMode === "product" && !hasAiMessage?                         │
│     YES → POST /api/broadcasts/product-broadcast                        │
│              → supabase.rpc("create_product_broadcast", {...})           │
│              → public.create_product_broadcast()                         │
│              → tenant_<name>.create_product_broadcast()                  │
│              → INSERT INTO tenant_<name>.broadcasts (... ← NO template) │
│                                                                         │
│     NO  → POST /api/broadcasts                                          │
│              → supabase.rpc("create_broadcast", {...})                   │
│              → public.create_broadcast()                                 │
│              → INSERT INTO tenant_<name>.broadcasts (... ← HAS template)│
└─────────────────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────────────────┐
│ Edge Function: broadcast-sender/index.ts                                │
│                                                                         │
│   getActiveBroadcasts() → SELECT message_template_id,                   │
│                                   message_template_params FROM broadcasts│
│   sendViaWhatsApp():                                                    │
│     1. checkContactWindowOpen() → is 24h window open?                   │
│     2. Window OPEN  → sendTextMessage(message_text) — free              │
│     3. Window CLOSED + template → sendTemplateMessage() — paid          │
│     4. Window CLOSED + NO template → SKIP recipient                     │
│                                                                         │
│   Template language is looked up at send-time via                        │
│   get_whatsapp_template_by_name RPC (NOT stored in broadcasts table)    │
└─────────────────────────────────────────────────────────────────────────┘
```

### Key Schema Facts

- **`broadcasts` table** (`create_mass_messaging_tables_and_rpcs.sql`):
  - `message_template_id varchar(100)` — WhatsApp template name (not UUID)
  - `message_template_params jsonb DEFAULT '[]'::jsonb` — template variable values
  - **No `message_template_language` column** — language is resolved at send-time from the `whatsapp_templates` table

- **Template schema vs Tenant schema**: The migration file `create_social_catalog_integration.sql` uses `template.` as a placeholder schema name. When applied to a real tenant, `template.` is replaced with `tenant_<name>.` (e.g., `tenant_taiz.`). The public wrappers resolve the schema at runtime via `tenants.schema_name`.

- **`message_template_params` type**: The DB column is `jsonb DEFAULT '[]'::jsonb`. However, the `broadcast-sender` handles both object `{}` and array `[]` formats via runtime parsing. The UI sends `Record<string, string>` (object). Both are valid jsonb.

---

## Current RPC Definitions (Remote — Deployed)

These are the **currently deployed** RPC functions. The changes in this document add template fields to these definitions.

### Tenant Schema: `create_product_broadcast`

```sql
-- In specific tenant schemas (e.g., tenant_taiz)
-- Signature: 8 parameters
CREATE OR REPLACE FUNCTION tenant_<name>.create_product_broadcast(
    p_product_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true,
    p_promo_text text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
    v_broadcast_id UUID;
    v_message TEXT := '';
    v_product RECORD;
    v_price_text TEXT;
    v_product_count INTEGER := 0;
    v_broadcast_name TEXT;
BEGIN
    -- Build message from products
    IF p_promo_text IS NOT NULL THEN
        v_message := p_promo_text || E'\n\n' || '━━━━━━━━━━━━━━' || E'\n\n';
    END IF;

    FOR v_product IN
        SELECT p.id, p.name_ar, p.name_en, p.short_description_ar,
               p.price, p.sale_price, p.currency, p.thumbnail_url
        FROM tenant_<name>.products p
        WHERE p.id = ANY(p_product_ids) AND p.is_active = true
        ORDER BY p.display_order
    LOOP
        v_product_count := v_product_count + 1;

        IF v_product_count > 1 THEN
            v_message := v_message || E'\n' || '━━━━━━━━━━━━━━' || E'\n\n';
        END IF;

        v_message := v_message || '🛍️ *' || v_product.name_ar || '*';

        IF v_product.short_description_ar IS NOT NULL THEN
            v_message := v_message || E'\n' || v_product.short_description_ar;
        END IF;

        IF p_include_prices AND v_product.price IS NOT NULL THEN
            IF v_product.sale_price IS NOT NULL AND v_product.sale_price < v_product.price THEN
                v_price_text := '~' || v_product.price::text || '~ ' || v_product.sale_price::text || ' ' || COALESCE(v_product.currency, 'SAR') || ' 🏷️';
            ELSE
                v_price_text := v_product.price::text || ' ' || COALESCE(v_product.currency, 'SAR');
            END IF;
            v_message := v_message || E'\n' || '💰 ' || v_price_text;
        END IF;

        v_message := v_message || E'\n';
    END LOOP;

    IF v_product_count = 0 THEN
        RAISE EXCEPTION 'No active products found for the given IDs';
    END IF;

    -- Generate broadcast name
    IF v_product_count = 1 THEN
        SELECT 'منتج: ' || p.name_ar INTO v_broadcast_name
        FROM tenant_<name>.products p WHERE p.id = p_product_ids[1];
    ELSE
        v_broadcast_name := 'عرض منتجات (' || v_product_count || ' منتجات)';
    END IF;

    -- Create the broadcast ← NOTE: no message_template_id / message_template_params
    INSERT INTO tenant_<name>.broadcasts (
        name, description, list_id, audience_type,
        message_text, channels,
        schedule_type, scheduled_at, timezone,
        status, created_by
    ) VALUES (
        v_broadcast_name,
        'بث منتجات - تم إنشاؤه تلقائياً',
        p_list_id,
        'list',
        v_message,
        p_channels,
        p_schedule_type,
        p_scheduled_at,
        'Asia/Riyadh',
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$function$;
```

### Tenant Schema: `create_service_broadcast`

```sql
-- In specific tenant schemas (e.g., tenant_taiz)
-- Signature: 8 parameters
CREATE OR REPLACE FUNCTION tenant_<name>.create_service_broadcast(
    p_service_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true,
    p_announcement_text text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE
    v_broadcast_id UUID;
    v_message TEXT := '';
    v_service RECORD;
    v_service_count INTEGER := 0;
    v_broadcast_name TEXT;
BEGIN
    IF p_announcement_text IS NOT NULL THEN
        v_message := p_announcement_text || E'\n\n' || '━━━━━━━━━━━━━━' || E'\n\n';
    END IF;

    FOR v_service IN
        SELECT s.id, s.service_name_ar, s.section_name_ar,
               s.description_ar, s.fees_text, s.fees_amount, s.duration_text
        FROM tenant_<name>.service_catalog s
        WHERE s.id = ANY(p_service_ids) AND s.is_active = true
        ORDER BY s.display_order
    LOOP
        v_service_count := v_service_count + 1;

        IF v_service_count > 1 THEN
            v_message := v_message || E'\n' || '━━━━━━━━━━━━━━' || E'\n\n';
        END IF;

        v_message := v_message || '📋 *' || v_service.service_name_ar || '*';

        IF v_service.section_name_ar IS NOT NULL THEN
            v_message := v_message || E'\n' || v_service.section_name_ar;
        END IF;

        IF v_service.description_ar IS NOT NULL THEN
            v_message := v_message || E'\n' || LEFT(v_service.description_ar, 200);
        END IF;

        IF p_include_fees THEN
            IF v_service.fees_text IS NOT NULL THEN
                v_message := v_message || E'\n' || '💰 الرسوم: ' || v_service.fees_text;
            ELSIF v_service.fees_amount IS NOT NULL THEN
                v_message := v_message || E'\n' || '💰 الرسوم: ' || v_service.fees_amount::text || ' SAR';
            END IF;
        END IF;

        IF v_service.duration_text IS NOT NULL THEN
            v_message := v_message || E'\n' || '⏱️ المدة: ' || v_service.duration_text;
        END IF;

        v_message := v_message || E'\n';
    END LOOP;

    IF v_service_count = 0 THEN
        RAISE EXCEPTION 'No active services found for the given IDs';
    END IF;

    IF v_service_count = 1 THEN
        SELECT 'خدمة: ' || s.service_name_ar INTO v_broadcast_name
        FROM tenant_<name>.service_catalog s WHERE s.id = p_service_ids[1];
    ELSE
        v_broadcast_name := 'إعلان خدمات (' || v_service_count || ' خدمات)';
    END IF;

    -- NOTE: no message_template_id / message_template_params
    INSERT INTO tenant_<name>.broadcasts (
        name, description, list_id, audience_type,
        message_text, channels,
        schedule_type, scheduled_at, timezone,
        status, created_by
    ) VALUES (
        v_broadcast_name,
        'بث خدمات - تم إنشاؤه تلقائياً',
        p_list_id,
        'list',
        v_message,
        p_channels,
        p_schedule_type,
        p_scheduled_at,
        'Asia/Riyadh',
        CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
        p_created_by
    )
    RETURNING id INTO v_broadcast_id;

    RETURN v_broadcast_id;
END;
$function$;
```

### Public Schema: `create_product_broadcast`

```sql
-- Public wrapper — resolves tenant schema at runtime
-- Current: 9 params (includes p_tenant_id), passes 8 to tenant function
CREATE OR REPLACE FUNCTION public.create_product_broadcast(
    p_tenant_id uuid, p_product_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true, p_promo_text text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_product_broadcast($1,$2,$3,$4,$5,$6,$7,$8)', v_schema
    ) INTO v_id
    USING p_product_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
          p_include_prices, p_promo_text, p_created_by;
    RETURN v_id;
END;
$function$;
```

### Public Schema: `create_service_broadcast`

```sql
-- Current: 9 params (includes p_tenant_id), passes 8 to tenant function
CREATE OR REPLACE FUNCTION public.create_service_broadcast(
    p_tenant_id uuid, p_service_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true, p_announcement_text text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
AS $function$
DECLARE v_schema TEXT; v_id uuid;
BEGIN
    SELECT t.schema_name INTO v_schema FROM public.tenants t WHERE t.id = p_tenant_id;
    IF v_schema IS NULL THEN RAISE EXCEPTION 'Tenant not found: %', p_tenant_id; END IF;
    EXECUTE format(
        'SELECT %I.create_service_broadcast($1,$2,$3,$4,$5,$6,$7,$8)', v_schema
    ) INTO v_id
    USING p_service_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
          p_include_fees, p_announcement_text, p_created_by;
    RETURN v_id;
END;
$function$;
```

### Current GRANTs

```sql
GRANT EXECUTE ON FUNCTION public.create_product_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_service_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid) TO authenticated, service_role;
```

---

## Files Affected

### Database (SQL Migration)

| File                                                                  | Change                                                                                                             | Lines    |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | -------- |
| `supabase/migrations/templates/create_social_catalog_integration.sql` | Add `p_message_template_id`, `p_message_template_params` to `template.create_product_broadcast` signature + INSERT | ~438-531 |
| `supabase/migrations/templates/create_social_catalog_integration.sql` | Add `p_message_template_id`, `p_message_template_params` to `template.create_service_broadcast` signature + INSERT | ~534-630 |
| `supabase/migrations/templates/create_social_catalog_integration.sql` | Update `public.create_product_broadcast` wrapper — add 2 params, update EXECUTE to `$1..$10`                       | ~765-786 |
| `supabase/migrations/templates/create_social_catalog_integration.sql` | Update `public.create_service_broadcast` wrapper — add 2 params, update EXECUTE to `$1..$10`                       | ~789-810 |
| `supabase/migrations/templates/create_social_catalog_integration.sql` | Update GRANTs for both public functions (9 → 11 type params)                                                       | ~822-823 |

### API Routes (Next.js)

| File                                                       | Change                                                                              | Lines  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------ |
| `apps/admin/app/api/broadcasts/product-broadcast/route.ts` | Destructure `message_template_id`, `message_template_params` from body; pass to RPC | ~20-51 |
| `apps/admin/app/api/broadcasts/service-broadcast/route.ts` | Destructure `message_template_id`, `message_template_params` from body; pass to RPC | ~20-51 |

### UI (React)

| File                                                           | Change                                                                                      | Lines    |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------- |
| `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`     | Add `message_template_id` and `message_template_params` to product path in `handleSubmit()` | ~477-489 |
| `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`     | Add `message_template_id` and `message_template_params` to service path in `handleSubmit()` | ~490-504 |
| `apps/admin/app/(manager)/manager-whatsapp-templates/page.tsx` | Add product/service template examples to `TemplateSetupGuide` component, after line ~869    | ~869     |

### Files NOT Changed (Confirmed Working)

| File                                                                      | Why No Change Needed                                                                                                                                                         |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `supabase/functions/broadcast-sender/index.ts`                            | Already reads `message_template_id` + `message_template_params` from broadcasts table (line ~319-320); `sendViaWhatsApp()` already handles template dispatch (line ~562-628) |
| `supabase/functions/whatsapp-send/index.ts`                               | Already accepts `template_name`, `template_params`, `template_language` and dispatches via provider (line ~229-251)                                                          |
| `supabase/functions/_shared/whatsapp-providers/types.ts`                  | `sendTemplateMessage()` interface already supports all needed params                                                                                                         |
| `apps/admin/lib/utils/whatsapp-template-validation.ts`                    | `validateTemplateCompatibility()` already works for all broadcast modes                                                                                                      |
| `apps/admin/app/api/broadcasts/route.ts`                                  | Standard broadcast route already passes all template fields (line ~123-124)                                                                                                  |
| `supabase/migrations/templates/create_mass_messaging_tables_and_rpcs.sql` | `broadcasts` table already has `message_template_id` and `message_template_params` columns; `create_broadcast` RPC already accepts them                                      |

---

## Detailed Changes

### 1. SQL Migration: `create_social_catalog_integration.sql`

#### 1a. Tenant Schema `create_product_broadcast` — Add Template Parameters

**Current signature (8 params):**

```sql
CREATE OR REPLACE FUNCTION template.create_product_broadcast(
    p_product_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true,
    p_promo_text text DEFAULT NULL,
    p_created_by uuid DEFAULT NULL
)
```

**New signature (10 params) — add 2 params before `p_created_by`:**

```sql
CREATE OR REPLACE FUNCTION template.create_product_broadcast(
    p_product_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true,
    p_promo_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,              -- NEW
    p_message_template_params jsonb DEFAULT '[]'::jsonb,  -- NEW
    p_created_by uuid DEFAULT NULL
)
```

**In the INSERT statement, add the template columns:**

```sql
INSERT INTO template.broadcasts (
    name, description, list_id, audience_type,
    message_text, channels,
    message_template_id, message_template_params,  -- NEW
    schedule_type, scheduled_at, timezone,
    status, created_by
) VALUES (
    v_broadcast_name,
    'بث منتجات - تم إنشاؤه تلقائياً',
    p_list_id,
    'list',
    v_message,
    p_channels,
    p_message_template_id,       -- NEW
    p_message_template_params,   -- NEW
    p_schedule_type,
    p_scheduled_at,
    'Asia/Riyadh',
    CASE WHEN p_schedule_type = 'scheduled' THEN 'scheduled' ELSE 'draft' END,
    p_created_by
)
```

#### 1b. Tenant Schema `create_service_broadcast` — Same Pattern

**New signature (10 params):**

```sql
CREATE OR REPLACE FUNCTION template.create_service_broadcast(
    p_service_ids uuid[],
    p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate',
    p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true,
    p_announcement_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,              -- NEW
    p_message_template_params jsonb DEFAULT '[]'::jsonb,  -- NEW
    p_created_by uuid DEFAULT NULL
)
```

**Same INSERT change — add `message_template_id` and `message_template_params` columns and values.**

#### 1c. Public Wrappers — Update Both

**`public.create_product_broadcast` — new signature (11 params including `p_tenant_id`):**

```sql
CREATE OR REPLACE FUNCTION public.create_product_broadcast(
    p_tenant_id uuid, p_product_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_prices boolean DEFAULT true, p_promo_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,              -- NEW
    p_message_template_params jsonb DEFAULT '[]'::jsonb,  -- NEW
    p_created_by uuid DEFAULT NULL
)
```

**Update EXECUTE format call — `$8` becomes `$10` (10 params to tenant function):**

```sql
EXECUTE format(
    'SELECT %I.create_product_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', v_schema
) INTO v_id
USING p_product_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
      p_include_prices, p_promo_text, p_message_template_id, p_message_template_params, p_created_by;
```

**`public.create_service_broadcast` — same pattern:**

```sql
CREATE OR REPLACE FUNCTION public.create_service_broadcast(
    p_tenant_id uuid, p_service_ids uuid[], p_list_id uuid,
    p_channels jsonb DEFAULT '["whatsapp"]'::jsonb,
    p_schedule_type text DEFAULT 'immediate', p_scheduled_at timestamptz DEFAULT NULL,
    p_include_fees boolean DEFAULT true, p_announcement_text text DEFAULT NULL,
    p_message_template_id text DEFAULT NULL,              -- NEW
    p_message_template_params jsonb DEFAULT '[]'::jsonb,  -- NEW
    p_created_by uuid DEFAULT NULL
)
-- ...
EXECUTE format(
    'SELECT %I.create_service_broadcast($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)', v_schema
) INTO v_id
USING p_service_ids, p_list_id, p_channels, p_schedule_type, p_scheduled_at,
      p_include_fees, p_announcement_text, p_message_template_id, p_message_template_params, p_created_by;
```

#### 1d. Update GRANTs

```sql
-- Old (9 type params):
GRANT EXECUTE ON FUNCTION public.create_product_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_service_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid) TO authenticated, service_role;

-- New (11 type params — added text, jsonb before final uuid):
GRANT EXECUTE ON FUNCTION public.create_product_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, text, jsonb, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_service_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, text, jsonb, uuid) TO authenticated, service_role;
```

> **Important:** The old GRANTs must be revoked or the old function signatures dropped, otherwise PostgreSQL will have two overloaded versions. Since the new params have defaults, the recommended approach is `DROP FUNCTION IF EXISTS` for the old signature before creating the new one.

---

### 2. API Route: `product-broadcast/route.ts`

**Current destructuring (line ~20-28) — no template fields:**

```typescript
const {
  product_ids,
  list_id,
  channels = ["whatsapp"],
  schedule_type = "immediate",
  scheduled_at,
  include_prices = true,
  promo_text,
} = body;
```

**New — add template fields:**

```typescript
const {
  product_ids,
  list_id,
  channels = ["whatsapp"],
  schedule_type = "immediate",
  scheduled_at,
  include_prices = true,
  promo_text,
  message_template_id, // NEW
  message_template_params, // NEW
} = body;
```

**Update RPC call (line ~42-52):**

```typescript
const { data, error } = await supabase.rpc("create_product_broadcast", {
  p_tenant_id: tenant_id,
  p_product_ids: product_ids,
  p_list_id: list_id,
  p_channels: channels,
  p_schedule_type: schedule_type,
  p_scheduled_at: scheduled_at || null,
  p_include_prices: include_prices,
  p_promo_text: promo_text || null,
  p_message_template_id: message_template_id || null, // NEW
  p_message_template_params: message_template_params || [], // NEW
  p_created_by: created_by || null,
});
```

### 3. API Route: `service-broadcast/route.ts`

Same pattern — add `message_template_id` and `message_template_params` to destructuring and pass to `create_service_broadcast` RPC:

```typescript
const {
    service_ids,
    list_id,
    channels = ["whatsapp"],
    schedule_type = "immediate",
    scheduled_at,
    include_fees = true,
    announcement_text,
    message_template_id,       // NEW
    message_template_params,   // NEW
} = body

// In RPC call:
p_message_template_id: message_template_id || null,      // NEW
p_message_template_params: message_template_params || [], // NEW
```

---

### 4. UI: `manager-broadcasts/new/page.tsx` — `handleSubmit()`

#### 4a. Product path (line ~477-489)

**Current:**

```typescript
body: JSON.stringify({
    product_ids: selectedProductIds,
    list_id: draft.list_id,
    channels: draft.channels,
    schedule_type: draft.schedule_type,
    scheduled_at: draft.scheduled_at || null,
    include_prices: true,
    promo_text: promoText || null,
}),
```

**New — include template fields from draft state:**

```typescript
body: JSON.stringify({
    product_ids: selectedProductIds,
    list_id: draft.list_id,
    channels: draft.channels,
    schedule_type: draft.schedule_type,
    scheduled_at: draft.scheduled_at || null,
    include_prices: true,
    promo_text: promoText || null,
    message_template_id: draft.message_template_id || null,       // NEW
    message_template_params: draft.message_template_params || {},  // NEW
}),
```

#### 4b. Service path (line ~490-504)

**Current:**

```typescript
body: JSON.stringify({
    service_ids: selectedServiceIds,
    list_id: draft.list_id,
    channels: draft.channels,
    schedule_type: draft.schedule_type,
    scheduled_at: draft.scheduled_at || null,
    include_fees: true,
    announcement_text: promoText || null,
}),
```

**New:**

```typescript
body: JSON.stringify({
    service_ids: selectedServiceIds,
    list_id: draft.list_id,
    channels: draft.channels,
    schedule_type: draft.schedule_type,
    scheduled_at: draft.scheduled_at || null,
    include_fees: true,
    announcement_text: promoText || null,
    message_template_id: draft.message_template_id || null,       // NEW
    message_template_params: draft.message_template_params || {},  // NEW
}),
```

> **Note:** `draft.message_template_id` and `draft.message_template_params` are already populated by the WhatsApp template selector UI (shown on Step 1 when WhatsApp channel is selected). The template selector is shared across all broadcast modes. No new UI components are needed.

---

### 5. Setup Guide: Add Product/Service Template Examples

In `manager-whatsapp-templates/page.tsx`, the `TemplateSetupGuide` component has a "هياكل القوالب المطلوبة" section (line ~810-869) with three template type cards. Add two new cards **after the existing three** (after line ~869, before the closing `</div>` of the template structures section):

#### Card 4: Product Broadcast Template

```jsx
{
  /* Template Type 4: Product Broadcast */
}
<div className="rounded-lg border bg-background p-3 space-y-2">
  <div className="flex items-center gap-2">
    <Badge className="text-[10px] bg-purple-100 text-purple-700">
      تسويقي — MARKETING
    </Badge>
    <span className="text-xs font-semibold">قالب بث المنتجات</span>
  </div>
  <p className="text-[10px] text-muted-foreground">
    <strong>متى يُستخدم:</strong> عند إنشاء بث منتجات من الكتالوج — المستلمون
    خارج نافذة 24 ساعة يتلقون هذا القالب مع تفاصيل المنتجات.
  </p>
  <p className="text-[10px] text-purple-600 font-medium">
    نصيحة: استخدم {"{{2}}"} لعرض تفاصيل المنتجات التي يولّدها النظام تلقائياً من
    الكتالوج.
  </p>
  <div className="bg-muted/50 rounded px-3 py-2 text-xs font-mono" dir="rtl">
    <p className="text-[10px] text-muted-foreground mb-1">
      مثال اسم: <strong dir="ltr">product_offer_v1</strong>
    </p>
    <p className="whitespace-pre-wrap">
      {
        "مرحباً {{1}} 👋\n\nلدينا عرض خاص على منتجاتنا! 🛍️\n\n{{2}}\n\nتسوق الآن واستمتع بالعرض ✨"
      }
    </p>
  </div>
  <p className="text-[9px] text-muted-foreground">
    {"{{1}}"} = اسم العميل (يُعبأ تلقائياً)، {"{{2}}"} = تفاصيل المنتجات (يُولّد
    من الكتالوج)
  </p>
</div>;
```

#### Card 5: Service Announcement Template

```jsx
{
  /* Template Type 5: Service Announcement */
}
<div className="rounded-lg border bg-background p-3 space-y-2">
  <div className="flex items-center gap-2">
    <Badge className="text-[10px] bg-purple-100 text-purple-700">
      تسويقي — MARKETING
    </Badge>
    <span className="text-xs font-semibold">قالب إعلان الخدمات</span>
  </div>
  <p className="text-[10px] text-muted-foreground">
    <strong>متى يُستخدم:</strong> عند إنشاء بث خدمات من كتالوج الخدمات —
    المستلمون خارج النافذة يتلقون هذا القالب.
  </p>
  <div className="bg-muted/50 rounded px-3 py-2 text-xs font-mono" dir="rtl">
    <p className="text-[10px] text-muted-foreground mb-1">
      مثال اسم: <strong dir="ltr">service_announcement_v1</strong>
    </p>
    <p className="whitespace-pre-wrap">
      {
        "مرحباً {{1}}\n\nنود إعلامك بخدماتنا المميزة! 📋\n\n{{2}}\n\nللحجز أو الاستفسار، تواصل معنا مباشرة."
      }
    </p>
  </div>
  <p className="text-[9px] text-muted-foreground">
    {"{{1}}"} = اسم العميل (يُعبأ تلقائياً)، {"{{2}}"} = تفاصيل الخدمات (يُولّد
    من الكتالوج)
  </p>
</div>;
```

---

## Edge Cases & Gotchas

### 1. `message_template_language` Is NOT Stored in the Broadcasts Table

The `broadcasts` table has **no** `message_template_language` column. The `broadcast-sender` resolves the language at send-time by calling `get_whatsapp_template_by_name` RPC with the template name. This means:

- The API routes do **not** need to pass `message_template_language` to the RPC.
- The RPC does **not** need a `p_message_template_language` parameter.
- The UI's `draft.message_template_language` is used only for the standard `/api/broadcasts` path (which forwards it as part of the `create_broadcast` RPC that stores it differently).

**No action needed** — but it's important to understand that the product/service path does NOT need `message_template_language` at all. The broadcast-sender handles it.

### 2. `message_template_params` Type: Object vs Array

- **DB column:** `jsonb DEFAULT '[]'::jsonb` — initialized as empty array
- **UI sends:** `Record<string, string>` — e.g., `{"1": "أحمد", "2": "عطر العود"}`
- **`broadcast-sender` handles both:** It parses the value at runtime and applies auto-fill for `{{1}}` if missing

The RPC `DEFAULT '[]'::jsonb` is fine — when the UI sends `{}` or `{"1":"value"}`, PostgreSQL stores it as valid jsonb. No type mismatch issue.

### 3. PostgreSQL Function Overloading — DROP Old Signatures

When adding new default parameters to an existing function, PostgreSQL may create an **overloaded** version instead of replacing the old one. To avoid ambiguity:

```sql
-- Drop old signatures first (before CREATE OR REPLACE)
DROP FUNCTION IF EXISTS template.create_product_broadcast(uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid);
DROP FUNCTION IF EXISTS template.create_service_broadcast(uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid);
DROP FUNCTION IF EXISTS public.create_product_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid);
DROP FUNCTION IF EXISTS public.create_service_broadcast(uuid, uuid[], uuid, jsonb, text, timestamptz, boolean, text, uuid);
```

### 4. Product/Service Mode With AI Message — Already Works

When the user is in product/service mode and the AI generates a message (`draft.message_text` is non-empty), `handleSubmit()` takes the standard `/api/broadcasts` path which already passes all template fields. **No changes needed for this path.**

Decision logic in `handleSubmit()`:

```
hasAiMessage = draft.message_text.trim().length > 0

product mode + hasAiMessage=false → /api/broadcasts/product-broadcast ← NEEDS FIX
product mode + hasAiMessage=true  → /api/broadcasts                   ← ALREADY WORKS
service mode + hasAiMessage=false → /api/broadcasts/service-broadcast ← NEEDS FIX
service mode + hasAiMessage=true  → /api/broadcasts                   ← ALREADY WORKS
custom mode                       → /api/broadcasts                   ← ALREADY WORKS
```

### 5. Chat History Stores `message_text` Even for Template Sends

The `broadcast-sender` calls `storeBroadcastMessage()` with `broadcast.message_text` for all successful sends (line ~496-498). For window-closed recipients who receive a template, the chat history will show the **catalog-generated text** rather than the actual template content rendered by WhatsApp.

**Impact:** Low — the catalog text is still meaningful context. The recipient sees the template, but the manager sees the original text in chat history. This is consistent with how the standard broadcast path works.

**Future improvement (not in scope):** Store template-rendered text or add metadata marking the message as a template send.

### 6. No Template Selected + Window Closed = Skip (Expected Behavior)

If the user creates a product/service broadcast **without** selecting a WhatsApp template, window-closed recipients will be skipped. This is **expected and correct behavior** — the preview/review step already shows this clearly:

- The review step shows `requires_template` count
- The amber warning says "سيتم تخطي المستلمين خارج نافذة 24 ساعة" when no template is selected
- The cost estimation only appears when a template IS selected

### 7. Backward Compatibility of RPC Changes

Since the new parameters have `DEFAULT NULL` / `DEFAULT '[]'::jsonb`, existing callers that don't pass these fields will continue to work — the broadcast will simply have `NULL` for `message_template_id`, which means window-closed recipients get skipped (same as current behavior).

### 8. WAHA Provider Does Not Support Templates

The `WhatsAppProvider` interface has `sendTemplateMessage?()` as optional. The WAHA provider does not implement it. If a tenant uses WAHA and selects a template, the `broadcast-sender` will attempt to call `sendTemplateMessage` which won't exist on the provider, causing a fallback error. The `whatsapp-send` edge function already handles this (line ~238-242):

```typescript
if (!provider.sendTemplateMessage) {
  return {
    success: false,
    error: `Template messages not supported by this WhatsApp provider`,
  };
}
```

This is correctly handled as a per-recipient failure (not a crash).

---

## Implementation Order

1. **SQL migration** — Drop old function signatures, then create updated `create_product_broadcast` + `create_service_broadcast` in template schema + public wrappers + GRANTs. Apply to all existing tenant schemas.
2. **API routes** — Add `message_template_id`, `message_template_params` to `product-broadcast/route.ts` and `service-broadcast/route.ts`
3. **UI submit** — Pass `message_template_id`, `message_template_params` in `handleSubmit()` for product/service paths
4. **Setup guide** — Add product/service template example cards to `TemplateSetupGuide` component
5. **Test** — Run through verification checklist below

---

## Verification Checklist

After implementation, verify each path:

| #   | Path                          | Template Selected         | Window State | Expected Result                                              |
| --- | ----------------------------- | ------------------------- | ------------ | ------------------------------------------------------------ |
| 1   | Product mode, no AI msg       | None                      | Open         | ✅ Free text from catalog sent                               |
| 2   | Product mode, no AI msg       | None                      | Closed       | ✅ Recipient skipped (expected — no template)                |
| 3   | Product mode, no AI msg       | `product_offer_v1`        | Open         | ✅ Free text from catalog sent (template not used)           |
| 4   | Product mode, no AI msg       | `product_offer_v1`        | Closed       | ✅ Template sent with params                                 |
| 5   | Product mode, with AI msg     | `product_offer_v1`        | Closed       | ✅ Template sent (standard /api/broadcasts path)             |
| 6   | Product mode, with AI msg     | None                      | Closed       | ✅ Recipient skipped (standard path, no template)            |
| 7   | Service mode, no AI msg       | None                      | Closed       | ✅ Recipient skipped (expected — no template)                |
| 8   | Service mode, no AI msg       | `service_announcement_v1` | Closed       | ✅ Template sent with params                                 |
| 9   | Service mode, with AI msg     | `service_announcement_v1` | Closed       | ✅ Template sent (standard path)                             |
| 10  | Custom mode                   | `broadcast_promo_v1`      | Closed       | ✅ Template sent (already works — no changes)                |
| 11  | Product mode, WAHA provider   | `product_offer_v1`        | Closed       | ✅ Fails gracefully — "not supported by provider"            |
| 12  | Any mode, scheduled broadcast | Any                       | Any          | ✅ Template fields persisted to DB, used when broadcast runs |

### DB Verification Query

After creating a product/service broadcast with a template, verify the data was saved:

```sql
SELECT id, name, message_template_id, message_template_params, status
FROM tenant_<name>.broadcasts
WHERE id = '<broadcast_id>';
-- Expect: message_template_id = 'product_offer_v1', message_template_params = '{"2": "..."}'
```

---

## What Already Works (No Changes Needed)

| Component                         | Why It Works                                                                                                                                                                                                                                                                                       |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`broadcast-sender/index.ts`**   | `getActiveBroadcasts()` already SELECTs `message_template_id` and `message_template_params` from the broadcasts table. `sendViaWhatsApp()` already checks window state, dispatches template messages, auto-fills `{{1}}` with `recipient.display_name`, and looks up template language at runtime. |
| **`whatsapp-send/index.ts`**      | Already handles `message_type: 'template'` with `template_name`, `template_params`, `template_language`. Tracks template usage via `track_whatsapp_template_usage` RPC.                                                                                                                            |
| **WhatsApp template selector UI** | The template dropdown and parameter mapping inputs in the broadcast wizard (Step 1) are shared across all modes. Already visible when WhatsApp channel is selected in product/service mode.                                                                                                        |
| **Template validation**           | `validateTemplateCompatibility()` in `whatsapp-template-validation.ts` already validates for broadcast context — checks status, header format, category, param count.                                                                                                                              |
| **Preview/review step**           | Already shows window-open vs window-closed counts, template cost estimation, and per-channel breakdown for all modes.                                                                                                                                                                              |
| **`create_broadcast` RPC**        | The standard broadcast creation RPC (in `create_mass_messaging_tables_and_rpcs.sql`) already accepts `p_message_template_id` and `p_message_template_params`. Only the product/service-specific RPCs are missing them.                                                                             |
| **`broadcasts` table schema**     | Already has `message_template_id varchar(100)` and `message_template_params jsonb` columns. No schema migration needed.                                                                                                                                                                            |
