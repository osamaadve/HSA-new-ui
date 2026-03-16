# Unified Customer Management — Gap Analysis & Loose Ends

## Document Info

| Field       | Value                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------ |
| **Date**    | 2026-03-16                                                                                                         |
| **Status**  | Gap Analysis Complete                                                                                              |
| **Scope**   | All gaps, missing functionalities, stale links, and cross-linking issues in the unified customer management system |
| **Related** | `UNIFIED_CUSTOMER_PAGE_MERGE_PLAN.md`, `AI_CUSTOMER_TIERED_ACCESS_ANALYSIS.md`                                     |

---

## 1. Stale URLs: `?tab=social-contacts` Still Referenced

The social-contacts tab was deleted and merged into the customers tab, but **4 files** still link to the non-existent `?tab=social-contacts` URL. These links will navigate to the customers page but the tab won't activate (it falls through to the default "customers" tab silently — functional but confusing intent).

| #   | File                                              | Line | Current URL                                        | Should Be                                                  |
| --- | ------------------------------------------------- | ---- | -------------------------------------------------- | ---------------------------------------------------------- |
| G1  | `manager-ai-conversations/page.tsx`               | 1462 | `manager-customers?tab=social-contacts&search=...` | `manager-customers?search=...` (customers tab with search) |
| G2  | `manager-dashboard/manager-dashboard-content.tsx` | 407  | `manager-customers?tab=social-contacts`            | `manager-customers` (customers tab)                        |
| G3  | `components/manager/ticket-detail-modal.tsx`      | 524  | `manager-customers?tab=social-contacts&search=...` | `manager-customers?search=...` (customers tab with search) |
| G4  | `manager-social-contacts/page.tsx` (redirect)     | 14   | `manager-customers?tab=social-contacts`            | `manager-customers` (customers tab)                        |

**Impact**: Low (pages still load, just land on default tab) but represents stale references that should be cleaned.

---

## 2. AI Conversations Page — Tier Display Gaps

File: `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`

### G5: Tier badge only shows 2 of 3 tiers

**Current** (line 1223):

```tsx
<ContactTierBadge
  tier={
    conv.linked_user_id
      ? "authenticated"
      : conv.auth_status === "authenticated"
        ? "authenticated"
        : "anonymous"
  }
/>
```

**Problem**: Layer 2 (recognized) contacts are shown as **anonymous** because the logic doesn't check `ai_recognized` list membership. The `get_conversation_detail` / `list_ai_conversations` RPCs don't return tier info — only `auth_status` and `linked_user_id`.

**Fix needed**:

- **Option A (RPC change)**: Add `tier` field to the conversation list/detail RPCs by joining with `contact_list_members`/`contact_lists` where `purpose = 'ai_recognized'`
- **Option B (Frontend)**: Call `get_contact_ai_tier` RPC per conversation to get tier (expensive, N+1)
- **Recommended**: Option A — add tier computation to conversation RPCs

### G6: "عرض جهة الاتصال" button only appears for unauthenticated contacts

**Current** (line 1456):

```tsx
{
  !selectedConversation.linked_user_id && selectedConversation.contact_id && (
    <Button
      onClick={() =>
        window.open(`/manager-customers?tab=social-contacts&search=...`)
      }
    >
      عرض جهة الاتصال
    </Button>
  );
}
```

**Problems**:

1. Links to deleted `?tab=social-contacts` (G1)
2. Only shows for contacts WITHOUT linked_user_id — Layer 3 users CAN'T navigate to their customer profile from here
3. Should show for ALL tiers — "عرض ملف العميل" for everyone, navigating to the unified customers page

### G7: Auth status display doesn't show Layer 2

**Current** (line 1909):

```tsx
<Badge
  variant={
    selectedConversation.auth_status === "authenticated"
      ? "default"
      : "secondary"
  }
>
  {selectedConversation.auth_status === "authenticated" ? "موثق" : "غير موثق"}
</Badge>
```

Should use `ContactTierBadge` with the correct 3-tier logic instead of a plain auth_status badge.

### G8: No tier management actions in conversation detail

The conversation detail sidebar shows contact info but no ability to:

- Recognize a contact (L1 → L2)
- Convert a contact to user (L1/L2 → L3)
- View which recognized list the contact belongs to

**Fix**: Add `ContactTierManager` component (already exists, variant="inline" or "card") to the conversation detail sidebar.

---

## 3. Ticket Detail Modal — Customer Cross-Linking Gaps

File: `apps/admin/components/manager/ticket-detail-modal.tsx`

### G9: Social source tickets link to deleted tab

**Current** (line 524):

```tsx
if (isSocialSource) {
  router.push(`/manager-customers?tab=social-contacts&search=...`);
}
```

Should navigate to `manager-customers?search=...` (unified customers tab).

### G10: No tier badge on ticket requester

The ticket detail shows requester name and email, but does NOT show their tier (anonymous/recognized/authenticated). For social-source tickets, this is important context.

**Fix**: Add `ContactTierBadge` to the requester section. Requires knowing the tier — either:

- Pass it from the ticket RPC (add tier computation to `list_tickets` or ticket detail RPC)
- Derive it: if `requester_id` is set → authenticated, if platform contact_id is set but no requester_id → check recognized status

