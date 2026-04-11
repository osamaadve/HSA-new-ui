# Phase 4: Admin UI Specification

**Purpose:** Ensure all admin UI components expose ALL configurable fields from the DB  
**Depends on:** Phase 1 (DB), Phase 3 (API routes)  
**Files to modify:** 4 UI files

**Implementation Status (2026-03-18):**

- ✅ **P0 COMPLETE** — All TypeScript types extended to match RPC output (`SubscriptionTier` ~98 fields, `AIProvider` fixed, `ChannelDefault` updated, `TenantAILimits` ~98 fields)
- ✅ **P0 COMPLETE** — Provider selects updated to 4 options (groq, gemini, openai, anthropic) in both global + tenant
- ✅ **P0 COMPLETE** — Provider tab cards use correct field names (`defaultChatModel`, `requestsPerMinuteLimit`)
- ✅ **P0 COMPLETE** — `preferred_response_style` field name references fixed in channel dialog

**Implementation Status (2026-03-19) — ALL Phase 4 Tasks Complete:**

- ✅ **P0 COMPLETE** — Tier edit Dialog → Sheet reorganization with 5 tabs (Quotas, Model, Features, Safety, Advanced)
  - Sheet slides from left with ScrollArea for better UX
  - Collapsible sections for model names, task temps, context, duplicate, KB, retry, cache TTLs
  - Slider for temperature with tooltip help
  - **All 92 tier columns now have UI controls**
- ✅ **P1 COMPLETE** — Provider edit dialog added to global settings
  - Edit button on each provider card
  - Toggle enable/disable, set as default fallback
  - Edit default chat model, embedding model
  - Configure rate limits (per-minute, per-day, tokens/min)
  - Collapsible token cost configuration + API base URL/version
- ✅ **P1 COMPLETE** — Token usage card added to tenant AI limits tab
  - Shows tokens used this month with progress bar
  - Displays total tokens used all-time
  - 5-column grid layout with all usage metrics
- ✅ **P1 COMPLETE** — Suspend controls added to tenant AI limits tab
  - Date picker for suspension end date, optional reason
  - Visual status (active/suspended) with unsuspend button
  - **New API routes created:** `POST /ai-limits/suspend`, `POST /ai-limits/unsuspend`
- ✅ **P1 COMPLETE** — All 20 feature toggles exposed in tenant AI limits tab
  - Organized in 4 groups: Basics, Smart Processing, Context, Advanced
  - `useOwnApiKeys` switch + `aiTokensPerMonth` editable input added
- ✅ **P2 COMPLETE** — Usage reset buttons with confirmation dialogs
  - Reset daily/monthly counter with AlertDialog confirmation
  - Fixed URL mismatch: `/reset-usage` → `/usage` with `{action}` body key
- ✅ **P2 COMPLETE** — Credential edit dialog with PUT support
  - **New PUT handler created** at `[credentialId]/route.ts`
  - Fixed interface field: `tokensThisMonth` → `tokensUsedThisMonth` (match RPC)
  - Added missing `cooldownUntil`, `allowedModels` to interface
- ✅ **P2 COMPLETE** — Global channel defaults expanded
  - Added `max_message_length`, `default_language`, `max_consecutive_ai_messages` inputs
- ✅ **P2 COMPLETE** — Tenant channel settings expanded
  - Added `ticketFlowEnabled` switch, `sessionTimeoutOverride` input
  - Added `maxMessageLength`, `maxConsecutiveAiMessages`, `language` overrides
- ✅ **P2 COMPLETE** — Tier Sheet expanded with P2 fields
  - `embedding_model`, `embedding_provider` in Model tab
  - Task temperatures (classification/summarization/analysis) with range sliders
  - Task max tokens (classification/summarization/analysis)
  - `base_system_prompt` textarea, `system_prompt_language` select
  - `allowed_channels` checkbox grid (6 channels)
  - `cooldown_after_limit_seconds`, `contact_messages_per_day`
- ✅ **P3 COMPLETE** — Form validation with zod/react-hook-form
  - Shared validation schemas: `lib/validations/ai-settings.ts` (6 schemas, ~200 fields)
  - `z.unknown().transform().pipe()` pattern for type-safe coercion
  - `Resolver<T>` cast for `@hookform/resolvers` v5 compatibility
  - Credential add/edit + provider dialogs use `useForm` + `zodResolver`
- ✅ **P3 COMPLETE** — Tier Sheet Advanced tab fully expanded
  - Context/history (8 fields), retry/failover (3), context display limits (5)
  - Other config (4 fields), all 13 cache TTLs with ms helper text
  - **All 92 subscription_ai_limits columns now have dedicated UI controls**

**Implementation Status (2026-03-19) — Validation & Consistency Fixes:**

- ✅ **BUG FIX** — `sessionTimeoutOverride` → `sessionTimeoutMinutes` key mismatch (data was silently dropped)
- ✅ **UI** — Added 3 missing boolean toggles (typingIndicator, welcomeFlow, languageDetection) to channel dialog
- ✅ **UI** — Added `personalityTraits` + `rateLimitOverride` JSON editors to channel Advanced tab
- ✅ **UI** — Added `allowedModels` editor to credential Add + Edit dialogs
- ✅ **UI** — Added ~56 advanced field inputs in 7 collapsible sections to tenant limits tab
- ✅ **UI** — Auto-sync `useEmojis` boolean when `emojiFrequency` changes
- ✅ **Schema** — Expanded `tenantAiLimitsSchema` from ~30 → ~92 fields (full DB parity)
- ✅ **Schema** — Created `tenantChannelSettingsSchema` (26 camelCase fields for tenant channel RPC)
- ✅ **Schema** — Expanded `channelEditSchema` with 3 missing boolean fields
- ✅ **Schema** — Added `allowedModels` to both `credentialAddSchema` + `credentialEditSchema`
- ✅ **Migration** — `ai-limits-tab` migrated to `useForm` + `zodResolver` with `dirtyFields` extraction
- ✅ **Migration** — `ai-platform-settings-tab` now validates with `safeParse` before save
- ✅ **TypeScript** — Fixed zodResolver type cast, duplicate interface field

