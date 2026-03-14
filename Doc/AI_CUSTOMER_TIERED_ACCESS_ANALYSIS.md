# AI Customer Tiered Access - Analysis and Implementation Report

## Document Info

| Field               | Value                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Date**            | 2026-03-13                                                                                                                                             |
| **Status**          | Analysis Complete - Awaiting Approval                                                                                                                  |
| **Scope**           | AI chatbot interaction layers for social media contacts vs system users                                                                                |
| **Related Systems** | ai-chat-rag, whatsapp-webhook, messenger-webhook, telegram-webhook, convert-contact-to-user, contact_lists, contact_list_members, social_contacts view |

---

## 1. Problem Statement

The AI chatbot (ai-chat-rag) currently serves three types of callers, but treats ticket creation uniformly - requiring an authenticated user_id from the users table for full functionality. Social media contacts who are NOT converted to system users have degraded capabilities (tickets with requester_id = null, no customer profile context, no ticket history).

**Goal**: Define a 3-layer access model so the AI adapts its behavior based on the customer's status, without requiring every social contact to be converted into a full system user.

---

## 2. Current System Architecture

### 2.1 How Social Contacts Reach the AI

Each platform webhook follows the same pattern:

1. **Resolve contact** - e.g., resolve_whatsapp_contact RPC (creates contact record if new)
2. **Get/create chat session** - create_whatsapp_session RPC
3. **Determine effective user_id**:
   - File: `supabase/functions/whatsapp-webhook/index.ts` line 395
   - `const effectiveUserId = contact.user_id || 'whatsapp:<contact_id>'`
   - Messenger: `contact.user_id || 'messenger:<contact_id>'`
   - Telegram: `contact.user_id || 'telegram:<contact_id>'`
4. **Build AI context** - includes auth_status, customer_name, greeting
5. **Call ai-chat-rag** - passes user_id, context, channel
6. **Handle ticket suggestion** - handleTicketSuggestion() creates ticket if AI suggests one

### 2.2 Contact Resolution Returns

The resolve RPC returns a ContactInfo object:

```
contact_id: string       -- platform contact table UUID
user_id: string | null   -- null if not converted, real UUID if converted
auth_status: string      -- 'authenticated' or 'unauthenticated'
customer_name: string | null
customer_email: string | null
recent_tickets: array    -- only populated if user_id exists
is_new_contact: boolean
```

### 2.3 AI Context Passed to ai-chat-rag

File: `supabase/functions/whatsapp-webhook/index.ts` lines 799-832

```
channel: 'whatsapp'
auth_status: 'authenticated' | 'unauthenticated'
customer_name: string (only if authenticated)
customer_email: string (only if authenticated)
recent_tickets: array (only if authenticated)
is_new_session: boolean
greeting: string (different greetings for auth vs unauth)
```

### 2.4 How ai-chat-rag Uses Auth Status

File: `supabase/functions/ai-chat-rag/index.ts` lines 3073-3089

The system prompt includes channel-specific instructions:

- **Unauthenticated users**: AI gathers basic info (name, issue), gently offers email linking, "can create guest tickets"
- **Authenticated users**: AI personalizes with name, references ticket history

### 2.5 Ticket Creation from Social Channels

File: `supabase/functions/whatsapp-webhook/index.ts` lines 993-1142

The handleTicketSuggestion() function:

- Checks `contact.auth_status === 'unauthenticated'` and `channelConfig.auth_settings?.allow_guest_tickets`
- If guest tickets not allowed, silently returns (no ticket created)
- If allowed, creates ticket with `requester_id: contact.user_id || null`
- Stores `whatsapp_contact_id` in ticket metadata for traceability
- Default channel config includes `"allow_guest_tickets": true`

**NOTE**: The claim that all platform webhooks follow the identical pattern was DISPROVEN in sections 14 and 24. WhatsApp is significantly more mature. Instagram follows the Messenger/Telegram pattern. TikTok has a fundamentally different architecture (see section 24).

### 2.6 Contact-to-User Conversion (Layer 3 - Existing)

File: `supabase/functions/convert-contact-to-user/index.ts`

Full 3-step conversion:

1. Create auth.users record (requires email)
2. Create user_tenant_mapping (role: customer)
3. Create tenant users record + link contact via create_user_from_contact RPC

Result: contact.user_id is set, auth_status becomes 'authenticated'

### 2.7 Contact Lists System (Existing)

File: `supabase/migrations/templates/create_mass_messaging_tables_and_rpcs.sql`

**contact_lists table**:

- id, name, description
- list_type: 'manual' | 'dynamic' | 'import'
- filter_criteria: jsonb (for dynamic lists)
- auto_capture_config: jsonb (for auto-adding new contacts)
- contact_count (cached), is_active, created_by

**contact_list_members table**:

- list_id (FK to contact_lists)
- user_id (nullable - for system users)
- phone_number, email, display_name
- whatsapp_contact_id, messenger_contact_id, instagram_contact_id, telegram_contact_id, tiktok_contact_id
- is_subscribed, source_platform
- tags (jsonb), custom_fields (jsonb)

**Auto-capture mechanism**:
File: `supabase/migrations/templates/create_social_contacts_integration.sql` lines 542-610

- auto_add_contact_to_lists() - called by webhooks when a new contact arrives
- Checks all active lists with auto_capture_config.enabled = true
- Filters by allowed platforms in auto_capture_config.platforms array
- Inserts contact as member with platform-specific contact_id

**Existing sync function**:

- sync_contacts_to_list() - bulk sync contacts into a list with filters (platform, min_messages, active_since, auth_status)

---

## 3. The Three Layers

### Layer 1: Anonymous Social Contact (auth_status = 'unauthenticated')

**Who**: Any social media contact who messages the AI chatbot and has NOT been converted to a system user and is NOT in any recognized contact list (Layer 2).

**Current support**: MOSTLY BROKEN (verified in Sections 14-25)

- AI can respond to them via ai-chat-rag (WORKS)
- Contact resolution and session management (WORKS)
- AI conversation with knowledge base (WORKS)
- Entity extraction (name, phone, etc.) (WORKS)
- ~~Ticket creation works IF allow_guest_tickets = true~~ **BROKEN**: `analyze_for_ticket` is never passed by any webhook (Bug C3, Section 17), so AI ticket suggestion is always null. `handleTicketSuggestion()` is dead code.
- ~~Ticket confirmation message sent back via platform~~ **DEAD CODE**: Never reached because ticket_suggestion is always null.
- Tickets lack a direct link to the social contact — platform contact_id columns exist but are never populated (Bug H1, Section 11.2)
- AI does not know this is a "guest" vs "recognized" contact
- No differentiated prompt behavior beyond the basic auth_status check
- For Messenger/Instagram/Telegram/TikTok: ticket creation would also CRASH on source CHECK constraint even if analyze_for_ticket were fixed (Bug C1, Section 11.3)

### Layer 3: Full System User (auth_status = 'authenticated')

**Who**: Contacts explicitly converted by a manager via the convert-contact-to-user edge function. They have a full auth.users record, user_tenant_mapping, and tenant users entry.

**Current support**: PARTIALLY WORKING (verified in Sections 14-25)

- contact.user_id is set (real UUID from users table) (WORKS)
- Ticket creation uses proper requester_id (WORKS for WhatsApp only — other platforms crash on source constraint, Bug C1)
- Customer can access portal (has auth credentials) (WORKS)
- ~~AI context includes customer_name, customer_email, recent_tickets~~ **BROKEN for WhatsApp**: `resolve_whatsapp_contact` references `t.number` instead of `t.ticket_number` (Bug H8, Section 21.2), so recent_tickets is always empty.
- ~~Customer profile loaded in AI context~~ **WORKS** via `getCustomerProfile()` which calls `get_customer_recent_tickets` with real user_id — this RPC uses correct `ticket_number` column, so profile works. But WhatsApp webhook's own recent_tickets in ContactInfo is broken (separate issue).
- ~~Duplicate ticket detection works~~ **BROKEN for ALL users**: `check_similar_tickets` RPC references non-existent `t.customer_id` column and non-existent `ticket_statuses` table (Bugs C4+C5, Section 21.1). Fails silently on every call.

### Layer 2: Recognized Contact (via Contact List Membership) - PROPOSED

**Who**: Social media contacts that a manager has added to a specific "recognized" or "AI-enhanced" contact list per platform. They are NOT full system users, but the business has acknowledged them as known/trusted contacts.

**The Idea**: Create default per-platform contact lists (e.g., "WhatsApp Recognized Contacts", "Messenger Recognized Contacts"). When a contact is a member of such a list, the AI treats them as Layer 2 - giving them enhanced capabilities without requiring full user conversion.

---

## 4. Layer 2 Analysis: Contact-List-Based Tier

### 4.1 How It Would Work

1. **Setup**: When a tenant enables social media channels, the system creates default "recognized" contact lists per platform (or one unified list). These lists start empty.

2. **Population**: Managers add contacts to these lists via:
   - Manual selection from the social contacts page
   - Bulk import from filtered contact queries
   - Auto-capture rules (e.g., contacts with 5+ messages get auto-promoted)

3. **Detection**: During the webhook flow, after resolving the contact, the system checks if the contact is a member of any "recognized" list. If yes, the context passed to ai-chat-rag includes `contact_tier: 'recognized'`.

4. **AI Behavior**: The AI adapts its prompt:
   - Skips asking for basic info the system already has (name from display_name, phone from platform)
   - Can offer ticket creation with more confidence
   - Tickets include the contact_list_member metadata
   - AI can reference the contact's custom_fields and tags from the list

### 4.2 Existing Infrastructure That Supports This

| Component                               | Current State                                                        | Ready for Layer 2?                          |
| --------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------- |
| **contact_lists table**                 | Exists, supports manual/dynamic/import types                         | YES - can add a new list_type or use a flag |
| **contact_list_members table**          | Has platform-specific contact_id columns (whatsapp_contact_id, etc.) | YES - already links contacts to lists       |
| **auto_capture_config**                 | Exists on contact_lists, checked by auto_add_contact_to_lists()      | YES - could auto-promote contacts           |
| **sync_contacts_to_list()**             | Bulk sync with filters (platform, min_messages, auth_status)         | YES - can populate lists                    |
| **Manager UI (manager-contact-lists)**  | Full CRUD for lists, member management, import from social           | YES - already has the UI                    |
| **import-social API**                   | POST /api/contact-lists/[listId]/import-social                       | YES - imports social contacts into lists    |
| **tags and custom_fields on members**   | jsonb columns on contact_list_members                                | YES - can store tier metadata               |
| **Webhook auto_add_contact_to_lists()** | Called on new contacts, respects platform filter                     | PARTIALLY - needs tier-awareness            |

### 4.3 What Needs to Be Built

#### A. Schema Changes

1. **contact_lists table**: Add a `purpose` column or flag:

   ```sql
   ALTER TABLE template.contact_lists
     ADD COLUMN purpose varchar(30) DEFAULT 'general'
     CHECK (purpose IN ('general', 'ai_recognized', 'broadcast', 'segment'));
   ```

   Lists with purpose = 'ai_recognized' are the Layer 2 lists.

2. **Seed default lists**: When a tenant enables a social channel, create a default recognized list:

   ```sql
   INSERT INTO template.contact_lists (name, description, list_type, purpose)
   VALUES ('جهات اتصال واتساب المعتمدة', 'العملاء المعتمدون عبر واتساب', 'manual', 'ai_recognized');
   ```

3. **tickets table**: Add social_contact_id column for Layers 1 and 2:
   ```sql
   ALTER TABLE template.tickets
     ADD COLUMN social_contact_id uuid,
     ADD COLUMN social_platform varchar(20);
   ```

#### B. RPC: Check Contact Tier

New function to be called by webhooks:

```sql
CREATE FUNCTION template.get_contact_ai_tier(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(tier text, list_id uuid, list_name text, member_tags jsonb, custom_fields jsonb)
```

Logic:

1. Check if contact has user_id set -> return 'authenticated' (Layer 3)
2. Check if contact_id is in any contact_list with purpose = 'ai_recognized' -> return 'recognized' (Layer 2)
3. Otherwise -> return 'anonymous' (Layer 1)

#### C. Webhook Changes

In each webhook (whatsapp, messenger, telegram, instagram), after resolving contact:

```typescript
// After resolveContact()
const tier = await getContactAITier(supabase, tenantId, contact);
context.contact_tier = tier.tier; // 'anonymous' | 'recognized' | 'authenticated'
context.recognized_list_tags = tier.tags; // custom metadata from list membership
```

#### D. ai-chat-rag Changes

1. **ChatRequest.context** - add:

   ```typescript
   contact_tier?: 'anonymous' | 'recognized' | 'authenticated'
   contact_id?: string
   recognized_tags?: string[]
   ```

2. **System prompt** - tier-specific sections:
   - Anonymous: gather info, offer guest ticket
   - Recognized: use known info, confident ticket creation, reference tags
   - Authenticated: full personalization with profile and history

3. **Ticket analysis** - for recognized contacts, include their list tags and custom_fields in the analysis context

#### E. Ticket Creation Changes

Update handleTicketSuggestion() in all webhooks:

- Always pass social_contact_id and social_platform
- For Layer 2: include list membership metadata
- For Layer 1: include basic contact info from entity extraction

### 4.4 Advantages of the Contact-List Approach

| Advantage                        | Details                                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **Uses existing infrastructure** | contact_lists + contact_list_members tables already exist with all needed columns                                      |
| **Manager has full control**     | Managers decide who gets promoted - not automatic                                                                      |
| **Supports auto-promotion**      | auto_capture_config can be configured to auto-add contacts meeting criteria (e.g., 5+ messages, active in last 7 days) |
| **Per-platform granularity**     | Can have separate recognized lists per platform, or one unified list                                                   |
| **Rich metadata**                | contact_list_members has tags and custom_fields for CRM-like segmentation                                              |
| **No auth.users bloat**          | No Supabase Auth records created, no user_tenant_mapping needed                                                        |
| **Reversible**                   | Removing from list immediately downgrades to Layer 1                                                                   |
| **UI already exists**            | manager-contact-lists page has full CRUD, import, and member management                                                |
| **Integrates with broadcasts**   | Same lists can be used for targeted broadcast messaging                                                                |
| **Dynamic lists possible**       | list_type = 'dynamic' with filter_criteria enables automatic tier assignment based on contact activity                 |

### 4.5 Potential Concerns and Mitigations

| Concern                                                    | Mitigation                                                                                                                                                                          |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Performance: checking list membership on every message** | Cache tier result in webhook for session duration. The get_contact_ai_tier RPC is a simple indexed lookup (contact_id + purpose).                                                   |
| **Manager overhead: manual list management**               | Support dynamic lists with auto-capture. Example: auto_capture_config = {"enabled": true, "platforms": ["whatsapp"], "min_messages": 3} auto-adds contacts after 3 messages.        |
| **Multiple lists per contact**                             | The tier check returns the first match. Contact can be in multiple lists - we only need to know if they are in ANY ai_recognized list.                                              |
| **Stale list membership**                                  | Add a sync button on the UI to re-evaluate dynamic list criteria. contact_list_members.is_subscribed can be toggled.                                                                |
| **Tickets still lack user_id for Layer 2**                 | This is by design. Layer 2 tickets use social_contact_id for traceability. When a contact is later converted to Layer 3, a migration can backfill requester_id on existing tickets. |

---

## 5. Complete 3-Layer Model Summary

### Layer 1: Anonymous Social Contact

| Aspect               | Details                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------- |
| **Trigger**          | Any social contact not in recognized list and not converted                             |
| **auth_status**      | unauthenticated                                                                         |
| **contact_tier**     | anonymous                                                                               |
| **AI behavior**      | Answer FAQs, gather info (name, phone, issue), offer guest ticket                       |
| **Ticket creation**  | Allowed if allow_guest_tickets = true. requester_id = null, social_contact_id populated |
| **Customer profile** | None - AI has no history                                                                |
| **Prompt guidance**  | Ask for name and contact method before ticket. Be helpful but limited.                  |

### Layer 2: Recognized Contact (Contact List Based)

| Aspect               | Details                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Trigger**          | Contact is member of a contact_list with purpose = 'ai_recognized'                                                                    |
| **auth_status**      | unauthenticated (no change to auth status)                                                                                            |
| **contact_tier**     | recognized                                                                                                                            |
| **AI behavior**      | Use known display_name, skip redundant questions, confident ticket creation, reference tags                                           |
| **Ticket creation**  | Allowed with enhanced metadata. social_contact_id populated, list tags included.                                                      |
| **Customer profile** | Limited - AI sees list tags, custom_fields, and contact metadata. Ticket history available via platform contact_id (Section 12.2 B3). |
| **Prompt guidance**  | Greet by name if known. Can create tickets directly. Mention any relevant tags (e.g., VIP, returning customer).                       |

### Layer 3: Full System User

| Aspect               | Details                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------- |
| **Trigger**          | Contact has been converted via convert-contact-to-user                                    |
| **auth_status**      | authenticated                                                                             |
| **contact_tier**     | authenticated                                                                             |
| **AI behavior**      | Full personalization, ticket history, duplicate detection, portal access suggestions      |
| **Ticket creation**  | Full: requester_id = user_id, complete history                                            |
| **Customer profile** | Complete - AI sees recent tickets, categories, resolution history                         |
| **Prompt guidance**  | "مرحباً {name}، كيف يمكنني مساعدتك؟" Reference past tickets. Suggest portal for tracking. |

---

## 6. Data Flow Diagram

```
Social Media Message
        |
        v
[Platform Webhook] (whatsapp/messenger/telegram/instagram)
        |
        v
[Resolve Contact] --> ContactInfo { contact_id, user_id, auth_status }
        |
        v
[Get Contact AI Tier] --> NEW RPC
        |
        +-- user_id IS NOT NULL --> tier = 'authenticated' (Layer 3)
        |
        +-- contact_id IN ai_recognized list --> tier = 'recognized' (Layer 2)
        |
        +-- otherwise --> tier = 'anonymous' (Layer 1)
        |
        v
[Build AI Context] --> includes contact_tier, known info, tags
        |
        v
[Call ai-chat-rag] --> tier-aware system prompt
        |
        v
[AI Response + Ticket Suggestion]
        |
        v
[Handle Ticket] --> social_contact_id always set
        |                requester_id set only for Layer 3
        v
[Send Response via Platform]
```