### G11: Tickets with `requester_id = NULL` (Layer 1/2) show "غير معروف"

For social-source tickets where `requester_id` is NULL, the requester name falls back to "غير معروف". But the ticket MAY have a `whatsapp_contact_id` or other platform contact_id that links to a social contact with a `display_name`.

**Fix**: The ticket detail/list RPCs should JOIN with platform contact tables to get the contact's display_name when requester_id is NULL.

### G12: No "عرض المحادثة" link for tickets without chat_session_id

If a ticket was created via manager escalation but `chat_session_id` is not set (Bug H4 from the analysis doc), the conversation link in the ticket detail won't work. The ticket knows the platform contact_id but can't navigate to the AI conversation.

**Fix**: When `chat_session_id` is NULL but platform contact_id exists, provide a "عرض محادثات العميل" link that searches conversations by contact_id instead.

---

## 4. CustomerDetailPanel — Missing Data Sections

File: `apps/admin/app/(manager)/manager-customers/components/CustomerDetailPanel.tsx`

### G13: No template message history

The old `SocialContactDetailDialog` fetched and displayed template message history from `/api/manager/social-contacts/[contactId]/template-history`. The current `CustomerDetailPanel` does NOT.

**What's lost**: For social contacts, managers can't see which template messages (broadcasts, AI chat reopens) were sent to this customer — delivery status, marketing vs utility breakdown.

**Fix**: Add a collapsible "سجل رسائل القوالب" section that fetches from the template-history API when the panel opens for a social contact.

### G14: No contact interests display

The old detail dialog fetched contact interests from `/api/manager/social-contacts/[contactId]`. The current panel does NOT.

**What's lost**: Interest tags extracted by AI from conversations (e.g., topics the customer asked about).

**Fix**: Add an "الاهتمامات" section that fetches interests when the panel opens.

### G15: No contact list membership display

The detail panel doesn't show which contact lists the customer belongs to. This is important for:

- Understanding why a contact is Layer 2 (which `ai_recognized` list)
- Seeing broadcast targeting (which broadcast lists)
- Managing list membership directly from the customer profile

**Fix**: Add a "القوائم" section showing all lists this contact belongs to, with ability to remove from a list.

### G16: Missing phone and username fields

The `get_unified_customers` RPC searches by `phone` and `username` but does NOT return them in the SELECT output. The `UnifiedCustomer` TypeScript interface has `phone` and `email` as optional fields, but they're never populated from the API.

**Fix**: Update `get_unified_customers` RPC to include `sc.phone` and `sc.username` in the SELECT output.

### G17: No recent tickets list

The detail panel shows a ticket COUNT but not the actual tickets. For a customer profile view, seeing recent tickets inline is essential.

**Fix**: Add a "التذاكر الأخيرة" section that either:

- Uses data from the RPC (add last 3 tickets to the response)
- Makes a separate API call to fetch tickets by platform contact_id or requester_id

### G18: No recent AI conversations list

Similarly, the panel shows a "محادثات AI" quick action button but doesn't display recent conversations inline.

**Fix**: Add a "المحادثات الأخيرة" section showing last 3 AI chat sessions.

---

## 5. CustomersTab — Data & Action Gaps

### G19: Tier stats count from current page only

The tier stats cards (`CustomerStats` component) count tiers from `customers` array — which is only the current page of results (up to 50). For a tenant with 1000+ customers, the stats will be inaccurate.

**Fix**: Either:

- **Option A**: Add tier counts to the `get_unified_customers` RPC response (computed from full dataset, not just the current page)
- **Option B**: Make a separate API call for tier counts (like platform stats uses `/api/manager/social-contacts/stats`)

**Recommended**: Option A — more efficient, avoids extra API call.

### G20: No activity filter (active_days)

The `get_unified_customers` RPC supports `p_active_days` parameter, but the UI doesn't expose an activity filter. The old SocialContactsTab didn't have this either, but it's useful for finding inactive customers.

**Fix**: Add a "النشاط" filter dropdown: All, Active (7d), Active (30d), Inactive (30d+).

### G21: No "has tickets" filter in UI

The RPC supports `p_has_tickets`, but the UI doesn't expose it.

**Fix**: Add a "التذاكر" filter: All, Has tickets, No tickets.

### G22: Export links to social-contacts export which doesn't include portal users

The export button uses `/api/manager/social-contacts/export` which only exports social contacts — portal-only users (Layer 3 without social contact) are excluded.

**Fix**: Create a unified export endpoint `/api/manager/customers/export` that uses `get_unified_customers` data, or document that export only covers social contacts.

### G23: ConvertToUserDialog — no callback to update tier after conversion

After converting a customer to a system user (Layer 3), the dialog calls `onSuccess` which triggers `fetchCustomers()`. But the `CustomerDetailPanel` was already closed by `setDetailOpen(false)` before the conversion started. If the manager opens the detail panel again for the same customer, it might show stale tier data until the page refetches.

**Fix**: Ensure `fetchCustomers()` is called AFTER conversion succeeds, and the customer list refreshes. This is already happening — low priority.

---