**Final Status:** Phase 4 is fully complete. All UI ↔ Validation ↔ API ↔ DB layers verified consistent. See `AI_SETTINGS_FULL_CONSISTENCY_REPORT.md` for the complete audit.

---

## 1. Global Settings Page: `(admin)/settings/ai-settings/page.tsx` (894 lines)

### 1.1 Subscription Tiers Tab — Missing Fields in Edit Dialog

The tier edit dialog (lines 513-690) only exposes these fields:

**Currently exposed (10 fields):**

- `messages_per_day`, `messages_per_month`, `messages_per_minute`, `max_channels`
- `primary_ai_provider` (only groq/gemini — missing openai/anthropic)
- `content_filter_level`
- 8 feature toggles (out of 20 — 16 existing + 4 new from Phase 1)

**Missing from UI — Existing DB columns (30+ fields):**

| Category        | Missing Fields                                                                                                                                                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quotas          | `ai_tokens_per_month`, `messages_per_hour`, `cooldown_after_limit_seconds`, `contact_messages_per_day`                                                                                                                                                    |
| Model           | `model_temperature`, `max_response_tokens`, `max_input_message_length`, `fallback_enabled`                                                                                                                                                                |
| Model Names     | `gemini_model`, `groq_model`, `openai_model`, `anthropic_model`, `embedding_model`, `embedding_provider`, `fallback_provider_order`                                                                                                                       |
| System Prompt   | `base_system_prompt`, `system_prompt_language`                                                                                                                                                                                                            |
| Task Temps      | `classification_temperature`, `summarization_temperature`, `analysis_temperature`                                                                                                                                                                         |
| Task Tokens     | `classification_max_tokens`, `summarization_max_tokens`, `analysis_max_tokens`                                                                                                                                                                            |
| Retry           | `max_retries`, `initial_retry_delay_ms`, `key_cooldown_ms`                                                                                                                                                                                                |
| Context         | `max_history_messages`, `max_context_chars`, `max_messages_per_session`, `max_history_chars_per_message`, `recent_messages_to_keep`, `chars_per_token`                                                                                                    |
| Smart Context   | `max_relevant_older_messages`, `relevance_threshold`                                                                                                                                                                                                      |
| Cache TTLs      | All 9 existing + 4 new from Phase 1                                                                                                                                                                                                                       |
| Safety          | `auto_escalate_after_turns`, `escalate_on_negative_sentiment`                                                                                                                                                                                             |
| Channels        | `allowed_channels` (array editor)                                                                                                                                                                                                                         |
| Feature Toggles | 8 missing: `enable_conversation_state`, `enable_multi_problem_detection`, `enable_problem_refinement`, `enable_intent_classification`, `enable_conversation_summary`, `enable_customer_profile`, `enable_business_hours_context`, `enable_civil_services` |

**Missing from UI — Phase 1 new DB columns (23 fields):**

- All 4 new feature toggles
- All 2 KB search params
- All 4 duplicate detection params
- All 5 context display limits
- All 4 new cache TTLs
- `summary_max_chars`, `embedding_max_input_chars`, `multi_problem_confidence_threshold`, `min_messages_for_ticket_analysis`

**Fix: Reorganize tier edit dialog into sections/tabs:**

```
Tab 1: Quotas & Rate Limits
  - messages_per_day, messages_per_month, ai_tokens_per_month
  - messages_per_minute, messages_per_hour, cooldown_after_limit_seconds
  - contact_messages_per_day, max_messages_per_session

Tab 2: AI Model
  - primary_ai_provider (add openai/anthropic options)
  - fallback_enabled, fallback_provider_order
  - model_temperature (slider 0-2)
  - max_response_tokens, max_input_message_length
  - Model names: gemini_model, groq_model, openai_model, anthropic_model
  - embedding_model, embedding_provider

Tab 3: Task Settings
  - classification_temperature, summarization_temperature, analysis_temperature
  - classification_max_tokens, summarization_max_tokens, analysis_max_tokens
  - summary_max_chars, embedding_max_input_chars

Tab 4: Context & History
  - max_history_messages, max_context_chars
  - max_history_chars_per_message, recent_messages_to_keep, chars_per_token
  - max_relevant_older_messages, relevance_threshold
  - Context display limits (services, districts, products, etc.)

Tab 5: Features (all 20 toggles)
  - All 16 existing + 4 new from Phase 1

Tab 6: Safety & Channels
  - content_filter_level, auto_escalate_after_turns, escalate_on_negative_sentiment
  - allowed_channels (checkbox array), max_channels

Tab 7: Advanced (collapsed by default)
  - System prompt, prompt language
  - Retry config, key cooldown
  - All cache TTLs
  - Duplicate detection thresholds
  - min_messages_for_ticket_analysis, multi_problem_confidence_threshold
```

### 1.2 Subscription Tiers Tab — Provider Select Missing Options

