# Central Chat Management Feature - Requirements & Design Document

## Executive Summary

This document outlines the requirements and design for a **Central UI Chat Management Feature** that enables tenant managers to monitor and review all AI assistant interactions with customers across multiple social media platforms (WhatsApp, Messenger, Instagram, Telegram, TikTok) from a single unified interface.

---

## 1. Current System Analysis

### 1.1 Supported Platforms

| Platform      | Contact Table        | Session Support | Message Queue | Webhook Handler     |
| ------------- | -------------------- | --------------- | ------------- | ------------------- |
| **WhatsApp**  | `whatsapp_contacts`  | ✅              | ✅            | `whatsapp-webhook`  |
| **Messenger** | `messenger_contacts` | ✅              | ✅            | `messenger-webhook` |
| **Instagram** | `instagram_contacts` | ✅              | ✅            | `instagram-webhook` |
| **Telegram**  | `telegram_contacts`  | ✅              | ✅            | `telegram-webhook`  |
| **TikTok**    | `tiktok_contacts`    | ✅              | ✅            | `tiktok-webhook`    |

### 1.2 Existing Database Schema (Per Platform)

Each platform follows a consistent pattern with the following tables:

#### Contact Tables

- **Primary Identifier**: Platform-specific ID (e.g., `psid` for Messenger, `igsid` for Instagram, `telegram_chat_id` for Telegram, `open_id` for TikTok)
- **Common Fields**: `id`, `user_id`, `display_name`, `auth_status`, `last_message_at`, `total_messages`, `total_sessions`, `current_session_id`, `metadata`

#### Chat Sessions Table (`chat_sessions`)

- Contains platform-specific contact references: `whatsapp_contact_id`, `messenger_contact_id`, `instagram_contact_id`, `telegram_contact_id`, `tiktok_contact_id`
- **Channel Column**: `channel` enum ('web', 'whatsapp', 'telegram', 'sms', 'messenger', 'instagram', 'tiktok')

#### Chat Messages Table (`chat_messages`)

- **Role**: `user`, `assistant`, `agent`, `system`
- **Channel Column**: Platform identifier
- **Delivery Status**: `pending`, `sent`, `delivered`, `read`, `failed`
- **External Message ID**: Platform's message reference

### 1.3 Existing RPC Functions

Each platform has consistent RPC functions following this pattern:

| Function Pattern                                               | Purpose                        |
| -------------------------------------------------------------- | ------------------------------ |
| `get_{platform}_config(tenant_id)`                             | Retrieve channel configuration |
| `resolve_{platform}_contact(tenant_id, platform_id, ...)`      | Find or create contact         |
| `create_{platform}_session(tenant_id, contact_id, timeout)`    | Get/create chat session        |
| `get_{platform}_contact_by_id(tenant_id, contact_id)`          | Get contact details            |
| `get_{platform}_conversation(tenant_id, contact_id, limit)`    | Get conversation history       |
| `list_{platform}_contacts(tenant_id, limit)`                   | List contacts with activity    |
| `check_{platform}_processed(tenant_id, message_id)`            | Deduplication check            |
| `mark_{platform}_processed(tenant_id, message_id, contact_id)` | Mark as processed              |

### 1.4 Existing Manager UI

The current `manager-conversations` page (`apps/admin/app/(manager)/manager-conversations/page.tsx`):

- Monitors ticket-based conversations only
- Does not differentiate by social media platform
- Supports internal notes, reassignment, and priority changes
- Uses real-time updates via `useConversationsRealtime` hook

---

## 2. Feature Requirements

### 2.1 Functional Requirements

#### FR-1: Unified Conversation View

- Display all AI-customer conversations across all platforms in a single interface
- Show conversations from: WhatsApp, Messenger, Instagram, Telegram, TikTok
- Support filtering by platform, date range, contact status, and search terms

#### FR-2: Conversation Details

- View complete message history for any conversation
- Display sender role (user/assistant/agent/system)
- Show message metadata (timestamps, delivery status, platform)
- Display AI sources and context used for responses

#### FR-3: Contact Information Panel

- Show unified contact profile across platforms
- Display platform-specific identifiers (phone, username, PSID, etc.)
- Show authentication status and linked user account (if any)
- Display conversation statistics (total messages, sessions, last activity)