## 6. ContactListsTab — Gaps

### G24: Inline member panel doesn't show tier badges

When viewing members of a contact list in the inline Sheet panel, members have no tier indicator. A member could be Layer 1, 2, or 3 — this is invisible.

**Fix**: Add `ContactTierBadge` to member rows. Requires fetching tier info for each member, or adding tier to the members API response.

### G25: No "import from customers" action

The ContactListsTab can add individual members (phone/email) and has CSV import, but there's no way to import selected customers from the CustomersTab into a list. The bulk "إضافة للقائمة" action in CustomersTab handles this, but there's no reverse flow — starting from a list and picking customers to add.

**Fix**: Add a "استيراد من العملاء" button in the members panel that opens a customer picker dialog.

### G26: Member count not updated after recognize/unrecognize

When a customer is recognized (added to `ai_recognized` list) or unrecognized (removed), the `ai_recognized` list's `contact_count` cache should be updated. The recognize API uses INSERT/UPDATE on `contact_list_members`, but doesn't update `contact_lists.contact_count`.

**Fix**: The recognize/unrecognize API should call a count refresh after modifying membership, or use a trigger on `contact_list_members` that auto-updates the parent list's `contact_count`.

---

## 7. Broadcasts Page — Contact List Gaps

File: `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`

### G27: Broadcast contact list selector doesn't filter out `ai_recognized` lists

The broadcasts page fetches contact lists for target selection but doesn't filter out `ai_recognized` purpose lists. A manager could accidentally target the system-managed recognized list for a broadcast.

**Fix**: Filter out `purpose = 'ai_recognized'` when fetching lists in the broadcasts page, same as done in `AddToListDialog` and `ContactListsTab`.

### G28: No tier info on broadcast recipient preview

When previewing broadcast recipients, there's no indication of customer tier. A broadcast to a list might include all 3 tiers — knowing the breakdown helps managers understand reach.

**Fix**: Show tier distribution (e.g., "500 مستلم: 300 زائر، 150 معتمد، 50 مستخدم") in the broadcast preview.

---

## 8. Dashboard — Cross-Linking Gaps

File: `apps/admin/app/(manager)/manager-dashboard/manager-dashboard-content.tsx`

### G29: "جهات الاتصال" button links to deleted social-contacts tab

**Current** (line 407): Links to `manager-customers?tab=social-contacts`.
**Fix**: Link to `manager-customers` (the unified customers tab).

### G30: Dashboard stats don't include customer tier breakdown

The manager dashboard shows ticket stats, team stats, etc., but no customer-level stats (total customers, tier breakdown, active customers).

**Fix**: Add a customer stats card to the dashboard: "العملاء: 1,234 (800 زائر، 300 معتمد، 134 مستخدم)".

---

## 9. Data Model Gaps (RPC-Level)

### G31: `get_unified_customers` doesn't return `phone` or `username`

As noted in Q1 resolution — these fields are searchable but not in the SELECT output. Needed for:

- Showing phone in the customer table and detail panel
- Showing username for platform-specific display

### G32: No tier counts endpoint

There's no efficient way to get tier counts for the full dataset. The platform stats endpoint (`get_social_contact_stats`) returns per-platform counts but not per-tier counts. The `get_unified_customers` RPC returns `total_count` (overall) but not per-tier totals.

**Fix**: Either:

- Add `anonymous_count`, `recognized_count`, `authenticated_count` to the RPC output (first row metadata)
- Create a dedicated `get_customer_tier_stats` RPC

### G33: No recent tickets/conversations in customer detail RPC

The `get_unified_customers` RPC returns `total_tickets` and `total_messages` counts but not actual ticket/conversation data. The detail panel needs to make separate API calls for:

- Recent tickets (by platform contact_id or requester_id)
- Recent AI conversations (by contact_id)
- Template message history (by contact_id)
- Contact interests (by contact_id)

This results in **4 extra API calls** when opening a customer detail panel. Could be optimized into a single `get_customer_detail` RPC.

### G34: Conversation RPCs don't include tier

As noted in G5, the `list_ai_conversations` and `get_conversation_detail` RPCs return `auth_status` and `linked_user_id` but not the computed `tier`. This means the AI conversations page can't distinguish Layer 2 from Layer 1.

---

## 10. Action Consistency Matrix

This table shows where each customer action is available across all pages:

| Action                  | Customers Tab      | Detail Panel          | AI Conversations                        | Ticket Detail                | Dashboard |
| ----------------------- | ------------------ | --------------------- | --------------------------------------- | ---------------------------- | --------- |
| **View Detail**         | ✅ Row click       | N/A (is detail)       | ❌ No customer profile link for L3 (G6) | ✅ Requester click           | ❌        |
| **Recognize (L1→L2)**   | ✅ Dropdown + Bulk | ✅ Quick action       | ❌ Missing (G8)                         | ❌ Missing                   | ❌        |
| **Unrecognize (L2→L1)** | ✅ Dropdown        | ✅ Quick action       | ❌ Missing (G8)                         | ❌ Missing                   | ❌        |
| **Convert (→L3)**       | ✅ Dropdown        | ✅ Quick action       | ❌ Missing (G8)                         | ❌ Missing                   | ❌        |
| **Add to List**         | ✅ Dropdown + Bulk | ✅ Quick action       | ❌ Missing                              | ❌ Missing                   | ❌        |
| **View Tickets**        | ✅ Dropdown        | ✅ Quick action       | ❌ No direct link                       | ✅ (is ticket page)          | ❌        |
| **View Conversations**  | ✅ Dropdown        | ✅ Quick action       | ✅ (is conversation page)               | ✅ Via chat_session_id (G12) | ❌        |
| **Tier Badge**          | ✅ 3-tier          | ✅ ContactTierManager | ❌ Only 2-tier (G5)                     | ❌ Missing (G10)             | ❌        |
| **Export**              | ✅ Bulk            | ❌                    | ❌                                      | ❌                           | ❌        |