---

## 7. Implementation Phases (SUPERSEDED by Section 26)

> **NOTE**: This early plan was written before RPC verification and cross-webhook analysis. See **Section 26** for the definitive sprint plan and **AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP.md** for the ordered task list.

### Original Phases (kept for historical context)

### Phase A: Schema Foundation (Low risk, no behavior change)

1. Add `purpose` column to contact_lists
2. Add `social_contact_id` and `social_platform` columns to tickets table
3. Create `get_contact_ai_tier` RPC
4. Create seed function for default recognized lists when channel is enabled

### Phase B: Webhook Integration

1. Update all 4 webhooks to call get_contact_ai_tier after resolveContact
2. Pass contact_tier in AI context
3. Update handleTicketSuggestion to always pass social_contact_id
4. Update create_ticket RPC to accept social_contact_id

### Phase C: AI Prompt Differentiation

1. Update ai-chat-rag system prompt with tier-specific sections
2. Update customer profile loading to work with recognized contacts (limited profile from list metadata)
3. Update ticket analysis to include tier context

### Phase D: Manager UI

1. Add "AI Recognized" badge/filter to contact lists page
2. Add quick action "Mark as Recognized" in social contacts page
3. Add tier indicator in manager-ai-conversations detail view
4. Add auto-capture configuration for recognized list promotion

---

## 8. Files That Need Changes (SUPERSEDED by Section 25/26)

> **NOTE**: This list was written before discovering bugs C4-C7 and H8-H9. See **Section 25** for the complete verified bug registry and **Section 26** for all files that need changes.

| File                                                                            | Change Type | Description                                                                             |
| ------------------------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------- |
| `supabase/migrations/templates/create_mass_messaging_tables_and_rpcs.sql`       | Schema      | Add purpose column to contact_lists                                                     |
| New migration                                                                   | Schema      | Add social_contact_id to tickets, create get_contact_ai_tier RPC, seed recognized lists |
| `supabase/functions/whatsapp-webhook/index.ts`                                  | Logic       | Call tier check, pass to AI context, update ticket handler                              |
| `supabase/functions/messenger-webhook/index.ts`                                 | Logic       | Same as above                                                                           |
| `supabase/functions/telegram-webhook/index.ts`                                  | Logic       | Same as above                                                                           |
| `supabase/functions/ai-chat-rag/index.ts`                                       | Logic       | Tier-aware prompt, ChatRequest context extension                                        |
| `apps/admin/app/api/manager/social-conversations/[sessionId]/escalate/route.ts` | Logic       | Pass social_contact_id in escalation                                                    |
| `apps/admin/app/(manager)/manager-contact-lists/page.tsx`                       | UI          | Show purpose badge, filter by ai_recognized                                             |
| `apps/admin/app/(manager)/manager-social-contacts/page.tsx`                     | UI          | Quick action to add to recognized list                                                  |
| `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`                    | UI          | Show tier badge in conversation detail                                                  |

---

## 9. Comparison: Contact List Approach vs Alternatives

### Alternative A: Email-based soft verification

- Requires the contact to provide an email
- Requires email to exist in users table (catch-22 - they must already be Layer 3)
- Discarded: does not work for Layer 2 as independent tier

### Alternative B: Auth_status enum extension (add 'recognized' status)

- Simpler: just add a new auth_status value on the contact table
- BUT: no metadata, no tags, no manager UI for bulk management
- BUT: loses the ability to use for broadcasts simultaneously
- Verdict: Could work but lacks the richness of the contact list approach

### Alternative C: Contact List membership (CHOSEN)

- Reuses existing infrastructure
- Full manager control with existing UI
- Rich metadata via tags/custom_fields
- Dual-purpose: AI tier + broadcast targeting
- Auto-capture for automatic promotion
- Best balance of flexibility and implementation effort

---

## 10. Open Questions (ANSWERED)

1. **Should Layer 2 contacts get ticket history?** **ANSWERED in Section 12.2 B3**: Yes. New `get_contact_recent_tickets` RPC queries by platform contact_id columns (which already exist on the tickets table). See Roadmap task B3.

2. **Should auto-capture automatically create recognized lists?** **ANSWERED in Section 29.7**: Yes, as an opt-in feature. Auto-recognize rules (AR-1 through AR-6) evaluate after each message and auto-add to the ai_recognized list. Configurable per tenant via `messaging_channels.auth_settings`. See Roadmap tasks K1-K3.

3. **Should Layer 2 contacts see a different welcome message?** **ANSWERED in Section 12.3 C2 and Section 29.11**: Yes. The AI prompt includes tier-specific sections. Layer 2 gets "Use known info, skip redundant questions" behavior. Welcome messages can be differentiated via channel config.

4. **What happens when a Layer 2 contact is converted to Layer 3?** **ANSWERED in Section 27.5**: The `get_contact_ai_tier` RPC checks `user_id` first. If `user_id` is set (Layer 3), list membership is irrelevant — Layer 3 takes precedence. The list membership can remain (useful for broadcast targeting) or be cleaned up. No conflict.

5. **Per-platform vs unified recognized list?** **ANSWERED in Section 30.4 and G1**: One unified `ai_recognized` list per tenant (not per platform). The `contact_list_members` table already has per-platform contact_id columns, so a single list can hold contacts from all platforms. See Roadmap task G1.

---

## 11. RPC and Schema Consistency Analysis

### 11.1 tickets Table vs create_ticket RPC - Column Coverage

The `create_ticket` RPC inserts these columns:

| Column                   | Handled by RPC   | Notes                                                                      |
| ------------------------ | ---------------- | -------------------------------------------------------------------------- |
| id                       | YES              | gen_random_uuid()                                                          |
| subject                  | YES              | From p_ticket_data                                                         |
| description              | YES              | From p_ticket_data                                                         |
| status                   | YES              | Hardcoded 'open'                                                           |
| priority_id              | YES              | From p_ticket_data or default                                              |
| category_id              | YES              | From p_ticket_data                                                         |
| requester_id             | YES              | COALESCE(p_ticket_data.requester_id, p_user_id)                            |
| assignee_id              | YES              | From p_ticket_data                                                         |
| team_id                  | YES              | From p_ticket_data                                                         |
| source                   | YES              | From p_ticket_data, default 'web'                                          |
| tags                     | YES              | From p_ticket_data                                                         |
| metadata                 | YES              | From p_ticket_data                                                         |
| district_id              | YES              | From p_ticket_data or inherited from requester                             |
| service_catalog_id       | YES              | From p_ticket_data                                                         |
| response_due_at          | YES              | Calculated from SLA                                                        |
| resolution_due_at        | YES              | Calculated from SLA                                                        |
| sla_deadline             | YES              | Same as resolution_due_at                                                  |
| created_at               | YES              | NOW()                                                                      |
| updated_at               | YES              | NOW()                                                                      |
| **whatsapp_contact_id**  | **NO - MISSING** | Column exists in table but RPC does not populate it                        |
| **instagram_contact_id** | **NO - MISSING** | Column exists in table but RPC does not populate it                        |
| **messenger_contact_id** | **NO - MISSING** | Column exists in table but RPC does not populate it                        |
| **telegram_contact_id**  | **NO - MISSING** | Column exists in table but RPC does not populate it                        |
| **tiktok_contact_id**    | **NO - MISSING** | Column exists in table but RPC does not populate it                        |
| **chat_session_id**      | **NO - MISSING** | Column exists in table, passed in metadata but not set as column           |
| ticket_number            | AUTO             | Generated by sequence                                                      |
| due_date                 | NO               | Not used by create_ticket (response_due_at/resolution_due_at used instead) |
| is_escalated             | DEFAULT          | false                                                                      |
| escalation\_\*           | DEFAULT          | Handled by escalation triggers/updates                                     |
| first_response_at        | DEFAULT          | NULL, set by ticket_messages logic                                         |
| resolved_at              | DEFAULT          | NULL, set on status change                                                 |
| closed_at                | DEFAULT          | NULL, set on status change                                                 |
| solved_at                | DEFAULT          | NULL                                                                       |
| client_evaluation\*      | DEFAULT          | NULL, set by customer feedback                                             |
| needs_manager_review\*   | DEFAULT          | false                                                                      |

### 11.2 CRITICAL FINDING: Platform Contact ID Columns Already Exist

The tickets table ALREADY has all per-platform contact_id columns with indexes:

```sql
whatsapp_contact_id uuid null   -- with idx_tickets_whatsapp_contact_id (missing from DDL but implied)
instagram_contact_id uuid null  -- with idx_tickets_instagram_contact_id
messenger_contact_id uuid null  -- with idx_tickets_messenger_contact_id
tiktok_contact_id uuid null     -- with idx_tickets_tiktok_contact_id
telegram_contact_id uuid null   -- with idx_tickets_telegram_contact_id
```

**These columns are NOT populated by the create_ticket RPC.** The webhook's `handleTicketSuggestion()` stores `whatsapp_contact_id` only in the `metadata` jsonb field, NOT in the dedicated column. This means:

- The existing indexed columns are wasted
- Querying tickets by social contact requires jsonb metadata scan instead of indexed column lookup
- **Our plan does NOT need a schema migration to add these columns - they already exist**

### 11.3 Source CHECK Constraint Gap

```sql
constraint tickets_source_check check (
    (source)::text = any (
        array['web', 'email', 'api', 'chat', 'phone', 'whatsapp']
    )
)
```

**MISSING sources**: `'messenger'`, `'instagram'`, `'telegram'`, `'tiktok'`

Currently all platform webhooks' `handleTicketSuggestion()` sets source to the platform name (e.g., `source: 'whatsapp'`). WhatsApp works because it is in the constraint. But the messenger, instagram, telegram, and tiktok webhooks would fail with a CHECK constraint violation when creating tickets.

**Fix required**: Alter the constraint to include all platforms.

### 11.4 requester_id FK and Auto-Sync Behavior

The `create_ticket` RPC has an auto-sync mechanism:

```
v_requester_id := COALESCE((p_ticket_data->>'requester_id')::UUID, p_user_id);

-- Then checks if user exists in tenant.users
-- If not, looks up auth.users by v_requester_id
-- If found in auth.users, creates tenant user record
```

**Impact on each layer:**

| Layer                       | p_user_id | requester_id in ticket_data | v_requester_id result | Auto-sync behavior                                              |
| --------------------------- | --------- | --------------------------- | --------------------- | --------------------------------------------------------------- |
| **Layer 1 (Anonymous)**     | NULL      | NULL                        | NULL                  | Auto-sync skipped (NULL id). requester_id stays NULL. **WORKS** |
| **Layer 2 (Recognized)**    | NULL      | NULL                        | NULL                  | Same as Layer 1. **WORKS**                                      |
| **Layer 3 (Authenticated)** | Real UUID | Real UUID                   | Real UUID             | User exists check passes. **WORKS**                             |

For Layers 1 and 2, `requester_id = NULL` is acceptable because the FK is nullable:

```sql
requester_id uuid null,
constraint tickets_requester_id_fkey references tenant.users (id) on delete set null
```

The platform contact_id columns provide the alternative linkage for these tickets.

### 11.5 ticket_messages.sender_id FK Constraint - HARD BLOCKER

```sql
create table ticket_messages (
    sender_id uuid not null,
    constraint ticket_messages_sender_id_fkey
        references tenant.users (id) on delete CASCADE
)
```

**sender_id is NOT NULL and must reference the users table.**

This means:

- Layer 1 and Layer 2 contacts CANNOT be ticket message senders
- The AI chat transcript must be embedded in the ticket description (which is already done - the `/api/chat/create-ticket` route builds a transcript in the description field)
- Any follow-up messages on a ticket created for Layer 1/2 contacts can only come from system users (agents, managers)
- This is acceptable behavior: the social contact communicates via the AI chat session, while the ticket itself is an internal tracking record

### 11.6 Ticket Query RPCs - Layer 1/2 Compatibility Issues

All ticket query RPCs use `requester_id` for filtering. For Layer 1/2 tickets (requester_id = NULL), these RPCs will NOT find them through the customer path:

| RPC                             | Filter Used                                  | Layer 1/2 Impact                                                                                                                                       |
| ------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **list_tickets**                | `requester_id = p_user_id` for customer role | Layer 1/2 tickets invisible to "customer" role. BUT agents/managers see ALL tickets. **Acceptable** since Layer 1/2 contacts don't have portal access. |
| **get_customer_recent_tickets** | `WHERE requester_id = $1`                    | Will NOT find tickets for social contacts. **Needs new RPC** to query by platform contact_id.                                                          |
| **get_customer_all_tickets**    | `WHERE requester_id = $1`                    | Same issue. **Needs new RPC variant.**                                                                                                                 |
| **get_customer_ticket_stats**   | `WHERE requester_id = $1`                    | Same issue.                                                                                                                                            |

**For AI context**: The `getCustomerProfile()` in ai-chat-rag calls `get_customer_recent_tickets` with `p_user_id`. For Layer 1/2, this returns empty since there is no user_id. To give the AI history awareness for Layer 2 contacts, we need a new RPC:

```sql
get_contact_recent_tickets(p_tenant_id, p_platform, p_contact_id, p_limit)
-- Queries: WHERE <platform>_contact_id = p_contact_id
```

### 11.7 chat_session_id Column Not Utilized

The tickets table has `chat_session_id uuid` with an FK to `chat_sessions(id)`. The `/api/chat/create-ticket` route passes it in ticket_data:

```typescript
chat_session_id: session_id,
metadata: { chat_session_id: session_id, ... }
```

But `create_ticket` RPC does NOT extract or set this column. It only goes into metadata. This means the FK column is always NULL even for chat-originated tickets.

---

## 12. Corrected Implementation Plan

Based on the RPC/schema analysis, here is the corrected plan with exact changes needed:

### 12.1 Phase A: Fix Existing Gaps (No behavior change, just correctness)

#### A1. Update source CHECK constraint

```sql
ALTER TABLE template.tickets DROP CONSTRAINT tickets_source_check;
ALTER TABLE template.tickets ADD CONSTRAINT tickets_source_check CHECK (
    source::text = ANY(ARRAY[
        'web', 'email', 'api', 'chat', 'phone',
        'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok'
    ])
);
```

#### A2. Update create_ticket RPC to populate platform contact_id and chat_session_id

Add extraction of these fields from p_ticket_data:

```sql
-- After existing field extraction:
v_whatsapp_contact_id := (p_ticket_data->>'whatsapp_contact_id')::UUID;
v_messenger_contact_id := (p_ticket_data->>'messenger_contact_id')::UUID;
v_instagram_contact_id := (p_ticket_data->>'instagram_contact_id')::UUID;
v_telegram_contact_id := (p_ticket_data->>'telegram_contact_id')::UUID;
v_tiktok_contact_id := (p_ticket_data->>'tiktok_contact_id')::UUID;
v_chat_session_id := (p_ticket_data->>'chat_session_id')::UUID;
```

And include them in the INSERT:

```sql
INSERT INTO tickets (
    ..., whatsapp_contact_id, messenger_contact_id, instagram_contact_id,
    telegram_contact_id, tiktok_contact_id, chat_session_id
)
VALUES (
    ..., v_whatsapp_contact_id, v_messenger_contact_id, v_instagram_contact_id,
    v_telegram_contact_id, v_tiktok_contact_id, v_chat_session_id
)
```

#### A3. Update webhook handleTicketSuggestion() to pass platform contact_id

In `whatsapp-webhook/index.ts` handleTicketSuggestion:

```typescript
// BEFORE (current):
const ticketData = {
    ...
    requester_id: contact.user_id || null,
    metadata: {
        whatsapp_contact_id: contact.contact_id,  // stored in metadata only
        ...
    },
}

// AFTER (corrected):
const ticketData = {
    ...
    requester_id: contact.user_id || null,
    whatsapp_contact_id: contact.contact_id,       // now in dedicated column
    chat_session_id: sessionId,                     // now in dedicated column
    metadata: {
        ai_suggested: true,
        problem_summary: suggestion.problem_summary || null,
    },
}
```

Same pattern for messenger, instagram, telegram, tiktok webhooks using their respective contact_id column.

### 12.2 Phase B: Contact List Tier System (Layer 2)

#### B1. Add purpose column to contact_lists

```sql
ALTER TABLE template.contact_lists
    ADD COLUMN purpose varchar(30) DEFAULT 'general'
    CHECK (purpose IN ('general', 'ai_recognized', 'broadcast', 'segment'));
```

#### B2. Create get_contact_ai_tier RPC

```sql
CREATE FUNCTION template.get_contact_ai_tier(
    p_platform text,
    p_contact_id uuid
)
RETURNS TABLE(tier text, list_id uuid, list_name text, member_tags jsonb, custom_fields jsonb)
AS $$
BEGIN
    -- Check Layer 3: has user_id in platform contact table
    -- (already checked by webhook resolveContact - if user_id is set, tier = 'authenticated')

    -- Check Layer 2: member of any ai_recognized list
    RETURN QUERY
    SELECT
        'recognized'::text,
        cl.id,
        cl.name::text,
        clm.tags,
        clm.custom_fields
    FROM template.contact_list_members clm
    JOIN template.contact_lists cl ON clm.list_id = cl.id
    WHERE cl.purpose = 'ai_recognized'
      AND cl.is_active = true
      AND clm.is_subscribed = true
      AND (
          (p_platform = 'whatsapp' AND clm.whatsapp_contact_id = p_contact_id) OR
          (p_platform = 'messenger' AND clm.messenger_contact_id = p_contact_id) OR
          (p_platform = 'instagram' AND clm.instagram_contact_id = p_contact_id) OR
          (p_platform = 'telegram' AND clm.telegram_contact_id = p_contact_id) OR
          (p_platform = 'tiktok' AND clm.tiktok_contact_id = p_contact_id)
      )
    LIMIT 1;

    -- If no rows returned, caller knows tier = 'anonymous' (Layer 1)
END;
$$;
```