#### FR-4: Real-time Updates

- Live updates for new messages across all platforms
- Real-time status changes (delivery, read receipts)
- New conversation notifications

#### FR-5: Manager Actions

- Add internal notes visible only to agents/managers
- Take over conversation from AI (switch to human agent mode)
- Escalate to ticket if needed
- Flag conversations for review
- Export conversation history

#### FR-6: Analytics Dashboard

- Conversations per platform
- AI response rate and quality metrics
- Average response time by platform
- Customer satisfaction indicators
- Peak activity times

#### FR-7: Platform Health Monitoring

- Show channel enabled/disabled status
- Display webhook connection status
- Rate limit usage indicators
- Last webhook activity timestamp

### 2.2 Non-Functional Requirements

| Requirement           | Target                        |
| --------------------- | ----------------------------- |
| **Performance**       | Page load < 2 seconds         |
| **Real-time latency** | < 500ms for new messages      |
| **Pagination**        | Support 10,000+ conversations |
| **Mobile responsive** | Full functionality on tablet+ |
| **RTL support**       | Full Arabic language support  |

---

## 3. Technical Design

### 3.1 New Database Objects Required

#### 3.1.1 Unified Conversation View (SQL View or Materialized View)

```sql
CREATE OR REPLACE VIEW template.unified_conversations AS
SELECT
    cs.id AS session_id,
    cs.channel,
    cs.started_at,
    cs.last_message_at,
    cs.ended_at,
    -- Contact info (unified from all platforms)
    COALESCE(wc.id, mc.id, ic.id, tc.id, tkc.id) AS contact_id,
    COALESCE(wc.display_name, mc.display_name, ic.display_name, tc.display_name, tkc.display_name) AS contact_name,
    COALESCE(wc.phone_number, mc.psid, ic.igsid, tc.telegram_chat_id, tkc.open_id) AS platform_identifier,
    COALESCE(wc.auth_status, mc.auth_status, ic.auth_status, tc.auth_status, tkc.auth_status) AS auth_status,
    COALESCE(wc.user_id, mc.user_id, ic.user_id, tc.user_id, tkc.user_id) AS linked_user_id,
    COALESCE(wc.total_messages, mc.total_messages, ic.total_messages, tc.total_messages, tkc.total_messages) AS total_messages,
    -- Session stats
    (SELECT COUNT(*) FROM template.chat_messages cm WHERE cm.session_id = cs.id) AS session_message_count,
    (SELECT cm.content FROM template.chat_messages cm WHERE cm.session_id = cs.id ORDER BY cm.created_at DESC LIMIT 1) AS last_message,
    (SELECT cm.role FROM template.chat_messages cm WHERE cm.session_id = cs.id ORDER BY cm.created_at DESC LIMIT 1) AS last_message_role
FROM template.chat_sessions cs
LEFT JOIN template.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
LEFT JOIN template.messenger_contacts mc ON cs.messenger_contact_id = mc.id
LEFT JOIN template.instagram_contacts ic ON cs.instagram_contact_id = ic.id
LEFT JOIN template.telegram_contacts tc ON cs.telegram_contact_id = tc.id
LEFT JOIN template.tiktok_contacts tkc ON cs.tiktok_contact_id = tkc.id
WHERE cs.channel IN ('whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok');
```

#### 3.1.2 New RPC Functions

```sql
-- Get unified conversations with pagination and filtering
CREATE OR REPLACE FUNCTION public.get_unified_conversations(
    p_tenant_id UUID,
    p_channel TEXT DEFAULT NULL,
    p_search TEXT DEFAULT NULL,
    p_date_from TIMESTAMPTZ DEFAULT NULL,
    p_date_to TIMESTAMPTZ DEFAULT NULL,
    p_auth_status TEXT DEFAULT NULL,
    p_page INTEGER DEFAULT 1,
    p_limit INTEGER DEFAULT 50
) RETURNS TABLE(...);

-- Get conversation details with messages
CREATE OR REPLACE FUNCTION public.get_conversation_details(
    p_tenant_id UUID,
    p_session_id UUID,
    p_message_limit INTEGER DEFAULT 100
) RETURNS JSONB;

-- Get platform channel statuses for a tenant
CREATE OR REPLACE FUNCTION public.get_all_channel_statuses(
    p_tenant_id UUID
) RETURNS TABLE(
    channel_type TEXT,
    is_enabled BOOLEAN,
    last_webhook_at TIMESTAMPTZ,
    config JSONB
);

-- Add manager note to conversation
CREATE OR REPLACE FUNCTION public.add_conversation_note(
    p_tenant_id UUID,
    p_session_id UUID,
    p_note_content TEXT,
    p_manager_id UUID
) RETURNS UUID;

-- Get conversation analytics summary
CREATE OR REPLACE FUNCTION public.get_conversation_analytics(
    p_tenant_id UUID,
    p_date_from TIMESTAMPTZ DEFAULT NULL,
    p_date_to TIMESTAMPTZ DEFAULT NULL
) RETURNS JSONB;
```

