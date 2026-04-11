# WhatsApp Business Template Management — Implementation Plan

## Overview

Add a dedicated feature to list, sync, manage, and track WhatsApp Business API message templates from Meta's Graph API. This replaces the current manual template name entry with an auto-fetched, selectable template system.

**Current State:** Users must manually type the Meta-approved template name in the broadcast wizard. No validation, no preview, no parameter mapping, no usage tracking.

**Target State:** Full template management UI with auto-sync from Meta, visual template preview, parameter mapping, usage analytics, and seamless integration into broadcast wizard + conversation takeover.

---

## Review Notes (Codebase Cross-Reference)

The following notes were added after a thorough review of the existing codebase to ensure this plan is complete, consistent, and builds correctly on the current features.

### Verified Alignment

- **Architecture pattern** matches existing: Next.js UI → `withManagerContext` API routes → Supabase Edge Functions → tenant schema RPCs → public wrappers with `p_tenant_id` routing
- **WhatsApp provider interface** (`_shared/whatsapp-providers/types.ts`) already has optional `sendTemplateMessage?()` at line 127 ✅
- **Meta provider** (`_shared/whatsapp-providers/meta.ts`) already implements `sendTemplateMessage()` at line 131 ✅
- **WAHA provider** (`_shared/whatsapp-providers/waha.ts`) has no template support — plan correctly notes this ✅
- **Broadcast sender** (`broadcast-sender/index.ts:545-609`) already handles window check + template fallback in `sendViaWhatsApp()` ✅
- **WhatsApp send** (`whatsapp-send/index.ts:226-248`) already dispatches template sends ✅
- **Broadcast wizard** (`manager-broadcasts/new/page.tsx:957-963`) currently has manual text input — confirmed ✅
- **BroadcastDraft type** already has `message_template_id` and `message_template_params` fields (line 93-94) ✅
- **Clone schema** (`20260311_fix_clone_schema_triggers.sql`) automatically clones ALL tables, sequences, functions, triggers, views, and RLS policies from source schema — **no separate migration needed for Phase 6** ✅
- **Navigation** lives in `apps/admin/lib/navigation.tsx` — `supportManagerNavigation` array at line 87 ✅
- **TemplatePicker** (`manager-ai-conversations/components/TemplatePicker.tsx`) is for conversation reply templates, not WhatsApp Business templates — plan correctly adds a new section/tab ✅
- **MessagingWindowIndicator** already shows "يتطلب قالب رسالة مدفوع" when window is closed for WhatsApp ✅
- **Meta API v18.0** matches existing `meta.ts:63` base URL ✅
- **Factory** (`_shared/whatsapp-providers/factory.ts:100-116`) maps `config.business_account_id` → `businessAccountId` and `config.access_token` → `accessToken` ✅

### Issues Found & Fixes Required

1. **`message_template_id` naming confusion** — The existing field `draft.message_template_id` holds the template **name** (e.g., "broadcast_promo_v1"), not a UUID. But this plan introduces `whatsapp_templates.id` (UUID). The broadcast wizard should store the template **name** in `message_template_id` (as it does today) and the edge function resolves the UUID internally. Plan text at Phase 5.1 line 294 updated to clarify.

2. **`message_template_params` type inconsistency** — Currently:
   - `BroadcastDraft` (page.tsx:94): `Record<string, string>`
   - Broadcast API (route.ts:124): defaults to `[]` (array)
   - Broadcast type (broadcast-sender/index.ts:73): `unknown[]`
   - Meta provider (meta.ts:134): expects `Record<string, string>`
   - The template send in broadcast-sender (line 586-588) tries to parse as string or use as object
     → **Decision**: Standardize on `Record<string, string>` everywhere. The broadcast DB column should store JSONB object, not array. Update broadcast-sender to always pass object to provider.

