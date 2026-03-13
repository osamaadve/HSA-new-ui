# Broadcast System Gap Analysis & Implementation Plan

## Executive Summary

This document analyzes the broadcast creation flow and identifies gaps, inconsistencies, and loose ends in handling various edge case scenarios. The analysis covers:

- Channel-specific contact lists
- Multi-platform contacts
- Disabled/unconfigured messaging channels
- Additional edge cases discovered during review

---

## Current System Architecture Overview

### Components Analyzed

| Component            | Path                                           | Purpose                         |
| -------------------- | ---------------------------------------------- | ------------------------------- |
| Broadcast API        | `apps/admin/app/api/broadcasts/`               | Create, list, manage broadcasts |
| Broadcast Sender     | `supabase/functions/broadcast-sender/`         | Process & send messages         |
| Broadcast Webhook    | `supabase/functions/broadcast-webhook/`        | Handle delivery status updates  |
| Broadcast AI Enhance | `supabase/functions/broadcast-ai-enhance/`     | AI message generation           |
| Contact Lists API    | `apps/admin/app/api/contact-lists/`            | Manage contact lists            |
| Social Contacts API  | `apps/admin/app/api/manager/social-contacts/`  | Unified contact management      |
| WhatsApp Templates   | `supabase/functions/whatsapp-template-sync/`   | Sync Meta templates             |
| Manager UI           | `apps/admin/app/(manager)/manager-broadcasts/` | UI for broadcast creation       |

---

## Scenario Analysis

### Scenario 1: Contact List Supports Only Specific Channel

**Current Behavior:**

- Contact lists store channel-specific IDs: `whatsapp_contact_id`, `messenger_contact_id`, `instagram_contact_id`, `telegram_contact_id`
- When importing social contacts, only the source platform's contact ID is populated
- During broadcast, if a recipient lacks the channel-specific ID, the send fails with "No phone number" or "No X contact"

**Gaps Identified:**

| #   | Gap                                                                                   | Severity | Impact                                                                                   |
| --- | ------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------- |
| 1.1 | **No UI warning when selected channels don't match list members' available channels** | HIGH     | Manager selects WhatsApp+Messenger but list only has WhatsApp contacts → silent failures |
| 1.2 | **Preview API doesn't show per-channel availability breakdown**                       | MEDIUM   | Manager can't see how many contacts support each selected channel                        |
| 1.3 | **No validation at broadcast creation time**                                          | HIGH     | Broadcast created with incompatible channel/list combination proceeds                    |
| 1.4 | **Contact list doesn't expose "supported channels" metadata**                         | MEDIUM   | No way to filter lists by channel compatibility                                          |

**Recommended Fixes:**

```typescript
// 1. Add channel availability to contact list model
interface ContactList {
  id: string;
  name: string;
  contact_count: number;
  // NEW: Per-channel counts
  channel_availability: {
    whatsapp: number;
    messenger: number;
    instagram: number;
    telegram: number;
    email: number;
  };
}
```

```sql
-- 2. Update get_contact_lists RPC to include channel availability
CREATE OR REPLACE FUNCTION template.get_contact_lists_with_channels(
    p_include_inactive boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    name varchar,
    contact_count integer,
    whatsapp_count integer,
    messenger_count integer,
    instagram_count integer,
    telegram_count integer,
    email_count integer,
    -- ...other fields
)
```

```typescript
// 3. Add validation in new broadcast page (step 1 - audience selection)
const validateChannelCompatibility = () => {
  const selectedList = contactLists.find((l) => l.id === draft.list_id);
  if (!selectedList) return;

  const warnings: string[] = [];
  for (const channel of draft.channels) {
    const count = selectedList.channel_availability[channel] || 0;
    if (count === 0) {
      warnings.push(
        `⚠️ القائمة لا تحتوي على جهات اتصال ${CHANNEL_LABELS[channel]}`,
      );
    } else if (count < selectedList.contact_count) {
      warnings.push(
        `${count} فقط من ${selectedList.contact_count} يدعمون ${CHANNEL_LABELS[channel]}`,
      );
    }
  }
  return warnings;
};
```

---

### Scenario 2: Contact List Has Multi-Platform Contacts

**Current Behavior:**

