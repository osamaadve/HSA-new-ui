# Phase 3: API Routes Specification

**Purpose:** Fix all admin API routes to be complete, secure, and aligned with Phase 1 DB changes  
**Depends on:** Phase 1 (DB migration) must be complete  
**Files to modify:** 12 route files + 0 new files

**Implementation Status: ✅ COMPLETE (2026-03-18, updated 2026-03-19)**

- ✅ 7 unprotected routes wrapped with `withPermissionCheck` (5 global + 2 tenant)
- ✅ `providers/route.ts` — new PUT handler with `ai_settings.edit_providers` calling `update_global_ai_provider` RPC
- ✅ `subscription-tiers/[tier]/route.ts` — tier name validation added
- ✅ `channel-defaults/[channelType]/route.ts` — channel type validation added
- ✅ `ai-limits/usage/route.ts` — `reset_all` action added with credential counter reset

**New Routes Created (2026-03-19):**

- ✅ `POST /api/tenants/[tenantId]/ai-limits/suspend/route.ts` — Suspend AI for tenant (date + reason), permission: `tenant_settings.ai_limits_edit`
- ✅ `POST /api/tenants/[tenantId]/ai-limits/unsuspend/route.ts` — Unsuspend AI, clears `suspended_until` + `suspension_reason`
- ✅ `PUT /api/tenants/[tenantId]/ai-credentials/[credentialId]/route.ts` — Edit credential metadata (key_name, priority, limits) without changing the API key

**Bug Fixes (2026-03-19):**

- ✅ Fixed `ai-limits-tab.tsx` calling wrong URL `/ai-limits/reset-usage` → corrected to `/ai-limits/usage` with `{action: 'reset_daily'|'reset_monthly'}` body
- ✅ Fixed `ai-credentials-tab.tsx` interface field `tokensThisMonth` → `tokensUsedThisMonth` to match RPC output

---

## 1. CRITICAL: Missing Permission Guards (5 routes)

These routes have **NO `withPermissionCheck()`** — any authenticated admin can call them regardless of role:

| Route                                                           | Methods   | Required Permission                                            | Status             |
| --------------------------------------------------------------- | --------- | -------------------------------------------------------------- | ------------------ |
| `api/admin/ai-settings/subscription-tiers/route.ts`             | GET       | `ai_settings.view`                                             | **❌ UNPROTECTED** |
| `api/admin/ai-settings/subscription-tiers/[tier]/route.ts`      | GET, PUT  | `ai_settings.view` / `ai_settings.edit_tiers`                  | **❌ UNPROTECTED** |
| `api/admin/ai-settings/channel-defaults/route.ts`               | GET       | `ai_settings.view`                                             | **❌ UNPROTECTED** |
| `api/admin/ai-settings/channel-defaults/[channelType]/route.ts` | GET, PUT  | `ai_settings.view` / `ai_settings.edit_channels`               | **❌ UNPROTECTED** |
| `api/admin/ai-settings/providers/route.ts`                      | GET       | `ai_settings.view`                                             | **❌ UNPROTECTED** |
| `api/tenants/[tenantId]/ai-quota/route.ts`                      | GET       | `tenant_settings.ai_limits`                                    | **❌ UNPROTECTED** |
| `api/tenants/[tenantId]/ai-limits/usage/route.ts`               | GET, POST | `tenant_settings.ai_limits` / `tenant_settings.ai_limits_edit` | **❌ UNPROTECTED** |

### Fix for each:

**`subscription-tiers/route.ts`** — Wrap GET:

```typescript
import { withPermissionCheck } from "@/lib/auth/api-permission-guard";

export const GET = withPermissionCheck(
  "ai_settings.view",
  async (request, context) => {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase.rpc("get_subscription_tiers");
    // ...
  },
);
```

**`subscription-tiers/[tier]/route.ts`** — Wrap GET and PUT:

```typescript
export const GET = withPermissionCheck('ai_settings.view', async (request, context) => { ... })
export const PUT = withPermissionCheck('ai_settings.edit_tiers', async (request, context) => { ... })
```