3. **Existing bug: send route missing template data** — `social-conversations/[sessionId]/send/route.ts:84-86` sets `message_type = 'template'` when window is closed but does NOT pass `template_name` or `template_params`, causing `whatsapp-send` to reject with error at line 228-232. This feature fixes that gap (Phase 5.5).

4. **Header parameter support** — `sendTemplateMessage()` in `meta.ts:153-159` only sends body parameters. Templates can have `{{1}}` in text headers too (per Meta API Reference line 472). The implementation should support header component parameters.

5. **Meta API pagination** — Template listing uses `?limit=100` but accounts with >100 templates need cursor pagination. The sync edge function should handle the `paging.cursors.after` field in Meta's response.

6. **Missing TypeScript types** — No shared types file planned for `WhatsAppTemplate`, `WhatsAppTemplateUsage` interfaces in the admin app's `lib/types/` directory.

7. **Auto-sync strategy unspecified** — Plan only covers manual sync button. Consider: should a cron job auto-sync daily? Or sync on first page load if `last_synced_at > 24h`?

8. **Parameter-to-contact mapping** — Broadcast wizard "parameter mapping inputs" need to specify how parameters map to contact fields (e.g., `{{1}}` → `contact.display_name`, `{{2}}` → manual value). The UI should offer both auto-map from contact fields and manual entry.

9. **Media header templates** — Templates can have IMAGE/VIDEO/DOCUMENT headers (not just TEXT). The sync should store header format, and the send flow should support passing media URLs for media-header templates.

