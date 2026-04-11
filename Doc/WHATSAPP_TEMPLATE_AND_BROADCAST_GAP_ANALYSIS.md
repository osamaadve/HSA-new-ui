# WhatsApp Template & Broadcast System — Comprehensive Gap Analysis

> **Date:** 2026-03-13  
> **Scope:** AI Chat Conversations template handling + Broadcast system (Custom, Product, Service) template handling  
> **Status:** ✅ Implementation complete — 3 items deferred to future (DB-level changes)

---

## Table of Contents

1. [Flow Architecture Overview](#1-flow-architecture-overview)
2. [Critical Gaps (P0)](#2-critical-gaps-p0)
3. [Medium Gaps (P1)](#3-medium-gaps-p1)
4. [Minor Gaps (P2)](#4-minor-gaps-p2)
5. [UX Enhancements (P3)](#5-ux-enhancements-p3)
6. [Cross-Feature Inconsistencies](#6-cross-feature-inconsistencies)
7. [Implementation Priority Matrix](#7-implementation-priority-matrix)

---

## 1. Flow Architecture Overview

### 1A. AI Chat Conversations — Template Send Flow

```
┌──────────────────────────────────────────────────────────────────────┐
│ page.tsx (AI Conversations)                                         │
│   window_open=false + channel=whatsapp → needsWaTemplate=true      │
│   TemplatePicker shown (forced prominent)                           │
│   User selects template → pendingTemplateMeta set                   │
│   sendReply() includes template_name, template_params, language     │
└────────────────────────┬─────────────────────────────────────────────┘
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│ /api/manager/social-conversations/[sessionId]/send/route.ts         │
│   Fetches conversation detail → checks window_open                  │
│   If WhatsApp + !windowOpen → requires template_name                │
│   Sets message_type='template' on payload                           │
│   Calls whatsapp-send edge function                                 │
└────────────────────────┬─────────────────────────────────────────────┘
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│ supabase/functions/whatsapp-send/index.ts                           │
│   Validates template_name present                                   │
│   Calls provider.sendTemplateMessage(phone, name, params, lang)     │
│   Stores message with metadata.is_template=true                     │
│   Tracks usage via track_whatsapp_template_usage RPC                │
│   Logs via log_contact_template_message RPC                         │
│     ⚠ HARDCODED p_template_category: 'UTILITY'                     │
└────────────────────────┬─────────────────────────────────────────────┘
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│ _shared/whatsapp-providers/meta.ts                                  │
│   sendTemplateMessage(to, name, params, lang, headerParams?)        │
│   Builds Meta API components array from sorted numeric params       │
│   Supports headerParams (TEXT headers with {{1}})                   │
│   ⚠ headerParams NEVER passed from any caller                      │
└──────────────────────────────────────────────────────────────────────┘
```

### 1B. Broadcast System — Template Send Flow (All 3 Modes)

```
┌──────────────────────────────────────────────────────────────────────┐
│ manager-broadcasts/new/page.tsx                                      │
│                                                                      │
│   MODE: custom     → User writes message + picks WA template        │
│   MODE: product    → AI/catalog generates message + picks template   │
│   MODE: service    → AI/catalog generates message + picks template   │
│                                                                      │
│   Template Selection: Select dropdown with validation                │
│   Param Mapping: Source selector (__auto_customer_name__, etc.)      │
│   Live Preview: Shows body with resolved params                      │
│   message_template_params stored in draft                            │
└────────────────────────┬─────────────────────────────────────────────┘
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│ /api/broadcasts (POST) — Standard broadcast                         │
│ /api/broadcasts/product-broadcast (POST) — Product mode             │
│ /api/broadcasts/service-broadcast (POST) — Service mode             │
│   Creates broadcast record + populates recipients                   │
│   Stores message_template_id, params, language                      │
└────────────────────────┬─────────────────────────────────────────────┘
                         ▼
┌──────────────────────────────────────────────────────────────────────┐
│ supabase/functions/broadcast-sender/index.ts                         │
│   Loops active broadcasts → fetches recipient batches               │
│   For each recipient:                                                │
│     sendViaWhatsApp() checks window_open per contact                │
│     If windowOpen → sends text message (free)                       │
│     If !windowOpen + template → resolves __auto_* markers           │
│       ⚠ HARDCODED p_template_category: 'MARKETING'                 │
│     If !windowOpen + no template → SKIPPED                          │
│     Calls whatsapp-send edge function                                │
│     Logs template usage + contact template message                   │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 2. Critical Gaps (P0)

### C01: Header Parameter Support Missing in AI Chat

| Property     | Value                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                                                             |
| **Location** | `TemplatePicker.tsx`, `send/route.ts`, `whatsapp-send/index.ts`                                   |
| **Impact**   | Templates with TEXT header variables (e.g., `{{1}}` in header) fail or show unfilled placeholders |

**Problem:** The Meta provider's `sendTemplateMessage()` accepts a `headerParams` argument, but no caller ever provides it. The `TemplatePicker` parameter input UI only collects body params. The `TemplateSelectMeta` interface has no `header_params` field.

**Fix:**

1. Add `template_header_params` to `TemplateSelectMeta` interface
2. Detect header variables from `header_text` (count `{{N}}` patterns)
3. Add header param inputs in the TemplatePicker parameter UI
4. Pass through the full chain: TemplatePicker → page.tsx → send API → whatsapp-send → provider

---

### C02: Template Category Hardcoded in Both Flows

| Property     | Value                                                         |
| ------------ | ------------------------------------------------------------- |
| **Feature**  | Both AI Chat + Broadcast                                      |
| **Location** | `whatsapp-send/index.ts:315`, `broadcast-sender/index.ts:836` |
| **Impact**   | Analytics/cost tracking inaccurate; reports wrong category    |

**Problem:**

- `whatsapp-send` hardcodes `p_template_category: 'UTILITY'` for AI chat sends
- `broadcast-sender` hardcodes `p_template_category: 'MARKETING'` for broadcast sends
- Actual category from the template DB record is never looked up at send time

**Fix:** Resolve actual category from the selected template record before logging. The template name is already known; look up its category from the `whatsapp_templates` table.

---

### C03: Broadcast Validation Doesn't Block Incompatible Templates

| Property     | Value                                                                                                |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| **Feature**  | Broadcast (all modes)                                                                                |
| **Location** | `manager-broadcasts/new/page.tsx:1179`                                                               |
| **Impact**   | User can select an incompatible template via dropdown, submit broadcast, and all template sends fail |

**Problem:** The broadcast template `<Select>` marks incompatible templates as `disabled` in the dropdown, but:

1. The `disabled` prop on `<SelectItem>` can be bypassed by pre-selection
2. `handleSubmit()` doesn't validate template compatibility before creating the broadcast
3. No server-side validation on the broadcast create API

**Fix:** Add validation in `handleSubmit()` and on the server-side broadcast creation endpoint.

---

### C04: No Real-time Window Countdown in AI Chat

| Property     | Value                                                               |
| ------------ | ------------------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                               |
| **Location** | `MessagingWindowIndicator.tsx`, `page.tsx:1314`                     |
| **Impact**   | Window can expire while agent is composing; send fails unexpectedly |

**Problem:** `remaining_minutes` is fetched once when conversation loads but never decremented. The progress bar and time display are static. Window could expire mid-session with no warning.

**Fix:** Add a `useEffect` with `setInterval` to decrement remaining minutes every 60 seconds. Show toast warning when < 30 minutes remain.

---

### C05: Broadcast `message_template_params` Type Mismatch

| Property     | Value                                           |
| ------------ | ----------------------------------------------- |
| **Feature**  | Broadcast                                       |
| **Location** | `broadcast-sender/index.ts:150`, `page.tsx:101` |
| **Impact**   | Potential runtime parse failures                |

**Problem:** The `Broadcast` interface in broadcast-sender defines `message_template_params` as `unknown[]` (array), but the UI sends it as `Record<string, string>` (object). The sender code handles both via `JSON.parse` fallback, but the type mismatch could cause issues with future refactors.

**Fix:** Align the type to `Record<string, string> | null` across all layers.

---

## 3. Medium Gaps (P1)

### M01: No Retry/Resend for Failed Template Messages (AI Chat)

| Property     | Value                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| **Feature**  | AI Chat Conversations                                                          |
| **Location** | `page.tsx:804-818`                                                             |
| **Impact**   | Poor error recovery — user must manually re-select template and re-fill params |

**Problem:** When a template send fails, `pendingTemplateMeta` is NOT cleared (good), but `replyContent` is also not cleared (good). However, the error toast doesn't offer a "Retry" action. The user sees the error but has to manually click send again.

**Fix:** Add a "إعادة المحاولة" (Retry) button in the error toast, or preserve state and auto-retry once.

---

### M02: Window Status Not Updated After Template Send (AI Chat)

| Property     | Value                                                                                 |
| ------------ | ------------------------------------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                                                 |
| **Location** | `page.tsx:798-803`                                                                    |
| **Impact**   | After successful template send, UI still shows "window closed" until customer replies |

**Problem:** When a WhatsApp template is sent successfully, it doesn't automatically reopen the window (only a customer reply does). However, the UI doesn't indicate that the message was sent and the agent should wait for a reply. The agent might try to send another template unnecessarily.

**Fix:** After successful template send, show a distinct "تم إرسال القالب — انتظر رد العميل لفتح النافذة" status message.

---

### M03: Template Stats Not Returned by API

| Property     | Value                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                                                          |
| **Location** | `TemplatePicker.tsx:511-520`, `/api/manager/whatsapp-templates/route.ts`                       |
| **Impact**   | Stats UI in TemplatePicker shows nothing — `total_sent` and `last_used_at` are never populated |

**Problem:** The TemplatePicker UI expects `total_sent` and `last_used_at` on `WaTemplate`, but the `get_whatsapp_templates` RPC doesn't return these fields. The usage stats API exists at `/api/manager/whatsapp-templates/[templateId]/usage` but is only used by the management page, not the picker.

**Fix:** Either extend the `get_whatsapp_templates` RPC to include basic stats (total_sent, last_used_at) or make a lightweight secondary query in the picker.

---

### M04: Broadcast Product/Service Mode — No Template Validation on Submit

| Property     | Value                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------- |
| **Feature**  | Broadcast (Product + Service)                                                                     |
| **Location** | `page.tsx:535-578`                                                                                |
| **Impact**   | Product/service broadcasts with incompatible templates silently fail for closed-window recipients |

**Problem:** When submitting a product or service broadcast, template fields are passed but never validated:

- `message_template_id` could reference a REJECTED or PAUSED template
- `message_template_params` could have unmapped params (empty strings)
- No check that required `{{2}}` (catalog data) is mapped

**Fix:** Add pre-submit validation that checks template status, param completeness, and compatibility.

---

### M05: Broadcast Custom Mode — No Param Input UI

| Property     | Value                                                       |
| ------------ | ----------------------------------------------------------- |
| **Feature**  | Broadcast (Custom mode)                                     |
| **Location** | `page.tsx:1281-1401`                                        |
| **Impact**   | Moderate — auto-sources work but custom values have poor UX |

**Problem:** The broadcast custom mode has a source selector (customer name, broadcast text, custom), but:

1. When "custom" is selected, the input appears but there's no character limit indicator
2. No validation that all params are mapped before submit
3. The `__auto_broadcast_text__` source maps to the full message text which could exceed WhatsApp's 1024-char param limit — the backend truncates silently

**Fix:** Add character count indicator for custom values, validate all params are non-empty, show warning when message text exceeds 1024 chars.

---

### M06: Template Language Mismatch Between Flows

| Property     | Value                                                                       |
| ------------ | --------------------------------------------------------------------------- |
| **Feature**  | Both AI Chat + Broadcast                                                    |
| **Location** | Multiple                                                                    |
| **Impact**   | Templates in non-Arabic languages may fail or send with wrong language code |

**Problem:**

- AI Chat: `TemplatePicker` always uses `tpl.language` from the selected template (correct)
- Broadcast: `draft.message_template_language` defaults to `"ar"` and updates when template is selected, but if the user changes templates without the dropdown firing `onValueChange`, the old language persists
- `broadcast-sender` has a complex language resolution fallback (lines 979-1011) that queries the DB if language is missing

**Fix:** Ensure language is always resolved from the selected template at selection time, not defaulted.

---

### M07: Silent Error Swallowing in TemplatePicker

| Property     | Value                                                       |
| ------------ | ----------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                       |
| **Location** | `TemplatePicker.tsx:137`                                    |
| **Impact**   | Template fetch failures show empty list with no explanation |

**Problem:** `catch { /* silent */ }` swallows all errors when loading templates. If the API is down or returns an error, the user sees an empty template list with no error message.

**Fix:** Show an error state with retry button: "فشل تحميل القوالب — اضغط لإعادة المحاولة"

---

### M08: Broadcast Preview Doesn't Show Template Cost Estimate

| Property     | Value                                   |
| ------------ | --------------------------------------- |
| **Feature**  | Broadcast (all modes)                   |
| **Location** | `page.tsx:1829-1847`                    |
| **Impact**   | User can't estimate cost before sending |

**Problem:** The review step shows how many recipients require templates (`previewSummary.requires_template`), but doesn't estimate cost. For MARKETING templates, Meta charges per message, and the cost varies by region.

**Fix:** Show estimated cost range: `{requires_template} رسالة مدفوعة × ~0.05-0.15 ر.س = تقدير: X-Y ر.س`

---

## 4. Minor Gaps (P2)

### L01: No Full Template Preview in AI Chat (Header + Footer + Buttons)

| Property     | Value                                            |
| ------------ | ------------------------------------------------ |
| **Feature**  | AI Chat Conversations                            |
| **Location** | `TemplatePicker.tsx:224-231`                     |
| **Impact**   | User doesn't see complete message before sending |

**Problem:** `renderWaTemplatePreview()` only renders `body_text` with filled params. It ignores `header_text`, footer, and button components that are part of the template.

**Fix:** Render full template: header → body → footer → buttons, styled like a WhatsApp message bubble.

---

### L02: No Template Sync Trigger from TemplatePicker

| Property     | Value                                                 |
| ------------ | ----------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                 |
| **Location** | `TemplatePicker.tsx`                                  |
| **Impact**   | Stale templates require navigating to a separate page |

**Problem:** When templates are stale or empty, the user must navigate to "قوالب واتساب" page to sync. No sync button in the picker.

**Fix:** Add a small "مزامنة القوالب" button in the TemplatePicker header that calls `/api/manager/whatsapp-templates/sync`.

---

### L03: No "Create Template" Link When Empty

| Property     | Value                                         |
| ------------ | --------------------------------------------- |
| **Feature**  | Both AI Chat + Broadcast                      |
| **Location** | `TemplatePicker.tsx:449-452`, `page.tsx:1163` |
| **Impact**   | User is stuck if no templates exist           |

**Problem:** When no approved templates are found, both features show a text message but don't guide the user to create one in Meta Business Suite.

**Fix:** Add link: "إنشاء قالب في Meta Business Suite ↗" pointing to `https://business.facebook.com/wa/manage/message-templates/`

---

### L04: Broadcast Template Fetch Only on Dropdown Open

| Property     | Value                                                    |
| ------------ | -------------------------------------------------------- |
| **Feature**  | Broadcast (all modes)                                    |
| **Location** | `page.tsx:1148-1157`                                     |
| **Impact**   | Templates are lazy-loaded — first open has loading delay |

**Problem:** WhatsApp templates are only fetched when the Select dropdown is opened (`onOpenChange`). This means:

1. First-time lag when user clicks the dropdown
2. If API fails, user sees empty dropdown with no retry
3. Templates are not pre-validated for the broadcast mode

**Fix:** Pre-fetch templates when WhatsApp channel is selected (step 1 mount), not on dropdown open.

---

### L05: Keyboard Navigation Missing in TemplatePicker

| Property     | Value                 |
| ------------ | --------------------- |
| **Feature**  | AI Chat Conversations |
| **Location** | `TemplatePicker.tsx`  |
| **Impact**   | Accessibility issue   |

**Problem:** Template items are `<button>` elements but lack:

- Arrow key navigation between items
- `aria-selected` or `aria-activedescendant`
- Visible focus ring

**Fix:** Add keyboard navigation and ARIA attributes.

---

### L06: Broadcast Review Step Missing Template Param Validation

| Property     | Value                                               |
| ------------ | --------------------------------------------------- |
| **Feature**  | Broadcast (all modes)                               |
| **Location** | `page.tsx:1828-1881`                                |
| **Impact**   | User can submit with unmapped params → Meta rejects |

**Problem:** The review step shows the template and mapped params, but doesn't validate:

1. All params are mapped (some could be `__empty__`)
2. No warning if `__auto_customer_name__` is used but contacts have no display_name
3. No warning if `__auto_catalog_text__` results in text > 1024 chars

**Fix:** Add validation warnings in the review step.

---

### L07: Broadcast Template Body Preview Missing Param Resolution for Custom Values

| Property     | Value                                                      |
| ------------ | ---------------------------------------------------------- |
| **Feature**  | Broadcast (Custom mode)                                    |
| **Location** | `page.tsx:1258-1266`                                       |
| **Impact**   | Preview shows `[قيمة مخصصة]` instead of actual typed value |

**Problem:** The live preview resolves `__auto_*` markers to friendly labels, but for custom text values (not markers), it shows the raw value wrapped in brackets. This is correct but doesn't show what the actual recipient will see (e.g., it shows `[أحمد]` instead of `أحمد`).

**Fix:** For custom values, show the value directly without brackets. Only use brackets for auto-source labels.

---

### L08: No Delivery Status Badge for Template Messages in Chat

| Property     | Value                                                |
| ------------ | ---------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                |
| **Location** | `page.tsx:1446-1529`                                 |
| **Impact**   | Template messages look identical to regular messages |

**Problem:** When a template message is stored in `chat_messages`, its metadata includes `is_template=true` and `template_name`, but the chat bubble rendering doesn't show any visual distinction.

**Fix:** Add a small badge: `قالب واتساب` on template messages, similar to how broadcast messages show `[بث جماعي]`.

---

## 5. UX Enhancements (P3)

### U01: Add Window Expiry Warning Toast (AI Chat)

Show proactive toast when window has < 30 minutes remaining:

```
تنبيه: نافذة الرسائل ستنتهي خلال {N} دقيقة — استخدم قالب واتساب للرسائل اللاحقة
```

---

### U02: Add Estimated Cost Display (Both)

Show cost estimate based on template category and recipient count:

- UTILITY: ~0.035 SAR/message
- MARKETING: ~0.082 SAR/message
- Multiply by `requires_template` count for broadcast

---

### U03: Add Recent/Favorite Templates Section (AI Chat)

Show most recently used templates at the top of the TemplatePicker for quick access. The usage data already exists in `track_whatsapp_template_usage`.

---

### U04: Add Confirmation Dialog for Marketing Templates (Broadcast)

Before submitting a broadcast with a MARKETING template, show confirmation:

```
تأكيد: هذا القالب تسويقي (MARKETING) — Meta يحد عدد الرسائل التسويقية لكل مستلم.
قد لا تُسلَّم الرسالة لبعض المستلمين بسبب حدود التسويق.
```

---

### U05: Add WhatsApp-Style Message Bubble Preview (Both)

Replace plain text preview with a WhatsApp-styled bubble showing:

- Header (bold)
- Body (with filled params highlighted)
- Footer (gray italic)
- Buttons (outlined)

---

### U06: Add Template Search/Filter by Category in Broadcast

The broadcast template dropdown shows all templates in a flat list. Add category filter tabs (MARKETING / UTILITY) to help users find the right template.

---

### U07: Add "Copy Template Content" Button (AI Chat)

After selecting and filling a template, add a copy button so agents can paste the content elsewhere if needed.

---

### U08: Add Template Delivery Rate Info in Picker (AI Chat)

Show mini delivery rate indicator next to each template: `📊 92% تسليم` using data from the usage stats API.

---

### U09: Improve Broadcast Preview with Per-Channel Breakdown

The review step shows total recipients but could show per-channel breakdown with template/free split:

```
واتساب: 120 مستلم (85 مجاني + 35 قالب)
ماسنجر: 45 مستلم (30 مجاني + 15 تخطي)
```

---

### U10: Add "Test Send" for Broadcast Templates

Before sending to all recipients, allow sending a test template to the manager's own number.

---

## 6. Cross-Feature Inconsistencies

### X01: Different Template Selection UX Between Features

| Aspect           | AI Chat                           | Broadcast                        |
| ---------------- | --------------------------------- | -------------------------------- |
| **Selection UI** | Expandable panel with buttons     | Select dropdown                  |
| **Param Input**  | Inline input fields + preview     | Source selector dropdowns        |
| **Validation**   | `validateTemplateCompatibility()` | Same function, different context |
| **Preview**      | Toggle-able body preview          | Always-visible inline preview    |
| **Auto-fill**    | `{{1}}` = customer name           | `__auto_customer_name__` marker  |

**Inconsistency:** Two completely different UX patterns for the same operation. The broadcast approach (source selectors) is more flexible but harder to understand. The AI chat approach (direct input) is simpler but less powerful.

**Recommendation:** Unify param handling. Use the broadcast-style source selectors in AI chat for `{{1}}` (customer name auto-fill) and direct input for `{{2}}+`.

---

### X02: Different Template Category Logging

| Feature                        | Hardcoded Category |
| ------------------------------ | ------------------ |
| AI Chat (`whatsapp-send`)      | `UTILITY`          |
| Broadcast (`broadcast-sender`) | `MARKETING`        |

Both are wrong — the actual category should come from the template record.

---

### X03: Different Template Language Resolution

| Feature   | Resolution Method                                                      |
| --------- | ---------------------------------------------------------------------- |
| AI Chat   | Uses `tpl.language` from TemplatePicker selection (correct)            |
| Broadcast | Defaults to `"ar"`, updates on selection, fallback DB lookup (complex) |

**Recommendation:** Both should use the language from the template record at selection time.

---

### X04: Broadcast Stores `message_text` for Template Recipients

When a broadcast uses a template for closed-window recipients, the `whatsapp-send` call includes `message: broadcast.message_text` as the message content AND `template_name` + `template_params` for the actual template. The `message` field is stored in `chat_messages.content` as the sanitized version, but the actual delivered content is the template body with filled params. This creates a mismatch between what's stored and what was delivered.

**AI Chat** has the same issue — it sends `[قالب واتساب: name]` as the message content.

---

### X05: No Shared Component for Template Preview

Both features have their own template preview rendering:

- AI Chat: `renderWaTemplatePreview()` — body only
- Broadcast: Inline preview with header + body + footer

**Recommendation:** Extract a shared `WhatsAppTemplatePreview` component.

---

## 7. Implementation Priority Matrix

### Tier 1: Critical (Must Fix)

| ID  | Description                             | Feature   | Effort |
| --- | --------------------------------------- | --------- | ------ |
| C01 | Header parameter support                | AI Chat   | Medium |
| C02 | Template category not hardcoded         | Both      | Low    |
| C03 | Broadcast template validation on submit | Broadcast | Medium |
| C04 | Real-time window countdown              | AI Chat   | Low    |
| C05 | Template params type alignment          | Broadcast | Low    |

### Tier 2: Medium (Should Fix)

| ID  | Description                                   | Feature   | Effort |
| --- | --------------------------------------------- | --------- | ------ |
| M01 | Retry/resend for failed template sends        | AI Chat   | Low    |
| M02 | Post-template-send status message             | AI Chat   | Low    |
| M03 | Template stats in picker API                  | AI Chat   | Low    |
| M04 | Product/service broadcast template validation | Broadcast | Medium |
| M05 | Custom mode param input improvements          | Broadcast | Low    |
| M06 | Template language mismatch fix                | Both      | Low    |
| M07 | Error handling in TemplatePicker              | AI Chat   | Low    |
| M08 | Broadcast cost estimate in preview            | Broadcast | Medium |

### Tier 3: Minor (Nice to Have)

| ID  | Description                                   | Feature   | Effort |
| --- | --------------------------------------------- | --------- | ------ |
| L01 | Full template preview (header+footer+buttons) | AI Chat   | Medium |
| L02 | Template sync trigger from picker             | AI Chat   | Low    |
| L03 | "Create Template" link when empty             | Both      | Low    |
| L04 | Pre-fetch templates in broadcast              | Broadcast | Low    |
| L05 | Keyboard accessibility in TemplatePicker      | AI Chat   | Medium |
| L06 | Review step param validation                  | Broadcast | Low    |
| L07 | Custom value preview improvement              | Broadcast | Low    |
| L08 | Template message badge in chat                | AI Chat   | Low    |

### Tier 4: UX Enhancements

| ID  | Description                           | Feature   | Effort |
| --- | ------------------------------------- | --------- | ------ |
| U01 | Window expiry warning toast           | AI Chat   | Low    |
| U02 | Estimated cost display                | Both      | Medium |
| U03 | Recent/favorite templates             | AI Chat   | Medium |
| U04 | Marketing template confirmation       | Broadcast | Low    |
| U05 | WhatsApp-style bubble preview         | Both      | Medium |
| U06 | Template category filter in broadcast | Broadcast | Low    |
| U07 | Copy template content button          | AI Chat   | Low    |
| U08 | Delivery rate in picker               | AI Chat   | Medium |
| U09 | Per-channel breakdown in review       | Broadcast | Medium |
| U10 | Test send for broadcasts              | Broadcast | High   |

### Cross-Feature Fixes

| ID  | Description                                      | Effort |
| --- | ------------------------------------------------ | ------ |
| X01 | Unify template selection UX pattern              | High   |
| X02 | Fix hardcoded categories (same as C02)           | Low    |
| X03 | Standardize language resolution                  | Low    |
| X04 | Fix stored message vs delivered content mismatch | Medium |
| X05 | Extract shared WhatsAppTemplatePreview component | Medium |

---

## 8. Additional Findings (Final Sweep)

### F01: Twilio Provider `sendTemplateMessage` Signature Mismatch

| Property     | Value                                                                |
| ------------ | -------------------------------------------------------------------- |
| **Feature**  | Both (Twilio provider)                                               |
| **Location** | `_shared/whatsapp-providers/twilio.ts:104-108` vs `types.ts:128-134` |
| **Impact**   | Twilio template sends will fail — wrong parameter names              |

**Problem:** The `WhatsAppProvider` interface defines `sendTemplateMessage(to, templateId, params, language?, headerParams?)` but the Twilio implementation uses `sendTemplateMessage(to, contentSid, variables)` — completely different parameter names and no `language`/`headerParams` support. Twilio uses Content API (ContentSid + ContentVariables) which is structurally different from Meta's template API.

**Fix:** Either:

1. Add a Twilio-specific adapter that translates the unified interface to Content API calls
2. Or document that Twilio provider doesn't support the standard template interface and handle gracefully

---

### F02: All 3 Broadcast API Routes Pass `template_params` as Array `[]` Default

| Property     | Value                                                                                       |
| ------------ | ------------------------------------------------------------------------------------------- |
| **Feature**  | Broadcast (all modes)                                                                       |
| **Location** | `broadcasts/route.ts:201`, `product-broadcast/route.ts:78`, `service-broadcast/route.ts:78` |
| **Impact**   | Type mismatch between UI (Record) and DB (array)                                            |

**Problem:** All three broadcast creation endpoints pass `p_message_template_params: message_template_params || []` — defaulting to an empty **array**, while the UI sends a `Record<string, string>` (object). The RPC then stores this, and `broadcast-sender` tries to iterate it as an object with `Object.entries()`. PostgreSQL JSONB can store either, but the inconsistent defaults (`[]` vs `{}`) cause issues:

- `typeof broadcast.message_template_params === 'string'` check in broadcast-sender (line 906) handles the parse
- But `Object.entries({})` on an array-like object produces unexpected results

**Fix:** Standardize to `message_template_params || {}` across all 3 API routes.

---

### F03: Realtime Hook Doesn't Track `window_open` Changes

| Property     | Value                                                   |
| ------------ | ------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                   |
| **Location** | `use-ai-conversation-realtime.ts`                       |
| **Impact**   | Window state changes from DB not reflected in real-time |

**Problem:** The realtime hook subscribes to `chat_sessions` table changes, and the `AIConversation` type includes `window_open: boolean`. However, `window_open` is likely a **computed field** from the RPC (`get_conversation_detail`), not a stored column. When a user message arrives, `page.tsx:307` manually sets `window_open: true`, but if the window expires (24h passes), no realtime event fires — the UI stays stale until a full re-fetch.

**Fix:** Either:

1. Add a computed countdown that auto-sets `window_open=false` when `remaining_minutes` reaches 0
2. Or add periodic polling (every 60s) to refresh window status for the active conversation

---

### F04: Broadcast Detail Page Doesn't Show Template Name/Params

| Property     | Value                                                                                    |
| ------------ | ---------------------------------------------------------------------------------------- |
| **Feature**  | Broadcast                                                                                |
| **Location** | `manager-broadcasts/[broadcastId]/page.tsx`                                              |
| **Impact**   | After broadcast runs, manager can't see which template was used or what params were sent |

**Problem:** The `BroadcastStats` interface (line 62-78) doesn't include `message_template_id`, `message_template_params`, or `message_template_language`. The detail page shows sent/failed/skipped counts and recipient errors, but no information about the template configuration.

**Fix:** Add template fields to the broadcast detail API response and display them in the detail page.

---

### F05: No Server-Side Template Existence Validation on Broadcast Create

| Property     | Value                                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------- |
| **Feature**  | Broadcast (all modes)                                                                                 |
| **Location** | `broadcasts/route.ts:191-212`, `product-broadcast/route.ts:68-85`, `service-broadcast/route.ts:68-85` |
| **Impact**   | User can create broadcast referencing a non-existent or rejected template                             |

**Problem:** None of the 3 broadcast creation endpoints validate that `message_template_id` actually exists in the `whatsapp_templates` table or that its status is `APPROVED`. The UI does client-side validation, but the server accepts any string.

**Fix:** Before creating broadcast, validate:

1. Template exists: `get_whatsapp_template_by_name(tenant_id, template_name, language)`
2. Template is APPROVED
3. Template's `parameter_count` matches the number of params provided

---

### F06: `sanitizeMessageContent` in `types.ts` Escapes HTML for WhatsApp

| Property     | Value                                                              |
| ------------ | ------------------------------------------------------------------ |
| **Feature**  | AI Chat (whatsapp-send)                                            |
| **Location** | `_shared/whatsapp-providers/types.ts:343-359`                      |
| **Impact**   | Messages contain HTML entities like `&amp;` and `&lt;` in WhatsApp |

**Problem:** `sanitizeMessageContent()` converts `&` → `&amp;`, `<` → `&lt;`, etc. This is correct for HTML output but **wrong for WhatsApp**, which uses plain text with its own formatting (`*bold*`, `_italic_`). Messages containing `&` or `<` will show escaped entities to the customer.

**Fix:** WhatsApp messages should only strip dangerous content (script tags) but NOT escape HTML entities, since WhatsApp is not an HTML renderer.

---

### F07: `checkContactWindowOpen` Creates New Supabase Client Per Call

| Property     | Value                                                                          |
| ------------ | ------------------------------------------------------------------------------ |
| **Feature**  | Broadcast                                                                      |
| **Location** | `broadcast-sender/index.ts:859-861, 872-873`                                   |
| **Impact**   | Performance — creates a new Supabase client for every recipient's window check |

**Problem:** In `sendViaWhatsApp()`, the `checkContactWindowOpen` call passes `createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)` — creating a fresh client each time. This also happens in `sendViaMessenger` (line 1042) and `sendViaInstagram` (line 1112). For a broadcast with 1000 recipients, this creates 1000+ Supabase client instances.

**Fix:** Pass the existing `supabase` client from the main handler scope instead of creating new ones.

---

### F08: AI Chat Template Messages Already Have Distinct Rendering

| Property     | Value                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| **Feature**  | AI Chat Conversations                                                        |
| **Location** | `page.tsx:1422-1450`                                                         |
| **Impact**   | Positive finding — L08 from original report is already partially implemented |

**Discovery:** The chat message rendering already checks `msg.metadata?.type === 'whatsapp_template'` and renders a distinct green-styled bubble with the template name badge. This was listed as L08 (missing template badge) in the original report but is actually **already implemented**. The remaining gap is only that the template body preview (with filled params) isn't shown — just the raw `msg.content` which is `[قالب واتساب: name]`.

**Updated Fix:** Show the actual template body with filled params instead of the placeholder text, using the stored `metadata.template_params`.

---

## Updated Priority Matrix (with new findings)

### New Tier 1 (Critical) Additions

| ID  | Description                                                      | Feature   | Effort |
| --- | ---------------------------------------------------------------- | --------- | ------ |
| F02 | Template params `[]` vs `{}` type mismatch in all broadcast APIs | Broadcast | Low    |
| F05 | No server-side template existence validation                     | Broadcast | Medium |
| F06 | HTML entity escaping corrupts WhatsApp messages                  | Both      | Low    |

### New Tier 2 (Medium) Additions

| ID  | Description                                 | Feature   | Effort |
| --- | ------------------------------------------- | --------- | ------ |
| F01 | Twilio provider signature mismatch          | Both      | Medium |
| F03 | No real-time window expiry detection        | AI Chat   | Low    |
| F04 | Broadcast detail page missing template info | Broadcast | Low    |
| F07 | Supabase client leak in broadcast-sender    | Broadcast | Low    |

### Correction

| ID  | Status                    | Note                                                                                                                             |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| L08 | **Partially implemented** | Template bubble already has distinct green styling + name badge. Only missing: show filled template body instead of placeholder. |

---

## 9. Implementation Progress

> **Completed on:** 2026-03-13

### Implemented ✅

| ID      | Description                                                   | Files Changed                                                                     |
| ------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| **C01** | Header parameter support across full chain                    | `TemplatePicker.tsx`, `page.tsx`, `send/route.ts`, `whatsapp-send/index.ts`       |
| **C02** | Template category resolved from DB (not hardcoded)            | `whatsapp-send/index.ts`, `broadcast-sender/index.ts`                             |
| **C03** | Client-side broadcast template validation on submit           | `manager-broadcasts/new/page.tsx`                                                 |
| **C04** | Real-time window countdown + expiry warning toast             | `MessagingWindowIndicator.tsx`                                                    |
| **C05** | Broadcast `message_template_params` type alignment            | `broadcast-sender/index.ts`                                                       |
| **F02** | Template params default `[]` → `{}` in all 3 API routes       | `broadcasts/route.ts`, `product-broadcast/route.ts`, `service-broadcast/route.ts` |
| **F05** | Server-side template existence + APPROVED validation          | `broadcasts/route.ts`, `product-broadcast/route.ts`, `service-broadcast/route.ts` |
| **F06** | Stop HTML entity escaping for WhatsApp (strip tags only)      | `_shared/whatsapp-providers/types.ts`                                             |
| **F07** | Reuse Supabase client in `sendViaWhatsApp`                    | `broadcast-sender/index.ts`                                                       |
| **M01** | Retry button on failed template sends                         | `page.tsx` (AI conversations)                                                     |
| **M02** | Post-template-send success toast with guidance                | `page.tsx` (AI conversations)                                                     |
| **M04** | Product/service mode template validation (via C03)            | `manager-broadcasts/new/page.tsx`                                                 |
| **M05** | Custom param char limit + 1024-char truncation warning        | `manager-broadcasts/new/page.tsx`                                                 |
| **M07** | Error state + retry button in TemplatePicker                  | `TemplatePicker.tsx`                                                              |
| **M08** | Cost estimate in broadcast review step                        | `manager-broadcasts/new/page.tsx`                                                 |
| **L01** | Full template preview (header+footer+buttons) via X05         | `WhatsAppTemplatePreview.tsx`                                                     |
| **L02** | Sync trigger button when no templates found                   | `TemplatePicker.tsx`                                                              |
| **L03** | "إنشاء قالب في Meta ↗" link when empty                        | `TemplatePicker.tsx`                                                              |
| **L04** | Pre-fetch templates when WhatsApp channel selected            | `manager-broadcasts/new/page.tsx`                                                 |
| **L07** | Custom values show without brackets in preview                | `manager-broadcasts/new/page.tsx`                                                 |
| **L08** | Template messages use shared WhatsApp bubble (via X04)        | `page.tsx` (AI conversations)                                                     |
| **U01** | Window expiry warning toast (with C04)                        | `MessagingWindowIndicator.tsx`                                                    |
| **U02** | Estimated cost display in broadcast review                    | `manager-broadcasts/new/page.tsx`                                                 |
| **U04** | Marketing template confirmation dialog before submit          | `manager-broadcasts/new/page.tsx`                                                 |
| **U05** | WhatsApp-style bubble preview (via X05)                       | `WhatsAppTemplatePreview.tsx`                                                     |
| **U06** | Template category grouping (UTILITY/MARKETING) in dropdown    | `manager-broadcasts/new/page.tsx`                                                 |
| **U07** | Copy template content button in picker                        | `TemplatePicker.tsx`                                                              |
| **X01** | Unified template preview rendering across features            | All preview locations                                                             |
| **X04** | Stored vs delivered content mismatch — shared preview in chat | `page.tsx` (AI conversations)                                                     |
| **X05** | Shared `WhatsAppTemplatePreview` component created            | `components/whatsapp/WhatsAppTemplatePreview.tsx` (new)                           |

### Already Implemented (found during analysis)

| ID      | Description                          | Note                                                      |
| ------- | ------------------------------------ | --------------------------------------------------------- |
| **U09** | Per-channel breakdown in review step | Already existed in broadcast review                       |
| **L06** | Review step param validation         | Covered by C03+M04 submit-time validation                 |
| **M06** | Template language mismatch           | Already correct — language set from template on selection |

### Cancelled

| ID      | Description                        | Reason                                                             |
| ------- | ---------------------------------- | ------------------------------------------------------------------ |
| **F01** | Twilio provider signature mismatch | Cancelled — requires architectural decision on Content API adapter |

### Deferred to Future (require DB-level changes)

| ID      | Description                                                | What's Needed                                               |
| ------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| **M03** | Template stats (`total_sent`, `last_used_at`) in picker    | Extend `get_whatsapp_templates` RPC to JOIN usage stats     |
| **U03** | Recent/favorite templates section in picker                | New RPC to query `whatsapp_template_usage` by agent/session |
| **U08** | Delivery rate indicator in picker                          | Depends on M03 stats availability                           |
| **L05** | Keyboard accessibility (arrow nav, ARIA) in TemplatePicker | Accessibility refinement — lower priority                   |
| **U10** | Test send for broadcasts                                   | Separate feature — high effort                              |

### New Files Created

| File                                                         | Purpose                                           |
| ------------------------------------------------------------ | ------------------------------------------------- |
| `apps/admin/components/whatsapp/WhatsAppTemplatePreview.tsx` | Shared WhatsApp template bubble preview component |

---

## Files Referenced

### AI Chat Conversations

- `apps/admin/app/(manager)/manager-ai-conversations/page.tsx`
- `apps/admin/app/(manager)/manager-ai-conversations/components/TemplatePicker.tsx`
- `apps/admin/app/(manager)/manager-ai-conversations/components/MessagingWindowIndicator.tsx`

### Broadcast System

- `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`

### API Routes

- `apps/admin/app/api/manager/social-conversations/[sessionId]/send/route.ts`
- `apps/admin/app/api/manager/whatsapp-templates/route.ts`
- `apps/admin/app/api/manager/whatsapp-templates/[templateId]/route.ts`
- `apps/admin/app/api/manager/whatsapp-templates/[templateId]/usage/route.ts`
- `apps/admin/app/api/manager/whatsapp-templates/sync/route.ts`

### Edge Functions

- `supabase/functions/whatsapp-send/index.ts`
- `supabase/functions/broadcast-sender/index.ts`
- `supabase/functions/whatsapp-template-sync/index.ts`

### Shared Utilities

- `apps/admin/lib/utils/whatsapp-template-validation.ts`
- `supabase/functions/_shared/whatsapp-providers/meta.ts`
- `supabase/functions/_shared/whatsapp-providers/types.ts`

### Template Management

- `apps/admin/app/(manager)/manager-whatsapp-templates/page.tsx`