---

## 11. Priority Classification

### Critical (Broken functionality or stale links)

| #     | Gap                                          | Impact                                           |
| ----- | -------------------------------------------- | ------------------------------------------------ |
| G1-G4 | Stale `?tab=social-contacts` URLs in 4 files | Links work but land on wrong tab — confusing     |
| G5    | AI conversations shows L2 contacts as L1     | Managers can't see which contacts are recognized |
| G9    | Ticket detail links to deleted tab           | Navigates to wrong tab                           |
| G16   | phone/username not returned by RPC           | Data available but not displayed                 |

### High (Missing functionality that existed before merge)

| #   | Gap                                                        | Impact                                          |
| --- | ---------------------------------------------------------- | ----------------------------------------------- |
| G6  | "عرض جهة الاتصال" missing for L3 users in AI conversations | L3 users can't navigate to profile              |
| G13 | No template history in detail panel                        | Lost feature from old SocialContactDetailDialog |
| G14 | No contact interests in detail panel                       | Lost feature from old SocialContactDetailDialog |
| G19 | Tier stats count from current page only                    | Inaccurate stats for large datasets             |
| G27 | Broadcasts don't filter ai_recognized lists                | Manager could target system list                |

### Medium (Enhancement gaps)

| #       | Gap                                                                               | Impact                                                |
| ------- | --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| G7-G8   | AI conversations: no L2 display, no tier actions                                  | Manager has to navigate to customers page for actions |
| G10-G12 | Ticket detail: no tier badge, no contact name for L1/2, missing conversation link | Reduced context on social tickets                     |
| G15     | No list membership display in detail panel                                        | Can't see which lists customer belongs to             |
| G17-G18 | No recent tickets/conversations inline in detail                                  | Must navigate away to see history                     |
| G20-G21 | Missing activity and has_tickets filters                                          | Available in RPC but not in UI                        |
| G22     | Export excludes portal users                                                      | Incomplete export                                     |
| G24     | Contact list members don't show tier                                              | Can't see member tiers                                |
| G29     | Dashboard links to deleted tab                                                    | Stale URL                                             |
| G31-G34 | RPC gaps (phone field, tier counts, conversation tier)                            | Backend changes needed                                |

### Low (Nice-to-have)

| #   | Gap                                              | Impact                         |
| --- | ------------------------------------------------ | ------------------------------ |
| G23 | Convert dialog stale data edge case              | Minor UX glitch                |
| G25 | No "import from customers" in list members panel | Reverse workflow not available |
| G26 | Recognized list contact_count not auto-updated   | Cosmetic inconsistency         |
| G28 | No tier breakdown in broadcast preview           | Nice-to-have context           |
| G30 | No customer stats on dashboard                   | Missing dashboard widget       |

---

## 12. Recommended Fix Order

### Sprint A: Fix Broken Links (30 min)

1. **G1-G4, G9, G29**: Update all `?tab=social-contacts` URLs to just `?search=...` or plain URL
2. **G6**: Make "عرض جهة الاتصال" button show for ALL tiers, rename to "عرض ملف العميل"

### Sprint B: Restore Lost Features (2-3 hours)

3. **G13**: Add template history section to CustomerDetailPanel
4. **G14**: Add contact interests section to CustomerDetailPanel
5. **G16**: Update `get_unified_customers` RPC to return `phone`, `username`
6. **G27**: Filter `ai_recognized` lists from broadcasts contact list selector

### Sprint C: Tier Consistency Across Pages (2-3 hours)

7. **G5, G7**: Update AI conversations to show correct 3-tier badge (requires RPC change G34 or per-row tier lookup)
8. **G8**: Add `ContactTierManager` (inline variant) to AI conversation detail sidebar
9. **G10**: Add tier badge to ticket detail requester section
10. **G19**: Fix tier stats to count from full dataset, not current page (requires G32 RPC change)

### Sprint D: Enhanced Detail Panel (2-3 hours)

11. **G15**: Add contact list membership section
12. **G17**: Add recent tickets section (inline list)
13. **G18**: Add recent AI conversations section
14. **G20-G21**: Add activity and has_tickets filters to UI

### Sprint E: Backend RPC Enhancements

15. **G31**: Add `phone`, `username` to `get_unified_customers` SELECT
16. **G32**: Add tier counts to response or create `get_customer_tier_stats` RPC
17. **G33**: Consider a `get_customer_detail` RPC that returns everything in one call
18. **G34**: Add `tier` field to `list_ai_conversations` and `get_conversation_detail` RPCs
19. **G11**: Update ticket RPCs to JOIN platform contact tables for display_name fallback