Line 604-607: Only shows Groq and Gemini:

```tsx
<SelectItem value="groq">Groq</SelectItem>
<SelectItem value="gemini">Gemini</SelectItem>
```

**Fix:** Add all 4 providers:

```tsx
<SelectItem value="groq">Groq (Llama 3.3)</SelectItem>
<SelectItem value="gemini">Google Gemini</SelectItem>
<SelectItem value="openai">OpenAI (GPT-4o)</SelectItem>
<SelectItem value="anthropic">Anthropic (Claude)</SelectItem>
```

### 1.3 Subscription Tiers Tab — `SubscriptionTier` Type Missing Fields

The interface (lines 52-90) is missing many fields that the RPC returns:

- All model names, system prompt, task temperatures, task tokens
- Retry config, context detail fields, smart context, cache TTLs
- All Phase 1 new fields

**Fix:** Extend the interface to include ALL fields from `get_subscription_tiers` RPC output.

### 1.4 Channel Defaults Tab — Missing Fields in Edit Dialog

The channel edit dialog (lines 706-890) exposes:

**Currently exposed (8 fields):**

- `response_style`, `emoji_frequency`
- `default_greeting`, `default_greeting_ar`
- `ai_enabled`, `kb_search_enabled`, `ticket_flow_enabled`, `human_handoff_enabled`, `auto_ticket_creation`, `use_emojis`
- `session_timeout_minutes`, `response_delay_min_ms`, `response_delay_max_ms`

**Missing from UI:**

- `max_message_length`
- `supports_rich_text`, `supports_markdown`, `supports_media`, `supports_buttons`, `supports_quick_replies`
- `typing_indicator_enabled`
- `language_detection_enabled`, `default_language`
- `welcome_flow_enabled`
- `max_consecutive_ai_messages`
- `require_name_before_ticket`, `send_satisfaction_survey` (these are in channel defaults table but not shown here)

**Fix:** Add sections for platform capabilities and language settings.

### 1.5 Channel Defaults Tab — `ChannelDefault` Type Missing Fields

The interface (lines 106-132) maps `response_style` but the RPC returns `preferred_response_style`. Also missing:

- `typing_indicator_enabled`
- `language_detection_enabled`, `default_language`
- `welcome_flow_enabled`, `max_consecutive_ai_messages`

### 1.6 Providers Tab — Read-Only (No Edit)

The providers tab (lines 434-497) is READ-ONLY. After Phase 3 adds the PUT route and RPC, the UI needs an edit dialog to:

- Toggle `isEnabled` / `isDefaultFallback`
- Edit `apiBaseUrl`, `apiVersion`
- Edit `defaultChatModel`, `defaultEmbeddingModel`
- Edit `availableModels` (tag/chip array editor)
- Edit rate limits (`requestsPerMinuteLimit`, `requestsPerDayLimit`, `tokensPerMinuteLimit`)
- Edit cost tracking (`costPer1kInputTokens`, `costPer1kOutputTokens`)

### 1.7 Providers Tab — `AIProvider` Type Mismatch

The interface (lines 92-104) has fields that DON'T match the RPC output:

```typescript
// UI type:                    // RPC returns:
defaultModel                   defaultChatModel
maxTokensLimit                 (doesn't exist in RPC)
supportsStreaming              (doesn't exist in RPC)
supportsEmbeddings             (doesn't exist in RPC)
rateLimitRpm                   requestsPerMinuteLimit
rateLimitTpd                   requestsPerDayLimit
```

**Fix:** Align the `AIProvider` interface with the actual `get_global_ai_providers` RPC output.

---

## 2. Tenant AI Limits Tab: `ai-limits-tab.tsx` (607 lines)

### 2.1 Missing Fields in Edit Form

**Currently exposed (18 fields + usage stats):**

- Quotas: `messagesPerDay`, `messagesPerMonth`, `messagesPerMinute`, `messagesPerHour`
- Model: `primaryAiProvider` (only groq/gemini), `fallbackEnabled`, `modelTemperature`, `maxResponseTokens`
- Safety: `contentFilterLevel`, `autoEscalateAfterTurns`, `escalateOnNegativeSentiment`, `aiEnabled`
- Features: 8 toggles (out of 16)
- Usage stats: 4 cards

**Missing from UI — Existing DB columns:**

- `aiTokensPerMonth`, `cooldownAfterLimitSeconds`, `contactMessagesPerDay`
- `maxInputMessageLength`, `maxHistoryMessages`, `maxContextChars`, `maxMessagesPerSession`
- `allowedChannels`, `maxChannels`
- `suspendedUntil`, `suspensionReason` (shown in warning card but not editable)
- OpenAI/Anthropic in provider dropdown
- 8 feature toggles: `enableConversationState`, `enableMultiProblemDetection`, `enableProblemRefinement`, `enableIntentClassification`, `enableConversationSummary`, `enableCustomerProfile`, `enableBusinessHoursContext`, `enableCivilServices`

**Missing — Phase 1 new fields (23 fields):**
Same as global page — all new columns need UI controls.

**Missing — Advanced fields (existing in DB but no UI):**

- Model names overrides
- Task temperature overrides
- Task token limit overrides
- Retry config overrides
- Context detail overrides
- Smart context overrides
- Cache TTL overrides
- System prompt override

### 2.2 Provider Select Missing Options

Line 434-437: Only Groq and Gemini. Same fix as global page — add all 4 providers.

### 2.3 `TenantAILimits` Type Incomplete

The interface (lines 46-105) is missing:

- All model name fields
- Task temperatures/tokens
- Retry config
- Context detail fields (chars_per_message, recent_to_keep, etc.)
- Smart context fields
- Cache TTLs
- All Phase 1 new fields
- `useOwnApiKeys`

### 2.4 Usage Stats Missing Token Info

The usage cards show messages and tickets but NOT token usage. Should add:

- **Tokens this month** card with progress bar against `aiTokensPerMonth`
- **Token usage** in the monthly card

### 2.5 No Suspend/Unsuspend Controls

The suspension warning card (lines 583-603) shows the status but has NO controls to:

- Suspend AI (set `suspendedUntil` + `suspensionReason`)
- Unsuspend AI (clear `suspendedUntil`)

**Fix:** Add suspend/unsuspend buttons in the warning card, with a date picker for `suspendedUntil` and text input for reason.

### 2.6 No Usage Reset Controls

No UI to reset daily/monthly counters. The API supports `POST /ai-limits/usage` with `reset_daily`/`reset_monthly` actions but the UI has no buttons for this.

**Fix:** Add reset buttons (with confirmation dialog) next to the usage stat cards.

---

## 3. Tenant AI Credentials Tab: `ai-credentials-tab.tsx` (526 lines)

### 3.1 Status: Most Complete ✅

This tab is the most well-implemented. It handles:

- List all credentials with provider badges ✅
- Show usage stats (requests today, this hour, tokens) ✅
- Show failure status ✅
- Add new credential dialog with all fields ✅
- Toggle active/inactive ✅
- Delete with confirmation ✅
- Permission-gated edit controls ✅

### 3.2 Missing: Edit Credential (No PUT Support)

There's no way to edit an existing credential's:

- `keyName`
- `priority`
- `dailyLimit`, `hourlyLimit`, `monthlyTokenLimit`
- `allowedModels`

Users must delete and re-create. Tied to Phase 3 finding 10.6 (credential PUT route needed).

**Fix:** Add an edit button that opens a dialog pre-filled with current values (excluding the actual API key).

### 3.3 Missing: `allowedModels` Field in Add Dialog

The add dialog doesn't include `allowedModels` (which models this key can be used for). The RPC supports it and the type shows it, but the UI form doesn't have a field for it.

**Fix:** Add a multi-select or comma-separated input for allowed models.

### 3.4 Missing: `tokensUsedThisMonth` Not in Add Form (But Shown)

The `Credential` interface has `tokensThisMonth` (line 71) and it's displayed in the usage stats. This is read-only and correct — no action needed.

### 3.5 Missing: Cooldown Status Display

When a credential is in cooldown (`cooldownUntil` is set and in the future), the UI doesn't show this. It only shows `failureCount`.

**Fix:** Check `cooldownUntil` and show a "In cooldown until [time]" badge.

---

## 4. Tenant AI Platform Settings Tab: `ai-platform-settings-tab.tsx` (730 lines)

### 4.1 Status: Well-Implemented ✅

This tab handles per-channel per-tenant AI settings with:

- Channel cards with AI toggle ✅
- Per-channel settings dialog with 4 tabs (Behavior, Greetings, Automation, Advanced) ✅
- Response style, emoji frequency ✅
- Custom greetings (Arabic + English) ✅
- Custom prompt addition ✅
- Escalation keywords, forbidden topics ✅
- Auto ticket creation, require name, satisfaction survey ✅
- KB search, ticket flow, human handoff toggles ✅
- Response delay settings ✅
- Reset to defaults ✅
- Permission-gated edit controls ✅

### 4.2 Missing: Some Channel Settings Fields

**Not in UI:**

- `typingIndicatorEnabled` (override for this channel)
- `languageDetectionEnabled`, `language` (override)
- `welcomeFlowEnabled` (override)
- `maxConsecutiveAiMessages` (override)
- `sessionTimeoutMinutes` (override) — present in global page but not in tenant override
- `maxMessageLength` (override)
- `rateLimitOverride` (JSON field for per-channel rate limits)

**Fix:** Add these to the Behavior or Advanced tab in the settings dialog.

### 4.3 `ChannelAISettings` Type Field Mapping Issue

Line 63: `preferredResponseStyle` is the default field name but the merged RPC output returns `responseStyle`. The code handles this at line 384:

```tsx
channel.settings.responseStyle || channel.settings.preferredResponseStyle;
```

This works but is fragile. Should use only `responseStyle` after the RPC merge.

---

## 5. Tenant Detail Page: `(admin)/tenants/[id]/page.tsx`

Need to verify the AI tabs are properly mounted in the tenant detail page.

### 5.1 Tab Registration

The AI tabs need to be registered in the tenant detail page's tab list. Need to verify:

- `ai-limits-tab` is rendered in a tab
- `ai-credentials-tab` is rendered in a tab
- `ai-platform-settings-tab` is rendered in a tab
- Tabs are gated by appropriate permissions

---

## 6. COMPLETE PRIORITY MATRIX

### P0 — Must Fix (Blocking for full control):

1. **Tier edit dialog** — add all missing fields (30+ existing + 23 new), reorganize into tabs
2. **Tier edit** — add openai/anthropic to provider select (both global + tenant)
3. **`SubscriptionTier` type** — extend to match full RPC output
4. **`TenantAILimits` type** — extend to match full RPC output
5. **Limits tab** — add all missing fields with sections

### P1 — Should Fix:

6. **Channel defaults dialog** — add missing platform capability fields
7. **`ChannelDefault` type** — fix field mapping (`preferred_response_style` vs `response_style`)
8. **`AIProvider` type** — fix mismatch with RPC output fields
9. **Providers tab** — add edit dialog for provider settings
10. **Platform settings** — add missing channel override fields
11. **Limits tab** — add token usage card
12. **Limits tab** — add suspend/unsuspend controls
13. **Limits tab** — add usage reset buttons

### P2 — Medium Priority:

14. **Credentials tab** — add edit credential dialog
15. **Credentials tab** — add `allowedModels` field in add dialog
16. **Credentials tab** — show cooldown status badge
17. **Limits tab** — add advanced section (collapsed) for model names, cache TTLs, retry config, etc.

### P3 — Low Priority:

18. **Channel defaults dialog** — add language settings
19. **Platform settings** — add `rateLimitOverride` JSON editor
20. **Global page** — confirm tab registrations in tenant detail page

---

## 7. APPROACH RECOMMENDATION

Given the large number of missing fields, the UI changes should be split into two passes:

### Pass 1: Essential Fields (P0 + P1)

- Extend types to match RPC output
- Add missing fields to existing forms
- Add provider options
- Add usage/suspend/reset controls
- Add provider edit dialog

### Pass 2: Advanced Fields (P2 + P3)

- Add collapsible "Advanced Settings" sections
- Model name overrides
- Cache TTL overrides
- Task-specific temperature/token overrides
- Context display limit overrides
- Credential edit dialog
- JSON editors for complex fields

**Key principle:** The DB and API handle ALL fields already (after Phase 1+3). The UI just needs to expose them. Missing UI fields don't break anything — they just can't be configured through the admin panel (would need direct SQL).

---

## 8. VERIFICATION CHECKLIST

- [ ] All 4 providers selectable in tier and tenant limit forms
- [ ] All 16+4 feature toggles visible and toggleable
- [ ] All quota fields editable (daily, monthly, tokens, per-minute, per-hour)
- [ ] Model temperature slider works with 0-2 range
- [ ] Token usage shown in usage stats
- [ ] Suspend/unsuspend controls work
- [ ] Usage reset buttons work with confirmation
- [ ] Provider edit dialog saves changes
- [ ] `AIProvider` type matches RPC output
- [ ] `SubscriptionTier` type includes all fields
- [ ] `TenantAILimits` type includes all fields
- [ ] Channel override fields visible in platform settings tab
- [ ] Credential edit dialog works
- [ ] Cooldown status badge shows on credentials

---

## 9. UX STRUCTURE GUIDELINES — Modern, Polished, Organized

### 9.1 Available Component Library (from `components/ui/`)

Components already in the codebase that SHOULD be used:

| Component                                                   | Use For                                                                      |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `Tabs` / `TabsList` / `TabsContent`                         | Main navigation within settings pages                                        |
| `Card` / `CardHeader` / `CardContent` / `CardFooter`        | Section containers                                                           |
| `Collapsible` / `CollapsibleTrigger` / `CollapsibleContent` | Advanced settings sections (expandable)                                      |
| `Separator`                                                 | Visual dividers between setting groups                                       |
| `Tooltip`                                                   | Help text for technical fields                                               |
| `Badge`                                                     | Status indicators, tier labels, provider tags                                |
| `Progress`                                                  | Usage bars (daily, monthly, tokens)                                          |
| `Switch`                                                    | Feature toggles                                                              |
| `Slider`                                                    | Temperature controls (0-2 range)                                             |
| `Select`                                                    | Dropdowns (provider, tier, response style)                                   |
| `Input`                                                     | Numeric inputs, text fields                                                  |
| `Textarea`                                                  | System prompt, custom instructions, greeting messages                        |
| `Dialog`                                                    | Edit modals                                                                  |
| `AlertDialog`                                               | Destructive confirmations (reset, delete, suspend)                           |
| `Sheet`                                                     | Slide-out panels for complex editing (alternative to Dialog for many fields) |
| `ScrollArea`                                                | Long content in dialogs/sheets                                               |
| `Alert`                                                     | Warning/info banners (suspension, quota warnings)                            |
| `Skeleton`                                                  | Loading states                                                               |
| `Form` / `FormField` / `FormLabel` / `FormDescription`      | Form validation (with zod + react-hook-form)                                 |
| `multi-select`                                              | For allowed_channels, allowed_models arrays                                  |

### 9.2 Information Architecture — Basic → Advanced

Every settings form must follow this hierarchy:

```
Level 1: ESSENTIAL (Always visible)
  - On/off toggles, status, tier
  - Usage stats with visual progress bars
  - Primary provider selection
  - Core quotas (daily, monthly)

Level 2: STANDARD (Visible, organized in cards)
  - Rate limits, token quotas
  - Feature toggles (grouped by category)
  - Safety settings
  - Channel configuration

Level 3: ADVANCED (Collapsed by default, expand on click)
  - Model names, embedding config
  - Task-specific temperatures/tokens
  - Cache TTLs
  - Context display limits
  - Retry/failover config
  - System prompt customization
  - Duplicate detection thresholds
  - Smart context parameters
```

### 9.3 Global Settings Page — Redesigned Structure

