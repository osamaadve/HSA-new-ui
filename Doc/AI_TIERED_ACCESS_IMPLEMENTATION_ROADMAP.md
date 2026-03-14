# AI Tiered Access — Implementation Roadmap

> **Purpose**: Ordered implementation guide for the AI assistant. Each task references exact sections and line ranges in `AI_CUSTOMER_TIERED_ACCESS_ANALYSIS.md` (referred to as `ANALYSIS` below). Tasks are ordered by dependency — complete each task before moving to the next.

> **How to use**: Read each task, go to the referenced `ANALYSIS` lines for full context, implement, then move to the next task.

---

## Category Index

| Category                             | Description                                       | Tasks |
| ------------------------------------ | ------------------------------------------------- | ----- |
| **A. Schema Fixes**                  | Database constraint and column fixes              | A1-A2 |
| **B. RPC Fixes**                     | Fix broken or incomplete SQL functions            | B1-B4 |
| **C. Webhook Fixes**                 | Fix TypeScript webhook edge functions             | C1-C7 |
| **D. Escalation Route Fix**          | Fix manager escalation API route                  | D1    |
| **E. create_ticket RPC Enhancement** | Add platform contact_id + chat_session_id support | E1    |
| **F. Webhook Ticket Parity**         | Port WhatsApp ticket features to other webhooks   | F1-F3 |
| **G. Layer 2 Schema**                | Contact list purpose column + tier detection RPC  | G1-G3 |
| **H. Layer 2 AI Integration**        | Webhook tier detection + AI context enrichment    | H1-H3 |
| **I. Shared UI Component**           | ContactTierManager component + API routes         | I1-I6 |
| **J. Unified Customer Page**         | New manager-customers page                        | J1-J4 |
| **K. Auto-Conversion**               | Optional automatic tier promotion                 | K1-K4 |

---

## Dependency Graph (Simplified)

```
A1 ──→ C1, C2, C3, C4, C5, D1, F1
A2 (none - independent)
B1 ──→ (unblocks duplicate detection for all users)
B2 ──→ (unblocks WhatsApp authenticated contact ticket history)
B3 ──→ H2 (contact ticket history for Layer 1/2)
B4 ──→ (safety guard)
C1-C5 ──→ F1 (webhook ticket creation works on all platforms)
C6, C7 ──→ (unblocks TikTok AI)
D1 ──→ (fixes manager escalation)
E1 ──→ F1, F2, F3 (create_ticket accepts platform fields)
F1-F3 ──→ (all platforms have full ticket features)
G1 ──→ G2 ──→ H1
G3 ──→ H2
H1-H3 ──→ I1 (tier system operational before UI)
I1-I6 ──→ J1 (shared component before unified page)
J1-J4 ──→ (standalone after I)
K1 ──→ K2 ──→ K3 ──→ K4 (sequential)
```

---

## A. Schema Fixes

### A1. Expand tickets source CHECK constraint

**Priority**: CRITICAL — Blocks ticket creation for Messenger/Instagram/Telegram/TikTok

**Reference**: ANALYSIS Section 11.3 (line 537), Section 14.2 (line 940), Bug C1 (line 1517)

**What to do**: Alter the `tickets_source_check` constraint on the tickets table in BOTH the template schema and all tenant schemas to add 'messenger', 'instagram', 'telegram', 'tiktok'.

**Current constraint** (ANALYSIS line 539-545):

```sql
constraint tickets_source_check check (
    source::text = any (array['web','email','api','chat','phone','whatsapp'])
)
```

**Target constraint** (ANALYSIS line 655-662):

```sql
ALTER TABLE template.tickets DROP CONSTRAINT tickets_source_check;
ALTER TABLE template.tickets ADD CONSTRAINT tickets_source_check CHECK (
    source::text = ANY(ARRAY[
        'web','email','api','chat','phone',
        'whatsapp','messenger','instagram','telegram','tiktok'
    ])
);
```

**Depends on**: Nothing
**Unblocks**: C1, C2, C3, C4, C5, D1, F1

---

### A2. Add purpose column to contact_lists

**Priority**: HIGH — Required for Layer 2 tier system

**Reference**: ANALYSIS Section 12.2 Phase B1 (line 714-719), Section 4.3.A (line 268)

