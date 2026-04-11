# 03 — WAHA Capabilities Map

> Complete inventory of WAHA API features mapped to HSA system needs.

---

## 1. Messaging

### 1.1 Send Messages

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `POST /api/sendText` | Send text message | ✅ Already implemented | — |
| `POST /api/sendImage` | Send image (URL or base64) | Agents reply with images, broadcast media | P0 |
| `POST /api/sendFile` | Send document/file | Agents send files to customers | P0 |
| `POST /api/sendVoice` | Send voice message (OGG opus) | Voice replies | P1 |
| `POST /api/sendVideo` | Send video | Video content delivery | P1 |
| `POST /api/sendPoll` | Send interactive poll | Customer feedback, surveys | P2 |
| `POST /api/sendLocation` | Send location pin | Business location sharing | P2 |
| `POST /api/sendContactVcard` | Send contact card | Share business contacts | P3 |
| `POST /api/sendButtons` | Send button message (NOWEB only) | Quick reply options | P2 |
| `POST /api/sendList` | Send list message (NOWEB only) | Menu/catalog selection | P2 |
| `POST /api/star` | Star a message | Mark important messages | P3 |
| `POST /api/reaction` | Send reaction emoji | React to customer messages | P2 |
| `PUT /api/{session}/chats/{chatId}/messages/{messageId}` | Edit sent message | Correct agent mistakes | P3 |
| `DELETE /api/{session}/chats/{chatId}/messages/{messageId}` | Delete sent message | Remove erroneous messages | P3 |
| `POST /api/sendText` with `reply_to` | Reply to specific message | Contextual replies | P1 |
| `POST /api/forwardMessage` | Forward message | Forward to another chat | P3 |

### 1.2 Receive Messages

| Feature | Description | HSA Need | Priority |
|---------|-------------|----------|----------|
| `message` webhook event | Receive text messages | ✅ Already implemented | — |
| Media file download via `payload.media.url` | Download received images/voice/docs | Display media in chat panel | P0 |
| `message.any` event | Receive ALL message types incl. system | Comprehensive logging | P1 |
| `message.reaction` event | Receive reaction notifications | Show reactions in UI | P2 |
| `message.revoked` event | Handle deleted messages | Update UI when msg deleted | P2 |
| `message.waiting` event | Message decryption pending | Show loading state | P3 |
| Poll vote events (`poll.vote`, `poll.vote.failed`) | Track poll responses | Survey results | P2 |

### 1.3 Message Acknowledgment

| Feature | Description | HSA Need | Priority |
|---------|-------------|----------|----------|
| `message.ack` event (ack=1: sent) | Message sent to server | ✅ Already implemented | — |
| `message.ack` event (ack=2: delivered) | Message delivered to device | ✅ Already implemented | — |
| `message.ack` event (ack=3: read) | Message read by recipient | ✅ Already implemented | — |

---

## 2. Presence & Humanization

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `POST /api/sendSeen` | Mark message as read | **Critical for ban avoidance** | P0 |
| `POST /api/startTyping` | Show typing indicator | **Critical for ban avoidance** | P0 |
| `POST /api/stopTyping` | Stop typing indicator | Part of humanization flow | P0 |
| `PUT /api/{session}/presence` | Set online/offline status | Control bot presence | P1 |
| `GET /api/{session}/presence` | Get contact's presence | Show online status in UI | P2 |
| `POST /api/{session}/presence/subscribe` | Subscribe to presence changes | Real-time online status | P2 |
| `presence.update` event | Presence change notification | Live status updates | P2 |

### Humanization Flow (Must Implement)

```
1. Receive message webhook
2. POST /api/sendSeen (chatId, messageId)     ← Mark as read
3. POST /api/startTyping (chatId)              ← Show typing...
4. Wait: random delay based on response length (len/3.3 * random(0.7, 1.3))
5. POST /api/stopTyping (chatId)               ← Stop typing
6. POST /api/sendText (chatId, text)           ← Send response
```

---

## 3. Session Management

| WAHA Endpoint | Description | HSA Status | Priority |
|---------------|-------------|------------|----------|
| `POST /api/sessions/start` | Start session | ✅ Implemented | — |
| `POST /api/sessions/{name}/stop` | Stop session | ✅ Implemented | — |
| `GET /api/sessions/{name}` | Get session status | ✅ Implemented | — |
| `GET /api/sessions/{name}/qr` | Get QR code | ✅ Implemented | — |
| `POST /api/sessions/{name}/restart` | Restart session | ✅ Via UI button | — |
| `DELETE /api/sessions/{name}` | Delete session | ✅ Via UI button | — |
| `POST /api/sessions/logout` | Logout (clear auth) | ❌ Missing | P1 |
| `GET /api/sessions` | List all sessions | ❌ Missing | P2 |
| `PUT /api/sessions/{name}` | Update session config | ❌ Missing | P1 |
| `session.status` event | Session status change | ✅ Implemented | — |
| Pairing code auth | Link without QR scan | ❌ Missing | P2 |
| Session config: webhooks, metadata, proxy | Full session config | ⚠️ Partial (no webhook URL set) | P1 |