### 3.2 API Endpoints Required

| Endpoint                                                 | Method | Purpose                    |
| -------------------------------------------------------- | ------ | -------------------------- |
| `/api/manager/social-conversations`                      | GET    | List unified conversations |
| `/api/manager/social-conversations/[sessionId]`          | GET    | Get conversation details   |
| `/api/manager/social-conversations/[sessionId]/note`     | POST   | Add manager note           |
| `/api/manager/social-conversations/[sessionId]/takeover` | POST   | Take over from AI          |
| `/api/manager/social-conversations/[sessionId]/escalate` | POST   | Create ticket              |
| `/api/manager/channel-status`                            | GET    | Get all channel statuses   |
| `/api/manager/conversation-analytics`                    | GET    | Get analytics data         |

### 3.3 UI Components Architecture

```
apps/admin/app/(manager)/
├── manager-ai-conversations/           # NEW FEATURE
│   ├── page.tsx                        # Main conversation list
│   ├── [sessionId]/
│   │   └── page.tsx                    # Conversation detail view
│   └── analytics/
│       └── page.tsx                    # Analytics dashboard
├── components/
│   ├── ConversationList.tsx            # Unified conversation list
│   ├── ConversationCard.tsx            # Individual conversation card
│   ├── ConversationDetailModal.tsx     # Full conversation view
│   ├── PlatformBadge.tsx               # Platform icon/badge
│   ├── ContactInfoPanel.tsx            # Contact details sidebar
│   ├── MessageBubble.tsx               # Chat message display
│   ├── ChannelStatusCard.tsx           # Platform health status
│   └── ConversationFilters.tsx         # Filter controls
```

### 3.4 Real-time Architecture

```typescript
// New hook for unified real-time updates
function useUnifiedConversationsRealtime(
  tenantId: string,
  channels: string[],
  onNewMessage: (message: ChatMessage) => void,
  onSessionUpdate: (session: ChatSession) => void,
) {
  // Subscribe to chat_messages table changes
  // Subscribe to chat_sessions table changes
  // Filter by channel types
}
```

### 3.5 Platform Icon Mapping

```typescript
const platformConfig = {
  whatsapp: {
    icon: WhatsAppIcon,
    color: "bg-green-500",
    label: "واتساب",
    labelEn: "WhatsApp",
  },
  messenger: {
    icon: MessengerIcon,
    color: "bg-blue-500",
    label: "ماسنجر",
    labelEn: "Messenger",
  },
  instagram: {
    icon: InstagramIcon,
    color: "bg-gradient-to-br from-purple-500 to-pink-500",
    label: "انستغرام",
    labelEn: "Instagram",
  },
  telegram: {
    icon: TelegramIcon,
    color: "bg-sky-500",
    label: "تليجرام",
    labelEn: "Telegram",
  },
  tiktok: {
    icon: TikTokIcon,
    color: "bg-black",
    label: "تيك توك",
    labelEn: "TikTok",
  },
};
```

---

## 4. UI/UX Design

