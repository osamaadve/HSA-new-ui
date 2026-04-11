# TikTok Integration Implementation Plan

> **Version:** 1.0  
> **Created:** February 2026  
> **Status:** Implemented  
> **Feature:** 24/7 Customer Response - TikTok Channel

---

## 1. Overview

This document describes the TikTok Business API integration for the HSA system, enabling:
- **Comment Responses**: Reply to comments on TikTok videos
- **Contact Management**: Track TikTok users who interact with the business
- **AI-Powered Replies**: Automatic AI responses to comments (optional)
- **Direct Messages**: Support for DMs when TikTok API access is approved

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        TIKTOK INTEGRATION ARCHITECTURE                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────┐     ┌─────────────────┐     ┌─────────────────┐          │
│  │  TikTok     │────▶│  tiktok-webhook │────▶│  AI Chat RAG    │          │
│  │  Platform   │     │  Edge Function  │     │  Engine         │          │
│  └─────────────┘     └─────────────────┘     └─────────────────┘          │
│        │                     │                       │                     │
│        │                     ▼                       ▼                     │
│        │             ┌─────────────────┐     ┌─────────────────┐          │
│        │             │  Contact        │     │  Knowledge      │          │
│        │             │  Resolution     │     │  Base           │          │
│        │             │  (RPC)          │     │  (768-dim)      │          │
│        │             └─────────────────┘     └─────────────────┘          │
│        │                     │                       │                     │
│        │                     ▼                       ▼                     │
│        │             ┌─────────────────────────────────────┐              │
│        │             │     tiktok_contacts + sessions      │              │
│        │             │     (per tenant schema)             │              │
│        │             └─────────────────────────────────────┘              │
│        │                                                                   │
│        │             ┌─────────────────┐                                  │
│        └────────────▶│  tiktok-send    │◀── Admin UI / API                │
│                      │  Edge Function  │                                  │
│                      └─────────────────┘                                  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Database Schema

### 3.1 Tables Created

| Table | Purpose |
|-------|---------|
| `tiktok_contacts` | Contact registry with TikTok Open ID |
| `processed_tiktok_messages` | Deduplication tracking |
| `tiktok_message_queue` | Outgoing message queue with retries |
| `tiktok_comments` | Comment tracking and reply management |

### 3.2 Key Fields

#### `tiktok_contacts`
```sql
- open_id (varchar) - TikTok Open ID (unique per app)
- union_id (varchar) - Cross-app identifier
- username (varchar) - @username
- display_name (varchar) - Display name
- avatar_url (text) - Profile picture
- is_verified (boolean) - Blue checkmark status
- follower_count, following_count, likes_count, video_count (integer)
- auth_status (varchar) - Authentication status
- current_session_id (uuid) - Active chat session
```

#### `tiktok_comments`
```sql
- comment_id (varchar) - TikTok comment ID
- video_id (varchar) - Video the comment is on
- parent_comment_id (varchar) - For reply threads
- from_open_id, from_username, from_display_name - Commenter info
- message (text) - Comment content
- status (varchar) - pending/replied/ignored/hidden
- reply_message (text) - Our reply
- reply_comment_id (varchar) - TikTok ID of our reply
```

### 3.3 Columns Added to Existing Tables

- `chat_sessions.tiktok_contact_id` - Link to TikTok contact
- `tickets.tiktok_contact_id` - Link to TikTok contact

### 3.4 RPC Functions

#### Template Schema (per tenant)
| Function | Purpose |
|----------|---------|
| `get_tiktok_config()` | Get TikTok channel configuration |
| `resolve_tiktok_contact()` | Find or create contact by Open ID |
| `update_tiktok_config()` | Update channel settings |
| `check_tiktok_processed()` | Deduplication check |
| `mark_tiktok_processed()` | Mark message as processed |
| `create_tiktok_session()` | Create or get chat session |
| `get_tiktok_contact_by_id()` | Get contact details |
| `list_tiktok_contacts()` | List contacts with messages |
| `get_tiktok_conversation()` | Get conversation history |
| `upsert_tiktok_comment()` | Store/update comment |
| `update_tiktok_comment_reply()` | Record our reply |

#### Public Schema (multi-tenant wrappers)
All template functions have public wrappers that accept `p_tenant_id` parameter.

---