**`channel-defaults/route.ts`** — Wrap GET:

```typescript
export const GET = withPermissionCheck('ai_settings.view', async (request, context) => { ... })
```

**`channel-defaults/[channelType]/route.ts`** — Wrap GET and PUT:

```typescript
export const GET = withPermissionCheck('ai_settings.view', async (request, context) => { ... })
export const PUT = withPermissionCheck('ai_settings.edit_channels', async (request, context) => { ... })
```

**`providers/route.ts`** — Wrap GET:

```typescript
export const GET = withPermissionCheck('ai_settings.view', async (request, context) => { ... })
```

**`ai-quota/route.ts`** — Wrap GET:

```typescript
export const GET = withPermissionCheck('tenant_settings.ai_limits', async (request, context) => { ... })
```

**`ai-limits/usage/route.ts`** — Wrap GET and POST:

```typescript
export const GET = withPermissionCheck('tenant_settings.ai_limits', async (request, context) => { ... })
export const POST = withPermissionCheck('tenant_settings.ai_limits_edit', async (request, context) => { ... })
```

---

## 2. MISSING: Providers PUT Route (No way to update global providers)

The `api/admin/ai-settings/providers/route.ts` only has a GET method. There is **no PUT/PATCH** to update provider settings (enable/disable, change base URL, update rate limits, update costs).

**No RPC exists either** — there's no `update_global_ai_provider()` function in the migration.

### Need to add:

**New RPC (in Phase 1 migration):**

```sql
CREATE OR REPLACE FUNCTION public.update_global_ai_provider(
  p_provider TEXT,
  p_settings JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE public.global_ai_provider_settings SET
    is_enabled = COALESCE((p_settings->>'is_enabled')::BOOLEAN, is_enabled),
    is_default_fallback = COALESCE((p_settings->>'is_default_fallback')::BOOLEAN, is_default_fallback),
    api_base_url = COALESCE(p_settings->>'api_base_url', api_base_url),
    api_version = COALESCE(p_settings->>'api_version', api_version),
    default_chat_model = COALESCE(p_settings->>'default_chat_model', default_chat_model),
    default_embedding_model = COALESCE(p_settings->>'default_embedding_model', default_embedding_model),
    available_models = CASE
      WHEN p_settings->'available_models' IS NOT NULL
      THEN ARRAY(SELECT jsonb_array_elements_text(p_settings->'available_models'))
      ELSE available_models END,
    requests_per_minute_limit = COALESCE((p_settings->>'requests_per_minute_limit')::INTEGER, requests_per_minute_limit),
    requests_per_day_limit = COALESCE((p_settings->>'requests_per_day_limit')::INTEGER, requests_per_day_limit),
    tokens_per_minute_limit = COALESCE((p_settings->>'tokens_per_minute_limit')::INTEGER, tokens_per_minute_limit),
    cost_per_1k_input_tokens = COALESCE((p_settings->>'cost_per_1k_input_tokens')::NUMERIC, cost_per_1k_input_tokens),
    cost_per_1k_output_tokens = COALESCE((p_settings->>'cost_per_1k_output_tokens')::NUMERIC, cost_per_1k_output_tokens),
    updated_at = now()
  WHERE provider = p_provider;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Provider not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;
```

**New route handler in `providers/route.ts`:**

```typescript
export const PUT = withPermissionCheck(
  "ai_settings.edit_providers",
  async (request: NextRequest, context) => {
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    if (!body.provider) {
      return NextResponse.json(
        { error: "Provider is required" },
        { status: 400 },
      );
    }

    const { data, error } = await supabase.rpc("update_global_ai_provider", {
      p_provider: body.provider,
      p_settings: body,
    });

    if (error) {
      return NextResponse.json(
        { error: "Failed to update provider" },
        { status: 500 },
      );
    }
    return NextResponse.json(data);
  },
);
```