```
┌─────────────────────────────────────────────────┐
│ 🤖 إعدادات الذكاء الاصطناعي                      │
│    إدارة الإعدادات الافتراضية للباقات والقنوات      │
├─────────────────────────────────────────────────┤
│ [باقات الاشتراك] [قنوات التواصل] [مزودي AI]      │
├─────────────────────────────────────────────────┤
│                                                 │
│ TIERS TAB:                                      │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────────┐        │
│ │ Free │ │Basic │ │ Pro  │ │Enterprise│        │
│ │ 50/d │ │200/d │ │500/d │ │    ∞     │        │
│ │1chan  │ │2chan │ │5chan │ │  6chan   │        │
│ └──────┘ └──────┘ └──────┘ └──────────┘        │
│                                                 │
│ Click → Opens Sheet (not Dialog) with:          │
│ ┌───────────────────────────────────────────┐   │
│ │ Sheet: تعديل باقة Basic                    │   │
│ │ ┌─────────────────────────────────────┐   │   │
│ │ │ Tab: حدود الاستخدام                  │   │   │
│ │ │ • رسائل يومية / شهرية / توكنات      │   │   │
│ │ │ • رسائل/دقيقة / ساعة               │   │   │
│ │ │ • حد رسائل الجهة / جلسة            │   │   │
│ │ ├─────────────────────────────────────┤   │   │
│ │ │ Tab: نموذج AI                       │   │   │
│ │ │ • المزود الأساسي (4 options)        │   │   │
│ │ │ • المزود الاحتياطي / ترتيب          │   │   │
│ │ │ • درجة الحرارة (slider)            │   │   │
│ │ │ • أقصى توكنات الرد                 │   │   │
│ │ │ ▼ إعدادات متقدمة للنموذج ─────────│   │   │
│ │ │   أسماء النماذج (gemini, groq...)  │   │   │
│ │ │   نموذج التضمين / مزود التضمين     │   │   │
│ │ │   حرارة التصنيف / التلخيص / التحليل │   │   │
│ │ │   توكنات التصنيف / التلخيص / التحليل│   │   │
│ │ ├─────────────────────────────────────┤   │   │
│ │ │ Tab: الميزات                        │   │   │
│ │ │ ── أساسيات ──                      │   │   │
│ │ │ ◉ قاعدة المعرفة  ◉ إنشاء التذاكر  │   │   │
│ │ │ ◉ التحويل للبشر  ◉ كشف التكرار    │   │   │
│ │ │ ── معالجة ذكية ──                   │   │   │
│ │ │ ◉ استخراج الكيانات ◉ حالة المحادثة │   │   │
│ │ │ ◉ تحسين المشكلة  ◉ ملخص المحادثة  │   │   │
│ │ │ ── متقدمة ──                       │   │   │
│ │ │ ◉ السياق الذكي   ◉ تصنيف النية    │   │   │
│ │ │ ◉ Few-Shot       ◉ مخرجات منظمة   │   │   │
│ │ │ ── سياق ──                         │   │   │
│ │ │ ◉ فئات          ◉ خدمات           │   │   │
│ │ │ ◉ منتجات        ◉ مناطق           │   │   │
│ │ │ ◉ ملف العميل    ◉ ساعات العمل     │   │   │
│ │ ├─────────────────────────────────────┤   │   │
│ │ │ Tab: الأمان والقنوات                │   │   │
│ │ │ • تصفية المحتوى                    │   │   │
│ │ │ • تصعيد بعد X دورات               │   │   │
│ │ │ • تصعيد عند مشاعر سلبية            │   │   │
│ │ │ • القنوات المسموحة (multi-select)  │   │   │
│ │ ├─────────────────────────────────────┤   │   │
│ │ │ Tab: متقدم                         │   │   │
│ │ │ ▼ السياق والتاريخ ─────────────── │   │   │
│ │ │ ▼ إعدادات ذاكرة التخزين المؤقت ── │   │   │
│ │ │ ▼ إعادة المحاولة والتعافي ──────── │   │   │
│ │ │ ▼ كشف التكرار ───────────────────  │   │   │
│ │ │ ▼ حدود عرض السياق ──────────────  │   │   │
│ │ │ ▼ تخصيص النظام ─────────────────  │   │   │
│ │ └─────────────────────────────────────┘   │   │
│ │ [إلغاء] [إعادة للافتراضي] [حفظ التغييرات]│   │
│ └───────────────────────────────────────────┘   │
│                                                 │
│ CHANNELS TAB: (same as current + missing fields)│
│ PROVIDERS TAB: (add edit capability)            │
└─────────────────────────────────────────────────┘
```

### 9.4 Tenant AI Limits Tab — Redesigned Structure