#### B3. Create get_contact_recent_tickets RPC (for Layer 2 AI context)

```sql
CREATE FUNCTION template.get_contact_recent_tickets(
    p_platform text,
    p_contact_id uuid,
    p_limit integer DEFAULT 5
)
RETURNS TABLE(
    ticket_id uuid, ticket_number text, subject text,
    status text, priority text, category_name text,
    created_at timestamptz, resolved_at timestamptz, days_ago integer
)
AS $$
BEGIN
    RETURN QUERY
    SELECT
        t.id, t.ticket_number::text, t.subject::text,
        t.status::text, COALESCE(tp.name, 'Medium')::text,
        COALESCE(tc.name, 'Uncategorized')::text,
        t.created_at, t.resolved_at,
        EXTRACT(DAY FROM (NOW() - t.created_at))::integer
    FROM template.tickets t
    LEFT JOIN template.ticket_priorities tp ON t.priority_id = tp.id
    LEFT JOIN template.ticket_categories tc ON t.category_id = tc.id
    WHERE (
        (p_platform = 'whatsapp' AND t.whatsapp_contact_id = p_contact_id) OR
        (p_platform = 'messenger' AND t.messenger_contact_id = p_contact_id) OR
        (p_platform = 'instagram' AND t.instagram_contact_id = p_contact_id) OR
        (p_platform = 'telegram' AND t.telegram_contact_id = p_contact_id) OR
        (p_platform = 'tiktok' AND t.tiktok_contact_id = p_contact_id)
    )
    ORDER BY t.created_at DESC
    LIMIT p_limit;
END;
$$;
```

This gives the AI ticket history for Layer 2 contacts even without a user_id.

### 12.3 Phase C: Webhook and AI Integration

#### C1. Webhook flow update (all platforms)

```
After resolveContact():
  if contact.user_id → tier = 'authenticated' (Layer 3)
  else:
    call get_contact_ai_tier(platform, contact_id)
    if result → tier = 'recognized' (Layer 2), save tags/custom_fields
    else → tier = 'anonymous' (Layer 1)

  pass to AI context:
    contact_tier: 'anonymous' | 'recognized' | 'authenticated'
    contact_id: contact.contact_id
    platform: 'whatsapp' | 'messenger' | etc.
    recognized_tags: [...] (Layer 2 only)
```

#### C2. ai-chat-rag system prompt tier sections

```
=== CONTACT TIER: {tier} ===

[If anonymous]:
  This is a new/unknown contact via {platform}.
  - Gather: name, contact method, issue description
  - Can create guest tickets (will be linked by platform contact ID)
  - No ticket history available

[If recognized]:
  This contact is recognized: {display_name}
  Tags: {tags}
  - Use known info, skip redundant questions
  - Can create tickets confidently
  - {N} previous tickets found (if get_contact_recent_tickets returns any)

[If authenticated]:
  (existing behavior - full personalization)
```

#### C3. Ticket creation data per layer

| Field                  | Layer 1 (Anonymous)  | Layer 2 (Recognized)                                        | Layer 3 (Authenticated) |
| ---------------------- | -------------------- | ----------------------------------------------------------- | ----------------------- |
| requester_id           | NULL                 | NULL                                                        | contact.user_id         |
| {platform}\_contact_id | contact.contact_id   | contact.contact_id                                          | contact.contact_id      |
| chat_session_id        | session.session_id   | session.session_id                                          | session.session_id      |
| source                 | platform name        | platform name                                               | platform name           |
| metadata               | {ai_suggested: true} | {ai_suggested: true, recognized_list: list_id, tags: [...]} | {ai_suggested: true}    |

---

## 13. Summary of All Required Changes (SUPERSEDED by Section 25/26)

> **NOTE**: This summary was written before Instagram/TikTok analysis and RPC verification. It is incomplete. See **Section 25** for the complete registry (28 issues) and **Section 26** for the definitive sprint plan.

### Schema Changes (Migration)

| Change                                                     | Type             | Risk                        |
| ---------------------------------------------------------- | ---------------- | --------------------------- |
| Expand source CHECK constraint to include all platforms    | ALTER CONSTRAINT | Low - additive only         |
| Add purpose column to contact_lists                        | ALTER TABLE      | Low - nullable with default |
| Seed default ai_recognized lists when channels are enabled | INSERT           | Low - data only             |

### RPC Changes

| RPC                                                   | Change                                                                     | Risk                                          |
| ----------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------- |
| **create_ticket**                                     | Add platform contact_id extraction and INSERT columns, add chat_session_id | Medium - core function, needs careful testing |
| **NEW: get_contact_ai_tier**                          | New function, no existing behavior affected                                | Low                                           |
| **NEW: get_contact_recent_tickets** (contact variant) | New function alongside existing user-based one                             | Low                                           |
| **list_tickets**                                      | Add platform contact_id to SELECT output (optional, for manager view)      | Low                                           |

### Webhook Changes

| Webhook           | Change                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| whatsapp-webhook  | Pass whatsapp_contact_id + chat_session_id in ticket_data, call tier check, pass tier to AI context |
| messenger-webhook | Same with messenger_contact_id                                                                      |
| telegram-webhook  | Same with telegram_contact_id                                                                       |
| instagram-webhook | Same with instagram_contact_id (if webhook exists)                                                  |

### AI Changes

| Component                       | Change                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| ai-chat-rag ChatRequest.context | Add contact_tier, contact_id, platform, recognized_tags                             |
| ai-chat-rag system prompt       | Add tier-specific sections                                                          |
| ai-chat-rag getCustomerProfile  | For Layer 2: call get_contact_recent_tickets instead of get_customer_recent_tickets |

### No Schema Changes Needed For

- Platform contact_id columns on tickets table (ALREADY EXIST)
- Indexes on platform contact_id columns (ALREADY EXIST)
- chat_session_id column on tickets table (ALREADY EXISTS)
- contact_list_members platform columns (ALREADY EXIST)

---

## 14. Cross-Webhook handleTicketSuggestion Inconsistencies

A side-by-side comparison of how each webhook creates tickets reveals significant inconsistencies:

### 14.1 Feature Parity Matrix

| Feature                                  | WhatsApp                                                        | Messenger                                 | Telegram                                  |
| ---------------------------------------- | --------------------------------------------------------------- | ----------------------------------------- | ----------------------------------------- |
| **allow_guest_tickets check**            | YES - checks `channelConfig.auth_settings?.allow_guest_tickets` | NO - creates ticket unconditionally       | NO - creates ticket unconditionally       |
| **Session ID passed**                    | YES - passes `sessionId` param                                  | NO - not passed                           | NO - not passed                           |
| **Platform contact_id in ticket_data**   | NO - only in metadata                                           | NO                                        | NO                                        |
| **chat_session_id in ticket_data**       | NO - only in metadata                                           | NO                                        | NO                                        |
| **Category from AI suggestion used**     | YES - `suggestion.category_id`                                  | YES - `suggestion.category_id`            | YES - `suggestion.category_id`            |
| **Priority from AI suggestion used**     | NO - always uses DB default                                     | NO - always uses DB default               | NO - always uses DB default               |
| **handleTicketSuggestion params**        | 8 params (includes sessionId, channelConfig, provider)          | 7 params (no sessionId, no channelConfig) | 7 params (no sessionId, no channelConfig) |
| **Confirmation message**                 | YES - different for auth vs unauth, includes portal mention     | YES - generic                             | YES - generic                             |
| **Updates chat_session with ticket_id**  | YES                                                             | NO                                        | NO                                        |
| **Updates contact metadata with ticket** | YES                                                             | NO                                        | NO                                        |
| **Ticket subject fallback**              | From AI suggestion                                              | "تذكرة من ماسنجر" if missing              | "تذكرة من تليجرام" if missing             |
| **Source value**                         | 'whatsapp' (valid)                                              | 'messenger' (INVALID - constraint)        | 'telegram' (INVALID - constraint)         |

### 14.2 Source Constraint CRASH Risk

**ACTIVE BUG**: Messenger and Telegram webhooks set `source: 'messenger'` and `source: 'telegram'` respectively. The tickets table has:

```sql
constraint tickets_source_check check (
    source::text = any (array['web','email','api','chat','phone','whatsapp'])
)
```

This means **any ticket creation from Messenger or Telegram will FAIL with a CHECK constraint violation**. Only WhatsApp tickets work because 'whatsapp' is in the allowed values.

**Impact**: Escalation tickets (AI failure) and AI-suggested tickets from Messenger/Telegram/Instagram/TikTok are silently failing.

### 14.3 WhatsApp Has Features Others Lack

The WhatsApp `handleTicketSuggestion()` (lines 993-1142) is significantly more mature than Messenger/Telegram:

1. **allow_guest_tickets guard** - prevents ticket spam from unknown contacts
2. **chat_session update** - links the ticket back to the chat session
3. **contact metadata update** - stores last_ticket_id and last_ticket_number on the contact
4. **Differentiated confirmation** - authenticated contacts get portal reference, unauthenticated get simpler message
5. **Phone number resolution** - looks up phone from contact to send confirmation

Messenger and Telegram lack all 5 of these features.

---

## 15. Manager Escalation Route Gaps

File: `apps/admin/app/api/manager/social-conversations/[sessionId]/escalate/route.ts`

### 15.1 Missing Platform Contact ID

The escalation route has access to `conv.contact_id` and `conv.channel` from `get_conversation_detail`, but does NOT pass them to the ticket:

```typescript
// Current (line 78-83):
const ticketData = {
  subject: subject.trim(),
  description: ticketDescription,
  source: conv.channel, // WILL CRASH for messenger/telegram/instagram/tiktok
  requester_id: conv.linked_user_id || null,
};
```

**Missing fields that SHOULD be passed**:

- `whatsapp_contact_id` / `messenger_contact_id` / etc. (based on `conv.channel`)
- `chat_session_id: sessionId`

### 15.2 Source Constraint Crash

Same as webhooks: `source: conv.channel` will set the source to the channel name. For messenger/telegram/instagram/tiktok channels, this crashes with the CHECK constraint.

### 15.3 p_user_id Fallback

```typescript
p_user_id: conv.linked_user_id || context.userId;
```

When `linked_user_id` is null (Layer 1/2), it falls back to `context.userId` - the MANAGER's user ID. This means:

- The `create_ticket` RPC auto-sync will check if the manager exists in the tenant users table (they should)
- `requester_id` in ticket_data is NULL (correct), but `p_user_id` is the manager's ID
- The COALESCE in create_ticket: `v_requester_id := COALESCE(NULL, manager_id)` = **manager_id**
- This incorrectly sets the MANAGER as the requester instead of leaving it NULL

**BUG**: Manager escalation for unauthenticated contacts sets the manager as the ticket requester.

### 15.4 get_conversation_detail Returns Useful Fields Not Used

The `get_conversation_detail` RPC returns:

```sql
contact_id uuid,          -- Platform contact UUID
contact_name text,        -- Display name
platform_identifier text, -- Phone number / PSID / chat_id
auth_status text,         -- 'authenticated' / 'unauthenticated'
linked_user_id uuid,      -- User ID if converted
channel text,             -- 'whatsapp' / 'messenger' / etc.
```

The escalation route uses `linked_user_id` and `channel` but ignores `contact_id` (needed for platform contact_id column) and `auth_status` (useful for ticket metadata).

---

## 16. ai-chat-rag Synthetic User ID Issues

### 16.1 How Synthetic IDs Are Generated

Each webhook creates a synthetic user_id when the contact has no user_id:

```typescript
// WhatsApp:  'whatsapp:<contact_uuid>'
// Messenger: 'messenger:<contact_uuid>'
// Telegram:  'telegram:<contact_uuid>'
```

These are STRING values like `whatsapp:a1b2c3d4-...` passed as `user_id` to ai-chat-rag.

### 16.2 Where Synthetic IDs Are Used in ai-chat-rag (VERIFIED)

| Usage                   | Code Location                                                           | Impact (VERIFIED)                                                                                                                                                                                                                                              |
| ----------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rate limiting**       | `checkRateLimit(user_id)` line 2711                                     | WORKS - uses string as Map key                                                                                                                                                                                                                                 |
| **Session creation**    | `create_chat_session(p_user_id: user_id)` line 2769                     | **CONFIRMED CRASH** - chat_sessions.user_id is `uuid` with FK to `users(id)`. Synthetic string 'whatsapp:uuid' will cause invalid UUID cast error. BUT: only called when session_id is NOT provided (webhooks always provide it).                              |
| **Customer profile**    | `getCustomerProfile(supabase, tenant_id, user_id)` line 2947            | **CONFIRMED** - `get_customer_recent_tickets` uses `WHERE t.requester_id = $1`. Synthetic ID is not a valid UUID → PostgreSQL will throw a cast error, not just return empty. However, ai-chat-rag wraps this in try/catch and returns empty profile on error. |
| **Duplicate detection** | `checkSimilarTickets(supabase, tenant_id, user_id, ...)` line 3405-3408 | **WORSE THAN EXPECTED** - see Section 21.1. The `check_similar_tickets` RPC uses `t.customer_id` which does NOT exist in the tickets table. This RPC is broken for ALL callers, not just social contacts.                                                      |
| **Message storage**     | `store_chat_message(p_session_id, ...)`                                 | **CONFIRMED WORKS** - verified: RPC params are (p_tenant_id, p_session_id, p_role, p_content, p_sources, p_metadata, p_channel). No user_id involved.                                                                                                          |

### 16.3 create_chat_session RPC Risk (VERIFIED)

**Verified from actual RPC definition:**

```sql
-- public.create_chat_session inserts p_user_id directly:
EXECUTE format(
    'INSERT INTO %I.chat_sessions (user_id, ticket_id, channel, title, ...)
     VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING id', v_schema)
INTO v_session_id USING p_user_id, p_ticket_id, p_channel, p_title;
```

**Verified from chat_sessions table:**

```sql
user_id uuid null,
constraint chat_sessions_user_id_fkey foreign KEY (user_id)
    references tenant.users (id) on delete set null
```

**Impact**: `user_id` is UUID with FK to `users`. A synthetic string like `'whatsapp:abc123...'` will:

1. Fail UUID cast → PostgreSQL error
2. Even if somehow cast, fail FK check → no matching user record

**Mitigation**: For webhook flows, this path is NEVER hit because webhooks always create sessions via their platform-specific RPCs (`create_whatsapp_session`, `create_messenger_session`, etc.) and pass the `session_id` to ai-chat-rag. The `create_chat_session` fallback at line 2766 only triggers when NO session_id is provided.

**Risk**: If ai-chat-rag is called directly (e.g., from a future API or test) with a synthetic user_id and no session_id, it WILL crash.

### 16.4 create_whatsapp_session — How It Correctly Handles user_id (VERIFIED)

**Verified from actual tenant function:**

```sql
-- Gets user_id from the CONTACT RECORD, not from any external parameter:
SELECT wc.current_session_id, wc.user_id
INTO v_current_session, v_user_id
FROM tenant.whatsapp_contacts wc
WHERE wc.id = p_contact_id;

-- Then inserts it into chat_sessions:
INSERT INTO tenant.chat_sessions (user_id, channel, whatsapp_contact_id, ...)
VALUES (v_user_id, 'whatsapp', p_contact_id, ...);
```

For unauthenticated contacts: `wc.user_id` is NULL → `chat_sessions.user_id` is NULL → **NO FK violation** (column is nullable). This is correct.

For authenticated contacts: `wc.user_id` is a real UUID from `users` table → FK check passes. Also correct.

### 16.5 Customer Profile for Social Contacts (VERIFIED)

`getCustomerProfile()` calls `get_customer_recent_tickets(p_tenant_id, p_user_id, p_limit)`.

**For Layer 1/2** (synthetic ID like `'whatsapp:uuid'`): The RPC runs `WHERE t.requester_id = $1`. PostgreSQL will attempt to cast the synthetic string to UUID → **cast error**. However, ai-chat-rag wraps this in a try/catch (line 870: `console.warn('P3-04: Failed to get customer tickets:', error.message)`) and returns an empty profile. So it fails silently, not catastrophically.

**For Layer 3** (real UUID): Works correctly — `effectiveUserId = contact.user_id` (the real UUID), so `requester_id` match succeeds.

**Net result**: Customer profile is dead functionality for all Layer 1/2 contacts. AI never has ticket history context for social contacts unless they are fully converted (Layer 3).

---

## 17. analyze_for_ticket Flag Not Passed by Any Webhook

### 17.1 The Flag

ai-chat-rag accepts `analyze_for_ticket` (default: false) in the request body:

```typescript
interface ChatRequest {
    ...
    analyze_for_ticket?: boolean
}
```

When true, the function runs ticket analysis after generating the AI response (lines 3387-3430).

### 17.2 No Webhook Passes It

Checking all webhook `callAIChatRag()` functions:

| Webhook   | Body sent to ai-chat-rag                                        | analyze_for_ticket |
| --------- | --------------------------------------------------------------- | ------------------ |
| WhatsApp  | `{ tenant_id, session_id, user_id, message, channel, context }` | **NOT PASSED**     |
| Messenger | `{ tenant_id, session_id, user_id, message, channel, context }` | **NOT PASSED**     |
| Telegram  | `{ tenant_id, session_id, user_id, message, channel, context }` | **NOT PASSED**     |

### 17.3 But Webhooks Handle ticket_suggestion Anyway

All webhooks check `aiResponse.ticket_suggestion?.should_create_ticket` and call `handleTicketSuggestion()`. But since `analyze_for_ticket` defaults to false, the ticket analysis code in ai-chat-rag is NEVER executed for social media messages.

**However**, the ai-chat-rag code has a secondary trigger: it checks if the AI response text contains ticket-related phrases (lines 3353-3379):