> **Note:** This RPC needs to be added to the Phase 1 migration as well. Update the Phase 1 spec.

---

## 3. MISSING: Input Validation on Write Routes

All PUT/POST routes pass `body` directly to RPC with **zero server-side validation**. The RPCs do some validation via CHECK constraints, but the API layer should catch bad input early.

### Routes needing validation:

**`subscription-tiers/[tier]/route.ts` PUT:**

```typescript
// Validate tier name
const validTiers = ["free", "basic", "pro", "enterprise"];
if (!validTiers.includes(tier)) {
  return NextResponse.json({ error: "Invalid tier" }, { status: 400 });
}
// Validate body is non-empty object
if (!body || typeof body !== "object" || Object.keys(body).length === 0) {
  return NextResponse.json(
    { error: "Settings body required" },
    { status: 400 },
  );
}
```

**`channel-defaults/[channelType]/route.ts` PUT:**

```typescript
const validChannels = [
  "web",
  "whatsapp",
  "messenger",
  "instagram",
  "telegram",
  "tiktok",
];
if (!validChannels.includes(channelType)) {
  return NextResponse.json({ error: "Invalid channel type" }, { status: 400 });
}
```

> Note: The tenant channel settings route at `ai-settings/[channelType]/route.ts` already has this validation. The global one doesn't.

**`ai-limits/route.ts` PUT:**
No validation on body contents. Should validate:

- `messagesPerDay` is null or positive integer
- `modelTemperature` is 0-2
- `primaryAiProvider` is one of: gemini, groq, openai, anthropic
- Feature toggle values are boolean
- etc.

**`ai-credentials/route.ts` POST:**
Already validates provider and apiKey — ✅ Good.

**`ai-limits/usage/route.ts` POST:**
Already validates `action` field — ✅ Good.

---

## 4. MISSING: Providers Individual GET Route

Currently, getting a single provider requires fetching ALL providers and filtering client-side (via `get_global_ai_providers()` which returns an array). There's no route like `api/admin/ai-settings/providers/[provider]/route.ts`.

### Recommendation:

Low priority — the GET all route works fine since there are only 5 providers. Skip for now.

---

## 5. FIELD PASSTHROUGH ANALYSIS

All routes that write data pass `body` (or specific fields) directly to RPCs. After Phase 1 expands the RPCs, the routes automatically support new fields without code changes because they use generic JSONB passthrough:

| Route                                     | RPC Called                                        | Body Handling          | New Fields Support      |
| ----------------------------------------- | ------------------------------------------------- | ---------------------- | ----------------------- |
| `subscription-tiers/[tier]` PUT           | `update_subscription_tier(tier, body)`            | Full JSONB passthrough | ✅ Auto (after RPC fix) |
| `channel-defaults/[channelType]` PUT      | `update_channel_default(type, body)`              | Full JSONB passthrough | ✅ Auto (after RPC fix) |
| `tenants/[id]/ai-limits` PUT              | `upsert_tenant_ai_limits(id, body)`               | Full JSONB passthrough | ✅ Auto (after RPC fix) |
| `tenants/[id]/ai-settings/[ch]` PUT       | `upsert_tenant_ai_channel_settings(id, ch, body)` | Full JSONB passthrough | ✅ Already complete     |
| `tenants/[id]/ai-credentials` POST        | `upsert_tenant_ai_credential(...)`                | Explicit fields        | ✅ Already complete     |
| `tenants/[id]/ai-credentials/[id]` DELETE | `delete_tenant_ai_credential(...)`                | No body                | ✅ No change needed     |
| `tenants/[id]/ai-credentials/[id]` PATCH  | `toggle_tenant_ai_credential(...)`                | `isActive` only        | ✅ Already complete     |
| `tenants/[id]/ai-quota` GET               | `check_ai_quota(id)`                              | No body                | ✅ Auto (after RPC fix) |
| `tenants/[id]/ai-limits/usage` GET        | Direct table query                                | Column names           | ✅ No change needed     |
| `tenants/[id]/ai-limits/usage` POST       | Direct table update                               | Reset actions          | ✅ No change needed     |

