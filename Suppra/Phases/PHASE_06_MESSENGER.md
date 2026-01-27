# 💬 Phase 6: Facebook Messenger Integration

**Status:** ❌ 0% Complete  
**Hours Remaining:** 26-38 hours  
**Required For:** Agency package only  
**Priority:** 🟡 MEDIUM

---

## 📋 Overview

Facebook Messenger integration using Meta Graph API for receiving and sending messages through Facebook Pages.

---

## 🔧 Implementation Tasks

### 6.1 Meta Developer Setup (2-3 hours)

| Task | Status |
|------|--------|
| Create Meta Developer Account | ❌ |
| Create Facebook App | ❌ |
| Add Messenger Product | ❌ |
| Connect Facebook Page | ❌ |
| Generate Page Access Token | ❌ |
| Configure Webhook | ❌ |
| Submit for App Review | ❌ |

### 6.2 Provider Implementation (4-6 hours)

**Files to Create:**
```
supabase/functions/_shared/messenger-providers/
├── types.ts              # Messenger interfaces
├── meta-messenger.ts     # Facebook Messenger API
├── factory.ts            # Provider factory
└── mod.ts                # Exports
```

**Provider Interface:**
```typescript
// types.ts
export interface MessengerProvider {
  readonly name: string;
  
  sendTextMessage(recipientId: string, text: string): Promise<SendResult>;
  sendTemplate(recipientId: string, template: Template): Promise<SendResult>;
  
  parseWebhookPayload(payload: unknown): ParsedMessage;
  verifyWebhook(token: string): boolean;
  
  getPageInfo(): Promise<PageInfo>;
}

export interface ParsedMessage {
  messageId: string;
  senderId: string;      // Facebook PSID
  pageId: string;
  text: string;
  timestamp: Date;
  attachments?: Attachment[];
}
```

### 6.3 Edge Functions (6-8 hours)

**Files to Create:**
```
supabase/functions/messenger-webhook/index.ts
supabase/functions/messenger-send/index.ts
```

**Webhook Handler:**
```typescript
// messenger-webhook/index.ts
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createProvider } from '../_shared/messenger-providers/factory.ts';

serve(async (req) => {
  // Handle webhook verification
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      return new Response(challenge);
    }
    return new Response('Forbidden', { status: 403 });
  }
  
  // Handle incoming messages
  const payload = await req.json();
  const provider = createProvider(config);
  const message = provider.parseWebhookPayload(payload);
  
  // Process with AI
  const aiResponse = await processWithAI(message.text, tenantId);
  
  // Send response
  await provider.sendTextMessage(message.senderId, aiResponse);
  
  return new Response('OK');
});
```

### 6.4 Database Schema (2-3 hours)

```sql
-- supabase/migrations/YYYYMMDD_messenger_integration.sql

-- Messenger contacts table
CREATE TABLE tenant_{name}.messenger_contacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  psid VARCHAR NOT NULL UNIQUE,        -- Facebook Page-Scoped ID
  user_id UUID REFERENCES users(id),
  display_name VARCHAR,
  profile_pic_url VARCHAR,
  locale VARCHAR,
  auth_status VARCHAR DEFAULT 'unauthenticated',
  last_message_at TIMESTAMPTZ,
  total_messages INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messenger messages table
CREATE TABLE tenant_{name}.messenger_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact_id UUID REFERENCES messenger_contacts(id),
  message_id VARCHAR UNIQUE,
  direction VARCHAR NOT NULL,           -- 'inbound' | 'outbound'
  content TEXT NOT NULL,
  attachments JSONB,
  status VARCHAR DEFAULT 'sent',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messenger channel config
CREATE TABLE tenant_{name}.messenger_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id VARCHAR NOT NULL,
  page_name VARCHAR,
  page_access_token VARCHAR NOT NULL,
  is_enabled BOOLEAN DEFAULT false,
  settings JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### 6.5 Manager Settings UI (4-6 hours)

**File to Create:**
```
apps/admin/app/(manager)/manager-messenger-settings/page.tsx
```

**Features:**
- Connect Facebook Page
- Enable/Disable Messenger
- Configure auto-responses
- View connected pages

### 6.6 Agent Messenger Panel (4-6 hours)

**Files to Create:**
```
apps/admin/components/messenger/
├── messenger-conversation-panel.tsx
├── messenger-message.tsx
└── index.ts
```

---

## 📊 Meta API Reference

### Send Message API
```bash
POST https://graph.facebook.com/v18.0/me/messages
Authorization: Bearer {PAGE_ACCESS_TOKEN}
Content-Type: application/json

{
  "recipient": { "id": "{PSID}" },
  "message": { "text": "Hello!" }
}
```

### Webhook Events
- `messages` - New message received
- `messaging_postbacks` - Button clicks
- `messaging_optins` - User opted in
- `message_deliveries` - Message delivered
- `message_reads` - Message read

---

## ⚠️ Requirements

1. **Facebook Page** - Business page linked to app
2. **Meta Business Verification** - Required for production
3. **App Review** - `pages_messaging` permission
4. **HTTPS Webhook** - SSL required

---

**Dependencies:** Phase 1, 2, 4  
**Depended by:** None