---

## 13. Files That Need Changes (Complete List)

| File                                              | Gaps Addressed          | Change Type                                                    |
| ------------------------------------------------- | ----------------------- | -------------------------------------------------------------- |
| `manager-ai-conversations/page.tsx`               | G1, G5, G6, G7, G8      | URL fix + tier badge fix + add tier actions                    |
| `manager-dashboard/manager-dashboard-content.tsx` | G2, G29, G30            | URL fix + add customer stats                                   |
| `components/manager/ticket-detail-modal.tsx`      | G3, G9, G10, G11, G12   | URL fix + tier badge + contact name fallback                   |
| `manager-social-contacts/page.tsx`                | G4                      | URL fix (redirect)                                             |
| `CustomerDetailPanel.tsx`                         | G13, G14, G15, G17, G18 | Add template history, interests, lists, tickets, conversations |
| `CustomersTab.tsx`                                | G19, G20, G21, G22      | Fix stats, add filters, fix export                             |
| `manager-broadcasts/new/page.tsx`                 | G27, G28                | Filter ai_recognized lists, add tier preview                   |
| `ContactListsTab.tsx`                             | G24                     | Add tier badges to members                                     |
| **RPC: `get_unified_customers`**                  | G16, G19/G32            | Add phone/username to SELECT, add tier counts                  |
| **RPC: `list_ai_conversations`**                  | G34                     | Add tier field                                                 |
| **RPC: `get_conversation_detail`**                | G34                     | Add tier field                                                 |
| **RPC: ticket list/detail**                       | G10, G11                | Add tier, contact display_name fallback                        |
| **New RPC: `get_customer_tier_stats`**            | G32                     | Tier counts for stats cards                                    |

---

## 14. Additional Gaps — Deep Audit (G35–G60)

### 14.1 ContactTierManager Component Gaps

#### G35: ContactTierManager `full` variant has duplicate actions with CustomerDetailPanel

The `CustomerDetailPanel` renders `ContactTierManager variant="full"` which includes recognize/unrecognize buttons AND also renders its own quick action buttons for recognize/unrecognize. This means:

- Two "اعتماد العميل" buttons for Layer 1 contacts
- Two "إلغاء الاعتماد" buttons for Layer 2 contacts

**Fix**: Either remove the quick action buttons from CustomerDetailPanel for tier actions (since ContactTierManager handles them), or use `variant="card"` instead of `variant="full"` and keep the quick actions.

#### G36: ContactTierManager doesn't handle portal-only users

When `contact_id` is empty string (portal-only users), the `useContactTier` hook calls `/api/manager/social-contacts/${contactId}/tier?platform=portal` which will fail — there's no `portal_contacts` table. The `CustomerDetailPanel` passes `contact.contact_id || ''` which sends an empty string for portal users.

**Fix**: ContactTierManager should detect when `contact_id` is empty/null or `platform === 'portal'` and skip the tier API calls, hardcoding to `authenticated` tier. The component currently works because portal-only users always have `linkedUserId` set, so `computeTier()` returns `authenticated` correctly, but the `useContactTier` hook still makes unnecessary/failing API calls.

#### G37: ContactTierManager has no "Convert to User" action

The full variant of `ContactTierManager` shows recognize/unrecognize but NOT convert-to-user. The convert button is handled separately by `CustomerDetailPanel` via `onConvertClick`. This means the component is incomplete as a standalone tier management solution — wherever it's used (e.g., if added to AI conversations page), it won't offer conversion.

**Fix**: Add convert-to-user action to ContactTierManager (inline dialog or callback prop), so it's a complete tier management solution.

#### G38: useContactTier hook `fetchTier` is never auto-called

The `useContactTier` hook exposes `fetchTier()` but doesn't call it automatically on mount. It's only called after recognize/unrecognize succeeds. This means `tierData` is always `null` until a tier action is performed. The `ContactTierManager` doesn't use `tierData` — it relies on the props passed from the parent. So the hook's `fetchTier` function and `tierData` state are effectively unused.

**Fix**: Either:

- Remove the unused `fetchTier`/`tierData` from the hook (simplify to just recognize/unrecognize actions)
- OR add auto-fetch on mount for cases where the component needs to self-discover tier

### 14.2 ConvertToUserDialog Gaps

#### G39: Convert dialog doesn't handle already-converted contacts

If a contact was converted by another manager while the dialog is open, the API will return an error, but the error message may be cryptic. No pre-check is done.

**Fix**: Add a pre-check before conversion: verify the contact doesn't already have a `user_id`. Low priority edge case.

#### G40: Convert dialog uses `customer_id` as fallback for `contact_id`

```tsx
contact_id: customer.contact_id || customer.customer_id,
```

The `customer_id` field from the RPC is prefixed (`c:uuid` or `u:uuid`). If `contact_id` is null and the fallback `customer_id` is used, the API receives `c:uuid` or `u:uuid` as the contact_id — which is not a valid UUID and will fail.