```typescript
const aiPreparingTicket = assistantMessage.includes('سأقوم بإعداد تذكرة') || ...
const shouldAnalyzeForTicket = aiPreparingTicket || aiOfferingTicket || (customerConfirmed && ticketMentionedBefore)
```

This means ticket analysis CAN trigger even without the flag, BUT only if:

1. `analyze_for_ticket` is false (default) AND
2. The code at line 3387: `if (analyze_for_ticket && categoriesAvailable && shouldAnalyzeForTicket)` - this requires `analyze_for_ticket` to be TRUE

**CONCLUSION**: Ticket analysis NEVER runs for social media messages. The `ticket_suggestion` in the response is ALWAYS null. The webhooks' `handleTicketSuggestion()` code is dead code.

**Fix**: All webhooks must pass `analyze_for_ticket: true` in the request body.

---

## 18. ContactInfo Interface Inconsistencies Across Webhooks

### 18.1 Interface Comparison

| Field          | WhatsApp                | Messenger               | Telegram       |
| -------------- | ----------------------- | ----------------------- | -------------- |
| contact_id     | YES                     | YES                     | YES            |
| user_id        | YES (nullable)          | YES (nullable)          | YES (nullable) |
| auth_status    | YES                     | YES                     | YES            |
| customer_name  | YES                     | YES (via customer_name) | NO             |
| customer_email | YES                     | NO                      | NO             |
| display_name   | NO (uses customer_name) | YES                     | YES            |
| recent_tickets | YES (array)             | NO                      | NO             |
| is_new_contact | YES                     | NO                      | NO             |

### 18.2 AI Context Differences

| Context Field  | WhatsApp               | Messenger           | Telegram                |
| -------------- | ---------------------- | ------------------- | ----------------------- |
| channel        | 'whatsapp'             | 'messenger'         | 'telegram'              |
| auth_status    | YES                    | YES                 | YES                     |
| customer_name  | YES (from contact)     | YES (from contact)  | YES (from display_name) |
| customer_email | YES (if authenticated) | NO                  | NO                      |
| recent_tickets | YES (if authenticated) | NO                  | NO                      |
| is_new_session | YES                    | YES                 | YES                     |
| greeting       | YES (auth-specific)    | YES (auth-specific) | YES (auth-specific)     |

The WhatsApp webhook provides significantly richer context to the AI, including recent tickets and customer email. The AI prompt has WhatsApp-specific sections for authenticated vs unauthenticated users, but other platforms lack equivalent differentiation.

---

## 19. Complete Bug and Inconsistency Registry (SUPERSEDED by Section 25)

> **NOTE**: This was the first registry (3C, 7H, 6M, 2L = 18 issues). It was superseded by Section 22 (added C4/C5/H8/M7), then by **Section 25** which is the FINAL registry (7C, 9H, 8M, 4L = 28 issues) after Instagram/TikTok analysis.

### CRITICAL (Will cause failures)

| #   | Bug                                                                 | Location                    | Impact                                                                   |
| --- | ------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------ |
| C1  | Source CHECK constraint missing messenger/instagram/telegram/tiktok | tickets table constraint    | Ticket creation CRASHES for all non-WhatsApp/web platforms               |
| C2  | Manager escalation sets manager as requester for unauth contacts    | escalate/route.ts line 92   | Wrong requester_id on escalated tickets                                  |
| C3  | analyze_for_ticket never passed by webhooks                         | All webhook callAIChatRag() | AI ticket suggestion is always null; handleTicketSuggestion is dead code |

### HIGH (Incorrect behavior, data loss)

| #   | Bug                                                                         | Location                            | Impact                                            |
| --- | --------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------- |
| H1  | create_ticket RPC doesn't populate platform contact_id columns              | create_ticket RPC INSERT            | Existing indexed columns are always NULL          |
| H2  | create_ticket RPC doesn't populate chat_session_id                          | create_ticket RPC INSERT            | FK column always NULL for chat-originated tickets |
| H3  | Escalation route doesn't pass platform contact_id                           | escalate/route.ts                   | Escalated tickets have no contact linkage         |
| H4  | Escalation route doesn't pass chat_session_id                               | escalate/route.ts                   | Escalated tickets have no session linkage         |
| H5  | Messenger/Telegram handleTicketSuggestion missing allow_guest_tickets check | messenger-webhook, telegram-webhook | Could create unwanted tickets                     |
| H6  | Messenger/Telegram don't link ticket back to session                        | handleTicketSuggestion              | No session-ticket traceability                    |
| H7  | Messenger/Telegram don't update contact metadata with ticket                | handleTicketSuggestion              | No contact-ticket traceability                    |

### MEDIUM (Degraded functionality)

| #   | Issue                                                         | Location                        | Impact                                                               |
| --- | ------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------- |
| M1  | Customer profile returns empty for Layer 1/2 contacts         | ai-chat-rag getCustomerProfile  | AI has no ticket history for social contacts (even if tickets exist) |
| M2  | Duplicate detection broken for Layer 1/2 contacts             | ai-chat-rag checkSimilarTickets | Could create duplicate tickets                                       |
| M3  | get_customer_recent_tickets only queries by requester_id      | RPC                             | Cannot find tickets linked by platform contact_id                    |
| M4  | Messenger ContactInfo lacks recent_tickets and is_new_contact | messenger-webhook               | Less rich AI context                                                 |
| M5  | Telegram ContactInfo lacks customer_email and recent_tickets  | telegram-webhook                | Less rich AI context                                                 |
| M6  | list_tickets doesn't show platform contact info               | list_tickets RPC                | Managers can't see which social contact raised the ticket            |

### LOW (Cosmetic / minor)

| #   | Issue                                                     | Location               | Impact                                   |
| --- | --------------------------------------------------------- | ---------------------- | ---------------------------------------- |
| L1  | Messenger/Telegram ticket confirmations are generic       | handleTicketSuggestion | No auth-differentiated messaging         |
| L2  | WhatsApp ticket stores contact_id in metadata redundantly | handleTicketSuggestion | Wasted metadata space, should use column |

---

## 20. Prioritized Fix Order (SUPERSEDED by Section 26)

> **NOTE**: This sprint plan was superseded by Section 23, then by **Section 26** which is the DEFINITIVE plan. See also **AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP.md** for the ordered implementation guide.

Based on the registry above, here is the recommended fix order:

### Sprint 1: Critical Fixes (Unblock all platforms)

1. **C1**: Expand source CHECK constraint to include all platforms
2. **C3**: Pass `analyze_for_ticket: true` in all webhook callAIChatRag() calls
3. **C2**: Fix escalation route to not use manager as requester fallback

### Sprint 2: Data Integrity (Correct linkage)

4. **H1 + H2**: Update create_ticket RPC to extract and INSERT platform contact_id + chat_session_id
5. **H3 + H4**: Update escalation route to pass platform contact_id and chat_session_id
6. **H5**: Add allow_guest_tickets check to Messenger/Telegram handleTicketSuggestion
7. **H6 + H7**: Port WhatsApp's session-update and contact-metadata-update to Messenger/Telegram

### Sprint 3: AI Intelligence (Tier system)

8. **M1 + M2 + M3**: Create get_contact_recent_tickets RPC; update ai-chat-rag to use it for Layer 1/2
9. Add `purpose` column to contact_lists for Layer 2
10. Create `get_contact_ai_tier` RPC
11. Update webhooks with tier detection + AI context enrichment

### Sprint 4: Parity and Polish

12. **M4 + M5**: Enrich Messenger/Telegram ContactInfo to match WhatsApp
13. **M6**: Add platform contact info to list_tickets output
14. **L1**: Differentiate ticket confirmation messages per auth status for all platforms
15. Seed default ai_recognized lists; add manager UI badges

---

## 21. Bugs Discovered from Verified RPC Definitions

The following bugs were found ONLY after verifying the actual SQL definitions of the RPCs against the verified table schemas. These were NOT visible from the TypeScript code alone.

### 21.1 CRITICAL: check_similar_tickets RPC Is Completely Broken

**Verified RPC body references:**

```sql
WHERE t.customer_id = $1
```

**Actual tickets table has NO `customer_id` column.** The correct column is `requester_id`.

Additionally, the RPC joins:

```sql
LEFT JOIN %I.ticket_statuses ts ON t.status_id = ts.id
```

**The tickets table has NO `status_id` column and NO `ticket_statuses` table.** The status is stored as a VARCHAR column `status` directly on the tickets table.

**Impact**: This RPC will throw a SQL error (`column t.customer_id does not exist`) on EVERY call. Since ai-chat-rag wraps it in try/catch, it fails silently and duplicate detection NEVER works — for ANY user on ANY platform, not just social contacts.

**Severity**: CRITICAL — duplicate detection is 100% non-functional system-wide.

**Fix required**: Replace `t.customer_id` with `t.requester_id`, remove the `ticket_statuses` join, use `t.status` directly.

### 21.2 HIGH: resolve_whatsapp_contact References Non-Existent Column `t.number`

**Verified tenant function body:**

```sql
SELECT id, number, subject, status, created_at
FROM tenant.tickets
WHERE requester_id = v_user_id
```

**The tickets table column is `ticket_number`, NOT `number`.**

**Impact**: For authenticated WhatsApp contacts, the recent tickets query in `resolve_whatsapp_contact` will throw `column "number" does not exist`. Since the function likely wraps this in exception handling, the `recent_tickets` field in the ContactInfo will be empty even for authenticated contacts with real ticket history.

**Fix required**: Change `number` to `ticket_number`.

### 21.3 MEDIUM: create_chat_session Inserts Directly Into UUID Column

**Verified RPC + table:**

```sql
-- RPC inserts:
INSERT INTO chat_sessions (user_id, ...) VALUES ($1, ...)

-- Table definition:
user_id uuid null,
constraint chat_sessions_user_id_fkey
    foreign KEY (user_id) references tenant.users (id)
```

For webhook flows this is safe (webhooks provide session_id so this code path is skipped). But the `create_chat_session` public RPC has no guard against non-UUID user_id values. If any future code calls ai-chat-rag directly with a synthetic user_id and no session_id, the INSERT will crash.

**Fix recommended**: Add a UUID validation guard in the RPC, or pass NULL for user_id when the value is not a valid UUID.

### 21.4 INFO: resolve_whatsapp_contact Returns `current_session_id` But Webhook Ignores It

**Verified return columns from tenant function:**

```sql
RETURN QUERY SELECT
    v_contact_id,       -- mapped to contact_id
    v_user_id,          -- mapped to user_id
    v_auth_status,      -- mapped to auth_status
    v_customer_name,    -- mapped to customer_name
    v_customer_email,   -- mapped to customer_email
    v_recent_tickets,   -- mapped to recent_tickets
    v_is_new,           -- mapped to is_new_contact
    v_current_session;  -- NOT in webhook ContactInfo interface
```

The webhook's `ContactInfo` interface does NOT include `current_session_id`:

```typescript
interface ContactInfo {
    contact_id: string
    user_id: string | null
    auth_status: string
    customer_name: string | null
    customer_email: string | null
    recent_tickets: Array<{...}>
    is_new_contact: boolean
    // current_session_id is MISSING
}
```

The 8th returned column (`v_current_session`) is silently discarded. This is not a bug per se, but the webhook creates/reuses sessions separately via `create_whatsapp_session`, so the contact's `current_session_id` is never used directly. However, it means the webhook may create a DIFFERENT session than what the contact already has as `current_session_id`, potentially causing session fragmentation.

---

## 22. Updated Bug Registry (SUPERSEDED by Section 25)

> **NOTE**: This was the second registry (5C, 8H, 7M, 3L = 23 issues). It was superseded by **Section 25** which added Instagram/TikTok bugs (C6, C7, H9, M8, L4) for a total of 28 issues.

### CRITICAL (Will cause failures)

| #      | Bug                                                                      | Location                      | Verified From        | Impact                                                                       |
| ------ | ------------------------------------------------------------------------ | ----------------------------- | -------------------- | ---------------------------------------------------------------------------- |
| C1     | Source CHECK constraint missing messenger/instagram/telegram/tiktok      | tickets table                 | Table DDL            | Ticket creation CRASHES for all non-WhatsApp/web platforms                   |
| C2     | Manager escalation sets manager as requester for unauth contacts         | escalate/route.ts line 92     | TypeScript source    | Wrong requester_id on escalated tickets                                      |
| C3     | analyze_for_ticket never passed by webhooks                              | All webhook callAIChatRag()   | TypeScript source    | AI ticket suggestion is always null; handleTicketSuggestion is dead code     |
| **C4** | **check_similar_tickets uses `t.customer_id` — column does not exist**   | **check_similar_tickets RPC** | **Verified RPC SQL** | **Duplicate detection throws SQL error on EVERY call — 100% non-functional** |
| **C5** | **check_similar_tickets joins `ticket_statuses` — table does not exist** | **check_similar_tickets RPC** | **Verified RPC SQL** | **Same RPC, second breakage point**                                          |

### HIGH (Incorrect behavior, data loss)

| #      | Bug                                                                             | Location                                | Verified From        | Impact                                                              |
| ------ | ------------------------------------------------------------------------------- | --------------------------------------- | -------------------- | ------------------------------------------------------------------- |
| H1     | create_ticket RPC doesn't populate platform contact_id columns                  | create_ticket RPC INSERT                | Verified RPC SQL     | Existing indexed columns are always NULL                            |
| H2     | create_ticket RPC doesn't populate chat_session_id                              | create_ticket RPC INSERT                | Verified RPC SQL     | FK column always NULL for chat-originated tickets                   |
| H3     | Escalation route doesn't pass platform contact_id                               | escalate/route.ts                       | TypeScript source    | Escalated tickets have no contact linkage                           |
| H4     | Escalation route doesn't pass chat_session_id                                   | escalate/route.ts                       | TypeScript source    | Escalated tickets have no session linkage                           |
| H5     | Messenger/Telegram handleTicketSuggestion missing allow_guest_tickets check     | webhook sources                         | TypeScript source    | Could create unwanted tickets                                       |
| H6     | Messenger/Telegram don't link ticket back to session                            | handleTicketSuggestion                  | TypeScript source    | No session-ticket traceability                                      |
| H7     | Messenger/Telegram don't update contact metadata with ticket                    | handleTicketSuggestion                  | TypeScript source    | No contact-ticket traceability                                      |
| **H8** | **resolve_whatsapp_contact references `t.number` instead of `t.ticket_number`** | **resolve_whatsapp_contact tenant RPC** | **Verified RPC SQL** | **Recent tickets always empty for authenticated WhatsApp contacts** |

### MEDIUM (Degraded functionality)

| #      | Issue                                                            | Location                                          | Verified From                    | Impact                                                                 |
| ------ | ---------------------------------------------------------------- | ------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------- |
| M1     | Customer profile returns empty for Layer 1/2 contacts            | ai-chat-rag getCustomerProfile                    | Verified RPC SQL + table         | AI has no ticket history (UUID cast error caught by try/catch)         |
| M2     | Duplicate detection broken for ALL users (not just social)       | check_similar_tickets                             | Verified RPC SQL                 | See C4/C5 — completely non-functional                                  |
| M3     | get_customer_recent_tickets only queries by requester_id         | Verified RPC SQL                                  | Verified RPC SQL                 | Cannot find tickets linked by platform contact_id                      |
| M4     | Messenger ContactInfo lacks recent_tickets and is_new_contact    | messenger-webhook                                 | TypeScript source                | Less rich AI context                                                   |
| M5     | Telegram ContactInfo lacks customer_email and recent_tickets     | telegram-webhook                                  | TypeScript source                | Less rich AI context                                                   |
| M6     | list_tickets doesn't show platform contact info                  | list_tickets RPC                                  | Verified RPC SQL                 | Managers can't see which social contact raised the ticket              |
| **M7** | **create_chat_session has no UUID validation guard for user_id** | **create_chat_session RPC + chat_sessions table** | **Verified RPC SQL + Table DDL** | **Would crash if called directly with synthetic ID and no session_id** |

### LOW (Cosmetic / minor)

| #   | Issue                                                                      | Location                      | Impact                              |
| --- | -------------------------------------------------------------------------- | ----------------------------- | ----------------------------------- |
| L1  | Messenger/Telegram ticket confirmations are generic                        | handleTicketSuggestion        | No auth-differentiated messaging    |
| L2  | WhatsApp ticket stores contact_id in metadata redundantly                  | handleTicketSuggestion        | Should use dedicated column instead |
| L3  | resolve_whatsapp_contact returns current_session_id but webhook ignores it | webhook ContactInfo interface | Potential session fragmentation     |

---

## 23. Updated Prioritized Fix Order (SUPERSEDED by Section 26)

> **NOTE**: This was superseded by **Section 26** which includes Instagram/TikTok fixes and the TikTok handleTicketSuggestion addition.

### Sprint 1: Critical Fixes (Unblock all platforms + fix broken RPCs)

1. **C1**: Expand source CHECK constraint to include all platforms
2. **C3**: Pass `analyze_for_ticket: true` in all webhook callAIChatRag() calls
3. **C2**: Fix escalation route — pass NULL for p_user_id when linked_user_id is null (not manager ID)
4. **C4 + C5**: Rewrite `check_similar_tickets` RPC — fix `customer_id` → `requester_id`, remove `ticket_statuses` join, use `status` varchar directly
5. **H8**: Fix `resolve_whatsapp_contact` — change `number` → `ticket_number` in recent tickets query

### Sprint 2: Data Integrity (Correct linkage)

6. **H1 + H2**: Update `create_ticket` RPC to extract and INSERT platform contact_id columns + chat_session_id from p_ticket_data
7. **H3 + H4**: Update escalation route to pass platform contact_id (based on conv.channel + conv.contact_id) and chat_session_id
8. **H5**: Add `allow_guest_tickets` check to Messenger/Telegram handleTicketSuggestion
9. **H6 + H7**: Port WhatsApp's session-update and contact-metadata-update to Messenger/Telegram

### Sprint 3: AI Intelligence (Tier system)

