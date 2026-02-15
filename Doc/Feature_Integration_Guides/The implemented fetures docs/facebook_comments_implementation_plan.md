# Facebook Comments Implementation Plan

> **Feature:** Facebook Page Comments Integration  
> **Status:** ✅ Implemented  
> **Date:** February 15, 2026  
> **Priority:** High (Part of 24/7 Customer Response)

---

## 1. Overview

This document details the implementation of Facebook Page Comments integration as part of the Multi-Platform Messaging feature. Facebook Comments allows businesses to:

- Receive notifications when users comment on Facebook page posts
- Reply to comments publicly or via private Messenger message
- Moderate comments (hide, unhide, ignore)
- Create support tickets from comments
- Auto-reply using AI (optional)

---

## 2. Implementation Summary

### 2.1 Database Schema

**Migration Template:** `supabase/migrations/templates/create_facebook_comments_tables_and_rpcs.sql`

#### Tables Created

| Table | Purpose |
|-------|---------|
| `facebook_comments` | Store all page comments with metadata |
| `processed_facebook_comments` | Deduplication tracking |
| `facebook_comment_reply_queue` | Reliable reply delivery |
| `facebook_posts` | Cache of posts for context |

#### Key Columns in `facebook_comments`

```sql
- comment_id (unique)
- post_id, page_id
- from_user_id, from_user_name
- message, parent_comment_id
- status: pending | replied | ignored | hidden | ticket_created
- reply_message, reply_comment_id, replied_by
- ai_suggested_reply, ai_confidence, sentiment
- ticket_id (FK to tickets)
```

#### RPC Functions (14 total)

**Template Schema:**
- `get_facebook_comments_config()`
- `resolve_facebook_comment(...)`
- `mark_comment_replied(...)`
- `update_comment_status(...)`
- `get_pending_comments(...)`
- `get_comment_by_id(...)`
- `check_facebook_comment_processed(...)`
- `mark_facebook_comment_processed(...)`
- `cleanup_processed_facebook_comments()`
- `create_ticket_from_comment(...)`
- `get_comments_stats(...)`
- `queue_comment_reply(...)`
- `get_pending_comment_replies(...)`
- `update_comment_reply_status(...)`

**Public Wrappers:** All functions have public wrappers with `p_tenant_id` parameter.

---

### 2.2 Edge Functions

#### Extended: `messenger-webhook`

**File:** `supabase/functions/messenger-webhook/index.ts`

Added handling for feed webhook events:
- `feed.comment` - New comment on page post
- `feed.comment.reply` - Reply to a comment
- `feed.comment.edit` - Comment edited
- `feed.comment.remove` - Comment deleted

**New handlers added:**
- `handleCommentEvent()` - Process new comments, store in DB, optionally auto-reply
- `handleCommentEditEvent()` - Update edited comments
- `handleCommentRemoveEvent()` - Mark removed comments as hidden
- `handleAutoReplyToComment()` - Call AI and reply automatically
- `replyToComment()` - Post reply via Graph API

#### New: `facebook-comments-reply`

**File:** `supabase/functions/facebook-comments-reply/index.ts`

Agent-triggered actions:
- `reply` - Public comment reply
- `private_reply` - Private Messenger message
- `hide` / `unhide` - Comment visibility
- `ignore` - Mark as ignored
- `create_ticket` - Create support ticket

---

### 2.3 Provider Updates

#### Types Extended

**File:** `supabase/functions/_shared/messenger-providers/types.ts`

New event types:
```typescript
| 'feed.comment'
| 'feed.comment.reply'
| 'feed.comment.edit'
| 'feed.comment.remove'
```

New interface:
```typescript
interface FacebookCommentEvent {
    commentId: string
    postId: string
    parentCommentId?: string
    fromUserId: string
    fromUserName: string
    message: string
    permalinkUrl?: string
    attachmentUrl?: string
    attachmentType?: string
    verb: 'add' | 'edit' | 'remove' | 'hide' | 'unhide'
    isReply: boolean
    createdTime: Date
}
```

#### Meta Provider Updated

**File:** `supabase/functions/_shared/messenger-providers/meta-messenger.ts`

- Extended webhook payload interface for `changes` array
- Added `parseCommentEvent()` method

---

### 2.4 Admin UI Components

#### Comment Moderation Panel

**File:** `apps/admin/components/messenger/facebook-comments-panel.tsx`

Features:
- Stats dashboard (total, pending, replied, ignored, tickets)
- Comment list with filtering
- AI suggestion display
- Quick actions: Reply, Private Reply, Hide, Ignore, Create Ticket
- Reply dialog with AI pre-fill
- Ticket creation dialog
- Real-time refresh

#### API Route