### 4.1 Main Conversation List View

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 🗨️ مراقبة محادثات المساعد الذكي                              [تحديث]   │
│ متابعة جميع تفاعلات المساعد الذكي مع العملاء عبر جميع المنصات           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐            │
│ │   📱    │ │   💬    │ │   📸    │ │   ✈️    │ │   🎵    │            │
│ │ واتساب  │ │ ماسنجر  │ │انستغرام │ │ تليجرام │ │ تيك توك │            │
│ │   45    │ │   23    │ │   18    │ │   12    │ │    8    │            │
│ │  نشط    │ │  نشط    │ │  نشط    │ │  نشط    │ │  نشط    │            │
│ └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘            │
│                                                                         │
├─────────────────────────────────────────────────────────────────────────┤
│ 🔍 [بحث...]           [المنصة ▾] [الحالة ▾] [التاريخ ▾]                 │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│ ┌───────────────────────────────────────────────────────────────────┐  │
│ │ 📱 أحمد محمد                                        منذ 5 دقائق  │  │
│ │ +966501234567                                                      │  │
│ │ ────────────────────────────────────────────────────────────────  │  │
│ │ 🤖 شكراً لتواصلك! يمكنني مساعدتك في...                            │  │
│ │ ────────────────────────────────────────────────────────────────  │  │
│ │ 💬 15 رسالة  •  ✅ موثق  •  ⏱️ جلسة نشطة                         │  │
│ └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│ ┌───────────────────────────────────────────────────────────────────┐  │
│ │ 💬 Sarah Williams                                  منذ 12 دقيقة   │  │
│ │ PSID: 1234567890                                                   │  │
│ │ ────────────────────────────────────────────────────────────────  │  │
│ │ 👤 أريد الاستفسار عن الأسعار                                       │  │
│ │ ────────────────────────────────────────────────────────────────  │  │
│ │ 💬 8 رسائل  •  ⚪ غير موثق  •  ⏱️ جلسة نشطة                       │  │
│ └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Conversation Detail View

```
┌─────────────────────────────────────────────────────────────────────────┐
│ ← رجوع     أحمد محمد • واتساب                    [تصعيد] [ملاحظة] [⋮]  │
├─────────────────────────────────────────────────────────────────────────┤
│ ┌──────────────────────────────────────────┬──────────────────────────┐ │
│ │                                          │ 👤 معلومات جهة الاتصال   │ │
│ │  ┌──────────────────────────────────┐   │ ─────────────────────────│ │
│ │  │ 👤 مرحباً، أريد الاستفسار عن... │   │ 📱 +966501234567         │ │
│ │  └──────────────────────────────────┘   │ 📧 ahmed@example.com     │ │
│ │         10:30 ص                         │ ✅ حساب موثق             │ │
│ │                                          │                          │ │
│ │  ┌──────────────────────────────────┐   │ 📊 إحصائيات              │ │
│ │  │ 🤖 أهلاً أحمد! يسعدني مساعدتك  │   │ ─────────────────────────│ │
│ │  │ يمكنني الإجابة على استفساراتك  │   │ 💬 45 رسالة إجمالي       │ │
│ │  │ المتعلقة بـ...                   │   │ 📅 12 جلسة               │ │
│ │  │                                  │   │ ⏱️ آخر نشاط: منذ 5 د    │ │
│ │  │ 📚 المصادر: قاعدة المعرفة #12  │   │                          │ │
│ │  └──────────────────────────────────┘   │ 🎫 التذاكر المرتبطة      │ │
│ │         10:31 ص                         │ ─────────────────────────│ │
│ │                                          │ #1234 - استفسار عام     │ │
│ │  ┌──────────────────────────────────┐   │ #1189 - طلب دعم فني     │ │
│ │  │ 🔒 ملاحظة داخلية من المدير:     │   │                          │ │
│ │  │ العميل VIP - يرجى الاهتمام     │   │                          │ │
│ │  └──────────────────────────────────┘   │                          │ │
│ │                                          │                          │ │
│ ├──────────────────────────────────────────┤                          │ │
│ │ 📝 إضافة ملاحظة داخلية...       [إرسال] │                          │ │
│ └──────────────────────────────────────────┴──────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.3 Analytics Dashboard

```
┌─────────────────────────────────────────────────────────────────────────┐
│ 📊 تحليلات محادثات المساعد الذكي                                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐        │
│ │    1,234    │ │    89%      │ │    12 ث    │ │    4.5/5    │        │
│ │  محادثة    │ │ نسبة الحل   │ │ وقت الرد   │ │   الرضا     │        │
│ │  هذا الأسبوع│ │   بالذكاء   │ │  المتوسط   │ │             │        │
│ └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘        │
│                                                                         │
│ ┌───────────────────────────────────────────────────────────────────┐  │
│ │                    المحادثات حسب المنصة                            │  │
│ │  ═══════════════════════════════════════════════                  │  │
│ │  واتساب   ████████████████████████████  45%                       │  │
│ │  ماسنجر   ██████████████████            28%                       │  │
│ │  انستغرام █████████████                  18%                       │  │
│ │  تليجرام  █████                          6%                        │  │
│ │  تيك توك  ███                            3%                        │  │
│ └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
│ ┌───────────────────────────────────────────────────────────────────┐  │
│ │                    النشاط خلال 24 ساعة                             │  │
│ │                         ▄▄                                         │  │
│ │               ▄▄       ████                                        │  │
│ │        ▄▄    ████     ██████                                       │  │
│ │  ▄▄   ████   ██████   ████████   ▄▄                               │  │
│ │ ────────────────────────────────────────                          │  │
│ │  00   04    08    12    16    20    24                            │  │
│ └───────────────────────────────────────────────────────────────────┘  │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. Implementation Phases & Status