- `contact_list_members` table supports multiple platform IDs per member
- When importing via `import-social`, only the source platform's ID is populated
- Broadcast sender tries ALL selected channels for each recipient
- Partial success counted as "sent" (at least one channel worked)

**Gaps Identified:**

| #   | Gap                                                        | Severity | Impact                                                                                         |
| --- | ---------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------- |
| 2.1 | **No cross-platform contact linking/resolution**           | HIGH     | Same person on WhatsApp+Messenger appears as separate contacts, can receive duplicate messages |
| 2.2 | **No deduplication based on phone/email across platforms** | HIGH     | Importing WhatsApp then Messenger creates duplicate members                                    |
| 2.3 | **Missing "primary channel" preference per contact**       | MEDIUM   | Can't specify preferred delivery channel per recipient                                         |
| 2.4 | **No fallback channel logic**                              | LOW      | If WhatsApp fails, system doesn't auto-try Messenger                                           |

**Recommended Fixes:**

```sql
-- 1. Add deduplication on import - modify import_selected_social_contacts
-- Check if phone_number or email already exists, update platform ID instead of inserting
CREATE OR REPLACE FUNCTION template.import_selected_social_contacts(
    p_list_id uuid,
    p_contacts jsonb
)
RETURNS TABLE(added_count integer, skipped_count integer, updated_count integer, total_in_list integer)
-- Add logic to UPDATE existing member with additional platform IDs
```

```typescript
// 2. Add contact merging UI in contact list member view
// Allow manager to link WhatsApp contact with existing Messenger contact
interface ContactMergeRequest {
  primary_member_id: string;
  secondary_member_id: string;
  // Merges platform IDs and removes secondary
}
```

```typescript
// 3. Add channel priority configuration per broadcast
interface BroadcastDraft {
  // ...existing fields
  channel_priority: string[]; // e.g., ["whatsapp", "messenger", "email"]
  fallback_enabled: boolean; // Try next channel if primary fails
}
```

---

### Scenario 3: Channel Disabled/Not Configured

**Current Behavior:**

- `broadcast-sender` calls channel-specific send functions
- `sendViaWhatsApp`: Checks `recipient.phone_number`, calls `whatsapp-send`
- `sendViaMessenger/Instagram`: Checks contact ID, calls respective send functions
- `sendViaEmail`: Checks `email_config.is_enabled` via `get_email_config` RPC
- **WhatsApp/Messenger/Instagram/Telegram have NO channel enablement check**

**Gaps Identified:**

| #   | Gap                                                               | Severity | Impact                                                                               |
| --- | ----------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------ |
| 3.1 | **No channel configuration check before sending**                 | CRITICAL | WhatsApp not configured → API call fails with cryptic error instead of clear message |
| 3.2 | **UI doesn't show which channels are actually configured**        | HIGH     | Manager selects Telegram but it's not set up → broadcast fails                       |
| 3.3 | **No pre-flight validation at broadcast start**                   | HIGH     | Broadcast starts, then fails immediately on first send                               |
| 3.4 | **Missing `is_enabled` check for social channels**                | CRITICAL | Only email has enablement check; others send blindly                                 |
| 3.5 | **Channel selector shows all channels, not just configured ones** | MEDIUM   | Misleading UX                                                                        |

**Recommended Fixes:**

```typescript
// 1. Create channel availability API endpoint
// GET /api/manager/messaging-channels/status
export interface ChannelStatus {
  channel: string;
  is_configured: boolean;
  is_enabled: boolean;
  provider_type?: string; // 'meta_cloud' | 'waha' etc.
  error?: string;
}

export async function GET() {
  const channels: ChannelStatus[] = [];

  // Check WhatsApp
  const waConfig = await supabase.rpc("get_whatsapp_config", { p_tenant_id });
  channels.push({
    channel: "whatsapp",
    is_configured: !!waConfig?.[0],
    is_enabled: waConfig?.[0]?.is_enabled ?? false,
    provider_type: waConfig?.[0]?.provider_type,
  });

  // Check Messenger
  const msgConfig = await supabase.rpc("get_messenger_config", { p_tenant_id });
  // ... similar for each channel

  return channels;
}
```