## 4. Provider Layer

### 4.1 File Structure

```
supabase/functions/_shared/tiktok-providers/
├── types.ts           # Type definitions and interfaces
├── tiktok-business.ts # TikTok Business API implementation
├── factory.ts         # Provider factory functions
└── mod.ts             # Re-exports
```

### 4.2 Key Types

```typescript
// Provider types
type TikTokProviderType = 'tiktok_business'

// Message structure
interface TikTokParsedMessage {
    messageId: string
    senderId: string      // Open ID
    text: string
    timestamp: Date
    hasMedia: boolean
    // ...
}

// Webhook events
type TikTokWebhookEventType =
    | 'direct_message'
    | 'comment'
    | 'comment.reply'
    | 'follow'
    | 'authorization.revoke'
    // ...

// Comment event
interface TikTokCommentEvent {
    commentId: string
    videoId: string
    fromOpenId: string
    message: string
    isReply: boolean
    // ...
}
```

### 4.3 Provider Interface

```typescript
interface TikTokProvider {
    // Send direct message (when API approved)
    sendDirectMessage(recipientOpenId: string, text: string): Promise<TikTokSendResult>
    
    // Reply to a comment
    replyToComment(videoId: string, commentId: string, text: string): Promise<TikTokSendResult>
    
    // Parse webhook payload
    parseWebhookPayload(rawPayload: unknown): TikTokWebhookEvent | null
    
    // Verify signature
    verifyWebhookSignature(signature: string, payload: string): Promise<boolean>
    
    // Get user profile
    getUserProfile(openId: string): Promise<UserProfile | null>
    
    // Token management
    refreshAccessToken(): Promise<TokenResponse>
    isTokenExpired(): boolean
}
```

---

## 5. Edge Functions

### 5.1 tiktok-webhook

**Purpose**: Receive and process incoming TikTok events

**Endpoint**: `POST /functions/v1/tiktok-webhook?tenant_id=<uuid>`

**Supported Events**:
- `comment` - New comment on video
- `comment.reply` - Reply to a comment
- `direct_message` - DM received (when API approved)
- `follow` - New follower
- `authorization.revoke` - User revoked access

**Processing Flow**:
1. Validate tenant_id and get config
2. Verify webhook signature
3. Parse event payload
4. Check deduplication
5. Resolve/create contact
6. Store message/comment
7. Generate AI response (if enabled)
8. Send reply

### 5.2 tiktok-send

**Purpose**: Send messages to TikTok users

**Endpoint**: `POST /functions/v1/tiktok-send`

**Request Body**:
```json
{
    "tenant_id": "uuid",
    "message_type": "comment_reply",  // or "direct_message"
    "video_id": "12345",              // for comment replies
    "comment_id": "67890",            // for comment replies
    "message": "Thank you!",
    "contact_id": "uuid",             // optional
    "open_id": "xyz123"               // optional
}
```

---

## 6. Admin UI Components

### 6.1 TikTokConfigDialog

**Location**: `apps/admin/components/messenger/tiktok-config-dialog.tsx`

**Features**:
- Enable/disable TikTok channel
- Configure Client Key and Client Secret
- OAuth flow to connect TikTok account
- Test connection status
- Setup guide with instructions

### 6.2 TikTokCommentsPanel

**Location**: `apps/admin/components/messenger/tiktok-comments-panel.tsx`

**Features**:
- View all TikTok comments
- Filter by status (pending/replied/ignored/hidden)
- Filter by video
- Reply to comments inline
- Change comment status
- Create tickets from comments

---

## 7. API Routes

### 7.1 Send Route
`POST /api/messenger/tiktok/send`

Proxies to tiktok-send edge function.

### 7.2 Status Route
`POST /api/messenger/tiktok/status`

Checks TikTok connection health, validates tokens, attempts refresh if expired.

### 7.3 Callback Route
`GET /api/messenger/tiktok/callback`

OAuth callback handler for TikTok authorization flow.

---

## 8. Configuration

### 8.1 TikTok Developer Console Setup

1. Go to https://developers.tiktok.com/
2. Create a new app
3. Add required scopes:
   - `user.info.basic`
   - `user.info.profile`
   - `video.list`
   - `comment.list`
   - `comment.list.manage`