**Key insight:** Because the write routes use JSONB passthrough (`p_settings: body`), the API routes themselves don't need modification when new DB columns are added — only the RPCs need updating (Phase 1).

---

## 6. MISSING: Usage Route Doesn't Include Token Reset

`ai-limits/usage/route.ts` POST supports `reset_daily` and `reset_monthly` actions. But:

- `reset_monthly` resets `messages_this_month` and `tokens_this_month` ✅
- `reset_daily` only resets `messages_today` — doesn't reset hourly counters

### Add:

```typescript
if (action === "reset_all") {
  const { error } = await supabase
    .from("tenant_ai_limits")
    .update({
      messages_today: 0,
      messages_this_month: 0,
      tokens_this_month: 0,
      last_daily_reset: new Date().toISOString(),
      last_monthly_reset: new Date().toISOString(),
    })
    .eq("tenant_id", tenantId);
  // ...
}
```

---

## 7. MISSING: No Route to Suspend/Unsuspend Tenant AI

There's no dedicated route to suspend a tenant's AI access. Currently, you'd have to use the `ai-limits` PUT route with `{ "aiEnabled": false }` or `{ "suspendedUntil": "2026-04-01T00:00:00Z", "suspensionReason": "..." }`.

### Recommendation:

Add a convenience endpoint:

**New file: `api/tenants/[tenantId]/ai-limits/suspend/route.ts`**

```typescript
export const POST = withPermissionCheck(
  "tenant_settings.ai_limits_edit",
  async (request, context) => {
    const { tenantId } = await context.params;
    const { action, reason, until } = await request.json();
    const supabase = createSupabaseAdminClient();

    if (action === "suspend") {
      await supabase
        .from("tenant_ai_limits")
        .update({
          suspended_until:
            until || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          suspension_reason: reason || "Suspended by admin",
        })
        .eq("tenant_id", tenantId);
    } else if (action === "unsuspend") {
      await supabase
        .from("tenant_ai_limits")
        .update({
          suspended_until: null,
          suspension_reason: null,
        })
        .eq("tenant_id", tenantId);
    } else if (action === "disable") {
      await supabase
        .from("tenant_ai_limits")
        .update({
          ai_enabled: false,
        })
        .eq("tenant_id", tenantId);
    } else if (action === "enable") {
      await supabase
        .from("tenant_ai_limits")
        .update({
          ai_enabled: true,
          suspended_until: null,
          suspension_reason: null,
        })
        .eq("tenant_id", tenantId);
    }

    return NextResponse.json({ success: true });
  },
);
```

Low priority — can use existing PUT route for now.

---

## 8. EXISTING ROUTES: Already Working Correctly

These routes are properly implemented and need no changes:

| Route                                       | Methods          | Permission Guard                            | RPC                                                            | Status |
| ------------------------------------------- | ---------------- | ------------------------------------------- | -------------------------------------------------------------- | ------ |
| `tenants/[id]/ai-limits/route.ts`           | GET, PUT, DELETE | ✅ `ai_limits` / `ai_limits_edit`           | `get_tenant_ai_limits`, `upsert_tenant_ai_limits`              | ✅     |
| `tenants/[id]/ai-settings/route.ts`         | GET              | ✅ `ai_channels`                            | `get_tenant_ai_settings`                                       | ✅     |
| `tenants/[id]/ai-settings/[ch]/route.ts`    | GET, PUT, DELETE | ✅ `ai_channels` / `ai_channels_edit`       | `get_ai_channel_settings`, `upsert_tenant_ai_channel_settings` | ✅     |
| `tenants/[id]/ai-credentials/route.ts`      | GET, POST        | ✅ `ai_credentials` / `ai_credentials_edit` | `get_tenant_ai_credentials`, `upsert_tenant_ai_credential`     | ✅     |
| `tenants/[id]/ai-credentials/[id]/route.ts` | DELETE, PATCH    | ✅ `ai_credentials_edit`                    | `delete_tenant_ai_credential`, `toggle_tenant_ai_credential`   | ✅     |