```typescript
// 2. Update broadcast creation UI to fetch and display channel status
const [channelStatus, setChannelStatus] = useState<ChannelStatus[]>([])

useEffect(() => {
  fetch('/api/manager/messaging-channels/status')
    .then(r => r.json())
    .then(data => setChannelStatus(data.channels))
}, [])

// In channel selector:
{CHANNELS.map((channel) => {
  const status = channelStatus.find(c => c.channel === channel.id)
  const disabled = !status?.is_configured || !status?.is_enabled

  return (
    <label className={cn(disabled && "opacity-50 cursor-not-allowed")}>
      <Checkbox disabled={disabled} />
      <span>{channel.label}</span>
      {!status?.is_configured && <Badge variant="destructive">غير مُهيأ</Badge>}
      {status?.is_configured && !status?.is_enabled && <Badge variant="outline">معطل</Badge>}
    </label>
  )
})}
```

```typescript
// 3. Add pre-flight check in broadcast-sender before processing
async function validateChannelConfigurations(
  supabase: SupabaseClient,
  tenantId: string,
  channels: string[],
): Promise<{ valid: boolean; errors: string[] }> {
  const errors: string[] = [];

  for (const channel of channels) {
    if (channel === "whatsapp") {
      const { data } = await supabase.rpc("get_whatsapp_config", {
        p_tenant_id: tenantId,
      });
      if (!data?.[0] || !data[0].is_enabled) {
        errors.push("WhatsApp is not configured or disabled");
      }
    }
    // ... check other channels
  }

  return { valid: errors.length === 0, errors };
}
```

---

### Scenario 4: WhatsApp Template Required but Not Selected

**Current Behavior:**

- `sendViaWhatsApp` checks messaging window via `checkContactWindowOpen`
- If window closed AND no template configured → recipient skipped with error
- UI shows warning about template requirement

**Gaps Identified:**

| #   | Gap                                                                  | Severity | Impact                                      |
| --- | -------------------------------------------------------------------- | -------- | ------------------------------------------- |
| 4.1 | **Preview doesn't pre-calculate how many recipients need templates** | MEDIUM   | Manager surprised by high skip rate         |
| 4.2 | **No template selection enforcement based on preview**               | LOW      | Could auto-require template if >50% need it |
| 4.3 | **Template validation happens only in UI, not API**                  | MEDIUM   | API accepts broadcast with invalid template |

**Current Mitigations Already Present:**

- ✅ Preview API shows `window_open` vs `window_closed` counts
- ✅ UI warns about skipping recipients without template
- ✅ Template compatibility validation with `validateTemplateCompatibility()`

**Recommended Enhancements:**

```typescript
// 1. Add server-side template validation in create_broadcast API
if (channels.includes("whatsapp") && !message_template_id) {
  // Fetch preview to check window state
  const preview = await supabase.rpc("preview_broadcast_recipients", {
    p_tenant_id,
    p_list_id,
    p_channels: ["whatsapp"],
  });

  const closedCount = preview.filter((r) => !r.window_open).length;
  if (closedCount > 0) {
    return NextResponse.json({
      warning: `${closedCount} recipients require WhatsApp template (outside 24h window)`,
      requires_confirmation: true,
    });
  }
}
```

---

### Scenario 5: Empty Contact List / All Contacts Unsubscribed

**Current Behavior:**

- `start_broadcast` RPC populates recipients from `contact_list_members WHERE is_subscribed = true`
- If count is 0, broadcast still starts with `total_recipients = 0`
- Immediately completes with 0 sent

**Gaps Identified:**

| #   | Gap                                                            | Severity | Impact                         |
| --- | -------------------------------------------------------------- | -------- | ------------------------------ |
| 5.1 | **No validation preventing 0-recipient broadcast**             | MEDIUM   | Wasted effort, confusing stats |
| 5.2 | **UI doesn't warn if selected list has 0 subscribed contacts** | MEDIUM   | Silent failure                 |

**Recommended Fixes:**

```sql
-- 1. Modify start_broadcast to fail gracefully
IF v_count = 0 THEN
    RETURN QUERY SELECT false, 'No subscribed contacts in list'::text, 0;
    RETURN;
END IF;
```

```typescript
// 2. UI validation in step 0
if (selectedList && selectedList.contact_count === 0) {
  toast({ variant: "destructive", title: "القائمة فارغة" });
  return false;
}
```

---

### Scenario 6: Rate Limits Exceeded During Broadcast

**Current Behavior:**