4. Set Redirect URI to: `https://your-domain/api/messenger/tiktok/callback`
5. Set Webhook URL to: `https://your-project.supabase.co/functions/v1/tiktok-webhook?tenant_id=<uuid>`

### 8.2 Database Configuration

```json
{
    "channel_type": "tiktok",
    "provider": "tiktok_business",
    "provider_type": "tiktok_business",
    "is_enabled": true,
    "config": {
        "client_key": "awxxxxxxxxxx",
        "client_secret": "xxxxxxxxxxxxx",
        "access_token": "act.xxxxx",
        "refresh_token": "rft.xxxxx",
        "token_expires_at": "2026-03-15T00:00:00Z",
        "open_id": "user_open_id",
        "business_id": "optional_business_id"
    },
    "auth_settings": {
        "allow_guest_tickets": true,
        "session_timeout_minutes": 30,
        "auto_reply_enabled": true
    },
    "rate_limits": {
        "messages_per_second": 10,
        "requests_per_minute": 600
    }
}
```

---

## 9. TikTok API Specifics

### 9.1 Authentication

- **OAuth 2.0** with refresh tokens
- Access tokens expire (typically 24 hours)
- Refresh tokens expire (typically 365 days)
- Auto-refresh implemented in status check

### 9.2 User Identifiers

| ID Type | Scope | Use Case |
|---------|-------|----------|
| `open_id` | Per app | Primary identifier |
| `union_id` | Cross-app | User linking across apps |

### 9.3 Rate Limits

| Endpoint | Limit |
|----------|-------|
| General API | 600 requests/minute |
| Comments | 50/minute |
| DMs (when available) | 30/minute |

### 9.4 API Limitations

- **DM API**: Limited availability - requires special approval
- **Comment replies**: Available with `comment.list.manage` scope
- **Character limits**: Comments ~150 chars

---

## 10. Verification Plan

### 10.1 Unit Tests
- [ ] TikTok message parsing
- [ ] Comment event parsing
- [ ] Webhook signature verification
- [ ] Contact resolution
- [ ] Session management

### 10.2 Integration Tests
- [ ] OAuth flow completion
- [ ] Webhook receives and processes comments
- [ ] Comment reply delivery
- [ ] Token refresh
- [ ] AI response generation

### 10.3 Manual Testing
- [ ] Configure TikTok app in Developer Console
- [ ] Complete OAuth authorization
- [ ] Test webhook with live comment
- [ ] Reply to comment from admin UI
- [ ] Verify reply appears on TikTok

---

## 11. Files Created

### Database Migration
- `supabase/migrations/templates/create_tiktok_tables_and_rpcs.sql`

### Provider Layer
- `supabase/functions/_shared/tiktok-providers/types.ts`
- `supabase/functions/_shared/tiktok-providers/tiktok-business.ts`
- `supabase/functions/_shared/tiktok-providers/factory.ts`
- `supabase/functions/_shared/tiktok-providers/mod.ts`

### Edge Functions
- `supabase/functions/tiktok-webhook/index.ts`
- `supabase/functions/tiktok-send/index.ts`

### Admin UI
- `apps/admin/components/messenger/tiktok-config-dialog.tsx`
- `apps/admin/components/messenger/tiktok-comments-panel.tsx`

### API Routes
- `apps/admin/app/api/messenger/tiktok/send/route.ts`
- `apps/admin/app/api/messenger/tiktok/status/route.ts`
- `apps/admin/app/api/messenger/tiktok/callback/route.ts`

---

## 12. Next Steps

1. **Apply for TikTok API Access**: Submit app for review
2. **Run Migration**: Apply `create_tiktok_tables_and_rpcs.sql` to database
3. **Deploy Edge Functions**: Deploy tiktok-webhook and tiktok-send
4. **Configure Webhook**: Set webhook URL in TikTok Developer Console
5. **Test Integration**: Complete OAuth and test with live comments
6. **Enable DM Support**: Apply for DM API access when available

---

## 13. Related Documentation

- [01_Multi_Platform_Messaging.md](../01_Multi_Platform_Messaging.md)
- [telegram_implementation_plan.md](./telegram_implementation_plan.md)
- [Instagram_implementation_plan.md](./Instagram_implementation_plan.md)
- [messenger_implementation_plan.md](./messenger_implementation_plan.md.md)