---

## 9. SUMMARY: All Changes Needed

### Must Fix (Security):

1. Add `withPermissionCheck` to 7 unprotected routes (5 global + 2 tenant)

### Must Fix (Functionality):

2. Add `update_global_ai_provider` RPC to Phase 1 migration
3. Add PUT handler to `providers/route.ts`

### Should Fix (Quality):

4. Add input validation to `subscription-tiers/[tier]` PUT
5. Add input validation to `channel-defaults/[channelType]` PUT
6. Add `reset_all` action to usage POST route

### Nice to Have (Low Priority):

7. Add suspend/unsuspend convenience route
8. Add individual provider GET route

### No Changes Needed:

- Tenant AI limits routes (GET/PUT/DELETE) — ✅
- Tenant AI channel settings routes (GET/PUT/DELETE) — ✅
- Tenant AI credentials routes (GET/POST/DELETE/PATCH) — ✅
- All JSONB passthrough routes auto-support new Phase 1 columns

---

## 10. ADDITIONAL FINDINGS (Final Verification Pass)

### 10.1 No Audit Logging on Sensitive Operations

Other admin routes (system-admins CRUD) use `logAdminActivity()` for audit trails. **None of the AI settings routes log admin actions.** These operations are sensitive:

- Changing subscription tier limits (affects all tenants on that tier)
- Modifying global channel defaults (affects all tenants)
- Adding/deleting tenant API keys (security-sensitive)
- Enabling/disabling AI for a tenant
- Resetting usage counters

**Should add** `logAdminActivity()` calls to:

| Route                                     | Action to Log                                     |
| ----------------------------------------- | ------------------------------------------------- |
| `subscription-tiers/[tier]` PUT           | `AI_TIER_UPDATED` with tier name + changed fields |
| `channel-defaults/[channelType]` PUT      | `AI_CHANNEL_DEFAULT_UPDATED` with channel type    |
| `providers/` PUT (new)                    | `AI_PROVIDER_UPDATED` with provider name          |
| `tenants/[id]/ai-limits` PUT              | `TENANT_AI_LIMITS_UPDATED` with tenant ID         |
| `tenants/[id]/ai-limits` DELETE           | `TENANT_AI_LIMITS_RESET` with tenant ID           |
| `tenants/[id]/ai-credentials` POST        | `TENANT_AI_CREDENTIAL_ADDED` with provider        |
| `tenants/[id]/ai-credentials/[id]` DELETE | `TENANT_AI_CREDENTIAL_DELETED`                    |
| `tenants/[id]/ai-credentials/[id]` PATCH  | `TENANT_AI_CREDENTIAL_TOGGLED`                    |
| `tenants/[id]/ai-limits/usage` POST       | `TENANT_AI_USAGE_RESET` with action type          |

**Priority:** Medium — important for compliance and debugging but not blocking.

### 10.2 Response Format Inconsistency

Routes return data in different wrapper formats:

| Route                              | Response Format                                |
| ---------------------------------- | ---------------------------------------------- |
| `subscription-tiers/` GET          | `{ tiers: [...] }`                             |
| `subscription-tiers/[tier]` GET    | `{ tier: {...} }`                              |
| `subscription-tiers/[tier]` PUT    | `{ success: true, tier: {...} }` (from RPC)    |
| `channel-defaults/` GET            | `{ channels: [...] }`                          |
| `channel-defaults/[ch]` PUT        | `{ success: true, channel: {...} }` (from RPC) |
| `providers/` GET                   | `{ providers: [...] }`                         |
| `tenants/[id]/ai-limits` GET       | `{ limits: {...} }`                            |
| `tenants/[id]/ai-limits` PUT       | RPC result directly (no wrapper)               |
| `tenants/[id]/ai-limits` DELETE    | `{ success: true, message: "..." }`            |
| `tenants/[id]/ai-settings` GET     | `{ settings: [...] }`                          |
| `tenants/[id]/ai-quota` GET        | `{ quota: {...} }`                             |
| `tenants/[id]/ai-credentials` GET  | `{ credentials: [...] }`                       |
| `tenants/[id]/ai-limits/usage` GET | `{ usage: {...} }`                             |