10. **Rate limit handling for sync** — Meta allows 100 calls/hour per WABA (noted in plan). The sync edge function should cache `last_synced_at` and refuse re-sync within a cooldown (e.g., 5 minutes) unless `force_refresh=true`.

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  UI Layer (Next.js)                                             │
│  ├── /manager-whatsapp-templates       (Template management)    │
│  ├── /manager-broadcasts/new           (Template picker in wizard)│
│  └── /manager-ai-conversations         (Template picker in chat)│
├─────────────────────────────────────────────────────────────────┤
│  API Routes (Next.js)                                           │
│  ├── /api/manager/whatsapp-templates            (CRUD + sync)   │
│  ├── /api/manager/whatsapp-templates/sync       (Sync from Meta)│
│  └── /api/manager/whatsapp-templates/[id]/usage (Usage tracking)│
├─────────────────────────────────────────────────────────────────┤
│  Edge Functions (Supabase)                                      │
│  └── whatsapp-template-sync   (Fetches templates from Meta API) │
├─────────────────────────────────────────────────────────────────┤
│  Database (Supabase / Tenant Schema)                            │
│  ├── whatsapp_templates        (Synced template definitions)    │
│  └── whatsapp_template_usage   (Per-send usage tracking)        │
├─────────────────────────────────────────────────────────────────┤
│  External API                                                   │
│  └── Meta Graph API v18.0      (GET /WABA_ID/message_templates) │
└─────────────────────────────────────────────────────────────────┘
```

---

## Phase 1: Database Schema

### File: `supabase/migrations/templates/create_whatsapp_templates.sql`

### Table: `template.whatsapp_templates`

Stores synced template definitions from Meta.

```sql
CREATE TABLE IF NOT EXISTS template.whatsapp_templates (
    id uuid NOT NULL DEFAULT gen_random_uuid(),

    -- Meta template identifiers
    meta_template_id character varying(100) NOT NULL,  -- Meta's template ID
    name character varying(200) NOT NULL,               -- Template name (e.g., "broadcast_promo_v1")

    -- Template content
    language character varying(10) NOT NULL DEFAULT 'ar',  -- ar, en, etc.
    category character varying(30) NOT NULL,                -- MARKETING, UTILITY, AUTHENTICATION
    status character varying(30) NOT NULL DEFAULT 'PENDING',-- APPROVED, PENDING, REJECTED, DISABLED

    -- Components (header, body, footer, buttons)
    components jsonb NOT NULL DEFAULT '[]'::jsonb,
    -- Example: [
    --   {"type": "HEADER", "format": "TEXT", "text": "عرض خاص!"},
    --   {"type": "BODY", "text": "مرحباً {{1}}, لدينا عرض {{2}} بخصم {{3}}%"},
    --   {"type": "FOOTER", "text": "الشروط والأحكام"},
    --   {"type": "BUTTONS", "buttons": [{"type": "URL", "text": "تسوق الآن", "url": "https://..."}]}
    -- ]

    -- Parameter info (extracted from components)
    parameter_count integer DEFAULT 0,
    parameter_names jsonb DEFAULT '[]'::jsonb,  -- ["customer_name", "offer_name", "discount"]

    -- Preview
    body_text text,                           -- Extracted body text for quick preview
    header_text text,                         -- Extracted header text (for TEXT headers)
    header_format character varying(20),      -- TEXT, IMAGE, VIDEO, DOCUMENT (from Meta)
    header_media_url text,                    -- Example media URL from Meta (for preview)
    footer_text text,                         -- Extracted footer text
    example_values jsonb DEFAULT '[]'::jsonb, -- Example parameter values from Meta

    -- Quality & limits
    quality_score character varying(20),       -- GREEN, YELLOW, RED (from Meta)

    -- Usage tracking
    total_sends integer DEFAULT 0,
    total_delivered integer DEFAULT 0,
    total_read integer DEFAULT 0,
    total_failed integer DEFAULT 0,
    last_used_at timestamp with time zone,

    -- Sync metadata
    last_synced_at timestamp with time zone DEFAULT now(),
    raw_meta_response jsonb,                  -- Full Meta API response for debugging

    -- Status
    is_active boolean DEFAULT true,           -- Local toggle (independent of Meta status)

    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),

    CONSTRAINT whatsapp_templates_pkey PRIMARY KEY (id),
    CONSTRAINT whatsapp_templates_meta_id_lang UNIQUE (meta_template_id, language)
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_name ON template.whatsapp_templates(name);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_status ON template.whatsapp_templates(status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_category ON template.whatsapp_templates(category);
CREATE INDEX IF NOT EXISTS idx_whatsapp_templates_active ON template.whatsapp_templates(is_active, status);
```

### Table: `template.whatsapp_template_usage`

Per-send usage tracking for cost monitoring.

```sql
CREATE TABLE IF NOT EXISTS template.whatsapp_template_usage (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    template_id uuid NOT NULL REFERENCES template.whatsapp_templates(id),
    broadcast_id uuid,                        -- NULL for conversation sends; references template.broadcasts(id)
    session_id uuid,                          -- Chat session ID for conversation sends
    recipient_phone character varying(20),
    status character varying(20) DEFAULT 'sent',  -- sent, delivered, read, failed
    error_message text,
    created_at timestamp with time zone DEFAULT now(),

    CONSTRAINT whatsapp_template_usage_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_template_usage_template ON template.whatsapp_template_usage(template_id);
CREATE INDEX IF NOT EXISTS idx_template_usage_broadcast ON template.whatsapp_template_usage(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_template_usage_created ON template.whatsapp_template_usage(created_at DESC);
```

### RPC Functions Needed

| Function                                                                          | Purpose                             |
| --------------------------------------------------------------------------------- | ----------------------------------- |
| `template.sync_whatsapp_templates(p_templates jsonb)`                             | Upsert templates from Meta API sync |
| `template.get_whatsapp_templates(p_status, p_category, p_search, p_active_only)`  | List templates with filters         |
| `template.get_whatsapp_template_by_name(p_name, p_language)`                      | Get single template by name         |
| `template.track_template_usage(p_template_id, p_broadcast_id, p_phone, p_status)` | Record usage                        |
| `template.get_template_usage_stats(p_template_id, p_days)`                        | Usage analytics                     |
| Public wrappers for all above with `p_tenant_id` routing                          |

---

## Phase 2: Edge Function — Template Sync

### File: `supabase/functions/whatsapp-template-sync/index.ts`

Fetches templates from Meta Graph API and syncs to database.

### Meta Graph API Endpoint

```
GET https://graph.facebook.com/v18.0/{WABA_ID}/message_templates
    ?fields=name,language,status,category,components,quality_score
    &limit=100
Authorization: Bearer {ACCESS_TOKEN}
```

**Key fields from Meta response:**

- `name` — Template name
- `language` — Language code
- `status` — APPROVED, PENDING, REJECTED, DISABLED, IN_APPEAL, PAUSED
- `category` — MARKETING, UTILITY, AUTHENTICATION
- `components[]` — Array of {type, format, text, example, buttons[]}
- `quality_score.score` — GREEN, YELLOW, RED

### Implementation Notes

- Get `WABA_ID` (WhatsApp Business Account ID) from `messaging_channels.config.business_account_id` where `channel_type = 'whatsapp'` and `provider_type = 'meta_cloud'` (verified: `factory.ts:105` maps this field)
- Get `ACCESS_TOKEN` from `messaging_channels.config.access_token` (same row) (verified: `factory.ts:104`)
- WAHA provider (`provider_type = 'waha'`) does NOT support templates — skip sync and return `{ success: false, error: 'WAHA provider does not support templates' }`
- Parse `components[]` to extract `body_text`, `header_text`, `header_format`, `footer_text`, `parameter_count`
- For HEADER components: store `format` field (TEXT, IMAGE, VIDEO, DOCUMENT) in `header_format`; store `example.header_handle[0]` URL in `header_media_url` if media type
- Parameters are `{{1}}`, `{{2}}` etc. in body text — count and map to names if available from `example` field
- **Pagination**: Meta API returns `paging.cursors.after` when more pages exist. The sync function must loop through all pages until no `after` cursor remains
- **Sync cooldown**: Check `last_synced_at` of most recent template. If < 5 minutes ago and `force_refresh !== true`, return cached count without re-fetching
- **Error handling**: If Meta returns 401/403, return clear error: "Access token expired or invalid. Re-authenticate in Meta Business Manager."
- **Auto-sync strategy**: On first load of the template management page, trigger sync if `last_synced_at > 24 hours`. No cron needed initially — can be added later if demand exists

### Request/Response

```typescript
// POST /whatsapp-template-sync
interface SyncRequest {
  tenant_id: string;
  force_refresh?: boolean; // Bypass cache
}

interface SyncResponse {
  success: boolean;
  synced_count: number;
  new_count: number;
  updated_count: number;
  removed_count: number;
  errors?: string[];
}
```

---

## Phase 3: API Routes

### File: `apps/admin/app/api/manager/whatsapp-templates/route.ts`

```typescript
// GET /api/manager/whatsapp-templates
// Query: ?status=APPROVED&category=MARKETING&search=promo&active_only=true
// Returns: { templates: [...], meta: { total, synced_at } }

// (No POST — templates are created in Meta Business Manager, synced here)
```

### File: `apps/admin/app/api/manager/whatsapp-templates/sync/route.ts`

```typescript
// POST /api/manager/whatsapp-templates/sync
// Triggers sync from Meta API
// Returns: { success, synced_count, new_count, updated_count }
```

### File: `apps/admin/app/api/manager/whatsapp-templates/[templateId]/route.ts`

```typescript
// GET /api/manager/whatsapp-templates/[templateId]
// Returns template detail + usage stats

// PATCH /api/manager/whatsapp-templates/[templateId]
// Toggle is_active (local enable/disable)
```

### File: `apps/admin/app/api/manager/whatsapp-templates/[templateId]/usage/route.ts`

```typescript
// GET /api/manager/whatsapp-templates/[templateId]/usage
// Query: ?days=30
// Returns usage analytics: daily sends, delivery rate, read rate
```

---

## Phase 4: Template Management UI

### File: `apps/admin/app/(manager)/manager-whatsapp-templates/page.tsx`

Full management page with:

### Layout

- **Header**: Title + "مزامنة من Meta" sync button + last sync time
- **Stats Cards**: Total templates, Approved, Pending, Marketing, Utility
- **Filter Bar**: Status filter, Category filter, Search
- **Templates Grid/List**: Card-based layout

### Template Card

```
┌──────────────────────────────────────┐
│ 📋 broadcast_promo_v1          [AR] │
│ ─────────────────────────────────── │
│ Category: MARKETING                  │
│ Status: ● APPROVED                   │
│ Quality: 🟢 GREEN                    │
│ ─────────────────────────────────── │
│ عرض خاص!                            │
│ مرحباً {{1}}, لدينا عرض {{2}}...    │
│ ─────────────────────────────────── │
│ 📊 234 sent | 89% delivered | 45% read│
│ Last used: 2 hours ago               │
│ ─────────────────────────────────── │
│ [Toggle Active] [View Usage]         │
└──────────────────────────────────────┘
```

### Template Detail Dialog

- Full template preview with all components (header, body, footer, buttons)
- Parameter list with example values
- Usage chart (last 30 days: sends, delivered, read, failed)
- Enable/disable toggle
- Copy template name button

---

## Phase 5: Integration Points (Updates to Existing Files)

### 5.1 Broadcast Wizard — Template Picker

**File:** `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`

**Current:** Manual text input for template name
**Update:** Replace with a dropdown/picker that loads from `whatsapp_templates` table

```
Changes:
- Replace the Input field (currently at line ~957-963) in the WhatsApp template section with a Select dropdown
- Fetch approved templates: GET /api/manager/whatsapp-templates?status=APPROVED&active_only=true
- Show template preview when selected (body text with parameter placeholders)
- Add parameter mapping inputs when template has parameters:
  - For each {{N}} parameter, show a row with:
    - Dropdown: "Auto-map from contact field" (display_name, phone_number, email) OR "Manual value"
    - Text input for manual value
  - Store as Record<string, string> e.g. {"1": "{{contact.display_name}}", "2": "العرض الجديد", "3": "20"}
- Auto-populate draft.message_template_id with template NAME (not UUID — matches existing field semantics)
- Auto-populate draft.message_template_params as Record<string, string>
- NOTE: The existing BroadcastDraft type (line 93-94) already has these fields.
  Existing type inconsistency: message_template_params is Record<string, string> in the draft
  but stored as unknown[] in broadcast-sender. Normalize to Record<string, string> everywhere.
```

### 5.2 Broadcast Sender — Template Usage Tracking

**File:** `supabase/functions/broadcast-sender/index.ts`

```
Changes in sendViaWhatsApp():
- After successful template send, call track_template_usage RPC
- Resolve template_id from template_name using get_whatsapp_template_by_name
- Track: template_id, broadcast_id, recipient phone, status
```

### 5.3 WhatsApp Send — Template Usage on Conversation Sends

**File:** `supabase/functions/whatsapp-send/index.ts`

```
Changes (after line ~263, after storeAgentMessage block):
- After successful template send (messageType === 'template' && result.success), call track_template_usage RPC
- Resolve template_id from body.template_name using get_whatsapp_template_by_name RPC
- Track: template_id, broadcast_id=null, session_id=body.session_id, phone, status
- This captures conversation takeover template sends that don't go through broadcast-sender
```

### 5.4 AI Conversations — Template Picker Enhancement

**File:** `apps/admin/app/(manager)/manager-ai-conversations/components/TemplatePicker.tsx`

The existing TemplatePicker (258 lines) handles **conversation reply templates** (pre-written text snippets).
WhatsApp Business templates are fundamentally different (Meta-approved, parameterized, paid).

```
Changes:
- Add new prop: windowOpen: boolean (from conversation detail)
- Add a "قوالب واتساب" tab/section ABOVE the existing conversation templates
- Only shown when channel === 'whatsapp' AND windowOpen === false
- Fetch: GET /api/manager/whatsapp-templates?status=APPROVED&active_only=true
- Show template cards with: name, category badge, body_text preview, parameter_count
- Selecting a WhatsApp template should:
  1. Fill the reply textarea with a note: "[قالب واتساب: template_name]"
  2. Call onSelect with a structured object (not plain text) — requires updating the
     onSelect prop type from (content: string) => void to:
     (content: string, meta?: { type: 'whatsapp_template', template_name: string, template_params: Record<string, string> }) => void
  3. Show parameter inputs inline before confirming selection
- The parent page (manager-ai-conversations/page.tsx) must handle the meta object
  and pass template_name + template_params to the send API when meta.type === 'whatsapp_template'
```

### 5.5 Social Conversations Send Route — Template Support

**File:** `apps/admin/app/api/manager/social-conversations/[sessionId]/send/route.ts`

**Existing Bug (line 84-86):** When `!windowOpen` for WhatsApp, the route sets `message_type = 'template'`
but does NOT pass `template_name` or `template_params`. This causes `whatsapp-send` to reject at
line 228-232 with error: "template_name is required for template messages".

```
Changes:
- Accept additional body fields: template_name, template_params, template_language
  (Update body destructuring at line 38 from just { message } to { message, template_name, template_params, template_language })
- When message_type === 'template' (line 84-86), also pass to sendPayload:
  sendPayload.template_name = template_name  (required)
  sendPayload.template_params = template_params || {}
  sendPayload.template_language = template_language || 'ar'
- If !windowOpen and no template_name provided, return 400:
  "Window closed and no template selected. A WhatsApp template is required."
```

### 5.6 WhatsApp Provider Types — Template List Method

**File:** `supabase/functions/_shared/whatsapp-providers/types.ts`

```
Changes:
- Add optional listMessageTemplates?() method to WhatsAppProvider interface
```

### 5.7 Meta Cloud Provider — Template List + Header Param Support

**File:** `supabase/functions/_shared/whatsapp-providers/meta.ts`

```
Changes:
1. Implement listMessageTemplates():
   - Requires businessAccountId (available via MetaCloudConfig, line 228 in config)
   - Calls GET /v18.0/{businessAccountId}/message_templates?fields=name,language,status,category,components,quality_score&limit=100
   - Handle pagination: loop while response.paging.cursors.after exists
   - Parse response into normalized template array
   - Return: Array<{ meta_template_id, name, language, status, category, components, quality_score }>

2. Fix sendTemplateMessage() to support header parameters (currently line 131-179):
   - Current code only builds body component parameters
   - Templates with TEXT headers containing {{1}} need a header component too
   - Updated components array should conditionally include:
     { type: 'header', parameters: [{ type: 'text', text: headerValue }] }
     when header params are provided
   - Accept optional headerParams parameter or extract from params object
     Convention: params keys starting with 'header_' go to header component
```

### 5.8 Navigation — Add Templates Link

**File:** `apps/admin/lib/navigation.tsx`

```
Changes in supportManagerNavigation array (line 87-196):
- Add after the "البث" (broadcasts) entry at line 123:
  {
    label: "قوالب واتساب",
    href: "/manager-whatsapp-templates",
    icon: FileText,   // Import from lucide-react (already imported at line 30 but currently unused)
    status: "new",
  }
- Import FileText at top if not already imported (check line 1-30)
```

---

## Phase 6: Clone Schema Support

**No separate migration needed.**

The existing `clone_schema` function (`20260311_fix_clone_schema_triggers.sql`) automatically clones ALL tables, sequences, functions, triggers, views, and RLS policies from the source schema to the target schema. As long as the new `whatsapp_templates` and `whatsapp_template_usage` tables + RPC functions are created in the `template` schema (Phase 1), they will be automatically included when a new tenant is provisioned via `clone_schema`.

```
Verification checklist (no code changes needed):
✅ whatsapp_templates table — cloned via pg_tables loop (line 107-161)
✅ whatsapp_template_usage table — same
✅ All RPC functions — cloned via pg_proc loop (line 263-280)
✅ Triggers (updated_at) — cloned via information_schema.triggers loop (line 290-324)
✅ Foreign key constraints — cloned via pg_constraint loop (line 167-233)
✅ Indexes — included via CREATE TABLE ... INCLUDING INDEXES (line 115)
✅ RLS policies — cloned via pg_policy loop (line 342-412)
```

---

## Data Flow Diagrams

### Sync Flow

```
Manager clicks "Sync" → POST /api/manager/whatsapp-templates/sync
  → Edge Function: whatsapp-template-sync
    → GET Meta Graph API /WABA_ID/message_templates
    → Parse templates
    → Upsert into tenant_schema.whatsapp_templates
  → Return sync stats to UI
```

### Broadcast Send Flow (with templates)

```
Broadcast wizard → User selects template from dropdown
  → draft.message_template_id = "broadcast_promo_v1"
  → draft.message_template_params = {"1": "العميل", "2": "العرض", "3": "20"}
  → POST /api/broadcasts (includes template fields)
  → broadcast-sender processes recipients:
    → Window open: sendTextMessage (free)
    → Window closed: sendTemplateMessage (paid, tracked)
      → whatsapp-send edge function
        → provider.sendTemplateMessage(phone, template_name, params, lang)
        → track_template_usage(template_id, broadcast_id, phone, status)
```

### Conversation Send Flow (with templates)

```
Manager in takeover → Window closed → Selects WhatsApp template
  → POST /api/manager/social-conversations/[sessionId]/send
    → message_type: 'template', template_name: '...', template_params: {...}
    → whatsapp-send edge function
      → provider.sendTemplateMessage(...)
      → track_template_usage(template_id, null, phone, status)
```

---

## File Summary

### New Files to Create

| File                                                                        | Type          | Description                      |
| --------------------------------------------------------------------------- | ------------- | -------------------------------- |
| `supabase/migrations/templates/create_whatsapp_templates.sql`               | SQL           | Tables + RPCs + public wrappers  |
| `supabase/functions/whatsapp-template-sync/index.ts`                        | Edge Function | Meta API sync with pagination    |
| `apps/admin/app/api/manager/whatsapp-templates/route.ts`                    | API Route     | List templates                   |
| `apps/admin/app/api/manager/whatsapp-templates/sync/route.ts`               | API Route     | Trigger sync                     |
| `apps/admin/app/api/manager/whatsapp-templates/[templateId]/route.ts`       | API Route     | Detail + toggle                  |
| `apps/admin/app/api/manager/whatsapp-templates/[templateId]/usage/route.ts` | API Route     | Usage stats                      |
| `apps/admin/app/(manager)/manager-whatsapp-templates/page.tsx`              | UI Page       | Template management              |
| `apps/admin/lib/types/whatsapp-template.ts`                                 | Types         | Shared TS interfaces (see below) |

#### New Types File: `apps/admin/lib/types/whatsapp-template.ts`

```typescript
export interface WhatsAppTemplate {
  id: string;
  meta_template_id: string;
  name: string;
  language: string;
  category: "MARKETING" | "UTILITY" | "AUTHENTICATION";
  status:
    | "APPROVED"
    | "PENDING"
    | "REJECTED"
    | "DISABLED"
    | "IN_APPEAL"
    | "PAUSED";
  components: WhatsAppTemplateComponent[];
  parameter_count: number;
  parameter_names: string[];
  body_text: string | null;
  header_text: string | null;
  header_format: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT" | null;
  footer_text: string | null;
  example_values: string[];
  quality_score: "GREEN" | "YELLOW" | "RED" | null;
  total_sends: number;
  total_delivered: number;
  total_read: number;
  total_failed: number;
  last_used_at: string | null;
  last_synced_at: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WhatsAppTemplateComponent {
  type: "HEADER" | "BODY" | "FOOTER" | "BUTTONS";
  format?: "TEXT" | "IMAGE" | "VIDEO" | "DOCUMENT";
  text?: string;
  example?: { header_handle?: string[]; body_text?: string[][] };
  buttons?: Array<{
    type: string;
    text: string;
    url?: string;
    phone_number?: string;
  }>;
}

export interface WhatsAppTemplateUsageStats {
  daily_stats: Array<{
    date: string;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
  }>;
  totals: { sent: number; delivered: number; read: number; failed: number };
  delivery_rate: number;
  read_rate: number;
}
```

### Existing Files to Update

| File                                                                              | Changes                                                           |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `supabase/functions/_shared/whatsapp-providers/types.ts`                          | Add `listMessageTemplates?()` to interface                        |
| `supabase/functions/_shared/whatsapp-providers/meta.ts`                           | Implement `listMessageTemplates()` + header param support in send |
| `supabase/functions/broadcast-sender/index.ts`                                    | Add template usage tracking + fix `message_template_params` type  |
| `supabase/functions/whatsapp-send/index.ts`                                       | Add template usage tracking after send                            |
| `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`                        | Replace template text input with Select picker + param mapping UI |
| `apps/admin/app/(manager)/manager-ai-conversations/components/TemplatePicker.tsx` | Add WhatsApp templates tab + update onSelect signature            |
| `apps/admin/app/api/manager/social-conversations/[sessionId]/send/route.ts`       | Fix existing bug: pass template_name/params when window closed    |
| `apps/admin/lib/navigation.tsx`                                                   | Add "قوالب واتساب" link after "البث" entry (line ~123)            |

---

## Implementation Order

1. **Database schema** — Tables + RPCs + public wrappers (foundation)
2. **TypeScript types** — `apps/admin/lib/types/whatsapp-template.ts` (shared interfaces)
3. **Meta provider** — `listMessageTemplates()` method + fix `sendTemplateMessage()` header param support
4. **Sync edge function** — Fetch with pagination + upsert + sync cooldown
5. **API routes** — List, sync, detail, toggle, usage
6. **Template management UI page** — Grid/list view + detail dialog + sync button
7. **Navigation** — Add "قوالب واتساب" to sidebar (`navigation.tsx`)
8. **Broadcast wizard integration** — Replace text input with picker + parameter mapping UI
9. **Fix send route bug** — `social-conversations/[sessionId]/send/route.ts` — pass template_name/params when window closed
10. **Conversation integration** — TemplatePicker WhatsApp tab + onSelect signature update
11. **Usage tracking** — In broadcast-sender + whatsapp-send
12. **Normalize `message_template_params`** — Standardize to `Record<string, string>` across broadcast-sender, API route, and draft type

**Note:** Phase 6 (Clone Schema) requires no code changes — `clone_schema` automatically handles new tables/functions.

---

## Meta API Reference

- **List templates:** `GET /{WABA_ID}/message_templates?fields=name,language,status,category,components,quality_score&limit=100`
- **Template statuses:** APPROVED, PENDING, REJECTED, DISABLED, IN_APPEAL, PAUSED, LIMIT_EXCEEDED
- **Categories:** MARKETING, UTILITY, AUTHENTICATION
- **Component types:** HEADER (text/image/video/document), BODY, FOOTER, BUTTONS
- **Parameters:** `{{1}}`, `{{2}}` in body text; `{{1}}` in header (if text header)
- **Rate limits:** 100 calls/hour per WABA
- **Auth:** Bearer token (same `access_token` used for sending)

---

## Notes

- **WAHA provider** does NOT support templates — the UI should show a clear message: "قوالب الرسائل متاحة فقط مع Meta Cloud API. قم بالترقية لاستخدام القوالب."
- **Template approval** happens in Meta Business Manager, not in our system. We only sync and use.
- **Cost:** Template messages are paid per Meta's pricing. Usage tracking helps monitor costs.
- **Languages:** A single template can have multiple language versions. Each is a separate row in our table.