```
┌─────────────────────────────────────────────────┐
│ ⚡ حدود الذكاء الاصطناعي                         │
│    الباقة: [Basic]  [إعادة للباقة] [حفظ التغييرات]│
├─────────────────────────────────────────────────┤
│                                                 │
│ ══ لوحة الاستخدام (4 cards) ══                   │
│ ┌────────┐ ┌────────┐ ┌────────┐ ┌────────┐    │
│ │📨 اليوم │ │📊 الشهر │ │🧠 التوكن│ │🎫 التذاكر│    │
│ │ 45/200 │ │1.2K/5K │ │50K/500K│ │ 12 تذكرة│    │
│ │ ████░░ │ │ ██░░░░ │ │ █░░░░░ │ │ 3 تصعيد │    │
│ │[إعادة] │ │[إعادة] │ │        │ │         │    │
│ └────────┘ └────────┘ └────────┘ └────────┘    │
│                                                 │
│ ⚠️ Alert: AI معلق حتى 2026-04-01               │
│    السبب: تجاوز الحصة     [إلغاء التعليق]       │
│                                                 │
│ ══ الإعدادات الأساسية ══                         │
│ ┌───────────────────┐ ┌───────────────────┐     │
│ │ حدود الاستخدام     │ │ إعدادات النموذج    │     │
│ │ • رسائل يومية     │ │ • مزود AI (4خيارات)│     │
│ │ • رسائل شهرية     │ │ • المزود الاحتياطي │     │
│ │ • توكنات شهرية    │ │ • الحرارة (slider) │     │
│ │ • رسائل/دقيقة    │ │ • أقصى توكنات     │     │
│ │ • رسائل/ساعة     │ │ • تفعيل/إيقاف AI  │     │
│ └───────────────────┘ └───────────────────┘     │
│                                                 │
│ ┌───────────────────┐ ┌───────────────────┐     │
│ │ الأمان والتصعيد    │ │ الميزات الأساسية   │     │
│ │ • تصفية المحتوى   │ │ ◉ قاعدة المعرفة   │     │
│ │ • تصعيد تلقائي    │ │ ◉ إنشاء التذاكر   │     │
│ │ • تصعيد سلبي      │ │ ◉ التحويل للبشر   │     │
│ └───────────────────┘ │ ◉ كشف التكرار    │     │
│                       │ ◉ استخراج الكيانات │     │
│                       │ ◉ ملخص المحادثة   │     │
│                       │ ... (all 20 toggles)│     │
│                       └───────────────────┘     │
│                                                 │
│ ▼ إعدادات متقدمة ──────────────────────────── │
│   (Collapsible — closed by default)             │
│   ┌─────────────────────────────────────────┐   │
│   │ أسماء النماذج                            │   │
│   │ gemini: [gemini-2.0-flash        ]      │   │
│   │ groq:   [llama-3.3-70b-versatile ]      │   │
│   │ openai: [gpt-4o-mini             ]      │   │
│   │ anthropic: [claude-3-haiku...     ]     │   │
│   ├─────────────────────────────────────────┤   │
│   │ حرارة المهام                            │   │
│   │ تصنيف: [0.1] تلخيص: [0.3] تحليل: [0.2]│   │
│   ├─────────────────────────────────────────┤   │
│   │ إعدادات السياق                          │   │
│   │ • أقصى رسائل تاريخ     [20]            │   │
│   │ • أقصى حروف سياق       [32000]         │   │
│   │ • رسائل حديثة للاحتفاظ [6]             │   │
│   ├─────────────────────────────────────────┤   │
│   │ ذاكرة التخزين المؤقت (Cache TTLs)       │   │
│   │ ملخص: [5 دقائق] فئات: [15 دقيقة]       │   │
│   │ ... (all 13 TTLs)                       │   │
│   ├─────────────────────────────────────────┤   │
│   │ كشف التكرار                             │   │
│   │ ساعات البحث: [24] حد التشابه: [0.4]    │   │
│   │ حد الحظر: [0.6]  ساعات الحظر: [2]      │   │
│   ├─────────────────────────────────────────┤   │
│   │ تخصيص النظام                            │   │
│   │ [Textarea: base_system_prompt_override] │   │
│   │ لغة: [auto ▼]                           │   │
│   └─────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

### 9.5 UX Patterns to Follow

**Pattern 1: Grouped Feature Toggles**
Group toggles by category with visual separators and Arabic section headers:

```tsx
<div className="space-y-4">
  <div>
    <h4 className="text-sm font-medium text-muted-foreground mb-3">
      الأساسيات
    </h4>
    <div className="space-y-2">{/* toggle items */}</div>
  </div>
  <Separator />
  <div>
    <h4 className="text-sm font-medium text-muted-foreground mb-3">
      المعالجة الذكية
    </h4>
    <div className="space-y-2">{/* toggle items */}</div>
  </div>
</div>
```

**Pattern 2: Collapsible Advanced Section**

```tsx
<Collapsible>
  <CollapsibleTrigger asChild>
    <Button variant="ghost" className="w-full justify-between">
      <span className="flex items-center gap-2">
        <Settings2 className="h-4 w-4" />
        إعدادات متقدمة
      </span>
      <ChevronDown className="h-4 w-4" />
    </Button>
  </CollapsibleTrigger>
  <CollapsibleContent className="space-y-4 pt-4">
    {/* Advanced fields */}
  </CollapsibleContent>
</Collapsible>
```

**Pattern 3: Slider with Value Display + Tooltip**

```tsx
<div className="grid gap-2">
  <div className="flex items-center justify-between">
    <Label className="flex items-center gap-2">
      درجة الحرارة
      <Tooltip>
        <TooltipTrigger>
          <HelpCircle className="h-3 w-3" />
        </TooltipTrigger>
        <TooltipContent>0 = حتمي ودقيق، 2 = إبداعي ومتنوع</TooltipContent>
      </Tooltip>
    </Label>
    <span className="text-sm font-mono text-muted-foreground">{value}</span>
  </div>
  <Slider
    min={0}
    max={2}
    step={0.05}
    value={[value]}
    onValueChange={([v]) => onChange(v)}
  />
</div>
```

**Pattern 4: Usage Card with Progress + Reset**

```tsx
<Card>
  <CardHeader className="pb-2">
    <div className="flex items-center justify-between">
      <CardTitle className="text-sm font-medium flex items-center gap-2">
        <MessageSquare className="h-4 w-4" />
        رسائل اليوم
      </CardTitle>
      {canEdit && (
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          onClick={handleResetDaily}
        >
          <RotateCcw className="h-3 w-3" />
        </Button>
      )}
    </div>
  </CardHeader>
  <CardContent>
    <div className="text-2xl font-bold">
      {usage.messagesToday}
      {limit && (
        <span className="text-sm font-normal text-muted-foreground">
          /{limit}
        </span>
      )}
    </div>
    {limit && <Progress value={percent} className="mt-2 h-2" />}
    {percent > 80 && (
      <p className="text-xs text-amber-600 mt-1">اقتراب من الحد</p>
    )}
  </CardContent>