- `messages_per_second` setting controls delay between sends
- No handling for provider-level rate limit errors (429)
- Failed sends increment `failed_count`

**Gaps Identified:**

| #   | Gap                                             | Severity | Impact                          |
| --- | ----------------------------------------------- | -------- | ------------------------------- |
| 6.1 | **No exponential backoff on rate limit errors** | HIGH     | Continuous failures waste quota |
| 6.2 | **No auto-pause on excessive failures**         | MEDIUM   | Broadcast continues failing     |
| 6.3 | **No retry queue for rate-limited messages**    | MEDIUM   | Messages lost to rate limits    |

**Recommended Fixes:**

```typescript
// 1. Add rate limit detection and backoff
async function sendViaWhatsApp(...): Promise<ChannelResult> {
  const response = await fetch(...)

  if (response.status === 429) {
    const retryAfter = parseInt(response.headers.get('Retry-After') || '60')
    console.log(`[Broadcast] Rate limited, backing off ${retryAfter}s`)
    await sleep(retryAfter * 1000)

    // Mark as skipped with retry flag instead of failed
    return {
      channel: 'whatsapp',
      success: false,
      skipped: true,
      error: `Rate limited - will retry`,
      retry_after: retryAfter
    }
  }
}
```

```typescript
// 2. Auto-pause on failure threshold
const FAILURE_THRESHOLD = 10 // Consecutive failures

let consecutiveFailures = 0
for (const recipient of recipients) {
  const results = await sendToRecipient(...)

  if (results.every(r => !r.success && !r.skipped)) {
    consecutiveFailures++
    if (consecutiveFailures >= FAILURE_THRESHOLD) {
      console.log(`[Broadcast] Auto-pausing due to ${consecutiveFailures} consecutive failures`)
      await supabase.rpc('pause_broadcast', { p_tenant_id, p_broadcast_id })
      break
    }
  } else {
    consecutiveFailures = 0
  }
}
```

---

### Scenario 7: Broadcast Created but Channel Config Changes Mid-Send

**Current Behavior:**

- Channel config fetched at send time per-recipient
- If config disabled mid-broadcast, subsequent sends fail

**Gaps Identified:**

| #   | Gap                                                      | Severity | Impact                                      |
| --- | -------------------------------------------------------- | -------- | ------------------------------------------- |
| 7.1 | **No channel config snapshot at broadcast start**        | LOW      | Config change affects in-progress broadcast |
| 7.2 | **No notification to manager of mid-broadcast failures** | MEDIUM   | Silent degradation                          |

**Recommendation:** This is acceptable behavior - real-time config checking is correct. Add logging/notification for config-related failures.

---

### Scenario 8: Duplicate Broadcasts to Same Recipient

**Current Behavior:**

- No deduplication across broadcasts
- Same contact can receive multiple campaigns
- No frequency capping

**Gaps Identified:**

| #   | Gap                                       | Severity | Impact                           |
| --- | ----------------------------------------- | -------- | -------------------------------- |
| 8.1 | **No frequency capping per contact**      | MEDIUM   | Contact fatigue, spam complaints |
| 8.2 | **No "exclude recent recipients" option** | LOW      | Can't easily avoid re-targeting  |
| 8.3 | **No cross-broadcast dedup warning**      | LOW      | Manager unaware of overlap       |

**Recommended Enhancement:**

```sql
-- Add contact_broadcast_history tracking
CREATE TABLE template.contact_broadcast_history (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contact_identifier text NOT NULL, -- phone or email
    broadcast_id uuid REFERENCES template.broadcasts(id),
    channel text,
    sent_at timestamp with time zone DEFAULT now()
);

CREATE INDEX idx_contact_broadcast_history_contact
    ON template.contact_broadcast_history(contact_identifier, sent_at DESC);
```

```typescript
// Add frequency cap option to broadcast creation
interface BroadcastDraft {
  // ...existing
  exclude_contacted_within_days?: number; // Don't message contacts reached in last N days
}
```

---

## Additional Issues Discovered

### Issue A: Missing Tenant Context Validation

**Location:** Multiple RPC calls in broadcast-sender
**Problem:** RPC calls pass `p_tenant_id` but don't validate tenant is active
**Risk:** Inactive tenant broadcasts could still process

