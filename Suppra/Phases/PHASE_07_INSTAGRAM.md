# 📸 Phase 7: Instagram DM Integration

**Status:** ❌ 0% Complete  
**Hours Remaining:** 23-35 hours  
**Required For:** Agency package only  
**Priority:** 🟡 MEDIUM

---

## 📋 Overview

Instagram Direct Message integration using the Messenger API for Instagram (same Meta Graph API).

---

## 🔧 Implementation Tasks

### 7.1 Instagram Business Setup (1-2 hours)

| Task | Status |
|------|--------|
| Instagram Business Account | ❌ |
| Link to Facebook Page | ❌ |
| Enable Messaging in Settings | ❌ |
| Connect to Meta App | ❌ |

### 7.2 Provider Implementation (4-6 hours)

**Files to Create:**
```
supabase/functions/_shared/instagram-providers/
├── types.ts              # Instagram interfaces
├── instagram-dm.ts       # Instagram DM API
├── factory.ts            # Provider factory
└── mod.ts                # Exports
```

**Note:** Instagram uses the same Messenger API structure, so much code can be shared with Phase 6.

### 7.3 Edge Functions (4-6 hours)

**Files to Create:**
```
supabase/functions/instagram-webhook/index.ts
supabase/functions/instagram-send/index.ts
```

### 7.4 Database Schema (2-3 hours)

```sql
-- supabase/migrations/YYYYMMDD_instagram_integration.sql

-- Instagram contacts table
CREATE TABLE tenant_{name}.instagram_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  igsid VARCHAR NOT NULL UNIQUE,       -- Instagram-Scoped ID
  user_id UUID REFERENCES users(id),
  username VARCHAR,
  display_name VARCHAR,
  profile_pic_url VARCHAR,
  auth_status VARCHAR DEFAULT 'unauthenticated',
  last_message_at TIMESTAMPTZ,
  total_messages INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Instagram messages table
CREATE TABLE tenant_{name}.instagram_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID REFERENCES instagram_contacts(id),
  message_id VARCHAR UNIQUE,
  direction VARCHAR NOT NULL,
  content TEXT NOT NULL,
  attachments JSONB,
  status VARCHAR DEFAULT 'sent',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Instagram channel config
CREATE TABLE tenant_{name}.instagram_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instagram_account_id VARCHAR NOT NULL,
  instagram_username VARCHAR,
  page_id VARCHAR NOT NULL,              -- Linked Facebook Page
  page_access_token VARCHAR NOT NULL,
  is_enabled BOOLEAN DEFAULT false,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 7.5 Manager Settings UI (4-6 hours)

**File to Create:**
```
apps/admin/app/(manager)/manager-instagram-settings/page.tsx
```

### 7.6 Agent Instagram Panel (4-6 hours)

**Files to Create:**
```
apps/admin/components/instagram/
├── instagram-conversation-panel.tsx
├── instagram-message.tsx
└── index.ts
```

---

## 📊 API Differences from Messenger

| Feature | Messenger | Instagram |
|---------|-----------|-----------|
| User ID | PSID | IGSID |
| Profile Access | Full | Limited |
| Message Types | All | Text, Images, Story Mentions |
| Webhooks | Same endpoint | Same endpoint |
| Rate Limits | Higher | More restricted |

### Send Message API
```bash
POST https://graph.facebook.com/v18.0/me/messages
Authorization: Bearer {PAGE_ACCESS_TOKEN}
Content-Type: application/json

{
  "recipient": { "id": "{IGSID}" },
  "message": { "text": "Hello from Instagram!" }
}
```

---

## ⚠️ Requirements

1. **Instagram Business Account** - Not personal
2. **Linked Facebook Page** - Required for API access
3. **Meta App with Instagram Product** - Add Instagram Messaging
4. **App Review** - `instagram_manage_messages` permission

---

## 💡 Code Sharing with Messenger

Since Instagram uses the same Meta Graph API, create a shared base:

```typescript
// _shared/meta-messaging/base-provider.ts
export abstract class MetaMessagingProvider {
  protected baseUrl = 'https://graph.facebook.com/v18.0';
  protected pageAccessToken: string;
  
  async sendTextMessage(recipientId: string, text: string) {
    return fetch(`${this.baseUrl}/me/messages`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.pageAccessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: { text }
      })
    });
  }
}
```

---

**Dependencies:** Phase 1, 2, 4, 6 (shared code)  
**Depended by:** None