### Phase 1: Database & Backend ✅ COMPLETE

1. **Database Migration** ✅
   - ✅ Create unified conversation view — `create_unified_chat_management.sql`
   - ✅ Add new RPC functions (7 template + 7 public wrappers)
   - ✅ Add indexes for performance

2. **API Development** ✅
   - ✅ `/api/manager/social-conversations` — List unified conversations (GET)
   - ✅ `/api/manager/social-conversations/[sessionId]` — Get detail + messages (GET)
   - ✅ `/api/manager/social-conversations/[sessionId]/note` — Add manager note (POST)
   - ✅ `/api/manager/social-conversations/[sessionId]/escalate` — Escalate to ticket (POST)
   - ✅ `/api/manager/social-conversations/export` — CSV export (GET)
   - ✅ `/api/manager/channel-status` — Channel statuses (GET)
   - ✅ `/api/manager/conversation-analytics` — Analytics data (GET)
   - ✅ `useAIConversationsRealtime` hook — Real-time subscriptions

### Phase 2: Core UI ✅ COMPLETE

1. **Main Conversation List** ✅
   - ✅ Platform filter tabs (5 clickable channel cards)
   - ✅ Search and filtering (debounced search, channel dropdown)
   - ✅ Conversation cards with platform badges, avatars, delivery status
   - ✅ Pagination with page controls

2. **Conversation Detail Modal** ✅
   - ✅ Message history display (chat bubbles with role-based styling)
   - ✅ Contact info panel (sidebar with stats, linked account, session info)
   - ✅ Internal notes feature (inline note input with Enter-to-send)

### Phase 3: Actions & Real-time ✅ COMPLETE

1. **Manager Actions** ✅
   - ✅ Add internal notes — persisted via `add_manager_note` RPC
   - ✅ Escalate to ticket — dialog with subject input, creates ticket via RPC
   - ✅ AI Quality Scoring — thumbs up/down on every AI response
   - ✅ Bulk selection — checkbox mode with select all
   - ✅ CSV Export — header button + per-conversation export in modal
   - ⏳ Conversation takeover — requires platform send APIs (deferred to templates phase)

2. **Real-time Updates** ✅
   - ✅ WebSocket subscriptions — `chat_sessions` + `chat_messages` tables
   - ✅ Live message updates — new messages injected into open modal in real-time
   - ⏳ Notification system — to be implemented as final phase

### Phase 4: Analytics & Polish ✅ COMPLETE

1. **Analytics Dashboard** ✅
   - ✅ Platform distribution charts (bar charts per platform)
   - ✅ Response metrics (total conversations, messages, avg per session)
   - ✅ Per-platform breakdown (sessions, active, AI vs user messages, donut charts)
   - ✅ Time period selection (7d / 30d / 90d)

2. **Polish** ✅
   - ✅ RTL support (Arabic throughout)
   - ✅ Manager sidebar navigation with "new" badge
   - ⏳ Mobile responsiveness — needs testing pass
   - ⏳ Performance optimization — needs profiling

### Phase 5: Conversation Templates ✅ COMPLETE

