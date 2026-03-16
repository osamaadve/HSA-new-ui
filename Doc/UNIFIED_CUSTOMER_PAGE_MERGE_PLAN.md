# Unified Customer Page — Social Contacts + Customers Tab Merge Plan

## Document Info

| Field             | Value                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Date**          | 2026-03-15                                                                                                                  |
| **Status**        | Analysis & Planning                                                                                                         |
| **Scope**         | Merge SocialContactsTab into CustomersTab, implement Layer 2 recognized list logic, add-to-list for all 3 layers            |
| **Depends On**    | `AI_CUSTOMER_TIERED_ACCESS_ANALYSIS.md` (Sections 3, 4, 27, 30)                                                             |
| **Related Files** | `manager-customers/page.tsx`, `CustomersTab.tsx`, `SocialContactsTab.tsx`, `ContactListsTab.tsx`, `CustomerDetailPanel.tsx` |

---

## 1. Problem Statement

The current unified customer page (`/manager-customers`) has **3 tabs**:

| Tab                               | Data Source                 | RPC Used                             |
| --------------------------------- | --------------------------- | ------------------------------------ |
| **العملاء (Customers)**           | `get_unified_customers` RPC | Merges social_contacts + users table |
| **سوشل ميديا (Social Contacts)**  | `get_social_contacts` RPC   | Social contacts view only            |
| **قوائم الاتصال (Contact Lists)** | `/api/contact-lists`        | contact_lists + members              |

**Issues:**

1. **CustomersTab and SocialContactsTab show overlapping data** — every social contact that appears in SocialContactsTab also appears in CustomersTab. The `get_unified_customers` RPC already merges social contacts + system users into one dataset.
2. **The SocialContactsTab is redundant** — it provides platform-specific filtering and stats that should be integrated into the main CustomersTab rather than living in a separate tab.
3. **The "العملاء المعتمدون" (recognized customers) list** is a special `ai_recognized` purpose contact list that defines Layer 2 contacts. This list should NOT be editable as a normal contact list — it's system-managed and its members are shown as "معتمدون" tier in the unified customer view.
4. **All 3 layers (زوار, معتمدون, مستخدمون)** should be importable to regular contact lists, but the recognized list (`ai_recognized`) is different — it determines tier, not just membership.

---

## 2. Analysis: CustomersTab vs SocialContactsTab Similarities

### 2.1 Data Field Overlap

| Field                | CustomersTab (UnifiedCustomer) | SocialContactsTab (SocialContact) | Overlap                            |
| -------------------- | ------------------------------ | --------------------------------- | ---------------------------------- |
| Name                 | `display_name`                 | `display_name`                    | ✅ Same                            |
| Platform             | `platform`                     | `platform`                        | ✅ Same                            |
| Platform ID          | `platform_identifier`          | `platform_identifier`             | ✅ Same                            |
| Avatar               | `avatar_url`                   | `profile_pic_url`                 | ✅ Same data, different field name |
| Tier                 | `tier` (from RPC)              | Derived via `deriveTier()`        | ✅ CustomersTab has it natively    |
| Auth status          | `auth_status`                  | `auth_status`                     | ✅ Same                            |
| Contact ID           | `contact_id`                   | `contact_id`                      | ✅ Same                            |
| User ID              | `user_id`                      | `user_id`                         | ✅ Same                            |
| Messages             | `total_messages`               | `total_messages`                  | ✅ Same                            |
| Sessions             | `total_sessions`               | `total_sessions`                  | ✅ Same                            |
| Tickets              | `total_tickets`                | —                                 | ❌ Only in CustomersTab            |
| Last activity        | `last_activity_at`             | `last_message_at`                 | ✅ Similar                         |
| Phone                | —                              | `phone`                           | ❌ Only in SocialContactsTab       |
| Email                | `user_email`                   | `email`                           | ✅ Similar                         |
| Username             | —                              | `username`                        | ❌ Only in SocialContactsTab       |
| Linked user name     | —                              | `linked_user_name`                | ❌ Only in SocialContactsTab       |
| Linked user email    | —                              | `linked_user_email`               | ❌ Only in SocialContactsTab       |
| Recognized list name | `recognized_list_name`         | —                                 | ❌ Only in CustomersTab            |

### 2.2 UI Feature Overlap