**File:** `apps/admin/app/api/messenger/comments/action/route.ts`

Proxies actions to `facebook-comments-reply` edge function.

---

## 3. Configuration

### 3.1 Enable Comments in Messenger Config

The Facebook Comments feature reuses the existing Messenger channel configuration. To enable:

```json
{
  "channel_type": "messenger",
  "config": {
    "page_id": "123456789",
    "page_access_token": "EAAxxxxx...",
    "comments_enabled": true,
    "auto_reply_comments": false,
    "auto_hide_negative": false
  }
}
```

### 3.2 Meta App Configuration

In Facebook App Dashboard:
1. Go to **Webhooks** → **Page**
2. Subscribe to `feed` field
3. Ensure webhook URL is set to `messenger-webhook` endpoint

Required permissions:
- `pages_manage_metadata`
- `pages_read_engagement`
- `pages_messaging` (for private replies)

---

## 4. Webhook Flow

```
Facebook Page Post
       ↓
User Comments
       ↓
Meta Webhook → messenger-webhook
       ↓
parseWebhookPayload() detects feed.comment
       ↓
handleCommentEvent()
       ↓
├── Check comments_enabled
├── Deduplication check
├── resolve_facebook_comment() → DB
├── mark_facebook_comment_processed()
└── If auto_reply_enabled:
    └── handleAutoReplyToComment()
        ├── Call ai-chat-rag
        ├── replyToComment() via Graph API
        └── mark_comment_replied()
```

---

## 5. Agent Workflow

```
Agent opens Facebook Comments Panel
       ↓
Views pending comments with AI suggestions
       ↓
Takes action:
├── Reply → Posts public comment
├── Private Reply → Sends Messenger message (1 per comment)
├── Hide → Hides comment on Facebook
├── Ignore → Marks as ignored locally
└── Create Ticket → Creates support ticket linked to comment
```

---

## 6. Database Migration

To deploy to a tenant:

```sql
-- Run the template migration
\i supabase/migrations/templates/create_facebook_comments_tables_and_rpcs.sql

-- Clone to tenant schema (done by tenant provisioning)
```

---

## 7. Testing Checklist

### Webhook Tests
- [ ] Comment webhook received and parsed
- [ ] Comment stored in database
- [ ] Duplicate comments rejected
- [ ] Comment edit updates message
- [ ] Comment delete marks as hidden

### Reply Tests
- [ ] Public reply posts successfully
- [ ] Private reply sends Messenger message
- [ ] Private reply blocked for old comments (>7 days)
- [ ] Private reply blocked for duplicate
- [ ] Comment status updated after reply

### UI Tests
- [ ] Comments list loads correctly
- [ ] Stats display accurate counts
- [ ] Reply dialog works with AI suggestion
- [ ] Hide/unhide toggles correctly
- [ ] Ticket creation links to comment

### Integration Tests
- [ ] End-to-end: Comment → AI Reply → Marked as replied
- [ ] End-to-end: Comment → Agent Reply → Status updated
- [ ] End-to-end: Comment → Create Ticket → Ticket visible

---

## 8. Files Created/Modified

### New Files
| File | Purpose |
|------|---------|
| `supabase/migrations/templates/create_facebook_comments_tables_and_rpcs.sql` | Database schema |
| `supabase/functions/facebook-comments-reply/index.ts` | Agent action handler |
| `apps/admin/components/messenger/facebook-comments-panel.tsx` | Moderation UI |
| `apps/admin/app/api/messenger/comments/action/route.ts` | API route |

### Modified Files
| File | Changes |
|------|---------|
| `supabase/functions/_shared/messenger-providers/types.ts` | Added comment event types |
| `supabase/functions/_shared/messenger-providers/mod.ts` | Export FacebookCommentEvent |
| `supabase/functions/_shared/messenger-providers/meta-messenger.ts` | Parse comment webhooks |
| `supabase/functions/messenger-webhook/index.ts` | Handle comment events |

---

## 9. Related Documentation

- [01_Multi_Platform_Messaging.md](../01_Multi_Platform_Messaging.md)
- [messenger_implementation_plan.md](./messenger_implementation_plan.md.md)
- [Meta Graph API - Comments](https://developers.facebook.com/docs/graph-api/reference/comment/)
- [Meta Webhooks - Page Feed](https://developers.facebook.com/docs/graph-api/webhooks/reference/page/#feed)

---

## 10. Future Enhancements

- [ ] Sentiment analysis on incoming comments
- [ ] Auto-hide negative comments option
- [ ] Bulk reply/action for multiple comments
- [ ] Comment analytics dashboard
- [ ] Response templates for common replies
- [ ] AI confidence threshold for auto-reply