> **Spec:** `Doc/Feature_Integration_Guides/CONVERSATION_TEMPLATES_SPEC.md`

1. **Database & Backend** ✅
   - ✅ `conversation_templates` table — `create_conversation_templates.sql`
   - ✅ `conversation_template_categories` table with seed data (6 categories)
   - ✅ 10 template CRUD RPC functions + 10 public wrappers
   - ✅ 5 seed templates (Welcome, Support, Closing, Escalation)
   - ✅ Usage tracking (use_count, last_used_at)

2. **Template Management UI** ✅
   - ✅ Template management page at `/manager-ai-conversations/templates`
   - ✅ Category sidebar with template counts
   - ✅ Template cards with search, platform icons, tags, shortcut display
   - ✅ Create/Edit dialog with variable detection + live preview
   - ✅ Category create dialog

3. **Template Picker Integration** ✅
   - ✅ `TemplatePicker` component integrated in conversation modal
   - ✅ Variable substitution engine (`{{customer_name}}`, `{{agent_name}}`, etc.)
   - ✅ Shortcut search (type `/hello` to filter)
   - ✅ Platform-aware filtering (templates filtered by current conversation channel)
   - ✅ Category pill filters in picker

4. **Agent Access** ✅
   - ✅ Agent read-only AI conversations page at `/agent-ai-conversations`
   - ✅ Agent API routes: `/api/agent/social-conversations` (list + detail)
   - ✅ Agent API routes: `/api/agent/conversation-templates` + `/categories` (read-only)
   - ✅ Agent sidebar navigation link with "new" badge

5. **API Endpoints** ✅
   - ✅ Manager: CRUD templates (5 routes) + CRUD categories (3 routes) + use (1 route)
   - ✅ Agent: Read-only templates (1 route) + categories (1 route) + conversations (2 routes)

### Phase 5b: Conversation Takeover ✅ COMPLETE

1. **Takeover API** ✅
   - ✅ `POST /api/manager/social-conversations/[sessionId]/takeover` — Initiate takeover, pause AI
   - ✅ `DELETE /api/manager/social-conversations/[sessionId]/takeover` — Release back to AI
   - ✅ `POST /api/manager/social-conversations/[sessionId]/send` — Send message via platform edge functions

2. **Takeover UI** ✅
   - ✅ Toggle button in modal header (تولي المحادثة / إعادة للذكاء الاصطناعي)
   - ✅ Direct reply input with blue styling when takeover is active
   - ✅ System notes auto-added on takeover and release
   - ✅ Template picker populates reply content during takeover

### Phase 6: Notification System ✅ COMPLETE

1. **Database** ✅
   - ✅ `ai_conversation_alert_rules` table — Keyword/pattern alert rules with match modes
   - ✅ `ai_conversation_alerts` table — Fired alert history with read tracking
   - ✅ `ai_conversation_read_status` table — Per-user unread tracking
   - ✅ `check_ai_keyword_alerts` RPC — Keyword matching engine (any/all/exact modes)
   - ✅ 11 template RPCs + 11 public wrappers

2. **API Endpoints** ✅
   - ✅ `/api/manager/ai-alerts` — List alerts + mark all read
   - ✅ `/api/manager/ai-alerts/[id]` — Mark single alert read
   - ✅ `/api/manager/ai-alerts/rules` — List + create alert rules
   - ✅ `/api/manager/ai-alerts/rules/[id]` — Update + delete alert rules
   - ✅ `/api/manager/ai-alerts/unread-count` — Unread alerts + conversations count

3. **Toast Notifications** ✅
   - ✅ `useAIConversationsRealtime` enhanced with toast for new user messages
   - ✅ Real-time subscription to `ai_conversation_alerts` table for keyword alert toasts
   - ✅ Toast shows platform name + message preview

4. **Badge Counter** ✅
   - ✅ `AIAlertsBadge` component with polling (30s interval)
   - ✅ Integrated into manager shell header bar
   - ✅ Clicking badge navigates to AI conversations page

5. **Remaining** ⏳
   - ⏳ Browser push notifications (optional — requires service worker)

### Phase 7: Chat Management Enhancements ✅ COMPLETE

> **Full Spec:** `Doc/Feature_Integration_Guides/PHASE7_CHAT_MANAGEMENT_ENHANCEMENTS.md`
> **Migration:** `create_phase7_chat_enhancements.sql`