10. **M1 + M3**: Create `get_contact_recent_tickets` RPC (query by platform contact_id); update ai-chat-rag to use it for Layer 1/2 contacts
11. **M7**: Add UUID validation guard to `create_chat_session` (pass NULL for non-UUID user_id)
12. Add `purpose` column to `contact_lists` for Layer 2
13. Create `get_contact_ai_tier` RPC
14. Update webhooks with tier detection + AI context enrichment

### Sprint 4: Parity and Polish

15. **M4 + M5**: Enrich Messenger/Telegram ContactInfo to match WhatsApp
16. **M6**: Add platform contact info to `list_tickets` output
17. **L1**: Differentiate ticket confirmation messages per auth status for all platforms
18. Seed default `ai_recognized` lists; add manager UI badges

---

## 24. Instagram and TikTok Webhook — Final Gap Analysis

### 24.1 Instagram Webhook (Verified)

File: `supabase/functions/instagram-webhook/index.ts` (1199 lines)

Instagram follows the same pattern as Messenger/Telegram with identical issues:

| Issue                                     | Details                                                                                                                                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **analyze_for_ticket**                    | NOT passed to ai-chat-rag → ticket suggestion always null                                                                                                                          |
| **channel field in callAIChatRag**        | NOT passed in request body (unlike WhatsApp/Messenger/Telegram which pass `channel: '<platform>'`). Only `context` is passed, so ai-chat-rag may default to 'web' channel behavior |
| **source: 'instagram'**                   | Will CRASH — not in tickets source CHECK constraint                                                                                                                                |
| **handleTicketSuggestion**                | Same simplified version as Messenger/Telegram — no allow_guest_tickets check, no session link, no contact metadata update                                                          |
| **No platform contact_id in ticket_data** | instagram_contact_id not passed                                                                                                                                                    |
| **No chat_session_id in ticket_data**     | Not passed                                                                                                                                                                         |

### 24.2 TikTok Webhook — Fundamentally Different Architecture (Verified)

File: `supabase/functions/tiktok-webhook/index.ts` (595 lines)

TikTok webhook is architecturally DIFFERENT from the other 4 platforms:

| Difference                        | Other Webhooks                                   | TikTok                                                                                                |
| --------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| **AI function name**              | `callAIChatRag()`                                | `callAiChat()` — different function                                                                   |
| **user_id passed to ai-chat-rag** | `contact.user_id \|\| '<platform>:<contact_id>'` | **NOT PASSED AT ALL** — missing from request body                                                     |
| **context field name**            | `context: { channel, auth_status, ... }`         | `customer_context: { name, auth_status, platform }` — wrong field name, ai-chat-rag expects `context` |
| **channel field**                 | `channel: '<platform>'`                          | `channel: 'tiktok'` (correct)                                                                         |
| **handleTicketSuggestion**        | Exists in all 4                                  | **DOES NOT EXIST** — no ticket creation from AI suggestions at all                                    |
| **Ticket creation**               | Via handleTicketSuggestion after AI response     | No ticket creation mechanism                                                                          |
| **Auto-tag interests**            | Yes (all 4 platforms)                            | No                                                                                                    |
| **Delivery status update**        | Yes                                              | No                                                                                                    |
| **Session management**            | Via platform-specific RPC                        | Via generic RPC                                                                                       |

**Critical TikTok Issues:**

1. **No `user_id` in ai-chat-rag request** — ai-chat-rag requires `user_id` (validates `if (!tenant_id \|\| !user_id)` at line 2703). Every TikTok message will get a 400 error response: `"tenant_id and user_id are required"`.

2. **Wrong context field name** — TikTok sends `customer_context` but ai-chat-rag reads `context`. The AI will have no channel/auth awareness for TikTok messages.

3. **No ticket creation** — Even if ai-chat-rag could respond, there is no `handleTicketSuggestion` function. Tickets cannot be created from TikTok conversations.

4. **No `analyze_for_ticket`** — Same as all other webhooks.

### 24.3 Updated Feature Parity Matrix (All 5 Platforms)

| Feature                           | WhatsApp           | Messenger            | Telegram            | Instagram            | TikTok                       |
| --------------------------------- | ------------------ | -------------------- | ------------------- | -------------------- | ---------------------------- |
| **AI chat works**                 | YES                | YES                  | YES                 | YES                  | **NO — missing user_id**     |
| **channel in AI request**         | YES                | YES                  | YES                 | **NO**               | YES                          |
| **context field name**            | context            | context              | context             | context              | **customer_context (WRONG)** |
| **analyze_for_ticket**            | NO                 | NO                   | NO                  | NO                   | NO                           |
| **handleTicketSuggestion**        | YES (full)         | YES (basic)          | YES (basic)         | YES (basic)          | **NO**                       |
| **allow_guest_tickets check**     | YES                | NO                   | NO                  | NO                   | N/A                          |
| **Session link on ticket**        | YES                | NO                   | NO                  | NO                   | N/A                          |
| **Contact metadata update**       | YES                | NO                   | NO                  | NO                   | N/A                          |
| **Platform contact_id in ticket** | NO (metadata only) | NO                   | NO                  | NO                   | N/A                          |
| **chat_session_id in ticket**     | NO (metadata only) | NO                   | NO                  | NO                   | N/A                          |
| **source value valid**            | YES ('whatsapp')   | **NO ('messenger')** | **NO ('telegram')** | **NO ('instagram')** | **NO ('tiktok')**            |
| **Delivery status tracking**      | YES                | YES                  | YES                 | YES                  | NO                           |
| **Interest tagging**              | YES                | YES                  | YES                 | YES                  | NO                           |

---

## 25. FINAL Bug and Inconsistency Registry (All Verified)

Total: **7 Critical, 9 High, 8 Medium, 4 Low = 28 issues**

### CRITICAL (Will cause failures)

| #   | Bug                                                                  | Location                    | Verified     | Impact                                                                |
| --- | -------------------------------------------------------------------- | --------------------------- | ------------ | --------------------------------------------------------------------- |
| C1  | Source CHECK constraint missing messenger/instagram/telegram/tiktok  | tickets table               | Table DDL    | Ticket creation CRASHES for all non-WhatsApp/web platforms            |
| C2  | Manager escalation sets manager as requester for unauth contacts     | escalate/route.ts line 92   | TypeScript   | Wrong requester_id on escalated tickets                               |
| C3  | analyze_for_ticket never passed by any webhook                       | All 5 webhooks              | TypeScript   | AI ticket suggestion always null; handleTicketSuggestion is dead code |
| C4  | check_similar_tickets uses `t.customer_id` — column does not exist   | check_similar_tickets RPC   | Verified SQL | Duplicate detection 100% non-functional system-wide                   |
| C5  | check_similar_tickets joins `ticket_statuses` — table does not exist | check_similar_tickets RPC   | Verified SQL | Same RPC, second breakage point                                       |
| C6  | TikTok webhook does not pass `user_id` to ai-chat-rag                | tiktok-webhook callAiChat() | TypeScript   | ALL TikTok messages get 400 error — AI completely non-functional      |
| C7  | TikTok webhook uses `customer_context` instead of `context`          | tiktok-webhook callAiChat() | TypeScript   | AI has no channel/auth awareness for TikTok even if C6 fixed          |

### HIGH (Incorrect behavior, data loss)

| #   | Bug                                                                                   | Location                     | Verified     | Impact                                                          |
| --- | ------------------------------------------------------------------------------------- | ---------------------------- | ------------ | --------------------------------------------------------------- |
| H1  | create_ticket RPC doesn't populate platform contact_id columns                        | create_ticket RPC            | Verified SQL | Existing indexed columns always NULL                            |
| H2  | create_ticket RPC doesn't populate chat_session_id                                    | create_ticket RPC            | Verified SQL | FK column always NULL                                           |
| H3  | Escalation route doesn't pass platform contact_id                                     | escalate/route.ts            | TypeScript   | Escalated tickets have no contact linkage                       |
| H4  | Escalation route doesn't pass chat_session_id                                         | escalate/route.ts            | TypeScript   | Escalated tickets have no session linkage                       |
| H5  | Messenger/Telegram/Instagram handleTicketSuggestion missing allow_guest_tickets check | 3 webhooks                   | TypeScript   | Could create unwanted tickets                                   |
| H6  | Messenger/Telegram/Instagram don't link ticket back to session                        | handleTicketSuggestion       | TypeScript   | No session-ticket traceability                                  |
| H7  | Messenger/Telegram/Instagram don't update contact metadata with ticket                | handleTicketSuggestion       | TypeScript   | No contact-ticket traceability                                  |
| H8  | resolve_whatsapp_contact references `t.number` instead of `t.ticket_number`           | resolve_whatsapp_contact RPC | Verified SQL | Recent tickets always empty for authenticated WhatsApp contacts |
| H9  | Instagram callAIChatRag does not pass `channel` field                                 | instagram-webhook            | TypeScript   | ai-chat-rag may use wrong channel behavior for Instagram        |

### MEDIUM (Degraded functionality)

| #   | Issue                                                            | Location              | Verified             | Impact                                                         |
| --- | ---------------------------------------------------------------- | --------------------- | -------------------- | -------------------------------------------------------------- |
| M1  | Customer profile returns empty for Layer 1/2 contacts            | ai-chat-rag           | Verified SQL + table | AI has no ticket history (UUID cast error caught by try/catch) |
| M2  | Duplicate detection broken for ALL users                         | check_similar_tickets | Verified SQL         | See C4/C5                                                      |
| M3  | get_customer_recent_tickets only queries by requester_id         | RPC                   | Verified SQL         | Cannot find tickets linked by platform contact_id              |
| M4  | Messenger ContactInfo lacks recent_tickets and is_new_contact    | messenger-webhook     | TypeScript           | Less rich AI context                                           |
| M5  | Telegram ContactInfo lacks customer_email and recent_tickets     | telegram-webhook      | TypeScript           | Less rich AI context                                           |
| M6  | list_tickets doesn't show platform contact info                  | list_tickets RPC      | Verified SQL         | Managers can't see social contact on ticket                    |
| M7  | create_chat_session no UUID validation guard for user_id         | RPC + table           | Verified SQL + DDL   | Would crash if called directly with synthetic ID               |
| M8  | TikTok has no handleTicketSuggestion — no ticket creation at all | tiktok-webhook        | TypeScript           | Even if AI worked, tickets can never be created from TikTok    |

### LOW (Cosmetic / minor)

| #   | Issue                                                                      | Location               | Impact                           |
| --- | -------------------------------------------------------------------------- | ---------------------- | -------------------------------- |
| L1  | Messenger/Telegram/Instagram ticket confirmations are generic              | handleTicketSuggestion | No auth-differentiated messaging |
| L2  | WhatsApp ticket stores contact_id in metadata redundantly                  | handleTicketSuggestion | Should use dedicated column      |
| L3  | resolve_whatsapp_contact returns current_session_id but webhook ignores it | ContactInfo interface  | Potential session fragmentation  |
| L4  | TikTok webhook has no delivery status tracking or interest tagging         | tiktok-webhook         | Feature gap vs other platforms   |

---

## 26. DEFINITIVE Sprint Plan (Final)

### Sprint 1: Critical Fixes (Unblock all platforms)

| #   | Bug   | Fix                                                                                                                |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------ |
| 1   | C1    | Expand source CHECK constraint: add 'messenger', 'instagram', 'telegram', 'tiktok'                                 |
| 2   | C3    | Pass `analyze_for_ticket: true` in all 5 webhook callAIChatRag/callAiChat calls                                    |
| 3   | C2    | Fix escalation route: when linked_user_id is null, pass NULL for p_user_id (not manager ID)                        |
| 4   | C4+C5 | Rewrite check_similar_tickets: `customer_id` → `requester_id`, remove `ticket_statuses` join, use `status` varchar |
| 5   | H8    | Fix resolve_whatsapp_contact: `number` → `ticket_number`                                                           |
| 6   | C6+C7 | Fix TikTok callAiChat: add `user_id` param, rename `customer_context` → `context`                                  |

### Sprint 2: Data Integrity (Correct linkage)

| #   | Bug   | Fix                                                                                                                      |
| --- | ----- | ------------------------------------------------------------------------------------------------------------------------ |
| 7   | H1+H2 | Update create_ticket RPC: extract platform contact_id columns + chat_session_id from p_ticket_data and include in INSERT |
| 8   | H3+H4 | Update escalation route: pass platform contact_id (mapped from conv.channel + conv.contact_id) and chat_session_id       |
| 9   | H5    | Add allow_guest_tickets check to Messenger/Telegram/Instagram handleTicketSuggestion                                     |
| 10  | H6+H7 | Port WhatsApp's session-update and contact-metadata-update to Messenger/Telegram/Instagram                               |
| 11  | H9    | Fix Instagram callAIChatRag: add `channel: 'instagram'` to request body                                                  |
| 12  | M8    | Add handleTicketSuggestion to TikTok webhook                                                                             |

### Sprint 3: AI Intelligence (Tier system)

| #   | Bug/Feature | Fix                                                                                                       |
| --- | ----------- | --------------------------------------------------------------------------------------------------------- |
| 13  | M1+M3       | Create `get_contact_recent_tickets` RPC (by platform contact_id); update ai-chat-rag to use for Layer 1/2 |
| 14  | M7          | Add UUID validation guard to create_chat_session                                                          |
| 15  | New         | Add `purpose` column to contact_lists for Layer 2                                                         |
| 16  | New         | Create `get_contact_ai_tier` RPC                                                                          |
| 17  | New         | Update all webhooks with tier detection + AI context enrichment                                           |
| 18  | New         | Update ai-chat-rag system prompt with tier-specific sections                                              |

### Sprint 4: Parity and Polish

| #   | Bug/Feature | Fix                                                                          |
| --- | ----------- | ---------------------------------------------------------------------------- |
| 19  | M4+M5       | Enrich Messenger/Telegram/Instagram ContactInfo to match WhatsApp            |
| 20  | M6          | Add platform contact info to list_tickets output                             |
| 21  | L1          | Differentiate ticket confirmation messages per auth status for all platforms |
| 22  | L4          | Add delivery status tracking and interest tagging to TikTok                  |
| 23  | New         | Seed default ai_recognized lists; add manager UI badges                      |

---

## 27. Shared Component: ContactTierManager

### 27.1 Problem

Contact tier management is currently scattered across multiple pages with inconsistent implementations:

| Page                               | What It Shows                            | Actions Available                                         | Issues                                                                          |
| ---------------------------------- | ---------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **manager-social-contacts**        | 3-state badge (مستخدم / موثق / غير موثق) | "تحويل لمستخدم" (Layer 3 only), "إضافة لقائمة"            | No Layer 2 concept. Convert dialog is inline (not reusable). No tier downgrade. |
| **manager-ai-conversations**       | Shield icon for authenticated only       | "عرض جهة الاتصال" link (opens social-contacts in new tab) | No convert action inline. No tier badge. No layer management.                   |
| **manager-contact-lists/[listId]** | List members table                       | Remove from list                                          | No tier awareness at all                                                        |

Each page duplicates its own badge rendering, convert dialog, and add-to-list logic. With the 3-layer model, this duplication becomes unmanageable.

### 27.2 Current Inline Code That Would Be Replaced

**manager-social-contacts/page.tsx:**

- Lines 202-207: 6 state variables for convert dialog (convertOpen, convertContact, convertEmail, convertName, converting)
- Lines 313-357: openConvertDialog() and handleConvert() functions
- Lines 720-735: Inline 3-way tier badge (user_id / authenticated / unauthenticated)
- Lines 765-770: "تحويل لمستخدم" dropdown menu item with condition
- Lines 817-874: Full convert-to-user Dialog component with email/name form

**manager-ai-conversations/page.tsx:**

- Line 1154: Shield icon shown only for authenticated
- Lines 1389-1401: "عرض جهة الاتصال" button that navigates to social-contacts page
- Lines 1820-1843: Inline auth_status badge + linked user info panel

### 27.3 Solution: ContactTierManager Component

A shared React component that:

1. **Displays** the contact's current tier with a visual indicator
2. **Offers actions** to promote/demote between tiers based on current state
3. **Handles all API calls** for tier transitions internally
4. **Integrates** into any page that shows a contact

### 27.4 Component Interface

```typescript
// File: apps/admin/components/contacts/ContactTierManager.tsx

interface ContactTierManagerProps {
  // Contact identification
  contact: {
    contact_id: string;
    platform: string;
    display_name: string | null;
    platform_identifier: string | null;
    phone?: string | null;
    email?: string | null;
    profile_pic_url?: string | null;
  };

  // Current state
  authStatus: "unauthenticated" | "authenticated";
  linkedUserId: string | null;
  linkedUserName?: string | null;
  linkedUserEmail?: string | null;

  // Layer 2 state (from get_contact_ai_tier or list membership check)
  isRecognized?: boolean;
  recognizedListId?: string | null;
  recognizedListName?: string | null;
  recognizedTags?: string[];

  // Display mode
  variant: "badge" | "card" | "inline" | "full";

  // Callbacks
  onTierChanged?: (
    newTier: "anonymous" | "recognized" | "authenticated",
  ) => void;
  onConvertSuccess?: (userId: string) => void;
}
```

### 27.5 Tier Display States

Computed tier logic:

```
linkedUserId !== null        -> Layer 3: "مستخدم نظام" (System User)
isRecognized === true        -> Layer 2: "عميل معتمد" (Recognized)
else                         -> Layer 1: "زائر" (Anonymous)
```

| Tier                     | Badge Label | Color          | Icon        |
| ------------------------ | ----------- | -------------- | ----------- |
| **Layer 1: Anonymous**   | زائر        | gray/secondary | User        |
| **Layer 2: Recognized**  | عميل معتمد  | blue/info      | UserCheck   |
| **Layer 3: System User** | مستخدم نظام | green/success  | ShieldCheck |

### 27.6 Actions Per Tier