**Fix**: Only allow conversion when `contact_id` is available. The convert button already guards on `!customer.user_id`, but should also guard on `customer.contact_id !== null`.

#### G41: Convert dialog doesn't update recognized list after conversion

When a Layer 2 (recognized) contact is converted to Layer 3 (user), they remain in the `ai_recognized` list as a member. This is by design per the analysis doc (Section 27.5: "Layer 3 takes precedence, list membership can remain"), but the UI doesn't communicate this. The customer will show as `authenticated` but still be in the recognized list.

**Impact**: Cosmetic — the recognized list `contact_count` includes Layer 3 users who were formerly Layer 2. Consider adding a cleanup step or a note in the UI.

### 14.3 AddToListDialog Gaps

#### G42: AddToListDialog sends portal-only users to import-social API

Portal-only users (Layer 3 without social contact) have `contact_id = null` and `platform = 'portal'`. The dialog sends them to `/api/contact-lists/${listId}/import-social` which expects social contact data. The `import_selected_social_contacts` RPC may not handle portal platform.

**Fix**: For portal-only users, use a different import mechanism (add as `user_id` member, or skip with a warning). Currently the dialog maps `contact_id: c.contact_id || c.customer_id` — for portal users, this sends the `u:uuid` prefixed ID which is not valid.

#### G43: AddToListDialog doesn't show which lists customer is already in

When opening the dialog, the manager can't see if the customer is already a member of the selected list. They might add a duplicate (which the RPC handles with ON CONFLICT, but UX is poor).

**Fix**: Show a badge or note next to lists where the customer is already a member.

### 14.4 ContactListsTab Gaps

#### G44: CSV import still navigates to old route

The ContactListsTab has a button:

```tsx
<Button variant="outline" onClick={() => router.push('/manager-contact-lists/import')}>
```

The import page at `manager-contact-lists/import/page.tsx` still works (not deleted), but its back links navigate to `manager-customers?tab=contact-lists`. This flow works but is convoluted — user starts in the unified page, goes to an old-route import page, then back to the unified page.

**Fix**: Consider embedding CSV import functionality directly in the ContactListsTab, or at minimum ensure the import page's navigation is clean.

#### G45: Inline member panel doesn't support CSV import

The ContactListsTab inline Sheet panel for members only allows individual member addition (phone/email/name). For bulk import, the user must use the separate CSV import page. The inline panel should at minimum link to it.

**Fix**: Add a "استيراد CSV" button in the members Sheet panel that navigates to the CSV import page with the list pre-selected.

#### G46: Member deletion doesn't confirm before deleting

The delete selected members action runs immediately without confirmation dialog. This can be destructive.

**Fix**: Add a confirmation dialog before bulk member deletion.

### 14.5 URL State & Navigation Gaps

#### G47: Search query not synced to URL

The CustomersTab search state is local (`useState`). If a user navigates to `/manager-customers?search=أحمد` (e.g., from ticket detail or AI conversations), the search field doesn't populate from the URL. The search is effectively lost.

**Fix**: Read `search` from `searchParams` on mount and sync it to the local state. Same for `tier` and `platform` filters.

#### G48: Tab switch clears search but external links expect search to work

The `UnifiedCustomerTabs` component clears `search` and `page` params on tab switch:

```tsx
params.delete("search");
params.delete("page");
```

But external links like ticket-detail-modal pass `?search=...` without a tab param, expecting it to land on the customers tab with the search active. This works because the default tab is "customers", but the search clearing on tab switch means: if the user switches to contact-lists tab and back, the search from the external link is lost.

**Fix**: Only clear search on tab switch, not when the search was set by an external link.

#### G49: Platform stats not refreshed after tier actions

After recognizing/unrecognizing/converting a customer, `fetchCustomers()` is called to refresh the table, but `fetchPlatformStats()` is NOT called. The platform stats cards go stale.

**Fix**: Call `fetchPlatformStats()` alongside `fetchCustomers()` after any tier-changing action.

### 14.6 Data Handling Edge Cases

#### G50: Multi-platform contacts shown as separate rows

A customer who contacts the business via both WhatsApp and Messenger appears as two separate rows in the unified customers table (because `get_unified_customers` selects from `social_contacts` which is a view that unions all platform contact tables). They are different contacts with different contact_ids.

**Issue**: No visual indicator that two rows might be the same person. The same person could be Layer 1 on WhatsApp and Layer 2 on Messenger.

**Fix**: Consider showing a "possible duplicate" indicator when two contacts share the same phone number or display_name across platforms. Low priority but important for CRM-like functionality.

#### G51: Recognized status is per-platform, not per-person

Because recognized list membership uses platform-specific contact_id columns (`whatsapp_contact_id`, `messenger_contact_id`), a contact must be recognized separately on each platform. Recognizing a customer on WhatsApp does NOT make them recognized on Messenger.

**Issue**: If a manager recognizes "أحمد" on WhatsApp, they might expect him to be recognized across all platforms. Currently he'll be Layer 2 on WhatsApp but Layer 1 on Messenger.

**Fix**: Either:

- **Document this behavior** clearly in the CustomerGuide
- **Cross-platform recognize**: When recognizing on one platform, auto-recognize on all other platforms where the same contact exists (requires matching logic — phone number, display_name)
- **Unified ai_recognized logic**: Change the recognized list to use phone_number or a unified contact identifier instead of per-platform IDs

### 14.7 Permission & Security Gaps

#### G52: Recognize API uses `execute_sql` instead of dedicated RPC

The recognize endpoint (`/api/manager/social-contacts/recognize/route.ts`) builds raw SQL strings and passes them to `execute_sql`:

```tsx
sql: `INSERT INTO ${context.schemaName}.contact_list_members (...)`;
```

While `context.schemaName` comes from the server context (not user input), this pattern bypasses PostgreSQL's parameterized query safety for schema names. All other customer APIs use proper RPCs.

**Fix**: Create a dedicated `recognize_contact` and `unrecognize_contact` RPC that accepts `p_tenant_id, p_platform, p_contact_id` and handles the list lookup and member upsert internally. This is safer and more maintainable.

#### G53: No rate limiting on tier actions

The recognize/unrecognize/convert actions have no rate limiting. A script could rapidly toggle a contact's tier back and forth.

**Fix**: Low priority — the `withManagerContext` wrapper already requires authentication and manager role. But consider adding a basic cooldown.

### 14.8 Broadcast Integration Gaps

#### G54: Broadcasts fetch contact lists without filtering ai_recognized

The broadcasts page at `manager-broadcasts/new/page.tsx` fetches contact lists for target selection but doesn't filter `purpose = 'ai_recognized'`. Already noted as G27, but deeper audit reveals the fetch happens via a different code path:

```tsx
// broadcasts/new/page.tsx fetches lists from a different source
const { data } = await supabase.rpc("get_contact_lists_with_channels", {...})
```

This RPC may or may not respect the `purpose` filter. Need to verify the RPC includes `purpose` in its output and the frontend filters it.

**Fix**: Either filter in frontend (like AddToListDialog) or add `purpose != 'ai_recognized'` to the RPC.

#### G55: No way to create a broadcast targeting customers by tier

The broadcast system targets contact lists, but there's no way to create a broadcast that targets "all Layer 2 customers" or "all Layer 1 customers with 5+ messages". This would require either:

- Dynamic lists based on tier
- A broadcast creation flow that allows tier-based targeting

**Fix**: Long-term enhancement. Short-term: managers can use the "اعتماد المحددين" + "إضافة للقائمة" flow to manually curate lists by tier.

### 14.9 Dashboard Integration Gaps

#### G56: Dashboard "جهات الاتصال" button label is misleading after merge

The dashboard button says "جهات الاتصال" and navigates to `manager-customers?tab=social-contacts` (stale). After the merge, it should say "إدارة العملاء" and navigate to `/manager-customers`.

**Fix**: Update label and URL (also fixes G29).

#### G57: No customer-related KPIs on dashboard

The manager dashboard has no customer metrics. Key missing KPIs:

- Total customers / new customers this week
- Tier distribution (L1/L2/L3)
- Active customers (7d/30d)
- Conversion rate (L1→L2, L2→L3)

**Fix**: Add a customer stats section to the dashboard using `get_social_contact_stats` and potentially a new `get_customer_tier_stats` RPC.

### 14.10 CustomerGuide Component Gap

#### G58: CustomerGuide not used anywhere

The `CustomerGuide` component exists at `manager-customers/components/CustomerGuide.tsx` with a complete tier explanation UI, but it's NOT imported or rendered in any page.

**Fix**: Add it to the CustomersTab or page.tsx, typically above or below the stats cards as a collapsible help section.

### 14.11 Consistency Gaps

#### G59: Tier label inconsistency across components

| Component                        | L1 Label         | L2 Label                | L3 Label                    |
| -------------------------------- | ---------------- | ----------------------- | --------------------------- |
| `ContactTierBadge`               | غير موثق         | معتمد                   | مستخدم                      |
| `ContactTierManager` TIER_LABELS | زائر             | عميل معتمد              | مستخدم نظام                 |
| `CustomerGuide`                  | زائر (Anonymous) | عميل معتمد (Recognized) | مستخدم نظام (Authenticated) |
| `CustomersTab` stats             | زوار             | معتمدون                 | مستخدمون                    |
| `CustomersTab` filter            | زائر             | معتمد                   | مستخدم                      |

The `ContactTierBadge` uses "غير موثق" for Layer 1 (which means "not authenticated" — a technical term) while everywhere else uses "زائر" (visitor — a user-friendly term).

**Fix**: Update `ContactTierBadge` TIER_CONFIG to use "زائر" instead of "غير موثق" for consistency.

#### G60: Platform label "البوابة" inconsistency

Portal-only users show platform "البوابة" but there's no portal icon in the stats cards' platform breakdown (since `get_social_contact_stats` only returns social platforms). Portal users exist in the customer table but are invisible in platform stats.

**Fix**: Either add a portal count to the stats, or clarify that platform stats only cover social media channels.

---

## 15. Updated Priority Classification (G35–G60)

### Critical