**What to do**: Add `purpose` column to `contact_lists` table in template + all tenant schemas. Seed default `ai_recognized` lists.

```sql
ALTER TABLE template.contact_lists
    ADD COLUMN IF NOT EXISTS purpose varchar(30) DEFAULT 'general'
    CHECK (purpose IN ('general', 'ai_recognized', 'broadcast', 'segment'));
```

**Depends on**: Nothing
**Unblocks**: G1, G2

---

## B. RPC Fixes

### B1. Fix check_similar_tickets RPC (completely broken)

**Priority**: CRITICAL — Duplicate detection is 100% non-functional for ALL users

**Reference**: ANALYSIS Section 21.1 (line 1265-1287), Bugs C4+C5 (line 1521-1522)

**What to do**: Rewrite the `check_similar_tickets` public RPC:

- Replace `t.customer_id` with `t.requester_id` (column doesn't exist)
- Remove `LEFT JOIN %I.ticket_statuses ts ON t.status_id = ts.id` (table doesn't exist)
- Use `t.status` varchar directly instead of `ts.name`

**Current broken SQL** (ANALYSIS line 1269-1280):

```sql
WHERE t.customer_id = $1  -- WRONG: column is requester_id
LEFT JOIN %I.ticket_statuses ts ON t.status_id = ts.id  -- WRONG: table doesn't exist
```

**Depends on**: Nothing
**Unblocks**: Duplicate detection works for all users

---

### B2. Fix resolve_whatsapp_contact tenant RPC (wrong column name)

**Priority**: HIGH — Recent tickets always empty for authenticated WhatsApp contacts

**Reference**: ANALYSIS Section 21.2 (line 1293-1307), Bug H8 (line 1536)

**What to do**: In the tenant-level `resolve_whatsapp_contact` function, fix the recent tickets subquery:

- Change `SELECT id, number, subject, status, created_at` to `SELECT id, ticket_number, subject, status, created_at`

**Depends on**: Nothing
**Unblocks**: WhatsApp authenticated contacts see ticket history

---

### B3. Create get_contact_recent_tickets RPC (NEW)

**Priority**: HIGH — Enables ticket history for Layer 1/2 contacts in AI context

**Reference**: ANALYSIS Section 12.2 Phase B3 (line 762-800), Section 11.6 (line 606-622)

**What to do**: Create new RPC that queries tickets by platform contact_id columns instead of requester_id.

**RPC signature and logic** (ANALYSIS line 765-797):

```sql
CREATE FUNCTION template.get_contact_recent_tickets(
    p_platform text, p_contact_id uuid, p_limit integer DEFAULT 5
) RETURNS TABLE(...)
-- Queries WHERE whatsapp_contact_id = $1 OR messenger_contact_id = $1 etc.
```

**Depends on**: E1 (platform contact_id columns must be populated on tickets first)
**Unblocks**: H2 (AI context for Layer 1/2)

---

### B4. Add UUID validation guard to create_chat_session (safety)

**Priority**: MEDIUM — Prevents crash if ai-chat-rag called directly with synthetic user_id

**Reference**: ANALYSIS Section 21.3 (line 1309-1325), Section 16.3 (line 1051-1077), Bug M7 (line 1549)

**What to do**: Add a check in `create_chat_session` that validates `p_user_id` is a valid UUID before inserting, or passes NULL if not.

**Depends on**: Nothing
**Unblocks**: Safety for direct ai-chat-rag calls

---

## C. Webhook Fixes

### C1. WhatsApp webhook: pass analyze_for_ticket

**Priority**: CRITICAL — AI ticket suggestion is currently dead code

**Reference**: ANALYSIS Section 17 (line 1105-1148), Bug C3 (line 1519)

**What to do**: In `supabase/functions/whatsapp-webhook/index.ts`, update `callAIChatRag()` to include `analyze_for_ticket: true` in the request body.

**Current** (ANALYSIS line 1087-1091):

```typescript
body: JSON.stringify({
  tenant_id,
  session_id,
  user_id,
  message,
  channel,
  context,
});
```

**Target**:

```typescript
body: JSON.stringify({
  tenant_id,
  session_id,
  user_id,
  message,
  channel,
  context,
  analyze_for_ticket: true,
});
```

**Depends on**: A1 (source constraint must be fixed first, otherwise tickets created would crash)
**Unblocks**: AI ticket creation works for WhatsApp

---

### C2. Messenger webhook: pass analyze_for_ticket + channel

**Priority**: CRITICAL — Same as C1 for Messenger

**Reference**: ANALYSIS Section 17.2 (line 1085-1091), Section 24.3 (line 1491)

**File**: `supabase/functions/messenger-webhook/index.ts`

**What to do**: Same as C1 — add `analyze_for_ticket: true` to callAIChatRag body. Verify `channel: 'messenger'` is already present.

**Depends on**: A1
**Unblocks**: AI ticket creation works for Messenger

---

### C3. Telegram webhook: pass analyze_for_ticket

**Priority**: CRITICAL — Same as C1 for Telegram

**Reference**: ANALYSIS Section 17.2 (line 1085-1091)

**File**: `supabase/functions/telegram-webhook/index.ts`

**What to do**: Same as C1.

**Depends on**: A1
**Unblocks**: AI ticket creation works for Telegram

---

### C4. Instagram webhook: pass analyze_for_ticket + add channel field

**Priority**: CRITICAL — Instagram also missing `channel` in AI request body

**Reference**: ANALYSIS Section 24.1 (line 1446-1459), Bug H9 (line 1537)

**File**: `supabase/functions/instagram-webhook/index.ts`

**What to do**: Add `analyze_for_ticket: true` AND `channel: 'instagram'` to callAIChatRag body. Currently Instagram passes `context` but NOT `channel` at the top level.

**Depends on**: A1
**Unblocks**: AI ticket creation + correct channel behavior for Instagram

---

### C5. TikTok webhook: fix user_id + context field name + add analyze_for_ticket

**Priority**: CRITICAL — TikTok AI is completely non-functional (400 error on every message)

**Reference**: ANALYSIS Section 24.2 (line 1461-1487), Bugs C6+C7 (line 1522-1523)

**File**: `supabase/functions/tiktok-webhook/index.ts`

**What to do**: Fix `callAiChat()` function:

1. Add `user_id` parameter (use `contact.user_id || 'tiktok:<contact_id>'`)
2. Rename `customer_context` to `context` in request body
3. Add `analyze_for_ticket: true`

**Current** (ANALYSIS line 1470-1471):

```typescript
body: JSON.stringify({
  tenant_id,
  session_id,
  message,
  channel: "tiktok",
  customer_context: { name, auth_status, platform }, // WRONG field name, missing user_id
});
```

**Target**:

```typescript
body: JSON.stringify({
  tenant_id,
  session_id,
  user_id: effectiveUserId,
  message,
  channel: "tiktok",
  context: { channel: "tiktok", auth_status, customer_name },
  analyze_for_ticket: true,
});
```

**Depends on**: A1
**Unblocks**: TikTok AI works + ticket creation

---

### C6. TikTok webhook: add handleTicketSuggestion function

**Priority**: HIGH — TikTok has no ticket creation mechanism

**Reference**: ANALYSIS Section 24.2 (line 1473), Bug M8 (line 1550)

**File**: `supabase/functions/tiktok-webhook/index.ts`

**What to do**: Add `handleTicketSuggestion()` function (port from Messenger/Telegram pattern). Call it after AI response if `aiResponse.ticket_suggestion?.should_create_ticket`.

**Pattern to follow**: Messenger's handleTicketSuggestion (ANALYSIS line 1032-1082 references `messenger-webhook/index.ts` lines 1032-1082)

**Depends on**: C5, A1
**Unblocks**: Tickets can be created from TikTok conversations

---

### C7. All webhooks: pass platform contact_id in ticket_data

**Priority**: HIGH — Tickets lack contact linkage

**Reference**: ANALYSIS Section 12.1 Phase A3 (line 682-710), Bug H1 (line 1529)

**Files**: All 5 webhook handleTicketSuggestion functions

**What to do**: In each webhook's handleTicketSuggestion, add the platform-specific contact_id and chat_session_id to ticketData:

WhatsApp: `whatsapp_contact_id: contact.contact_id, chat_session_id: sessionId`
Messenger: `messenger_contact_id: contact.contact_id, chat_session_id: session.session_id`
Telegram: `telegram_contact_id: contact.contact_id, chat_session_id: session.session_id`
Instagram: `instagram_contact_id: contact.contact_id, chat_session_id: session.session_id`
TikTok: `tiktok_contact_id: contact.contact_id, chat_session_id: session?.session_id`

**Depends on**: E1 (create_ticket RPC must accept these fields first)
**Unblocks**: Tickets are properly linked to social contacts

---

## D. Escalation Route Fix

### D1. Fix manager escalation route

**Priority**: CRITICAL — Wrong requester + missing contact_id + source crash

**Reference**: ANALYSIS Section 15 (line 961-1015), Bugs C2 (line 1518), H3 (line 1531), H4 (line 1532)

**File**: `apps/admin/app/api/manager/social-conversations/[sessionId]/escalate/route.ts`

**What to do** (3 fixes in one file):

1. **Fix C2**: Change `p_user_id: conv.linked_user_id || context.userId` to `p_user_id: conv.linked_user_id || null`
2. **Fix H3**: Map `conv.channel` + `conv.contact_id` to the correct platform contact_id field in ticketData
3. **Fix H4**: Add `chat_session_id: sessionId` to ticketData

**Mapping logic** (ANALYSIS line 2147-2152):

```typescript
const contactField = `${conv.channel}_contact_id`; // e.g., 'whatsapp_contact_id'
ticketData[contactField] = conv.contact_id;
ticketData.chat_session_id = sessionId;
```

**Depends on**: A1 (source constraint), E1 (create_ticket accepts these fields)
**Unblocks**: Correct escalation for all platforms

---

## E. create_ticket RPC Enhancement

### E1. Update create_ticket RPC to populate platform contact_id + chat_session_id

**Priority**: HIGH — 6 existing indexed columns are never populated

**Reference**: ANALYSIS Section 11.1 (line 493-524), Section 11.2 (line 526-542), Section 12.1 Phase A2 (line 655-679), Bugs H1+H2 (line 1529-1530)

**What to do**: Update the `create_ticket` public RPC to:

1. Extract 5 platform contact_id fields + chat_session_id from p_ticket_data
2. Include them in the INSERT statement

**Variables to add** (ANALYSIS line 660-666):

```sql
v_whatsapp_contact_id := (p_ticket_data->>'whatsapp_contact_id')::UUID;
v_messenger_contact_id := (p_ticket_data->>'messenger_contact_id')::UUID;
v_instagram_contact_id := (p_ticket_data->>'instagram_contact_id')::UUID;
v_telegram_contact_id := (p_ticket_data->>'telegram_contact_id')::UUID;
v_tiktok_contact_id := (p_ticket_data->>'tiktok_contact_id')::UUID;
v_chat_session_id := (p_ticket_data->>'chat_session_id')::UUID;
```

**Depends on**: Nothing (schema columns already exist)
**Unblocks**: C7, D1, F1, F2, F3, B3

---

## F. Webhook Ticket Parity

### F1. Port allow_guest_tickets check to Messenger/Telegram/Instagram

**Priority**: HIGH — These webhooks create tickets unconditionally for unauthenticated contacts

**Reference**: ANALYSIS Section 14.1 (line 923-938), Bug H5 (line 1533)

**What to do**: In Messenger, Telegram, and Instagram `handleTicketSuggestion()`, add at the top:

```typescript
if (contact.auth_status === "unauthenticated") {
  if (!channelConfig.auth_settings?.allow_guest_tickets) {
    console.log("Guest tickets not allowed for this tenant");
    return;
  }
}
```

Note: Messenger/Telegram don't receive `channelConfig` in handleTicketSuggestion params — update the function signature to accept it.

**Depends on**: A1, E1, C1-C5
**Unblocks**: Controlled ticket creation across all platforms

---

### F2. Port session-update to Messenger/Telegram/Instagram/TikTok

**Priority**: HIGH — These webhooks don't link tickets back to chat sessions

**Reference**: ANALYSIS Section 14.1 (line 935), Bug H6 (line 1534)

**What to do**: After successful ticket creation in handleTicketSuggestion, add:

```typescript
// Update chat session with ticket reference
await supabase.rpc("execute_sql", {
  sql: `UPDATE ${schemaName}.chat_sessions SET ticket_id = $1, updated_at = NOW() WHERE id = $2`,
  params: [ticketResult?.id, sessionId],
});
```

**Depends on**: E1, C7

---

### F3. Port contact-metadata-update to Messenger/Telegram/Instagram/TikTok

**Priority**: HIGH — These webhooks don't store ticket reference on contact record

**Reference**: ANALYSIS Section 14.1 (line 936), Bug H7 (line 1535)

**What to do**: After successful ticket creation, update the platform contact's metadata:

```typescript
await supabase.rpc("execute_sql", {
  sql: `UPDATE ${schemaName}.<platform>_contacts SET metadata = metadata || $1, updated_at = NOW() WHERE id = $2`,
  params: [
    JSON.stringify({
      last_ticket_id: ticketResult?.id,
      last_ticket_number: ticketNumber,
    }),
    contact.contact_id,
  ],
});
```

**Depends on**: E1, C7

---

## G. Layer 2 Schema

### G1. Seed default ai_recognized contact lists

**Priority**: HIGH — Required for Layer 2 to work

**Reference**: ANALYSIS Section 12.2 Phase B (line 712-760), Section 4.3.A (line 268)

**What to do**: Create a migration or seed function that creates one default `ai_recognized` contact list per tenant (or on-demand when first needed).

```sql
INSERT INTO template.contact_lists (name, description, list_type, purpose)
VALUES ('العملاء المعتمدون', 'العملاء المعتمدون للمساعد الذكي - يتم ترقية مستوى الخدمة تلقائياً', 'manual', 'ai_recognized');
```

**Depends on**: A2 (purpose column must exist)
**Unblocks**: G2, I2

---

### G2. Create get_contact_ai_tier RPC

**Priority**: HIGH — Backend for tier detection

**Reference**: ANALYSIS Section 12.2 Phase B2 (line 722-759)

**What to do**: Create tenant-level + public wrapper RPC that checks if a contact is in any `ai_recognized` list.

**Full RPC definition** in ANALYSIS line 725-759.

**Depends on**: A2, G1
**Unblocks**: H1, I3, I4

---

### G3. Create get_unified_customers RPC

**Priority**: MEDIUM — Backend for unified customer page

**Reference**: ANALYSIS Section 30.8 (line 2842-2884)

**What to do**: Create RPC that merges social_contacts view + users table + contact_list_members + ticket counts.

**Depends on**: A2, G2, E1
**Unblocks**: J1

---

## H. Layer 2 AI Integration

### H1. Update all webhooks with tier detection

**Priority**: HIGH — Webhooks must detect and pass tier to AI

**Reference**: ANALYSIS Section 12.3 Phase C1 (line 802-819), Section 28.4 (line 1967-2000)

**What to do**: In each webhook's message handler, after resolveContact:

```typescript
let tier = "anonymous";
if (contact.user_id) {
  tier = "authenticated";
} else {
  const tierResult = await supabase.rpc("get_contact_ai_tier", {
    p_tenant_id,
    p_platform,
    p_contact_id: contact.contact_id,
  });
  if (tierResult.data?.[0]) tier = "recognized";
}
context.contact_tier = tier;
context.contact_id = contact.contact_id;
```

**Depends on**: G2
**Unblocks**: H2, H3

---

### H2. Update ai-chat-rag to use tier-aware customer profile

**Priority**: HIGH — AI needs ticket history for Layer 2 contacts

**Reference**: ANALYSIS Section 16.5 (line 1099-1107), Section 12.3 Phase C (line 802-852)

**What to do**: In ai-chat-rag's `getCustomerProfile()`, when user_id is a synthetic string (starts with platform prefix), call `get_contact_recent_tickets` instead of `get_customer_recent_tickets`. Extract platform and contact_id from the context.

**Depends on**: B3, H1
**Unblocks**: AI has ticket history for Layer 1/2 contacts

---

### H3. Update ai-chat-rag system prompt with tier sections

**Priority**: HIGH — AI behavior must adapt per tier

**Reference**: ANALYSIS Section 12.3 Phase C2 (line 821-841), Section 29.11 (line 2560-2581)

**What to do**: Add tier-specific prompt sections after the existing channel-specific sections (around line 3073 of ai-chat-rag/index.ts). Prompt templates in ANALYSIS line 816-834.

**Depends on**: H1 (tier must be in context)
**Unblocks**: AI behaves differently per tier

---

## I. Shared UI Component

### I1. Extract ContactTierBadge from inline code

**Priority**: MEDIUM — Prep work for shared component

**Reference**: ANALYSIS Section 27.2 (line 1624-1636), Section 27.11 (line 1843-1852)

**What to do**: Extract the inline tier badge rendering from `manager-social-contacts/page.tsx` (lines 720-735) into a reusable `ContactTierBadge.tsx` component.

**File to create**: `apps/admin/components/contacts/ContactTierBadge.tsx`

**Depends on**: H1 (tier detection must work for badge to show 3 states)
**Unblocks**: I3

---

### I2. Create recognize/unrecognize API routes

**Priority**: MEDIUM — Required for Layer 1 <-> Layer 2 transitions

**Reference**: ANALYSIS Section 27.8 (line 1736-1808)

**Files to create**:

- `apps/admin/app/api/manager/social-contacts/recognize/route.ts` (POST + DELETE)
- `apps/admin/app/api/manager/social-contacts/[contactId]/tier/route.ts` (GET)

**API specs** in ANALYSIS line 1742-1808.

**Depends on**: G1, G2
**Unblocks**: I3

---

### I3. Build ContactTierManager component

**Priority**: MEDIUM — Shared component for all pages

**Reference**: ANALYSIS Section 27.3-27.10 (line 1638-1841)

**File to create**: `apps/admin/components/contacts/ContactTierManager.tsx`

**Component interface** in ANALYSIS line 1648-1681.
**Tier display states** in ANALYSIS line 1684-1698.
**Actions per tier** in ANALYSIS line 1700-1708.
**Variants** (badge, card, inline, full) in ANALYSIS line 1710-1734.
**Internal state management** in ANALYSIS line 1824-1841.

**Depends on**: I1, I2, G2
**Unblocks**: I4, I5, I6, J2

---

### I4. Create use-contact-tier hook

**Priority**: MEDIUM — Fetches and caches tier from API

**Reference**: ANALYSIS Section 27.11 (line 1851)

**File to create**: `apps/admin/components/contacts/use-contact-tier.ts`

**Depends on**: I2 (API route must exist)
**Unblocks**: I3 uses this hook

---

### I5. Integrate ContactTierManager into manager-social-contacts

**Priority**: MEDIUM — Replace inline badge + convert dialog

**Reference**: ANALYSIS Section 27.9 (line 1811-1822)

**What to do**: Replace inline code at lines 720-735 (badge), 765-770 (menu item), 817-874 (dialog), 202-207 + 313-357 (state + functions) with `<ContactTierManager>` variants.

**Depends on**: I3

---

### I6. Integrate ContactTierManager into manager-ai-conversations

**Priority**: MEDIUM — Replace shield icon + nav button + sidebar

**Reference**: ANALYSIS Section 27.9 (line 1819-1821)

**What to do**: Replace inline code at line 1154 (shield icon), 1389-1401 (nav button), 1820-1843 (sidebar) with `<ContactTierManager>` variants.

**Depends on**: I3

---

## J. Unified Customer Page

### J1. Create get_unified_customers RPC + API route

**Priority**: MEDIUM — Backend for unified page

**Reference**: ANALYSIS Section 30.8 (line 2842-2884), Section 30.3 (line 2700-2716)

**What to do**: Create the RPC (merges social_contacts + users + tier info + ticket counts) and a Next.js API route to call it.

**Depends on**: G2, G3, E1

---

### J2. Build manager-customers page shell

**Priority**: MEDIUM — Main unified customer page

**Reference**: ANALYSIS Section 30.4 (line 2718-2762), Section 30.9 (line 2886-2897)

**Files to create**:

```
apps/admin/app/(manager)/manager-customers/
    page.tsx
    components/CustomerTable.tsx
    components/CustomerFilters.tsx
    components/CustomerStats.tsx
```

**Depends on**: J1, I3

---

### J3. Build CustomerDetailPanel

**Priority**: MEDIUM — Slide-over detail view

**Reference**: ANALYSIS Section 30.5 (line 2764-2782)

**File to create**: `apps/admin/app/(manager)/manager-customers/components/CustomerDetailPanel.tsx`

**Depends on**: J2, I3

---

### J4. Build CustomerGuide (tier explanation)

**Priority**: LOW — Inline help guide in Arabic

**Reference**: ANALYSIS Section 30.6 (line 2784-2819), Section 30.7 (line 2821-2840)

**File to create**: `apps/admin/app/(manager)/manager-customers/components/CustomerGuide.tsx`

**Depends on**: J2

---

## K. Auto-Conversion

### K1. Add auto-conversion config to channel auth_settings

**Priority**: LOW — Tenant configuration for auto-promotion rules

**Reference**: ANALYSIS Section 29.8 (line 2488-2530), Section 29.9 (line 2532-2545)

**What to do**: Define the JSON schema for `auto_conversion` within `messaging_channels.auth_settings`. No schema migration needed — it's a jsonb column.

**Depends on**: G1, G2

---

### K2. Create evaluate_auto_recognize RPC

**Priority**: LOW — Auto-promote Layer 1 to Layer 2 by rules

**Reference**: ANALYSIS Section 29.4 Rule 1 (line 2359-2375), Section 29.7 (line 2458-2486)

**What to do**: Create RPC that evaluates AR-1 through AR-6 rules against a contact and auto-adds to ai_recognized list if criteria met.

**Depends on**: K1, G1, G2

---

### K3. Integrate auto-recognize into webhooks

**Priority**: LOW — Call evaluate_auto_recognize after each message

**Reference**: ANALYSIS Section 29.7 (line 2462-2485)

**What to do**: In each webhook, after processing AI response, call `evaluate_auto_recognize` if `auto_conversion.auto_recognize.enabled = true` in channel config.

**Depends on**: K2, H1

---

### K4. Implement email match auto-convert (AC-2)

**Priority**: LOW — Auto-link contacts when email matches existing user

**Reference**: ANALYSIS Section 29.13 (line 2625-2644), Section 29.6 (line 2395-2456)

**What to do**: When AI extracts an email (from entity extraction), check if it matches an existing user in `tenant.users`. If yes, auto-link the contact.

**Depends on**: K1, H1
**Note**: Full OTP flow (AC-1, ANALYSIS Section 29.12 line 2576-2616) requires email infrastructure — defer to later sprint.

---

## Execution Order (Linear)

For an AI assistant executing tasks one by one, follow this order:

```
 1. A1  — Expand source CHECK constraint
 2. E1  — Update create_ticket RPC (add platform contact_id + chat_session_id)
 3. B1  — Fix check_similar_tickets RPC
 4. B2  — Fix resolve_whatsapp_contact (number -> ticket_number)
 5. B4  — Add UUID guard to create_chat_session
 6. C1  — WhatsApp: pass analyze_for_ticket
 7. C2  — Messenger: pass analyze_for_ticket
 8. C3  — Telegram: pass analyze_for_ticket
 9. C4  — Instagram: pass analyze_for_ticket + channel
10. C5  — TikTok: fix user_id + context + analyze_for_ticket
11. C6  — TikTok: add handleTicketSuggestion
12. D1  — Fix escalation route (requester + contact_id + session_id)
13. C7  — All webhooks: pass platform contact_id in ticket_data
14. F1  — Port allow_guest_tickets check to Messenger/Telegram/Instagram
15. F2  — Port session-update to all platforms
16. F3  — Port contact-metadata-update to all platforms
17. A2  — Add purpose column to contact_lists
18. G1  — Seed ai_recognized contact lists
19. G2  — Create get_contact_ai_tier RPC
20. B3  — Create get_contact_recent_tickets RPC
21. H1  — Update webhooks with tier detection
22. H2  — Update ai-chat-rag with tier-aware customer profile
23. H3  — Update ai-chat-rag system prompt with tier sections
24. I1  — Extract ContactTierBadge component
25. I2  — Create recognize/unrecognize API routes
26. I4  — Create use-contact-tier hook
27. I3  — Build ContactTierManager component
28. I5  — Integrate into manager-social-contacts
29. I6  — Integrate into manager-ai-conversations
30. G3  — Create get_unified_customers RPC
31. J1  — Create unified customers API route
32. J2  — Build manager-customers page
33. J3  — Build CustomerDetailPanel
34. J4  — Build CustomerGuide
35. K1  — Add auto-conversion config schema
36. K2  — Create evaluate_auto_recognize RPC
37. K3  — Integrate auto-recognize into webhooks
38. K4  — Implement email match auto-convert
```