The `ai-limits` PUT returns RPC result directly without wrapping, while other PUT routes wrap in `{ success, ... }`. Minor inconsistency.

**Priority:** Low — cosmetic, doesn't affect functionality.

### 10.3 `global_ai_provider_settings` Uses `createSupabaseAdminClient` Not Auth Client

All global admin routes use `createSupabaseAdminClient()` (service role key) instead of the authenticated user's client from `withPermissionCheck`. This means:

- RLS policies are bypassed (using service role)
- The RPC functions use `SECURITY DEFINER` so they already run as superuser

This is **correct behavior** for admin operations but worth documenting. The permission check at the route level provides the authorization layer; the DB call uses service role for unrestricted access.

**Priority:** No action needed — just documentation.

### 10.4 Missing `use_own_api_keys` Toggle Route

When all credentials are deleted, the `delete_tenant_ai_credential` RPC automatically sets `use_own_api_keys = false`. But there's no way for an admin to **explicitly toggle** `use_own_api_keys` without adding/removing credentials.

Scenario: Admin wants to temporarily use global keys for a tenant that has their own keys configured (e.g., for debugging).

**Fix:** The existing `ai-limits` PUT route already supports this via `{ "useOwnApiKeys": false }`. But the `upsert_tenant_ai_limits` RPC doesn't currently write `use_own_api_keys` — it's only set by the credential RPC. After Phase 1 RPC fix (which adds all missing fields), this will work automatically.

**Priority:** Low — already handled by Phase 1 RPC fix.

### 10.5 No Tenant Existence Validation

None of the tenant routes validate that `tenantId` actually exists before calling RPCs. If an invalid UUID is passed:

- `get_tenant_ai_limits` returns null (handled gracefully)
- `upsert_tenant_ai_limits` will fail on FK constraint (returns 500)
- `get_tenant_ai_credentials` returns empty array (handled)
- Direct table queries return empty results (handled)

**Should add** a tenant existence check on write operations:

```typescript
// Before writes:
const { data: tenant } = await supabase
  .from("tenants")
  .select("id")
  .eq("id", tenantId)
  .single();
if (!tenant) {
  return NextResponse.json({ error: "Tenant not found" }, { status: 404 });
}
```

**Priority:** Low — FK constraints catch it, but 404 is better UX than 500.

### 10.6 Credential Update (PUT) Not Supported

The credential routes support POST (create/upsert) and PATCH (toggle active only). There's **no way to update** a credential's:

- `key_name`
- `priority`
- `allowed_models`
- `daily_request_limit` / `hourly_request_limit` / `monthly_token_limit`

The only way is to delete and re-create (which resets counters).

**Should add** a PUT handler on `ai-credentials/[credentialId]/route.ts`:

```typescript
export const PUT = withPermissionCheck(
  "tenant_settings.ai_credentials_edit",
  async (request, context) => {
    const { tenantId, credentialId } = await context.params;
    const body = await request.json();
    const supabase = createSupabaseAdminClient();

    const updateFields: Record<string, any> = {};
    if (body.keyName !== undefined) updateFields.key_name = body.keyName;
    if (body.priority !== undefined) updateFields.priority = body.priority;
    if (body.allowedModels !== undefined)
      updateFields.allowed_models = body.allowedModels;
    if (body.dailyRequestLimit !== undefined)
      updateFields.daily_request_limit = body.dailyRequestLimit;
    if (body.hourlyRequestLimit !== undefined)
      updateFields.hourly_request_limit = body.hourlyRequestLimit;
    if (body.monthlyTokenLimit !== undefined)
      updateFields.monthly_token_limit = body.monthlyTokenLimit;

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json(
        { error: "No fields to update" },
        { status: 400 },
      );
    }

    updateFields.updated_at = new Date().toISOString();

    const { error } = await supabase
      .from("tenant_ai_credentials")
      .update(updateFields)
      .eq("id", credentialId)
      .eq("tenant_id", tenantId);

    if (error) {
      return NextResponse.json(
        { error: "Failed to update credential" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  },
);
```