**Phase 7a: AI ↔ Human Mode Consistency** ✅ COMPLETE

- ✅ `mode` column on `chat_sessions` (`ai` | `human` | `paused`) + `mode_changed_at`, `mode_changed_by`
- ✅ Atomic `takeover_conversation` RPC with `FOR UPDATE` row lock (concurrency protection)
- ✅ Atomic `release_conversation` RPC with validation
- ✅ `auto_release_stale_takeovers` RPC (configurable timeout, default 60min)
- ✅ `get_session_mode` lightweight RPC for webhook checks
- ✅ **All 5 webhook handlers updated** — skip AI when `mode=human` or `mode=paused`
- ✅ Updated RPCs return `mode`, `mode_changed_at/by`, `window_open`, `tags`
- ✅ Takeover API rewritten with atomic RPCs + 409 conflict handling
- ✅ UI: Mode badge (🤖/👤) on conversation list cards + modal header
- ✅ UI: Conflict warning toast showing who owns the conversation
- ✅ UI: Mode-based takeover detection from `conv.mode` (replaced metadata approach)

**Phase 7b: Real-time UX Improvements** ✅ COMPLETE

- ✅ Live delivery status updates in modal (sent→delivered→read via `onDeliveryStatusUpdate` callback)
- ✅ Cross-tab mode change sync (`onModeChange` callback updates takeover state + list)
- ✅ Mode change toast notifications (human takeover / AI release)
- ⏳ Typing indicators (platforms that support it — lower priority)
- ⏳ Connection status indicator (connected / reconnecting / offline — lower priority)

**Phase 7c: Messaging Window Policy Indicators** ✅ COMPLETE

- ✅ `last_user_message_at` column on all 5 contact tables
- ✅ `get_messaging_window_status` RPC per platform
- ✅ Window data in `get_conversation_detail` (window_hours, expires_at, remaining_minutes)
- ✅ Window open/closed flag in `get_unified_conversations` list
- ✅ `MessagingWindowIndicator` component (full bar + compact dot)
- ✅ Compact window dot (🟢/🟡/🔴) on conversation list cards
- ✅ Full window indicator with progress bar + countdown in modal header
- ✅ Platform-specific messages (WhatsApp paid template, Meta human_agent tag, Telegram unlimited)
- ⏳ Warning confirmation modal before sending outside free window (lower priority)
- ⏳ Cost estimation configuration UI (lower priority)

**Phase 7d: Additional Enhancements** ✅ COMPLETE

- ✅ `conversation_tags` + `conversation_session_tags` tables + CRUD RPCs
- ✅ Tags API + toggle endpoint + tags loaded from API on mount
- ✅ `search_conversation_messages` RPC + Search API
- ✅ Tags display on conversation list cards (up to 3 pills + overflow)
- ✅ Tags display in modal header
- ✅ Tags filter dropdown in conversation list filter bar
- ✅ Message search bar in conversation modal (live search with result count)
- ⏳ Quick actions, virtual scrolling, optimistic UI (lower priority)
- ⏳ Contact merging, AI summary (Future)

---

## 6. Dependencies & Prerequisites

### 6.1 Existing Components to Leverage

| Component                    | Location                                   | Purpose                |
| ---------------------------- | ------------------------------------------ | ---------------------- |
| `useConversationsRealtime`   | `lib/hooks/use-ticket-realtime.ts`         | Real-time updates base |
| `ConversationMonitoringPage` | `(manager)/manager-conversations/page.tsx` | UI patterns reference  |
| Platform webhook handlers    | `supabase/functions/*/index.ts`            | Message processing     |
| Platform RPC functions       | SQL templates                              | Data access patterns   |

### 6.2 New Dependencies

- **Lucide Icons**: Platform-specific icons (already installed)
- **Recharts**: Analytics charts (check if installed)
- **date-fns**: Date formatting utilities

### 6.3 Configuration Requirements

- Ensure all platform webhooks are properly configured
- Verify `messaging_channels` table has entries for all platforms
- Confirm RLS policies allow manager role access

---

## 7. Security Considerations