| Feature                    | CustomersTab          | SocialContactsTab                       |
| -------------------------- | --------------------- | --------------------------------------- |
| Search by name/phone/email | ✅                    | ✅                                      |
| Filter by platform         | ✅                    | ✅                                      |
| Filter by tier             | ✅                    | ❌ (has auth_status + has_user instead) |
| Filter by auth status      | ❌ (uses tier)        | ✅                                      |
| Filter by has user account | ❌                    | ✅                                      |
| Bulk selection             | ✅                    | ✅                                      |
| Add to list (bulk)         | ✅                    | ✅                                      |
| Export                     | ✅                    | ✅                                      |
| Convert to user            | ✅ (via detail panel) | ✅ (via dropdown + dialog)              |
| Detail panel/dialog        | ✅ Sheet panel        | ✅ Dialog with template history         |
| Platform stats cards       | ❌ (has tier stats)   | ✅ (platform-specific stats)            |
| Tier stats cards           | ✅                    | ❌                                      |
| Pagination                 | ✅                    | ✅                                      |
| Per-row actions menu       | ✅                    | ✅                                      |
| View AI conversations      | ✅                    | ✅ (in detail)                          |
| View tickets               | ✅                    | ✅ (in detail)                          |

### 2.3 Conclusion

**~80% overlap**. The SocialContactsTab adds:

- Platform-specific stats (contact count per platform, active 7d, with user account)
- Auth status / has-user filter (which maps directly to tier filter)
- Template message history in detail dialog
- Contact interests in detail dialog

All of these can be merged into the CustomersTab.

---

## 3. Merge Strategy

### 3.1 Eliminate SocialContactsTab — Absorb Into CustomersTab

The unified page should have **2 tabs** instead of 3:

| Tab                                     | Purpose                                                                                |
| --------------------------------------- | -------------------------------------------------------------------------------------- |
| **إدارة العملاء (Customer Management)** | Single view of ALL customers from all sources with full filtering, actions, and detail |
| **قوائم الاتصال (Contact Lists)**       | Contact list CRUD + member management (unchanged)                                      |

### 3.2 What the Merged CustomersTab Gains from SocialContactsTab

| Feature to Absorb        | How                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Platform stats cards     | Add as expandable stats section alongside tier stats                                                                                                     |
| Template message history | Add to CustomerDetailPanel as a new section                                                                                                              |
| Contact interests        | Add to CustomerDetailPanel as a new section                                                                                                              |
| Auth status filter       | Not needed — tier filter already covers this (anonymous ≈ unauthenticated without list, recognized ≈ in ai_recognized list, authenticated ≈ has user_id) |
| Has user filter          | Not needed — tier=authenticated is equivalent                                                                                                            |
| Platform badge in table  | Already in CustomersTab                                                                                                                                  |

### 3.3 What Changes in the Backend

The `get_unified_customers` RPC already returns all the data needed. However, it may need enhancements:

| Enhancement                             | Why                                                           |
| --------------------------------------- | ------------------------------------------------------------- |
| Add `phone` field                       | SocialContactsTab shows phone; CustomersTab currently doesn't |
| Add `username` field                    | SocialContactsTab shows username for some platforms           |
| Add platform stats endpoint integration | Need per-platform stats for the stats cards                   |

---

## 4. Layer 2 "العملاء المعتمدون" — Recognized List Logic

### 4.1 How It Works (from AI_CUSTOMER_TIERED_ACCESS_ANALYSIS.md Section 4)

- A special contact list with `purpose = 'ai_recognized'` exists per tenant
- Contacts added to this list become Layer 2 (معتمدون)
- The `get_contact_ai_tier` RPC checks membership in this list
- The `get_unified_customers` RPC uses this to compute the `tier` field

### 4.2 The Recognized List Should Be Hidden/Non-Editable in ContactListsTab

**Rationale:**

- The `ai_recognized` list is a **system list** that determines customer tier
- Editing it directly (adding/removing members) changes customer tiers — this should only happen through the explicit "اعتماد العميل" / "الغاء الاعتماد" actions on the customer row
- Showing it alongside regular lists (broadcast lists, import lists) is confusing
- Deleting it would break the tier system

**Implementation:**

- ContactListsTab should filter out lists where `purpose = 'ai_recognized'`
- The API `/api/contact-lists` should accept a `?exclude_purpose=ai_recognized` parameter (or default to excluding system lists)
- The recognized list's members are managed exclusively through:
  - `POST /api/manager/social-contacts/recognize` (add to list → Layer 2)
  - `DELETE /api/manager/social-contacts/recognize` (remove from list → Layer 1)
  - Bulk "اعتماد" action from the customer table

### 4.3 All 3 Layers Can Be Added to Regular Contact Lists

The "Add to List" action should work for ALL tiers:

| Tier                 | Can be added to regular lists? | Can be added to ai_recognized list?           |
| -------------------- | ------------------------------ | --------------------------------------------- |
| **Layer 1 (زائر)**   | ✅ Yes                         | ✅ Via "اعتماد العميل" action only            |
| **Layer 2 (معتمد)**  | ✅ Yes                         | Already a member                              |
| **Layer 3 (مستخدم)** | ✅ Yes                         | N/A (tier is determined by user_id, not list) |

The AddToListDialog should:

- Show only `purpose != 'ai_recognized'` lists in the dropdown
- Work with contacts from all 3 tiers

---

## 5. Required Changes — Schema / RPC / API

### 5.1 Schema Changes

| #   | Change                                       | Table           | Details                                                                                                 | Risk                                  |
| --- | -------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| S1  | Add `purpose` column to `contact_lists`      | `contact_lists` | `varchar(30) DEFAULT 'general' CHECK (purpose IN ('general', 'ai_recognized', 'broadcast', 'segment'))` | Low — additive, nullable with default |
| S2  | Seed default `ai_recognized` list per tenant | `contact_lists` | INSERT when tenant enables social channels                                                              | Low — data only                       |

**NOTE**: S1 and S2 are from `AI_CUSTOMER_TIERED_ACCESS_ANALYSIS.md` Section 12.2 B1. These are **prerequisites** for the Layer 2 system.

### 5.2 RPC Changes / New RPCs

| #   | RPC                         | Status         | Change Needed                                                                                                                 |
| --- | --------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| R1  | `get_unified_customers`     | EXISTS         | Add `phone`, `username` fields to output. Add platform stats as part of the first-page response or as a separate count query. |
| R2  | `get_contact_ai_tier`       | NEEDS CREATION | New RPC per Section 12.2 B2. Checks if contact is in `ai_recognized` list. Returns tier + list info.                          |
| R3  | `get_social_contact_stats`  | EXISTS         | Keep as-is — called for platform stats cards in merged CustomersTab                                                           |
| R4  | `get_social_contact_detail` | EXISTS         | Keep as-is — called for contact detail (interests)                                                                            |
| R5  | Recognize API backend       | NEEDS CREATION | Add/remove contact from `ai_recognized` list. Uses existing `contact_list_members` table.                                     |

### 5.3 API Route Changes

| #   | Route                                                           | Action | Details                                                                              |
| --- | --------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| A1  | `GET /api/contact-lists`                                        | MODIFY | Add `?exclude_purpose=ai_recognized` param to hide system lists from ContactListsTab |
| A2  | `POST /api/manager/social-contacts/recognize`                   | CREATE | Add contact to `ai_recognized` list (Layer 1 → Layer 2)                              |
| A3  | `DELETE /api/manager/social-contacts/recognize`                 | CREATE | Remove contact from `ai_recognized` list (Layer 2 → Layer 1)                         |
| A4  | `GET /api/manager/social-contacts/[contactId]/template-history` | KEEP   | Used by detail panel for template message history                                    |
| A5  | `GET /api/manager/social-contacts/stats`                        | KEEP   | Used for platform stats cards                                                        |
| A6  | `GET /api/manager/social-contacts/[contactId]`                  | KEEP   | Used for contact interests                                                           |

---

## 6. Required Changes — Frontend Components

### 6.1 Files to MODIFY

| #   | File                         | Change                                                                                                                             |
| --- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| F1  | `manager-customers/page.tsx` | Remove 3-tab structure. Use 2 tabs: Customers + Contact Lists.                                                                     |
| F2  | `CustomersTab.tsx`           | Absorb SocialContactsTab features: platform stats, all filters, template history in detail. Become the single customer view.       |
| F3  | `CustomerDetailPanel.tsx`    | Add template message history section, contact interests section, and full tier management actions (recognize/unrecognize/convert). |
| F4  | `AddToListDialog.tsx`        | Filter out `ai_recognized` lists from the dropdown.                                                                                |
| F5  | `ContactListsTab.tsx`        | Filter out `ai_recognized` lists from display.                                                                                     |
| F6  | `UnifiedCustomerTabs.tsx`    | Simplify to 2 tabs.                                                                                                                |

### 6.2 Files to DELETE

| #   | File                            | Reason                          |
| --- | ------------------------------- | ------------------------------- |
| D1  | `SocialContactsTab.tsx`         | Merged into CustomersTab        |
| D2  | `SocialContactDetailDialog.tsx` | Merged into CustomerDetailPanel |

### 6.3 Files to CREATE

| #   | File                         | Purpose                                                         |
| --- | ---------------------------- | --------------------------------------------------------------- |
| C1  | `CustomerPlatformStats.tsx`  | Platform-specific stats cards (absorbed from SocialContactsTab) |
| C2  | `TemplateHistorySection.tsx` | Template message history section for CustomerDetailPanel        |