| #   | Gap                                                             | Impact                                                  |
| --- | --------------------------------------------------------------- | ------------------------------------------------------- |
| G40 | Convert dialog uses prefixed customer_id as fallback contact_id | API failure for portal-only users                       |
| G42 | AddToListDialog sends portal users to social import API         | API failure                                             |
| G47 | Search query not synced from URL params                         | External links from tickets/AI conversations don't work |

### High

| #   | Gap                                                         | Impact                           |
| --- | ----------------------------------------------------------- | -------------------------------- |
| G35 | Duplicate tier action buttons in detail panel               | Confusing UX                     |
| G36 | ContactTierManager makes failing API calls for portal users | Console errors                   |
| G37 | ContactTierManager missing convert-to-user action           | Incomplete component             |
| G49 | Platform stats not refreshed after tier actions             | Stale data                       |
| G54 | Broadcasts don't filter ai_recognized lists (RPC level)     | Manager could target system list |
| G58 | CustomerGuide component not used anywhere                   | Feature exists but not visible   |
| G59 | Tier label inconsistency (غير موثق vs زائر)                 | Confusing terminology            |

### Medium

| #       | Gap                                                     | Impact                         |
| ------- | ------------------------------------------------------- | ------------------------------ |
| G38     | useContactTier hook fetchTier/tierData never used       | Dead code                      |
| G41     | Recognized list not cleaned after convert to user       | Cosmetic stale data            |
| G43     | AddToListDialog doesn't show existing membership        | Duplicate additions            |
| G44-G45 | CSV import flow convoluted, no import from member panel | Poor UX                        |
| G46     | No confirmation before bulk member deletion             | Destructive action             |
| G48     | Tab switch clears search set by external links          | Lost context                   |
| G50     | Multi-platform contacts shown as separate rows          | No duplicate detection         |
| G51     | Recognized status per-platform not per-person           | Unexpected behavior            |
| G52     | Recognize API uses raw SQL instead of RPC               | Security pattern inconsistency |
| G56     | Dashboard button label misleading                       | Stale label                    |
| G57     | No customer KPIs on dashboard                           | Missing metrics                |
| G60     | Portal users invisible in platform stats                | Incomplete stats               |

### Low

| #   | Gap                                         | Impact                   |
| --- | ------------------------------------------- | ------------------------ |
| G39 | No pre-check for already-converted contacts | Edge case error          |
| G53 | No rate limiting on tier actions            | Low risk (requires auth) |
| G55 | No tier-based broadcast targeting           | Long-term enhancement    |

---

## 16. Complete Fix Order (Updated)

### Sprint A: Fix Critical & Broken (1 hour)

| #                   | Fix                                                              |
| ------------------- | ---------------------------------------------------------------- |
| G1-G4, G9, G29, G56 | Update all stale `?tab=social-contacts` URLs and dashboard label |
| G6                  | Make "عرض جهة الاتصال" work for ALL tiers                        |
| G40                 | Guard convert dialog to require valid `contact_id`               |
| G42                 | Guard AddToListDialog to skip/warn for portal-only users         |
| G47                 | Sync search/tier/platform from URL searchParams on mount         |

### Sprint B: Fix UX & Consistency (2 hours)

| #   | Fix                                                                  |
| --- | -------------------------------------------------------------------- |
| G35 | Remove duplicate tier action buttons from CustomerDetailPanel        |
| G36 | Skip tier API calls for portal users in ContactTierManager           |
| G49 | Refresh platform stats after tier actions                            |
| G58 | Add CustomerGuide to the customers page                              |
| G59 | Standardize tier labels to "زائر/معتمد/مستخدم" across all components |

### Sprint C: Restore Lost Features (2-3 hours)

| #        | Fix                                                  |
| -------- | ---------------------------------------------------- |
| G13      | Add template history section to CustomerDetailPanel  |
| G14      | Add contact interests section to CustomerDetailPanel |
| G16, G31 | Update RPC to return phone/username                  |
| G27, G54 | Filter ai_recognized from broadcasts                 |

### Sprint D: Tier Consistency Across App (2-3 hours)

| #           | Fix                                                               |
| ----------- | ----------------------------------------------------------------- |
| G5, G7, G34 | Add tier to conversation RPCs + fix AI conversations tier display |
| G8          | Add ContactTierManager to AI conversation detail                  |
| G10         | Add tier badge to ticket detail                                   |
| G19, G32    | Fix tier stats to use full dataset counts                         |

### Sprint E: Enhanced Detail Panel (2-3 hours)

| #       | Fix                                      |
| ------- | ---------------------------------------- |
| G15     | Contact list membership section          |
| G17     | Recent tickets inline list               |
| G18     | Recent AI conversations inline list      |
| G20-G21 | Activity and has_tickets filters         |
| G37     | Add convert action to ContactTierManager |

### Sprint F: Backend & Polish

| #   | Fix                                                             |
| --- | --------------------------------------------------------------- |
| G11 | Ticket RPCs: contact display_name fallback                      |
| G33 | Create `get_customer_detail` RPC (one call for all detail data) |
| G46 | Add confirmation for bulk member deletion                       |
| G48 | Fix tab switch search clearing for external links               |
| G52 | Create dedicated recognize/unrecognize RPC                      |
| G38 | Clean up unused useContactTier hook code                        |