| Current Tier           | Action      | Label          | Requirements                                      | API Call                                             |
| ---------------------- | ----------- | -------------- | ------------------------------------------------- | ---------------------------------------------------- |
| **Layer 1 -> Layer 2** | Recognize   | اعتماد العميل  | One-click (manager decision)                      | POST /api/manager/social-contacts/recognize          |
| **Layer 1 -> Layer 3** | Convert     | تحويل لمستخدم  | Email required (dialog)                           | POST /api/manager/social-contacts/convert (existing) |
| **Layer 2 -> Layer 3** | Convert     | تحويل لمستخدم  | Email required (dialog), name pre-filled          | POST /api/manager/social-contacts/convert (existing) |
| **Layer 2 -> Layer 1** | Unrecognize | الغاء الاعتماد | Confirmation prompt                               | DELETE /api/manager/social-contacts/recognize        |
| **Layer 3 -> any**     | N/A         | —              | Cannot downgrade system users from this component | N/A                                                  |

### 27.7 Component Variants

**variant="badge"** — For table rows (minimal footprint):

Just the colored badge with icon. No actions.

Used in: social-contacts table, contact-list members table, ai-conversations list sidebar.

**variant="card"** — Compact card with badge + primary action:

Shows contact avatar, name, platform, tier badge, and one primary action button.

Used in: ai-conversations detail sidebar, quick contact popover.

**variant="inline"** — Badge + action buttons in a horizontal row:

Shows badge and available action buttons side by side.

Used in: ai-conversations modal header action bar, social-contacts detail dialog header.

**variant="full"** — Complete panel with all actions and details:

Shows a 3-step tier progression indicator (Layer 1 -> 2 -> 3 with current highlighted), all available actions with descriptions, contact stats (messages, tickets, lists), and linked user info if Layer 3.

Used in: social-contacts detail view, dedicated contact profile page.

### 27.8 New API Routes Required

#### POST /api/manager/social-contacts/recognize

Adds a contact to the ai_recognized list (Layer 1 -> Layer 2):

```typescript
// Request:
{
  contact_id: string,
  platform: string,
  tags?: string[],
  custom_fields?: object
}

// Implementation:
// 1. Find or create the ai_recognized contact_list for this tenant
// 2. Add contact as member via existing add_list_members RPC
// 3. Return updated tier info

// Response:
{
  success: true,
  tier: 'recognized',
  list_id: string,
  list_name: string
}
```

#### DELETE /api/manager/social-contacts/recognize

Removes a contact from the ai_recognized list (Layer 2 -> Layer 1):

```typescript
// Request:
{
  contact_id: string,
  platform: string
}

// Implementation:
// 1. Find the ai_recognized list
// 2. Set is_subscribed = false on the contact_list_member entry
// 3. Return success

// Response:
{ success: true, tier: 'anonymous' }
```

#### GET /api/manager/social-contacts/[contactId]/tier

Returns the current computed tier of a contact:

```typescript
// Query params: ?platform=whatsapp
// Response:
{
  tier: 'anonymous' | 'recognized' | 'authenticated',
  contact_id: string,
  platform: string,
  // Layer 2 info (if recognized)
  recognized_list_id?: string,
  recognized_list_name?: string,
  recognized_tags?: string[],
  // Layer 3 info (if authenticated)
  user_id?: string,
  user_name?: string,
  user_email?: string,
  // Contact stats
  total_messages: number,
  total_tickets: number,
  last_message_at: string
}
```

### 27.9 Integration Map

| Page                                                         | Current Code                                | Replacement                                          |
| ------------------------------------------------------------ | ------------------------------------------- | ---------------------------------------------------- |
| **manager-social-contacts** table row (line 720-735)         | Inline 3-way if/else badge                  | `<ContactTierManager variant="badge" />`             |
| **manager-social-contacts** dropdown (line 765-770)          | "تحويل لمستخدم" menu item                   | Remove — actions handled by component in detail view |
| **manager-social-contacts** convert dialog (line 817-874)    | Inline Dialog with 6 state vars             | Remove entirely — dialog is internal to component    |
| **manager-social-contacts** convert logic (line 313-357)     | openConvertDialog + handleConvert functions | Remove — handled by component                        |
| **manager-ai-conversations** list badge (line 1154)          | Shield icon for authenticated only          | `<ContactTierManager variant="badge" />`             |
| **manager-ai-conversations** header actions (line 1389-1401) | "عرض جهة الاتصال" nav button                | `<ContactTierManager variant="inline" />`            |
| **manager-ai-conversations** sidebar (line 1820-1843)        | auth_status badge + linked user section     | `<ContactTierManager variant="full" />`              |
| **manager-contact-lists/[listId]** member rows               | No tier info                                | `<ContactTierManager variant="badge" />`             |

### 27.10 Internal State Management

The component manages all tier-transition state internally:

```typescript
// Internal state (NOT exposed to parent):
const [tier, setTier] = useState(computedTier);
const [convertDialogOpen, setConvertDialogOpen] = useState(false);
const [recognizeLoading, setRecognizeLoading] = useState(false);
const [convertEmail, setConvertEmail] = useState(props.contact.email || "");
const [convertName, setConvertName] = useState(
  props.contact.display_name || "",
);
const [converting, setConverting] = useState(false);
```

On tier transition completion:

1. Updates internal `tier` state
2. Calls `onTierChanged(newTier)` so parent can refresh data
3. Shows toast notification via `useToast()`

### 27.11 File Structure

```
apps/admin/components/contacts/
  ContactTierManager.tsx         -- Main shared component (all variants)
  ContactTierBadge.tsx           -- Badge-only sub-component (lightweight, for table perf)
  ContactConvertDialog.tsx       -- Convert-to-user dialog (extracted from social-contacts)
  ContactRecognizeAction.tsx     -- Recognize/unrecognize action handler
  use-contact-tier.ts            -- Hook: fetches tier from API, caches result
```

### 27.12 Dependencies