**Fix:** Add `AND status = 'active'` check in tenant lookup or use `get_active_tenant()` wrapper.

---

### Issue B: Template Language Mismatch Handling

**Location:** `broadcast-sender/index.ts` lines 813-843
**Problem:** Falls back to 'ar' if template lookup fails, may cause Meta API error
**Current Mitigation:** Secondary lookup tries all languages

**Enhancement:** Cache template details at broadcast creation time instead of lookup per-send.

---

### Issue C: Chat Message Storage Failures Silent

**Location:** `broadcast-sender/index.ts` lines 580-593
**Problem:** `storeBroadcastMessage` failure is caught but doesn't affect send status
**Risk:** Chat history incomplete but manager unaware

**Enhancement:** Add `chat_storage_failed` flag to recipient status for reporting.

---

### Issue D: No Webhook Tenant Routing for Multi-Tenant

**Location:** `broadcast-webhook/index.ts` lines 363-379
**Problem:** Without `tenant_id` in webhook, system scans ALL tenants
**Risk:** Performance issue with many tenants; potential cross-tenant updates

**Fix:** Ensure webhooks always include tenant context in callback URL.

---

## Implementation Priority Matrix

| Priority      | Item                                            | Effort | Impact |
| ------------- | ----------------------------------------------- | ------ | ------ |
| P0 - Critical | 3.1 Channel configuration check before sending  | M      | HIGH   |
| P0 - Critical | 3.4 Add `is_enabled` check for all channels     | S      | HIGH   |
| P1 - High     | 1.1 UI warning for channel/list incompatibility | M      | HIGH   |
| P1 - High     | 3.2 Show configured channels in UI              | S      | HIGH   |
| P1 - High     | 5.1 Prevent 0-recipient broadcast               | S      | MEDIUM |
| P2 - Medium   | 1.2 Per-channel availability in preview         | M      | MEDIUM |
| P2 - Medium   | 2.1 Cross-platform contact linking              | L      | HIGH   |
| P2 - Medium   | 6.1 Rate limit backoff                          | M      | MEDIUM |
| P3 - Low      | 2.4 Fallback channel logic                      | L      | LOW    |
| P3 - Low      | 8.1 Frequency capping                           | L      | MEDIUM |

**Effort Key:** S = Small (<2 hours), M = Medium (2-8 hours), L = Large (>8 hours)

---

## Implementation Phases

### Phase 1: Critical Fixes (Week 1)

1. **Add channel configuration check API**
   - Create `/api/manager/messaging-channels/status`
   - Return `is_configured`, `is_enabled` per channel
2. **Update broadcast-sender pre-flight**
   - Validate all selected channels are configured before processing
   - Log clear error and mark broadcast failed if not
3. **Update UI channel selector**
   - Fetch channel status on load
   - Disable unconfigured channels
   - Show clear badges

### Phase 2: Validation Improvements (Week 2)

4. **Add channel availability to contact lists**
   - Modify `get_contact_lists` RPC
   - Update UI to show per-channel counts
5. **Add compatibility warnings**
   - Warn when list doesn't have contacts for selected channel
   - Show preview summary before step 3
6. **Prevent empty broadcasts**
   - Validate contact count > 0 at creation
   - Fail `start_broadcast` if 0 recipients

### Phase 3: Resilience (Week 3)

7. **Rate limit handling**
   - Detect 429 responses
   - Implement exponential backoff
   - Auto-pause on threshold
8. **Error reporting**
   - Track consecutive failure counts
   - Send notification on auto-pause
   - Add failure reason analytics

### Phase 4: Advanced Features (Week 4+)

9. **Contact deduplication**
   - Merge logic for cross-platform contacts
   - UI for manual linking
10. **Frequency capping**
    - Track broadcast history per contact
    - Add exclusion option to broadcast creation

---

## Files to Modify

| File                                                                      | Changes                                        |
| ------------------------------------------------------------------------- | ---------------------------------------------- |
| `apps/admin/app/api/manager/messaging-channels/status/route.ts`           | NEW - Channel status endpoint                  |
| `supabase/functions/broadcast-sender/index.ts`                            | Add pre-flight validation, rate limit handling |
| `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`                | Channel status display, validation warnings    |
| `supabase/migrations/templates/create_mass_messaging_tables_and_rpcs.sql` | Add channel_availability to contact_lists      |
| `apps/admin/app/api/contact-lists/route.ts`                               | Return channel availability                    |
| `apps/admin/app/api/broadcasts/preview-recipients/route.ts`               | Enhanced preview data                          |