</Card>
```

**Pattern 5: Suspension Alert with Actions**

```tsx
{
  limits.suspendedUntil && new Date(limits.suspendedUntil) > new Date() && (
    <Alert variant="destructive">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>الذكاء الاصطناعي معلق</AlertTitle>
      <AlertDescription className="flex items-center justify-between">
        <div>
          <p>
            معلق حتى:{" "}
            {format(new Date(limits.suspendedUntil), "PPp", { locale: ar })}
          </p>
          {limits.suspensionReason && <p>السبب: {limits.suspensionReason}</p>}
        </div>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={handleUnsuspend}>
            إلغاء التعليق
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
```

**Pattern 6: Confirmation Dialog for Destructive Actions**

```tsx
<AlertDialog>
  <AlertDialogTrigger asChild>
    <Button variant="destructive" size="sm">
      تعليق AI
    </Button>
  </AlertDialogTrigger>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>تعليق الذكاء الاصطناعي</AlertDialogTitle>
      <AlertDialogDescription>
        سيتم إيقاف جميع ردود AI لهذا المستأجر. هل أنت متأكد؟
      </AlertDialogDescription>
    </AlertDialogHeader>
    {/* Date picker + reason input */}
    <AlertDialogFooter>
      <AlertDialogCancel>إلغاء</AlertDialogCancel>
      <AlertDialogAction className="bg-red-600">تعليق</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

**Pattern 7: Sheet for Complex Editing (Instead of Dialog)**
For the tier edit with 70+ fields, use `Sheet` instead of `Dialog`:

```tsx
<Sheet>
  <SheetTrigger asChild>
    <Card className="cursor-pointer hover:border-primary">...</Card>
  </SheetTrigger>
  <SheetContent side="left" className="w-[600px] sm:w-[700px]">
    <ScrollArea className="h-full pr-4">
      <SheetHeader>
        <SheetTitle>تعديل باقة {tier.name}</SheetTitle>
      </SheetHeader>
      <Tabs defaultValue="quotas">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="quotas">الحدود</TabsTrigger>
          <TabsTrigger value="model">النموذج</TabsTrigger>
          <TabsTrigger value="features">الميزات</TabsTrigger>
          <TabsTrigger value="safety">الأمان</TabsTrigger>
          <TabsTrigger value="advanced">متقدم</TabsTrigger>
        </TabsList>
        {/* Tab contents */}
      </Tabs>
    </ScrollArea>
  </SheetContent>
</Sheet>
```

**Pattern 8: Dirty State Indicator + Unsaved Changes Warning**

```tsx
{
  hasChanges && (
    <div className="sticky bottom-0 bg-background/95 backdrop-blur border-t p-4 flex items-center justify-between">
      <p className="text-sm text-muted-foreground flex items-center gap-2">
        <div className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
        لديك تغييرات غير محفوظة
      </p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={handleDiscard}>
          تجاهل
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
          حفظ التغييرات
        </Button>
      </div>
    </div>
  );
}
```

### 9.6 Visual Feedback Requirements

| Action            | Feedback                                    |
| ----------------- | ------------------------------------------- |
| Save success      | Toast with green check + Arabic message     |
| Save error        | Toast destructive variant with error detail |
| Feature toggle    | Optimistic update + revert on error         |
| Reset to defaults | Confirmation dialog first, then toast       |
| Suspend AI        | Confirmation dialog with reason input       |
| Usage reset       | Confirmation dialog, then refresh stats     |
| Quota approaching | Amber progress bar + warning text at >80%   |
| Quota exceeded    | Red progress bar + destructive alert        |
| AI disabled       | Gray overlay on entire tab + alert banner   |
| Loading           | Skeleton components (not just spinner)      |
| Empty state       | Icon + message + action button              |

### 9.7 RTL / Arabic Considerations

- All text is already RTL (Arabic) ✅
- Labels use Arabic throughout ✅
- `dir="rtl"` on textareas for Arabic content ✅
- Icon placement: icons go on the LEFT of Arabic text (using `ml-2` not `mr-2`) ✅
- Number inputs stay LTR (numbers are universal) ✅
- Model names stay LTR with `font-mono` ✅

### 9.8 Additional Findings from Final Check

**Finding 1: Tenant Tab Registration Missing Permission Gates**

The tenant detail page mounts AI tabs at lines 350-367 WITHOUT checking if the admin has the corresponding permissions. The tabs are lazy-loaded but shown to everyone. The tabs themselves check `canEdit` internally, but the TAB TRIGGERS should be hidden for users without view permission.

**Finding 2: No Loading Skeletons**

Current tabs use a simple `<Loader2 className="animate-spin" />` for loading. Should use proper `Skeleton` components matching the card layout for a polished feel.

**Finding 3: No Form Validation**

None of the AI settings forms use `react-hook-form` + `zod` for validation, unlike `ticket-settings-tab.tsx` which does. For a polished implementation, all forms should have proper validation with inline error messages.

**Finding 4: Provider Edit Dialog Missing from Global Page**

The Providers tab is completely read-only. After Phase 3 adds the PUT route, the UI needs an edit capability — either click-to-edit on each provider card, or an edit icon that opens a dialog.