---

## 4. Contacts Management

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `GET /api/contacts/all` | List all WhatsApp contacts | Sync with HSA contacts DB | P2 |
| `GET /api/contacts/check-exists` | Verify phone on WhatsApp | Pre-validate before broadcast | P1 |
| `GET /api/contacts` | Get single contact info | Contact enrichment | P2 |
| `GET /api/contacts/{contactId}/about` | Get contact about/bio | Contact profile | P3 |
| `GET /api/contacts/{contactId}/profile-picture` | Get contact avatar | Display in chat UI | P2 |
| `PUT /api/contacts` | Update contact (WAHA Plus) | Sync display names | P3 |
| `POST /api/contacts/block` | Block contact | Block abusive users | P2 |
| `POST /api/contacts/unblock` | Unblock contact | Unblock users | P2 |

---

## 5. Chat Operations

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `GET /api/{session}/chats` | List chats | Sync chat list | P2 |
| `GET /api/{session}/chats/{chatId}/messages` | Get message history | Backfill chat history | P2 |
| `POST /api/{session}/chats/{chatId}/archive` | Archive chat | Clean up old chats | P3 |
| `POST /api/{session}/chats/{chatId}/unread` | Mark as unread | Agent workflow | P3 |
| `DELETE /api/{session}/chats/{chatId}` | Delete chat | Data cleanup | P3 |
| `PUT /api/{session}/chats/{chatId}/messages/{id}/pin` | Pin message | Highlight important msgs | P3 |

---

## 6. Labels (WhatsApp Business)

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `GET /api/{session}/labels` | Get all labels | Sync with HSA tags | P2 |
| `POST /api/{session}/labels` | Create label | Create from HSA | P2 |
| `PUT /api/{session}/labels/{id}` | Update label | Sync updates | P3 |
| `DELETE /api/{session}/labels/{id}` | Delete label | Sync deletions | P3 |
| `GET /api/{session}/labels/{id}/chats` | Get chats by label | Filter by label | P2 |
| `PUT /api/{session}/labels/chats/{chatId}` | Assign labels to chat | Tag conversations | P2 |
| `label.upsert` / `label.deleted` events | Real-time label changes | Sync events | P2 |
| `label.chat.added` / `label.chat.deleted` | Chat-label association changes | Sync events | P2 |

---

## 7. Groups

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `POST /api/{session}/groups` | Create group | Group messaging | P3 |
| `GET /api/{session}/groups` | List groups | Group management | P3 |
| `GET /api/{session}/groups/{id}` | Get group info | Group details | P3 |
| Group participant management | Add/remove members | Group admin | P3 |
| `group.join` / `group.leave` events | Track membership | Group analytics | P3 |

---

## 8. Status (Stories)

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `POST /api/{session}/status/text` | Post text status | Business announcements | P3 |
| `POST /api/{session}/status/image` | Post image status | Marketing content | P3 |
| `POST /api/{session}/status/video` | Post video status | Marketing content | P3 |
| `DELETE /api/{session}/status/{id}` | Delete status | Content management | P3 |

---

## 9. Event Messages

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `POST /api/{session}/events` | Send event/appointment | Appointment reminders | P2 |
| `event.response` event | RSVP tracking | Appointment confirmations | P2 |

---

## 10. Calls

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `POST /api/{session}/calls/reject` | Auto-reject calls | Bot shouldn't answer calls | P2 |
| `call.received` event | Incoming call notification | Log call attempts | P2 |

---

## 11. Observability

| WAHA Endpoint | Description | HSA Need | Priority |
|---------------|-------------|----------|----------|
| `GET /ping` | Service alive check | Health monitoring | P1 |
| `GET /api/server/version` | Server version | Display in admin panel | P2 |
| `GET /api/server/status` | Uptime info | Monitoring dashboard | P2 |
| `GET /health` (WAHA Plus) | Detailed health check | Alert on degradation | P1 |

---

## 12. Storage Configuration

| Feature | Description | HSA Need | Priority |
|---------|-------------|----------|----------|
| S3 media storage | Store media in S3-compatible | Use Supabase Storage | P1 |
| PostgreSQL session storage | Store sessions in PG | Use Supabase PostgreSQL | P2 |
| Storage namespace | Isolate tenant data | Multi-tenant isolation | P1 |

---

## Engine Comparison for HSA

| Feature | NOWEB | WEBJS | GOWS |
|---------|-------|-------|------|
| Lightweight (no browser) | ✅ | ❌ | ✅ |
| Lower ban risk | ❌ | ✅ | ❌ |
| Buttons/Lists support | ✅ | ❌ | ❌ |
| Polls support | ✅ | ❌ | ✅ |
| Labels support | ✅ | ❌ | ❌ |
| Event messages | ✅ | ❌ | ❌ |
| Recommended for HSA | ✅ (Primary) | ✅ (Backup for high-value) | ❌ |

**Recommendation:** Default to **NOWEB** for production (most features, lightest resource usage). Offer **WEBJS** as option for tenants with high-value numbers who prioritize ban avoidance.