---

## Implementation Status

### ✅ Completed (Phase 1–4)

| #   | Item                                                               | Files Changed                                                                         |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| ✅  | Channel status API endpoint                                        | `apps/admin/app/api/manager/messaging-channels/status/route.ts` (NEW)                 |
| ✅  | Pre-flight channel validation in broadcast-sender                  | `supabase/functions/broadcast-sender/index.ts`                                        |
| ✅  | `is_enabled` check for ALL channels (WA, Messenger, IG, TG, Email) | `supabase/functions/broadcast-sender/index.ts`                                        |
| ✅  | UI channel selector: disabled/unconfigured badges                  | `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`                            |
| ✅  | Contact list channel availability counts (new RPC)                 | `supabase/migrations/20260313_broadcast_channel_validation_and_list_availability.sql` |
| ✅  | Contact lists API returns channel counts                           | `apps/admin/app/api/contact-lists/route.ts`                                           |
| ✅  | UI channel/list compatibility warnings                             | `apps/admin/app/(manager)/manager-broadcasts/new/page.tsx`                            |
| ✅  | Prevent 0-recipient broadcasts (SQL + API)                         | Migration SQL + `apps/admin/app/api/broadcasts/route.ts`                              |
| ✅  | Rate limit detection + exponential backoff                         | `supabase/functions/broadcast-sender/index.ts`                                        |
| ✅  | Auto-pause on 10 consecutive failures                              | `supabase/functions/broadcast-sender/index.ts`                                        |
| ✅  | Server-side channel config validation on create                    | `apps/admin/app/api/broadcasts/route.ts`                                              |
| ✅  | Template language cached at creation time                          | Migration SQL + API + broadcast-sender                                                |
| ✅  | `broadcast_id` in all channel send payloads                        | `supabase/functions/broadcast-sender/index.ts`                                        |

### ✅ Completed (Phase 5 — Dedup, Frequency Capping, Chat Tracking)

| #   | Item                                                                     | Files Changed                                                                    |
| --- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| ✅  | `sync_contacts_to_list` merge platform IDs on conflict (was skip)        | `supabase/migrations/20260313_broadcast_contact_dedup_and_frequency_capping.sql` |
| ✅  | `import_selected_social_contacts` merge platform IDs (template + tenant) | Same migration                                                                   |
| ✅  | `broadcast_contact_history` table for frequency capping                  | Same migration                                                                   |
| ✅  | `record_broadcast_send` RPC — records each send per contact              | Same migration + `supabase/functions/broadcast-sender/index.ts`                  |
| ✅  | `check_contact_frequency` RPC — check if contact was recently messaged   | Same migration                                                                   |
| ✅  | `get_broadcast_recipients_with_frequency_filter` RPC — batch with filter | Same migration                                                                   |
| ✅  | `chat_storage_failed` flag on `broadcast_recipients`                     | Same migration + `supabase/functions/broadcast-sender/index.ts`                  |

---

## Testing Checklist

- [ ] Create broadcast with unconfigured channel → Should block/warn
- [ ] Create broadcast with disabled channel → Should show disabled badge
- [ ] Select list with only WhatsApp contacts, choose Messenger → Should warn
- [ ] Start broadcast with 0 subscribed contacts → Should fail gracefully
- [ ] Broadcast with rate limit exceeded → Should backoff and retry
- [ ] Multi-platform contact receives single message → Should dedupe
- [ ] Template required but not selected → Should show skip count in preview
- [ ] All channels fail config check → Broadcast marked as failed
- [ ] 10 consecutive send failures → Broadcast auto-paused
- [ ] Template language saved at creation → No per-send DB lookup

---

## Conclusion

The broadcast system has been significantly hardened with 13 implemented fixes covering channel configuration validation, list/channel compatibility, resilience (rate limiting, auto-pause), and performance (template language caching). The remaining items (contact dedup, frequency capping) are advanced features for future phases.

---

_Document created: March 13, 2026_
_Last updated: March 13, 2026_
_Author: AI Assistant_
_Review status: Pending engineering review_