| Dependency                        | Sprint               | Status  | Why Needed                                |
| --------------------------------- | -------------------- | ------- | ----------------------------------------- |
| `purpose` column on contact_lists | Sprint 3 (#15)       | Pending | To identify ai_recognized lists           |
| `get_contact_ai_tier` RPC         | Sprint 3 (#16)       | Pending | Backend for tier detection                |
| recognize/unrecognize API routes  | This section (#27.8) | New     | To transition Layer 1 <-> Layer 2         |
| Existing convert API route        | Already exists       | Working | POST /api/manager/social-contacts/convert |
| Existing add_list_members RPC     | Already exists       | Working | Backend for recognize action              |

**Build order**: Scaffold component shell (badge + convert dialog extraction) in Sprint 2 as prep. Full implementation with Layer 2 actions in Sprint 3 alongside the tier system.

### 27.13 Updated Sprint Plan Additions

Add to **Sprint 2** (prep work):

| #    | Feature | Description                                                                |
| ---- | ------- | -------------------------------------------------------------------------- |
| 12.1 | New     | Extract ContactTierBadge from inline badge code in manager-social-contacts |
| 12.2 | New     | Extract ContactConvertDialog from inline dialog in manager-social-contacts |

Add to **Sprint 3** (full implementation):

| #    | Feature | Description                                                          |
| ---- | ------- | -------------------------------------------------------------------- |
| 17.1 | New     | Build full ContactTierManager component with all variants            |
| 17.2 | New     | Create POST/DELETE /api/manager/social-contacts/recognize API routes |
| 17.3 | New     | Create GET /api/manager/social-contacts/[contactId]/tier API route   |
| 17.4 | New     | Create use-contact-tier hook                                         |
| 17.5 | New     | Integrate into manager-social-contacts (replace inline code)         |
| 17.6 | New     | Integrate into manager-ai-conversations (replace inline code)        |
| 17.7 | New     | Integrate into manager-contact-lists/[listId] member rows            |

---

## 28. Social Media AI Ticket Creation — End-to-End Flow

### 28.1 Two Paths to Ticket Creation

There are two distinct paths for creating a ticket from a social media AI conversation:

**Path A: AI-Initiated (Automatic)** — The AI detects a problem during conversation, gathers information, and suggests a ticket. The system creates it automatically after the AI's analysis confirms it.

**Path B: Manager-Initiated (Manual Escalation)** — A manager views the AI conversation in the manager-ai-conversations page and clicks "تصعيد لتذكرة" to manually create a ticket.

### 28.2 Current State: Path A Is Broken

Due to bugs C3 (analyze_for_ticket not passed) and C1 (source constraint), the automatic path is currently **non-functional** for ALL social media platforms. Here is what happens today:

```
Customer sends WhatsApp message
    |
    v
[whatsapp-webhook] resolves contact, creates session
    |
    v
[callAIChatRag] sends to ai-chat-rag
    |  analyze_for_ticket: NOT PASSED (defaults to false)  <-- BUG C3
    |
    v
[ai-chat-rag] generates response
    |
    |-- AI response may contain "سأقوم بإعداد تذكرة" (ticket preparation phrase)
    |-- shouldAnalyzeForTicket = true (phrase detected)
    |-- BUT: if (analyze_for_ticket && ...) = if (false && ...) = SKIP  <-- DEAD CODE
    |
    v
[ai-chat-rag returns] { message: "...", ticket_suggestion: null }
    |
    v
[whatsapp-webhook] checks aiResponse.ticket_suggestion?.should_create_ticket
    |  ticket_suggestion is null -> handleTicketSuggestion() never runs
    |
    v
Customer gets AI message saying "سأقوم بإعداد تذكرة الدعم الآن"
    BUT NO TICKET IS ACTUALLY CREATED  <-- Silent failure
```

The customer sees "I'm preparing a support ticket now. Please wait..." but nothing happens. The ticket is never created.

### 28.3 Current State: Path B Has Bugs

Manager escalation partially works but has issues documented in Section 15:

```
Manager clicks "تصعيد لتذكرة" in ai-conversations UI
    |
    v
[escalate/route.ts] calls get_conversation_detail for session info
    |
    v
Builds ticketData:
    subject: from manager input
    source: conv.channel  <-- CRASHES for messenger/telegram/instagram (Bug C1)
    requester_id: conv.linked_user_id || null
    |
    v
Calls create_ticket RPC with:
    p_user_id: conv.linked_user_id || context.userId  <-- Bug C2: manager becomes requester
    |
    v
Ticket created (for WhatsApp only, others crash on source constraint)
    BUT: no platform contact_id, no chat_session_id  <-- Bugs H3, H4
```

### 28.4 Corrected Flow: Path A (After Sprint 1 + 2 Fixes)

After applying fixes C1, C3, H1, H2, and webhook updates:

```
Customer sends message via [any platform]
    |
    v
[platform-webhook] resolves contact
    |  Returns: contact_id, user_id (null for Layer 1/2), auth_status, display_name
    |
    v
[platform-webhook] gets/creates session
    |  Returns: session_id
    |
    v
[platform-webhook] determines tier (Sprint 3)
    |  Layer 1: anonymous   (no user_id, not in recognized list)
    |  Layer 2: recognized  (no user_id, IS in ai_recognized list)
    |  Layer 3: authenticated (has user_id)
    |
    v
[callAIChatRag] sends to ai-chat-rag with:
    {
      tenant_id, session_id, user_id (or synthetic), message,
      channel: '<platform>',
      analyze_for_ticket: true,          <-- FIX C3
      context: {
        channel, auth_status, customer_name,
        contact_tier: 'anonymous|recognized|authenticated',  <-- Sprint 3
        contact_id: '<platform_contact_uuid>',               <-- Sprint 3
      }
    }
```

#### Phase 1: AI Conversation (Multiple Turns)

```
Turn 1: Customer describes problem
    AI: "أفهم مشكلتك. هل يمكنك إخباري باسمك ورقم هاتفك؟"
    (Conversation phase: problem_discovery -> info_gathering)
    (analyze_for_ticket = true, but shouldAnalyzeForTicket = false: AI is asking questions)

Turn 2: Customer provides details
    AI: "شكراً أحمد. فهمت أن [problem summary]. هل تود أن أنشئ لك تذكرة دعم؟"
    (Conversation phase: info_gathering -> solution_offering)
    (AI mentions "تذكرة" -> aiOfferingTicket = true -> shouldAnalyzeForTicket = true)
    (BUT: AI response ends with question mark -> ticket analyzer returns should_create_ticket = false)

Turn 3: Customer confirms
    Customer: "نعم" or "ايوة" or "yes"
    AI: "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..."
    (customerConfirmed = true, ticketMentionedBefore = true, aiPreparingTicket = true)
    (shouldAnalyzeForTicket = true -> TICKET ANALYSIS RUNS)
```

#### Phase 2: Ticket Analysis (Inside ai-chat-rag)

```
[ai-chat-rag] runs analyzeForTicket():
    |
    |  Inputs:
    |  - Full conversation history
    |  - Current message (customer confirmation)
    |  - AI response (preparation phrase)
    |  - Available ticket categories + subcategories
    |  - Extracted entities (name, phone, room, date, etc.)
    |
    v
[Second AI call] to Gemini/Groq with analysis prompt:
    "Analyze this conversation and determine if a ticket should be created"
    |
    v
Returns TicketSuggestion:
    {
      should_create_ticket: true,
      confidence: 0.85,
      subject: "مشكلة في [extracted issue]",
      description: "العميل أحمد يواجه [detailed problem with all gathered info]",
      category_id: "<best matching subcategory UUID>",
      subcategory_id: "<subcategory UUID>",
      priority_id: "<from category default>",
      problem_summary: "1-2 sentence summary"
    }
    |
    v
[Duplicate check] checkSimilarTickets() (after C4/C5 fix)
    |  If very recent duplicate found (< 2 hours, similarity > 0.6):
    |     should_create_ticket = false, reasoning = "duplicate of #TKT-000123"
    |
    v
[ai-chat-rag returns response to webhook]:
    {
      message: "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار...",
      ticket_suggestion: { should_create_ticket: true, subject, description, ... },
      session_id: "...",
      ...
    }
```

#### Phase 3: Webhook Creates Ticket

```
[platform-webhook] receives AI response with ticket_suggestion
    |
    v
[handleTicketSuggestion] runs:
    |
    |  1. Check allow_guest_tickets (for Layer 1 unauthenticated contacts)
    |  2. Validate suggestion has subject + description
    |  3. Get category_id and priority_id (from suggestion or DB defaults)
    |
    v
Build ticketData:
    {
      subject: suggestion.subject,
      description: suggestion.description + "\n---\nتم إنشاء تلقائياً من محادثة AI",
      category_id: suggestion.category_id,
      priority_id: suggestion.priority_id || default,
      source: '<platform>',                                   <-- FIX C1 (constraint expanded)
      requester_id: contact.user_id || null,                  <-- NULL for Layer 1/2
      whatsapp_contact_id: contact.contact_id,                <-- FIX H1 (new field)
      chat_session_id: session.session_id,                    <-- FIX H2 (new field)
      metadata: { ai_suggested: true, problem_summary: "..." }
    }
    |
    v
Call create_ticket RPC:
    p_tenant_id: tenantId
    p_ticket_data: ticketData
    p_user_id: contact.user_id || null     <-- NULL for Layer 1/2 (correct)
    |
    v
[create_ticket RPC]:
    v_requester_id = COALESCE(ticket_data.requester_id, p_user_id)
                   = COALESCE(null, null) = NULL for Layer 1/2
                   = real_uuid for Layer 3
    |
    |  Skips auto-sync (v_requester_id is NULL)
    |  Gets default priority if not provided
    |  Validates category
    |  Calculates SLA deadlines
    |
    v
INSERT INTO tickets (
    ..., requester_id, whatsapp_contact_id, chat_session_id, source, ...
)
VALUES (
    ..., NULL,         contact_uuid,         session_uuid,    'whatsapp', ...
)
RETURNING ticket_number
    |
    v
Returns: { success: true, ticket_id: "...", ticket_number: 12345 }
```

#### Phase 4: Post-Ticket Actions

```
[handleTicketSuggestion] after successful creation:
    |
    |-- Update chat_session: SET ticket_id = new_ticket_id
    |-- Update contact metadata: SET last_ticket_id, last_ticket_number
    |
    v
Send confirmation to customer via platform:
    Layer 1/2: "✅ تم إنشاء تذكرة دعم برقم: 12345\nسنتواصل معك قريباً على هذا الرقم."
    Layer 3:   "✅ تم إنشاء تذكرة دعم برقم: 12345\nيمكنك متابعة حالة التذكرة من حسابك."
```

### 28.5 Corrected Flow: Path B (Manager Escalation After Sprint 1 + 2)

```
Manager clicks "تصعيد لتذكرة" in ai-conversations UI
    |
    v
[escalate/route.ts] calls get_conversation_detail(session_id)
    |  Returns: contact_id, channel, auth_status, linked_user_id, ...
    |
    v
Map platform contact_id from channel + contact_id:    <-- FIX H3
    whatsapp  -> whatsapp_contact_id: conv.contact_id
    messenger -> messenger_contact_id: conv.contact_id
    instagram -> instagram_contact_id: conv.contact_id
    telegram  -> telegram_contact_id: conv.contact_id
    tiktok    -> tiktok_contact_id: conv.contact_id
    |
    v
Build ticketData:
    {
      subject: manager_input.subject,
      description: auto_generated_from_conversation,
      source: conv.channel,                                  <-- WORKS (constraint expanded)
      requester_id: conv.linked_user_id || null,             <-- NULL for Layer 1/2
      [platform]_contact_id: conv.contact_id,                <-- FIX H3
      chat_session_id: sessionId,                            <-- FIX H4
    }
    |
    v
Call create_ticket RPC:
    p_user_id: conv.linked_user_id || null                   <-- FIX C2 (NOT manager ID)
    |
    v
Ticket created with correct linkage
```

### 28.6 Per-Layer Ticket Creation Behavior

#### Layer 1: Anonymous Contact

| Aspect                        | AI Path (Auto)                                                        | Manager Path (Escalation)                 |
| ----------------------------- | --------------------------------------------------------------------- | ----------------------------------------- |
| **Trigger**                   | AI gathers info, customer confirms                                    | Manager clicks escalate button            |
| **requester_id**              | NULL                                                                  | NULL                                      |
| **Platform contact_id**       | Populated (e.g., whatsapp_contact_id)                                 | Populated                                 |
| **chat_session_id**           | Populated                                                             | Populated                                 |
| **AI gathers before ticket**  | Name, phone/email, problem description                                | N/A (manager provides subject)            |
| **Description content**       | AI-generated from conversation analysis                               | Auto-generated with conversation metadata |
| **Duplicate check**           | Yes (by platform contact_id after M1/M3 fix)                          | No (manual escalation bypasses)           |
| **Confirmation sent**         | Yes, via platform message                                             | No (manager sees result in UI)            |
| **Ticket visible to contact** | No portal access                                                      | No portal access                          |
| **Ticket visible to agents**  | Yes, in ticket list (no requester name, has contact info in metadata) | Yes                                       |

#### Layer 2: Recognized Contact

| Aspect                     | AI Path (Auto)                                                             | Manager Path (Escalation) |
| -------------------------- | -------------------------------------------------------------------------- | ------------------------- |
| **Trigger**                | Same as Layer 1, but AI skips redundant questions                          | Same as Layer 1           |
| **requester_id**           | NULL                                                                       | NULL                      |
| **Platform contact_id**    | Populated                                                                  | Populated                 |
| **AI behavior difference** | Uses known display_name, skips "what's your name?", references tags        | N/A                       |
| **Description enrichment** | Includes recognized list tags in metadata                                  | Same as Layer 1           |
| **Duplicate check**        | Yes (by platform contact_id — can find previous tickets from same contact) | No                        |
| **Ticket metadata**        | Includes `recognized_list_id`, `tags` from contact list                    | Standard                  |

#### Layer 3: Authenticated (System User)

| Aspect                        | AI Path (Auto)                                                          | Manager Path (Escalation)       |
| ----------------------------- | ----------------------------------------------------------------------- | ------------------------------- |
| **Trigger**                   | Same flow, AI personalizes with name and history                        | Same                            |
| **requester_id**              | contact.user_id (real UUID)                                             | conv.linked_user_id (real UUID) |
| **Platform contact_id**       | ALSO populated (dual linkage)                                           | ALSO populated                  |
| **AI behavior difference**    | Full personalization, references past tickets, suggests related tickets | N/A                             |
| **Description enrichment**    | Includes customer profile context                                       | Includes linked user info       |
| **Duplicate check**           | Yes (by requester_id — full ticket history match)                       | No                              |
| **Ticket visible to contact** | Yes, in customer portal                                                 | Yes                             |
| **SLA**                       | May inherit district from user profile                                  | Standard                        |

### 28.7 Conversation Phase State Machine for Ticket Flow

The AI follows a structured conversation flow managed by the ConversationState machine (P3-03):

```
[greeting]
    Customer: "مرحبا" / "السلام عليكم"
    AI: Welcomes, asks how to help
    |
    v
[problem_discovery]
    Customer: Describes issue
    AI: Acknowledges, asks clarifying questions
    |  Entity extraction runs: name, phone, date, location
    |
    v
[info_gathering]
    AI: Asks for missing required info
    Customer: Provides details
    |  Problem refinement: updates refined description
    |  Phase continues until AI has enough info
    |
    v
[solution_offering]
    AI: "فهمت مشكلتك. هل تود أن أنشئ لك تذكرة دعم؟"
    |  OR: AI answers from knowledge base if question is FAQ
    |  Ticket analysis triggered (shouldAnalyzeForTicket = true)
    |  BUT: AI asked a question -> analyzer returns should_create_ticket = false
    |
    v
[confirmation]
    Customer: "نعم" / "ايوة" / "yes"
    AI: "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..."
    |  customerConfirmed = true
    |  aiPreparingTicket = true
    |  Ticket analysis runs -> returns should_create_ticket = true
    |  Webhook creates ticket
    |  Confirmation message sent
    |
    v
[resolution]
    AI: (after ticket created) "شكراً. تم إنشاء تذكرة #12345. هل تحتاج مساعدة أخرى؟"
```

Alternative path — customer requests escalation directly:

```
[any phase]
    Customer: "أريد التحدث مع موظف" / "أريد إنشاء تذكرة"
    |  escalationPatterns matched OR explicit ticket request
    |
    v
[escalation] or [solution_offering]
    AI: Gathers whatever info is missing, then offers ticket
    (Same flow continues from solution_offering above)
```

### 28.8 What the Webhook Sends Back to the Customer

After ticket creation, the platform webhook sends a confirmation message. Currently only WhatsApp differentiates by auth status. The corrected flow (all platforms):

**Layer 1 (Anonymous):**

```
✅ تم إنشاء تذكرة دعم برقم: TKT-012345
سنتواصل معك قريباً على هذا الرقم. شكراً لتواصلك معنا.
```

**Layer 2 (Recognized):**

```
✅ تم إنشاء تذكرة دعم برقم: TKT-012345
سنتواصل معك قريباً. شكراً لثقتك بنا.
```

**Layer 3 (Authenticated):**

```
✅ تم إنشاء تذكرة دعم برقم: TKT-012345
سيتواصل معك أحد ممثلي الدعم قريباً. يمكنك متابعة حالة التذكرة من حسابك.
```

### 28.9 Web Internal Chat vs Social Media — Key Differences

For completeness, here is how the internal web chat ticket flow differs:

| Aspect                          | Web Internal Chat                                                | Social Media AI Chat                                           |
| ------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------- |
| **Entry point**                 | `/api/chat/create-ticket` route                                  | Webhook handleTicketSuggestion()                               |
| **User always authenticated**   | YES (has session cookie)                                         | NO (Layer 1/2 have no user)                                    |
| **Who triggers ticket**         | User clicks "Confirm" on ticket preview card in UI               | AI decides + webhook auto-creates                              |
| **Ticket preview shown**        | YES — UI shows category, priority, subject for user confirmation | NO — ticket created server-side, confirmation sent via message |
| **requester_id**                | Always context.userId (real UUID)                                | contact.user_id or NULL                                        |
| **Platform contact_id**         | Not applicable                                                   | Populated for contact traceability                             |
| **analyze_for_ticket flag**     | Passed by web UI when enabled                                    | Must be passed by all webhooks (fix C3)                        |
| **Category/priority selection** | AI suggests, user can modify in preview card                     | AI suggests, webhook uses directly                             |

### 28.10 Error Handling and Fallbacks

| Failure Point                  | What Happens                                                                          | Customer Experience                                                                                    |
| ------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **AI response fails**          | Webhook calls createEscalationTicket() to create a high-priority ticket automatically | Customer gets fallback message: "عذراً، المساعد الذكي غير متاح حالياً"                                 |
| **Ticket analysis fails**      | ai-chat-rag returns ticket_suggestion = null                                          | Customer gets AI message but no ticket. AI may re-offer in next turn.                                  |
| **create_ticket RPC fails**    | handleTicketSuggestion catches error, logs it                                         | Customer gets AI message saying ticket is being prepared, but no confirmation follows. Silent failure. |
| **Confirmation message fails** | Non-critical — ticket IS created, message send fails                                  | Ticket exists in system but customer doesn't know the ticket number. Agent can inform them.            |
| **Duplicate detected**         | should_create_ticket set to false, reasoning includes duplicate ticket number         | AI response mentions the existing ticket instead of creating a new one.                                |

---

## 29. Optional Automatic Customer Conversion

### 29.1 Concept

Instead of requiring a manager to manually convert every social contact to a higher tier, the system can **optionally auto-promote contacts** when sufficient identifying data is available. This is a tenant-level opt-in feature — each tenant decides which auto-conversion rules are active.

### 29.2 Existing Infrastructure on whatsapp_contacts

The `whatsapp_contacts` table already has verification infrastructure that was partially built but never fully wired:

```sql
-- Already exists on whatsapp_contacts:
pending_email varchar(255)           -- Email provided but not yet verified
verification_code varchar(10)        -- OTP code for email verification
verification_expires_at timestamptz  -- When the OTP expires
verification_attempts integer        -- Failed OTP attempts counter
last_verified_at timestamptz         -- When verification last succeeded
auth_status CHECK ('unauthenticated', 'pending_verification', 'authenticated', 'blocked')
```

This means the table already supports a `pending_verification` state — a contact who has provided an email but not yet confirmed it.

### 29.3 Data Available for Auto-Conversion Decisions

| Data Source                 | When Available                                        | What It Provides                                                            |
| --------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| **Platform contact record** | Always (on first message)                             | phone_number (WhatsApp), PSID (Messenger), chat_id (Telegram), display_name |
| **AI entity extraction**    | During conversation (P3-02)                           | customer_name, phone_number, email (if mentioned in chat), location         |
| **Contact metadata**        | Accumulated over time                                 | total_messages, total_sessions, last_message_at, tags, custom_fields        |
| **Contact list membership** | If manager added                                      | List tags, custom_fields from contact_list_members                          |
| **Ticket history**          | After first ticket (if platform contact_id populated) | Number of tickets, categories, resolution patterns                          |
| **Customer-provided email** | When customer shares email in chat                    | Email string extracted by AI or asked by AI prompt                          |

### 29.4 Auto-Conversion Rules

#### Rule 1: Auto-Recognize (Layer 1 -> Layer 2)

Automatically add contact to the ai_recognized list when criteria are met.

| Rule ID | Trigger                 | Criteria                                              | Data Needed       |
| ------- | ----------------------- | ----------------------------------------------------- | ----------------- |
| AR-1    | Message count threshold | total_messages >= N (configurable, default 5)         | Contact record    |
| AR-2    | Session count threshold | total_sessions >= N (configurable, default 3)         | Contact record    |
| AR-3    | Ticket created          | Contact has at least 1 ticket via platform contact_id | Ticket table      |
| AR-4    | Name + phone available  | display_name is set AND phone_number is set           | Contact record    |
| AR-5    | Active in time window   | Messages in last N days (configurable, default 7)     | Contact record    |
| AR-6    | AI extracted email      | AI extracted an email during conversation             | Entity extraction |

**Combination logic** (configurable per tenant):

- **Conservative**: AR-1 AND AR-4 (5+ messages AND has name + phone)
- **Moderate**: AR-1 OR AR-3 (5+ messages OR has a ticket)
- **Aggressive**: AR-4 (just has name + phone on first interaction)

#### Rule 2: Auto-Convert to System User (Layer 1/2 -> Layer 3)

Automatically create a full system user when an email is confirmed.

| Rule ID | Trigger                                | Criteria                                                        | Data Needed                                      |
| ------- | -------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------ |
| AC-1    | Email verified via OTP                 | Customer provides email, receives OTP, confirms it              | pending_email + verification_code flow           |
| AC-2    | Email provided + matched existing user | AI extracts email that matches an existing user in tenant.users | Entity extraction + users table lookup           |
| AC-3    | Email provided (trust mode)            | AI extracts email, system creates user without OTP verification | Entity extraction (tenant opts in to trust mode) |

### 29.5 Three Conversion Modes (Tenant Configuration)

| Mode                      | Layer 1 -> 2                      | Layer 1/2 -> 3                                  | Security | Use Case                    |
| ------------------------- | --------------------------------- | ----------------------------------------------- | -------- | --------------------------- |
| **Manual Only** (default) | Manager clicks "اعتماد"           | Manager clicks "تحويل لمستخدم"                  | Highest  | Government, sensitive data  |
| **Semi-Automatic**        | Auto by rules (AR-1 through AR-6) | Requires email + OTP verification (AC-1)        | High     | Standard businesses         |
| **Fully Automatic**       | Auto by rules                     | Auto on email match (AC-2) or trust mode (AC-3) | Medium   | Customer-friendly, low-risk |

### 29.6 The Email Collection Flow (AI-Driven)

When auto-conversion is enabled and the AI detects the contact is Layer 1, the AI prompt can include an instruction to gently collect an email:

**Current prompt already has this (line 3083):**

```
• UNAUTHENTICATED USER: This customer is not linked to an existing account
  - After helping, gently offer: "لربط رقمك بحسابك للحصول على خدمة أسرع، أرسل بريدك الإلكتروني"
```

The flow when a customer provides an email:

```
Customer: "بريدي الإلكتروني ahmed@example.com"
    |
    v
[AI entity extraction] detects email: ahmed@example.com
    |
    v
[ai-chat-rag returns] response + extracted entities { email: "ahmed@example.com" }
    |
    v
[Webhook] receives response with extracted email
    |
    v
[Auto-conversion check] based on tenant mode:
    |
    +-- Manual Only: Store email in contact metadata only. No action.
    |
    +-- Semi-Automatic (AC-1): Trigger OTP verification flow
    |       |
    |       v
    |   [Store pending_email on contact record]
    |   [Generate verification_code]
    |   [Send OTP via email]  (requires email sending capability)
    |   [AI tells customer: "أرسلنا رمز تحقق إلى بريدك. أرسل الرمز هنا"]
    |       |
    |       v
    |   Customer: "123456"
    |   [Verify OTP] -> if correct:
    |       [Call convert-contact-to-user edge function]
    |       [Contact promoted to Layer 3]
    |       [AI: "تم ربط حسابك بنجاح!"]
    |
    +-- Semi-Automatic (AC-2): Check if email exists in users table
    |       |
    |       v
    |   [Query: SELECT id FROM tenant.users WHERE email = 'ahmed@example.com']
    |   If found:
    |       [Link contact to existing user: UPDATE whatsapp_contacts SET user_id = found_id]
    |       [Contact promoted to Layer 3]
    |       [AI: "تم ربط رقمك بحسابك الحالي!"]
    |   If not found:
    |       [Fall back to OTP flow (AC-1)]
    |
    +-- Fully Automatic (AC-3): Trust the email directly
    |       |
    |       v
    |   [Call convert-contact-to-user with email directly]
    |   [Contact promoted to Layer 3]
    |   [AI: "تم إنشاء حسابك بنجاح!"]
```

### 29.7 Auto-Recognize Flow (Webhook-Level)

This happens automatically in the webhook after each message, not inside ai-chat-rag:

```
[platform-webhook] after processing AI response:
    |
    v
[Check auto_conversion_config for tenant]
    |
    +-- auto_recognize_enabled = false -> skip
    |
    +-- auto_recognize_enabled = true:
    |       |
    |       v
    |   [Check current tier]
    |   If already Layer 2 or 3 -> skip
    |       |
    |       v
    |   [Evaluate rules]:
    |       contact.total_messages >= threshold?
    |       contact.display_name is set?
    |       has ticket via platform contact_id?
    |       |
    |       v
    |   If rules pass:
    |       [Add to ai_recognized list] (same as POST /recognize)
    |       [Log: "Auto-recognized contact {id} after {total_messages} messages"]
```

### 29.8 Tenant Configuration Schema

New settings stored in the tenant's `ai_settings` or a new `auto_conversion_config` on the `messaging_channels` table:

```jsonc
{
  "auto_conversion": {
    "enabled": false, // Master toggle
    "mode": "manual", // "manual" | "semi_automatic" | "fully_automatic"

    // Layer 1 -> Layer 2 (auto-recognize)
    "auto_recognize": {
      "enabled": false,
      "rules": {
        "min_messages": 5, // AR-1: minimum messages
        "min_sessions": 3, // AR-2: minimum sessions
        "on_ticket_created": true, // AR-3: auto-recognize after first ticket
        "require_name": true, // AR-4: must have display_name
        "active_days": 7, // AR-5: must be active within N days
      },
      "rule_logic": "conservative", // "conservative" (AND) | "moderate" (OR) | "aggressive"
    },

    // Layer 1/2 -> Layer 3 (auto-convert to system user)
    "auto_convert": {
      "enabled": false,
      "trigger": "email_verified", // "email_verified" (AC-1) | "email_matched" (AC-2) | "email_provided" (AC-3)
      "require_otp": true, // Force OTP even in trust mode
      "otp_expiry_minutes": 15,
      "max_otp_attempts": 3,
      "send_welcome_message": true, // Send welcome after conversion
      "auto_link_existing_user": true, // AC-2: auto-link if email matches existing user
    },

    // AI prompt behavior
    "ai_prompt": {
      "ask_for_email": true, // AI should ask for email during conversation
      "ask_after_ticket": true, // Ask for email after ticket is created
      "ask_frequency": "once_per_session", // "once_per_session" | "once_per_contact" | "every_time"
    },
  },
}
```

### 29.9 Where Auto-Conversion Config Is Stored

Two options, each with tradeoffs:

| Option              | Location                                                                      | Pros                                                                                        | Cons                              |
| ------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------- |
| **A: Per-channel**  | `messaging_channels.auth_settings`                                            | Already has `allow_guest_tickets`, `session_timeout_minutes`. Different rules per platform. | Scattered across channels.        |
| **B: Tenant-level** | New `auto_conversion_config` column on `tenants` table or `ai_settings` table | One place for all platforms. Simpler management.                                            | Can't differentiate per platform. |
| **C: Hybrid**       | Tenant-level defaults + per-channel overrides                                 | Best of both.                                                                               | More complex to implement.        |

**Recommendation**: Option A (per-channel in `messaging_channels.auth_settings`) because:

- The `auth_settings` jsonb column already exists on all channels
- Different platforms may need different rules (e.g., WhatsApp has phone, Messenger doesn't)
- The `allow_guest_tickets` setting is already there — auto-conversion is a natural extension

### 29.10 Implementation Components

| Component                   | Type                 | Description                                                                                        |
| --------------------------- | -------------------- | -------------------------------------------------------------------------------------------------- |
| **auto_conversion_config**  | Schema               | Add to `messaging_channels.auth_settings` jsonb                                                    |
| **evaluate_auto_recognize** | RPC                  | Check if contact meets auto-recognize criteria, add to list if yes                                 |
| **evaluate_auto_convert**   | RPC                  | Check if email triggers auto-conversion, run OTP or direct convert                                 |
| **send_otp_email**          | Edge Function or RPC | Send verification code via email (requires email provider)                                         |
| **verify_otp**              | RPC                  | Verify OTP code, trigger conversion if correct                                                     |
| **Webhook integration**     | TypeScript           | Call evaluate_auto_recognize after each message; call evaluate_auto_convert when AI extracts email |
| **ai-chat-rag prompt**      | TypeScript           | Add tier-aware email collection prompt based on tenant config                                      |
| **Manager UI**              | React                | Settings page for configuring auto-conversion rules per channel                                    |

### 29.11 AI Prompt Additions for Email Collection

When `auto_conversion.ai_prompt.ask_for_email = true`, add to the system prompt:

**For Layer 1 (Anonymous):**

```
=== EMAIL COLLECTION (OPTIONAL) ===
After resolving the customer's issue or creating a ticket:
- Gently ask: "لتسهيل التواصل معك مستقبلاً، هل يمكنك مشاركة بريدك الإلكتروني؟"
- If they provide it, acknowledge: "شكراً! سنستخدم هذا البريد لربط حسابك."
- If they decline, respect that: "لا مشكلة! يمكنك مشاركته لاحقاً."
- Do NOT ask more than once per session.
- Do NOT make it a requirement for ticket creation.
```

**For Layer 2 (Recognized, no email yet):**

```
=== ACCOUNT LINKING ===
This is a recognized customer. To upgrade their experience:
- After helping them, suggest: "لربط رقمك بحسابك والحصول على خدمة أسرع، أرسل بريدك الإلكتروني"
- This enables them to track tickets via the portal.
```

### 29.12 OTP Verification Flow Detail

Using the existing `whatsapp_contacts` verification columns:

```
Step 1: Customer provides email in chat
    -> AI entity extraction captures it
    -> Webhook stores: pending_email = 'ahmed@example.com'

Step 2: System generates OTP
    -> verification_code = random 6-digit
    -> verification_expires_at = NOW() + 15 minutes
    -> verification_attempts = 0
    -> auth_status = 'pending_verification'

Step 3: Send OTP to email
    -> Via email sending edge function or provider
    -> Subject: "رمز التحقق الخاص بك: 123456"

Step 4: AI tells customer
    -> "أرسلنا رمز تحقق مكون من 6 أرقام إلى بريدك. أرسل الرمز هنا للتأكيد."

Step 5: Customer sends code in next message
    -> AI or webhook detects 6-digit code pattern
    -> Calls verify_otp RPC

Step 6: Verify
    -> Check: code matches AND not expired AND attempts < max
    -> If valid:
        auth_status = 'authenticated'
        last_verified_at = NOW()
        Call convert-contact-to-user edge function
        Send confirmation: "تم ربط حسابك بنجاح! يمكنك الآن متابعة تذاكرك."
    -> If invalid:
        verification_attempts += 1
        "الرمز غير صحيح. يرجى المحاولة مرة أخرى."
    -> If expired:
        "انتهت صلاحية الرمز. هل تريد إرسال رمز جديد؟"
    -> If max attempts reached:
        "تم تجاوز عدد المحاولات. يرجى المحاولة لاحقاً."
```

### 29.13 Email Match Flow (AC-2) — No OTP Needed

For tenants that enable `auto_link_existing_user`:

```
Customer provides email: ahmed@example.com
    |
    v
[Query tenant.users WHERE email = 'ahmed@example.com']
    |
    +-- Found: user_id = 'abc-123'
    |       |
    |       v
    |   [UPDATE whatsapp_contacts SET user_id = 'abc-123', auth_status = 'authenticated']
    |   [UPDATE user_tenant_mapping if needed]
    |   [Contact instantly becomes Layer 3]
    |   [AI: "وجدنا حسابك! تم ربط رقمك بحسابك تلقائياً."]
    |
    +-- Not found: fall back to OTP flow (AC-1) or store as pending
```

This is the lowest-friction path — if a customer already has an account and provides the same email in chat, the system links them automatically.

### 29.14 Security Considerations

| Risk                                                | Mitigation                                                                                                                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Email spoofing** (someone claims another's email) | OTP verification (AC-1) prevents this. AC-2 (email match without OTP) should only be enabled by tenants that trust their users. AC-3 (trust mode) is for low-risk scenarios only. |
| **OTP brute force**                                 | max_otp_attempts (default 3), verification_expires_at (default 15 min), rate limiting on verification attempts                                                                    |
| **Account takeover via email match**                | AC-2 links to an existing user — the real owner could dispute. Mitigated by: only linking (not creating new auth), logging the action, manager notification                       |
| **Spam auto-recognize**                             | Conservative rule logic (require multiple criteria). AR-1 (5+ messages) prevents drive-by contacts from being recognized.                                                         |
| **Privacy (GDPR)**                                  | Email collection is optional. AI asks once per session. Customer can decline. No email is stored without consent.                                                                 |

### 29.15 Dependencies and Sprint Placement

| Component                       | Depends On                                               | Sprint                             |
| ------------------------------- | -------------------------------------------------------- | ---------------------------------- |
| Auto-recognize rules evaluation | Layer 2 system (purpose column, get_contact_ai_tier RPC) | Sprint 3                           |
| Auto-convert OTP flow           | Email sending capability (new edge function or provider) | Sprint 4 or 5                      |
| Auto-convert email match (AC-2) | Layer 3 conversion (existing convert-contact-to-user)    | Sprint 3 (simple, no OTP)          |
| AI prompt email collection      | Tier-aware prompts (Sprint 3)                            | Sprint 3                           |
| Manager settings UI             | ContactTierManager component, channel settings page      | Sprint 4                           |
| OTP email sending               | External email provider (SendGrid, Resend, etc.)         | Sprint 5 (requires infrastructure) |

**Recommendation**: Implement in phases:

1. **Sprint 3**: Auto-recognize rules + email match (AC-2) — no new infrastructure needed
2. **Sprint 4**: Manager UI for configuring rules, AI prompt email collection
3. **Sprint 5**: Full OTP flow (AC-1) — requires email sending infrastructure

---

## 30. Unified Customer Management Page

### 30.1 Problem: Customer Data Is Fragmented

| Page                         | Shows           | Tiers Visible          | Limitations                                               |
| ---------------------------- | --------------- | ---------------------- | --------------------------------------------------------- |
| **manager-social-contacts**  | Social contacts | L1+L2+L3 contacts      | No ticket history, no system users without social contact |
| **manager-ai-conversations** | Chat sessions   | L1+L2+L3 by session    | No customer-centric view, must navigate away for actions  |
| **manager-conversations**    | Ticket threads  | L3 only (system users) | No social contacts visible                                |
| **manager-team**             | Staff users     | Internal only          | Not customer-facing                                       |
| **manager-contact-lists**    | List members    | No tier info           | No management actions                                     |

No single page answers: "Who are all our customers and what tier are they?"

### 30.2 Solution

New page: **`/manager-customers`** — unified view of ALL customer types with full management.

### 30.3 Data Sources (Unified Query)

The page queries from two sources and merges them:

**Source A: Social contacts** (via `social_contacts` unified view)

- All platform contacts across WhatsApp, Messenger, Instagram, Telegram, TikTok
- Includes Layer 1 (anonymous), Layer 2 (recognized via list), Layer 3 (linked user_id)

**Source B: System users with role='customer'** (via `tenant.users`)

- Users created via portal registration (no social contact)
- Users created via manager invitation
- These may or may not have a linked social contact

**Merge logic:**

- Social contacts with `user_id` set -> join with users table for full profile
- System users without any social contact -> show as "portal-only" customers
- Deduplicate: if a user appears in both sources, show once with merged data

### 30.4 Page Features

#### Tab Navigation / Summary Cards

| Tab                         | Count Source           | Description                         |
| --------------------------- | ---------------------- | ----------------------------------- |
| **الكل (All)**              | Total unique customers | All tiers combined                  |
| **زوار (Visitors)**         | Layer 1 count          | Anonymous social contacts           |
| **معتمدون (Recognized)**    | Layer 2 count          | Contacts in ai_recognized lists     |
| **مستخدمون (System Users)** | Layer 3 count          | Full system users (social + portal) |

#### Filters

| Filter                | Options                                                       |
| --------------------- | ------------------------------------------------------------- |
| **المنصة (Platform)** | All, WhatsApp, Messenger, Instagram, Telegram, TikTok, Portal |
| **المستوى (Tier)**    | All, Layer 1, Layer 2, Layer 3                                |
| **النشاط (Activity)** | All, Active (7d), Active (30d), Inactive                      |
| **التذاكر (Tickets)** | All, Has tickets, No tickets                                  |
| **البحث (Search)**    | Name, phone, email, platform identifier                       |

#### Table Columns

| Column                                | Source                                                 | All Tiers                          |
| ------------------------------------- | ------------------------------------------------------ | ---------------------------------- |
| Customer (avatar + name + identifier) | Contact/User                                           | Yes                                |
| Platform                              | Contact record                                         | Yes (portal for user-only)         |
| Tier                                  | Computed                                               | ContactTierManager variant="badge" |
| Messages                              | Contact record                                         | L1/L2/L3 with social contact       |
| Tickets                               | tickets table (by requester_id OR platform contact_id) | All                                |
| Last Activity                         | Contact or user record                                 | All                                |
| Actions                               | Per-tier                                               | ContactTierManager + more          |

#### Per-Row Actions (via dropdown + ContactTierManager)

| Action                       | L1     | L2     | L3   | Description                           |
| ---------------------------- | ------ | ------ | ---- | ------------------------------------- |
| عرض التفاصيل (View Details)  | Yes    | Yes    | Yes  | Opens detail panel                    |
| اعتماد العميل (Recognize)    | Yes    | —      | —    | Promote to Layer 2                    |
| الغاء الاعتماد (Unrecognize) | —      | Yes    | —    | Demote to Layer 1                     |
| تحويل لمستخدم (Convert)      | Yes    | Yes    | —    | Promote to Layer 3                    |
| عرض المحادثات (View Chats)   | Yes    | Yes    | Yes  | Navigate to ai-conversations filtered |
| عرض التذاكر (View Tickets)   | If has | If has | Yes  | Navigate to tickets filtered          |
| إضافة لقائمة (Add to List)   | Yes    | Yes    | Yes  | Add to contact list                   |
| تصدير (Export)               | Bulk   | Bulk   | Bulk | Export selected                       |

### 30.5 Customer Detail Panel (Slide-Over)

When a row is clicked, a detail panel opens showing:

**Header:**

- Avatar, name, platform badge, tier badge (ContactTierManager variant="card")
- Tier promotion/demotion actions

**Sections:**

| Section                                     | Content                                                                  |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| **معلومات العميل (Info)**                   | Name, phone, email, platform identifier, joined date, preferred language |
| **المستوى والصلاحيات (Tier & Permissions)** | Current tier, what they can do, what's limited (see 30.7)                |
| **النشاط (Activity)**                       | Total messages, total sessions, last message time, activity sparkline    |
| **التذاكر (Tickets)**                       | Recent tickets list (by requester_id OR platform contact_id), stats      |
| **المحادثات (Conversations)**               | Recent AI chat sessions, link to full view                               |
| **القوائم (Lists)**                         | Which contact lists they belong to                                       |
| **السجل (History)**                         | Tier changes log, conversion events, key interactions                    |

### 30.6 Inline Guide: Tier Explanation

A collapsible guide panel (triggered by the [؟ دليل] button) that explains the 3-layer system in Arabic:

```
┌──────────────────────────────────────────────────────────┐
│  📖 دليل مستويات العملاء                                 │
│                                                           │
│  يتم تصنيف العملاء إلى ثلاثة مستويات بناءً على حالتهم:  │
│                                                           │
│  ● زائر (المستوى 1)                                      │
│    جهة اتصال عبر وسائل التواصل الاجتماعي لم يتم          │
│    اعتمادها بعد.                                          │
│    • يمكن للذكاء الاصطناعي الرد عليه من قاعدة المعرفة    │
│    • يمكن إنشاء تذاكر ضيف (بدون حساب)                   │
│    • لا يمكنه الوصول إلى البوابة الإلكترونية             │
│    • لا يظهر سجل التذاكر السابقة للذكاء الاصطناعي       │
│                                                           │
│  ● عميل معتمد (المستوى 2)                                │
│    جهة اتصال تم اعتمادها من قبل المدير أو تلقائياً.      │
│    • الذكاء الاصطناعي يتعامل معه بثقة أكبر              │
│    • يتخطى الأسئلة المكررة (الاسم، الهاتف)              │
│    • يمكن إنشاء تذاكر مرتبطة بجهة الاتصال               │
│    • يمكن للذكاء الاصطناعي رؤية تذاكره السابقة          │
│    • لا يمكنه الوصول إلى البوابة الإلكترونية             │
│                                                           │
│  ● مستخدم نظام (المستوى 3)                               │
│    عميل تم تحويله إلى مستخدم كامل في النظام.             │
│    • جميع مميزات المستوى 2                               │
│    • يمكنه الوصول إلى البوابة الإلكترونية                │
│    • يمكنه تتبع تذاكره ومراسلة فريق الدعم مباشرة       │
│    • سجل تذاكر كامل متاح للذكاء الاصطناعي               │
│    • يمكن كشف التذاكر المكررة                            │
│    • يرث إعدادات المنطقة والخدمات                        │
└──────────────────────────────────────────────────────────┘
```

### 30.7 Permissions and Limits Per Tier

This table is both displayed in the guide AND enforced by the system:

| Capability                   | Layer 1 (Visitor)               | Layer 2 (Recognized)              | Layer 3 (System User)                |
| ---------------------------- | ------------------------------- | --------------------------------- | ------------------------------------ |
| **AI Chat**                  | Yes                             | Yes                               | Yes                                  |
| **Knowledge Base Answers**   | Yes                             | Yes                               | Yes                                  |
| **Ticket Creation (AI)**     | Guest ticket (no requester)     | Linked ticket (contact_id)        | Full ticket (requester_id)           |
| **Ticket Creation (Manual)** | Via manager escalation only     | Via manager escalation            | Self-service via portal              |
| **Ticket History in AI**     | None                            | By platform contact_id            | By requester_id (full)               |
| **Duplicate Detection**      | By platform contact_id          | By platform contact_id            | By requester_id                      |
| **Customer Portal Access**   | No                              | No                                | Yes                                  |
| **Ticket Self-Tracking**     | No                              | No                                | Yes                                  |
| **Direct Agent Messaging**   | No                              | No                                | Yes (via ticket messages)            |
| **SLA District Inheritance** | No                              | No                                | Yes (from user profile)              |
| **Broadcast Targeting**      | If in contact list              | If in contact list                | If in contact list or by user filter |
| **AI Personalization**       | Basic (asks for info)           | Uses known name/tags              | Full (name, history, preferences)    |
| **Data Retained**            | Platform contact record         | Contact + list membership         | Full user profile + auth record      |
| **Manager Actions**          | Recognize, Convert, Add to list | Convert, Unrecognize, Add to list | View profile, Manage tickets         |

### 30.8 New RPC: get_unified_customers

```sql
CREATE FUNCTION template.get_unified_customers(
    p_tier text DEFAULT NULL,          -- 'anonymous', 'recognized', 'authenticated', NULL=all
    p_platform text DEFAULT NULL,      -- 'whatsapp', 'messenger', etc., 'portal', NULL=all
    p_search text DEFAULT NULL,
    p_has_tickets boolean DEFAULT NULL,
    p_active_days integer DEFAULT NULL, -- active within N days
    p_page integer DEFAULT 1,
    p_limit integer DEFAULT 50
)
RETURNS TABLE(
    -- Identity
    customer_id text,                  -- contact_id or user_id (prefixed: 'c:uuid' or 'u:uuid')
    display_name text,
    platform text,                     -- 'whatsapp', 'messenger', ..., 'portal'
    platform_identifier text,          -- phone, PSID, chat_id, email
    avatar_url text,
    -- Tier
    tier text,                         -- 'anonymous', 'recognized', 'authenticated'
    auth_status text,
    -- IDs
    contact_id uuid,                   -- NULL for portal-only users
    user_id uuid,                      -- NULL for Layer 1/2
    -- Stats
    total_messages integer,
    total_sessions integer,
    total_tickets integer,
    last_message_at timestamptz,
    last_activity_at timestamptz,
    created_at timestamptz,
    -- Layer 2 info
    recognized_list_name text,
    -- Layer 3 info
    user_email text,
    user_role text,
    -- Pagination
    total_count bigint
)
```

This RPC merges `social_contacts` view + `users` table + `contact_list_members` (for tier detection) + ticket counts into a single paginated result.

### 30.9 File Structure

```
apps/admin/app/(manager)/manager-customers/
    page.tsx                    -- Main unified page
    components/
        CustomerTable.tsx       -- Table with sorting, selection, pagination
        CustomerDetailPanel.tsx -- Slide-over detail view
        CustomerGuide.tsx       -- Tier explanation guide (collapsible)
        CustomerFilters.tsx     -- Filter bar component
        CustomerStats.tsx       -- Summary stat cards
```

### 30.10 Dependencies

| Dependency                              | Sprint                | Why                                            |
| --------------------------------------- | --------------------- | ---------------------------------------------- |
| ContactTierManager component            | Sprint 3 (Section 27) | Badge + actions in table rows and detail panel |
| get_contact_ai_tier RPC                 | Sprint 3              | Tier detection for each customer               |
| get_contact_recent_tickets RPC          | Sprint 3              | Ticket counts for Layer 1/2                    |
| get_unified_customers RPC               | New (this section)    | Backend query for merged data                  |
| Platform contact_id on tickets (H1 fix) | Sprint 2              | Ticket counts by contact_id                    |

### 30.11 Sprint Placement

| Sprint       | Items                                                                             |
| ------------ | --------------------------------------------------------------------------------- |
| **Sprint 4** | Create `get_unified_customers` RPC, build page shell with table + filters + stats |
| **Sprint 4** | Build CustomerDetailPanel with ContactTierManager integration                     |
| **Sprint 4** | Build CustomerGuide with tier explanation in Arabic                               |
| **Sprint 5** | Polish: activity sparklines, export, bulk actions, tier change history log        |