---

## 7. Resolved Questions

### Q1: `get_unified_customers` RPC — ✅ EXISTS AND FULLY FUNCTIONAL

The RPC exists in both public schema (router) and template schema (implementation). It already:

- Merges `social_contacts` + portal-only users via `UNION ALL`
- Computes tier from `ai_recognized` list membership via `LATERAL JOIN` on `contact_list_members` + `contact_lists` where `purpose = 'ai_recognized'`
- Includes ticket counts via `LATERAL JOIN` on tickets (by both `requester_id` and platform contact_id columns)
- Returns `recognized_list_name` for Layer 2 contacts
- Has search across `display_name`, `platform_identifier`, `phone`, `email`, `username`
- Supports filters: `p_tier`, `p_platform`, `p_search`, `p_has_tickets`, `p_active_days`
- Paginated with `p_page` and `p_limit`

**Missing from output**: `phone` and `username` fields are searched but not returned in SELECT. These should be added to the RPC output for the merged CustomersTab.

### Q2: `purpose` column — ✅ EXISTS

The `purpose` column exists on `contact_lists` with CHECK constraint: `('general', 'ai_recognized', 'broadcast', 'segment')`. No migration needed.

### Q3: Recognized list seeding — HYBRID APPROACH

- **Template schema** already has seed data that gets cloned via `clone_schema` when new tenants are created → new tenants automatically get the `ai_recognized` list
- **Auto-seed on first recognize API call** for existing tenants that were created before the seed was added → the recognize endpoint checks if `ai_recognized` list exists, creates one if not

### Q4: Recognized list visibility — ✅ AGREED

Hidden from ContactListsTab, visible in CustomerDetailPanel for Layer 2 customers.

### Q5: Bulk recognize — ✅ YES

Supported. Select multiple Layer 1 contacts → bulk "اعتماد العميل" action.

### Q6: Deduplication — ✅ HANDLED

`get_unified_customers` RPC handles this: social contacts with `user_id` set are joined with users table; portal-only users use `NOT IN (SELECT user_id FROM social_contacts WHERE user_id IS NOT NULL)` to avoid duplicates.

### Available RPCs Confirmed

| RPC                         | Status    | Notes                                                            |
| --------------------------- | --------- | ---------------------------------------------------------------- |
| `get_unified_customers`     | ✅ EXISTS | Full tier computation, ticket counts, pagination                 |
| `get_contact_ai_tier`       | ✅ EXISTS | Returns tier + list_id + list_name + tags + custom_fields        |
| `get_social_contact_stats`  | ✅ EXISTS | Platform-level stats                                             |
| `get_social_contact_detail` | ✅ EXISTS | Contact detail + interests                                       |
| `get_social_contacts`       | ✅ EXISTS | Social contacts list (will be replaced by get_unified_customers) |

---

## 8. Implementation Approach

### Phase 1: Backend Prerequisites (Schema + API)

**Depends on**: Nothing — can start immediately

1. **Check if `purpose` column exists** on `contact_lists`. If not, create migration S1.
2. **Check if `get_unified_customers` RPC exists** and verify its output fields. Add `phone`, `username` if missing.
3. **Create recognize/unrecognize API routes** (A2, A3) with auto-seed logic for the `ai_recognized` list.
4. **Modify contact-lists API** (A1) to support `exclude_purpose` parameter.

### Phase 2: Merge SocialContactsTab into CustomersTab (Frontend)

**Depends on**: Phase 1

1. **Add platform stats** to CustomersTab (fetch from `/api/manager/social-contacts/stats` and display alongside tier stats).
2. **Enhance CustomerDetailPanel** with template history and interests sections (fetch from existing social-contacts detail APIs).
3. **Add recognize/unrecognize actions** to the customer table row dropdown and to CustomerDetailPanel.
4. **Add bulk recognize action** for selected customers.
5. **Update AddToListDialog** to exclude `ai_recognized` lists.
6. **Update ContactListsTab** to exclude `ai_recognized` lists.

### Phase 3: Remove SocialContactsTab (Cleanup)

**Depends on**: Phase 2

1. **Remove SocialContactsTab.tsx** and **SocialContactDetailDialog.tsx**.
2. **Update UnifiedCustomerTabs** to 2 tabs.
3. **Update page.tsx** to remove social contacts tab.
4. **Verify all functionality** is preserved in the merged CustomersTab.

### Phase 4: Polish