1. **Tenant Isolation**: All queries must filter by `tenant_id`
2. **Role-Based Access**: Only `support_manager` role should access this feature
3. **Internal Notes**: Must not be visible to customers
4. **Sensitive Data**: Platform tokens/secrets must never be exposed to frontend

---

## 8. Success Metrics

| Metric                    | Target                     | Measurement          |
| ------------------------- | -------------------------- | -------------------- |
| Manager adoption          | 80% of managers use weekly | Analytics tracking   |
| Response time improvement | 20% reduction              | Compare before/after |
| AI quality issues caught  | Track escalations          | Escalation rate      |
| Page performance          | <2s load time              | Lighthouse scores    |

---

## 9. Future Enhancements — Status Tracker

| #   | Enhancement                | Status      | Details                                                      |
| --- | -------------------------- | ----------- | ------------------------------------------------------------ |
| 1   | **AI Quality Scoring**     | ✅ Done     | Thumbs up/down on every AI response in modal                 |
| 2   | **Conversation Templates** | ✅ Done     | Full CRUD + picker + variable engine — Phase 5               |
| 3   | **Bulk Actions**           | ✅ Done     | Checkbox selection mode + select all                         |
| 4   | **Export**                 | ✅ Done     | CSV export (list + single conversation)                      |
| 5   | **Alerts**                 | ✅ Done     | Keyword alert rules + matching engine + alert history        |
| 6   | **Ticket Integration**     | ✅ Done     | Escalate to ticket from conversation modal                   |
| 7   | **Real-time Updates**      | ✅ Done     | `useAIConversationsRealtime` + toast notifications           |
| 8   | **Conversation Takeover**  | ✅ Done     | Takeover/release toggle + direct reply via platform send     |
| 9   | **Notification System**    | ✅ Done     | Toast + badge counter + alert rules CRUD                     |
| 10  | **Browser Push**           | ⏳ Optional | Requires service worker — deferred                           |
| 11  | **Mode State Machine**     | ✅ Done     | `ai`/`human`/`paused` column + atomic RPCs + FOR UPDATE lock |
| 12  | **Webhook Takeover Check** | ✅ Done     | All 5 webhooks skip AI when mode=human — CRITICAL FIX        |
| 13  | **Real-time Delivery**     | ✅ Done     | Live ✓✓ status updates + cross-tab mode sync + toasts        |
| 14  | **Messaging Window**       | ✅ Done     | Window indicator (full+compact), platform rules, countdown   |
| 15  | **Conversation Tags**      | ✅ Done     | CRUD + filter dropdown + display on cards + modal            |
| 16  | **Message Search**         | ✅ Done     | Full-text search bar in conversation modal                   |
| 17  | **Quick Actions**          | ⏳ Future   | End, transfer, ticket+continue, schedule follow-up           |
| 18  | **AI Summary**             | ⏳ Future   | AI-generated conversation summary for escalation             |
| 19  | **Contact Merging**        | ⏳ Future   | Cross-platform customer identification                       |

---

## 10. Appendix

### A. Platform-Specific Identifiers

| Platform  | Identifier Field   | Format                  |
| --------- | ------------------ | ----------------------- |
| WhatsApp  | `phone_number`     | +[country][number]      |
| Messenger | `psid`             | Facebook Page-Scoped ID |
| Instagram | `igsid`            | Instagram-Scoped ID     |
| Telegram  | `telegram_chat_id` | Numeric string          |
| TikTok    | `open_id`          | TikTok Open ID          |

### B. Message Role Types

| Role        | Description         | Display Style             |
| ----------- | ------------------- | ------------------------- |
| `user`      | Customer message    | Left/Right aligned bubble |
| `assistant` | AI response         | AI badge, different color |
| `agent`     | Human agent         | Agent badge               |
| `system`    | System notification | Centered, muted           |

### C. Delivery Status Icons

| Status      | Icon | Color |
| ----------- | ---- | ----- |
| `pending`   | ○    | Gray  |
| `sent`      | ✓    | Gray  |
| `delivered` | ✓✓   | Gray  |
| `read`      | ✓✓   | Blue  |
| `failed`    | ✗    | Red   |

---

_Document Version: 5.0_
_Created: 2026-03-02_
_Updated: 2026-03-03 — All 7 phases complete (16/19 enhancements done)_
_Author: HSA Development Team_