**Priority:** Medium — needed for full credential management.

### 10.7 `get_subscription_tiers` / `get_channel_defaults` Fetch All Then Filter

The single-item GET routes (`subscription-tiers/[tier]` and `channel-defaults/[channelType]`) fetch ALL items via RPC then filter in JavaScript:

```typescript
const tierData = (data || []).find((t: { tier: string }) => t.tier === tier);
```

This works fine for small datasets (4 tiers, 6 channels) but is slightly inefficient. No action needed — the data is tiny.

**Priority:** None — not worth fixing.

### 10.8 Missing `OPTIONS` Handler for CORS

None of the admin API routes have explicit OPTIONS handlers. Next.js App Router handles CORS via middleware or `next.config.js`, so this is likely handled at a higher level. But worth verifying that the admin panel's fetch calls don't get CORS-blocked.

**Priority:** None — should be handled by Next.js middleware.

### 10.9 Missing Token Reset in Daily Reset

The usage route's `reset_daily` action only resets `messages_today`:

```typescript
{ messages_today: 0, last_daily_reset: new Date().toISOString() }
```

It does NOT reset credential hourly/daily counters on `tenant_ai_credentials`. If a tenant's credential hit its hourly limit, resetting the tenant's daily usage doesn't help.

**Should also add** credential counter reset when doing usage resets:

```typescript
if (action === "reset_daily") {
  // Reset tenant daily counter
  await supabase
    .from("tenant_ai_limits")
    .update({
      messages_today: 0,
      last_daily_reset: new Date().toISOString(),
    })
    .eq("tenant_id", tenantId);

  // Also reset credential daily counters
  await supabase
    .from("tenant_ai_credentials")
    .update({
      requests_today: 0,
      requests_this_hour: 0,
    })
    .eq("tenant_id", tenantId);
}
```

**Priority:** Medium — important for complete reset behavior.

---

## 11. COMPLETE PRIORITY MATRIX

### P0 — Security (Must Fix Before Production):

1. Add `withPermissionCheck` to 7 unprotected routes
2. Add `update_global_ai_provider` RPC + providers PUT route

### P1 — Functionality (Should Fix):

3. Add input validation to tier PUT and channel PUT routes
4. Add `reset_all` action to usage POST route
5. Add credential counters reset to usage reset actions
6. Add credential PUT route for updating key metadata

### P2 — Quality (Medium Priority):

7. Add audit logging to all write operations (9 routes)
8. Add tenant existence validation on write routes
9. Fix `use_own_api_keys` toggle (auto-fixed by Phase 1 RPC update)

### P3 — Nice to Have (Low Priority):

10. Add suspend/unsuspend convenience route
11. Normalize response format (consistent wrapping)
12. Add individual provider GET route
13. Verify CORS handling works for admin panel

---

## 12. PHASE 1 ADDENDUM

The following must be added to the Phase 1 DB migration spec:

- **New RPC:** `update_global_ai_provider(p_provider, p_settings)` — update global provider settings

---

## 13. VERIFICATION CHECKLIST

After changes:

- [ ] All 12 route files have proper `withPermissionCheck` guards
- [ ] Support role gets 403 on all AI settings routes
- [ ] Admin role can view but not edit global settings
- [ ] Super admin can view and edit everything
- [ ] `update_global_ai_provider` RPC works
- [ ] Providers PUT route updates provider settings
- [ ] Invalid tier name returns 400
- [ ] Invalid channel type returns 400
- [ ] Usage reset actions work (daily, monthly, all)
- [ ] All routes return proper error codes and messages