1. Add tier explanation guide (CustomerGuide component from Section 30.6).
2. Add activity sparkline in detail panel.
3. Add tier change history log.
4. Ensure all stats update correctly on actions (recognize, convert, add to list).

---

## 9. Data Flow After Merge

```
/manager-customers (2 tabs)
    |
    +-- Tab 1: إدارة العملاء (Customer Management)
    |       |
    |       +-- Stats: Tier counts + Platform counts
    |       |
    |       +-- Filters: Search, Platform, Tier, Activity
    |       |
    |       +-- Table: All customers from get_unified_customers
    |       |       |
    |       |       +-- Per-row actions:
    |       |       |     View Detail, Recognize/Unrecognize, Convert,
    |       |       |     View Chats, View Tickets, Add to List
    |       |       |
    |       |       +-- Bulk actions:
    |       |             Add to List, Recognize, Export
    |       |
    |       +-- Detail Panel (Sheet):
    |               Profile, Tier Management, Activity Stats,
    |               Template History, Interests, Tickets,
    |               Quick Actions
    |
    +-- Tab 2: قوائم الاتصال (Contact Lists)
            |
            +-- Lists (excluding ai_recognized)
            +-- CRUD: Create, Delete, Import CSV
            +-- Members: View, Add, Remove (inline Sheet panel)
```

---

## 10. Tier Visual Summary in Merged View

```
┌─────────────────────────────────────────────────────────┐
│  Stats Cards Row                                         │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│  │ الكل │ │ زوار │ │معتمد │ │مستخدم│ │المنصات│          │
│  │ 1,234│ │  800 │ │  300 │ │  134 │ │WA:500 │          │
│  │      │ │  L1  │ │  L2  │ │  L3  │ │MS:400 │          │
│  └──────┘ └──────┘ └──────┘ └──────┘ │IG:200 │          │
│                                       │TG:134 │          │
│                                       └──────┘           │
├─────────────────────────────────────────────────────────┤
│  Filters: [Search...] [Platform ▼] [Tier ▼] [Refresh]  │
│  Bulk: [Add to List] [Recognize] [Export]               │
├─────────────────────────────────────────────────────────┤
│  ☐ │ Customer        │ Platform │ Tier   │ Msgs │ Tkts │
│  ──│────────────────│─────────│────────│──────│──────│
│  ☐ │ أحمد محمد       │ 📱 WA   │ 🟢 L3  │ 45   │ 3    │
│  ☐ │ سارة علي        │ 💬 MS   │ 🔵 L2  │ 23   │ 1    │
│  ☐ │ +966501234567  │ 📱 WA   │ ⚪ L1  │ 5    │ 0    │
│  ☐ │ user@email.com │ 🌐 Port │ 🟢 L3  │ 0    │ 2    │
└─────────────────────────────────────────────────────────┘
```

**Tier Legend:**

- ⚪ **زائر (L1)** — Anonymous social contact, not in recognized list
- 🔵 **معتمد (L2)** — In `ai_recognized` contact list (system-managed)
- 🟢 **مستخدم (L3)** — Full system user with auth credentials

---

## 11. Risk Assessment

| Risk                                                        | Impact                    | Mitigation                                                                     |
| ----------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------ |
| `get_unified_customers` RPC doesn't exist or is incomplete  | High — page won't load    | Verify RPC exists in migrations before starting frontend work                  |
| `purpose` column doesn't exist on `contact_lists`           | High — Layer 2 won't work | Create migration first; use fallback tier logic (all non-authenticated are L1) |
| Performance: single RPC replacing two separate data sources | Medium                    | The RPC is already paginated; add proper indexes on join columns               |
| Users expect separate social contacts page                  | Low                       | Redirect pages are already in place; all functionality preserved               |
| Template history API may not exist for all contact types    | Low                       | Gracefully handle 404/empty responses in the detail panel                      |

---

## 12. File Impact Summary

| Category    | Files                                                                                                                              | Count |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----- |
| **Modify**  | `page.tsx`, `CustomersTab.tsx`, `CustomerDetailPanel.tsx`, `AddToListDialog.tsx`, `ContactListsTab.tsx`, `UnifiedCustomerTabs.tsx` | 6     |
| **Delete**  | `SocialContactsTab.tsx`, `SocialContactDetailDialog.tsx`                                                                           | 2     |
| **Create**  | `CustomerPlatformStats.tsx`, `TemplateHistorySection.tsx`, recognize API routes, migration (if needed)                             | 3-4   |
| **Backend** | `/api/contact-lists/route.ts` (filter param), recognize routes, possibly `get_unified_customers` RPC update                        | 2-3   |

**Total estimated effort**: 2-3 focused sessions.
