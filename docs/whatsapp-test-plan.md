# WhatsApp Integration Test Plan

## Overview

This document outlines the testing strategy for the WhatsApp integration feature.

---

## 1. Unit Tests

### Provider Layer

| Test Case | File | Description |
|-----------|------|-------------|
| WAHA: Send message | `waha.test.ts` | Mock HTTP, verify request format |
| WAHA: Parse webhook | `waha.test.ts` | Parse sample payloads |
| WAHA: Verify signature | `waha.test.ts` | HMAC-SHA256 validation |
| Meta: Send message | `meta.test.ts` | Verify Bearer auth |
| Meta: Parse webhook | `meta.test.ts` | Handle message & status events |
| Twilio: Send message | `twilio.test.ts` | Basic auth, form encoding |
| Factory: Create provider | `factory.test.ts` | Config → provider instance |

### Utility Functions

```typescript
// types.test.ts
describe('normalizePhoneNumber', () => {
  test('05XXXXXXXX → +966XXXXXXXX', () => {
    expect(normalizePhoneNumber('0501234567')).toBe('+966501234567')
  })
  test('966XXXXXXXX → +966XXXXXXXX', () => {
    expect(normalizePhoneNumber('966501234567')).toBe('+966501234567')
  })
  test('+966XXXXXXXX → unchanged', () => {
    expect(normalizePhoneNumber('+966501234567')).toBe('+966501234567')
  })
})

describe('sanitizeMessageContent', () => {
  test('removes script tags', () => {
    expect(sanitizeMessageContent('<script>alert(1)</script>hello'))
      .toBe('hello')
  })
  test('limits length to 4000', () => {
    expect(sanitizeMessageContent('a'.repeat(5000))).toHaveLength(4000)
  })
})
```

---

## 2. Integration Tests

### Database RPCs

```bash
# Test in Supabase SQL Editor or via CLI

-- Test: resolve_whatsapp_contact
SELECT * FROM public.resolve_whatsapp_contact(
  'tenant-uuid-here',
  '+966501234567',
  'Test User'
);

-- Test: create_whatsapp_session  
SELECT * FROM public.create_whatsapp_session(
  'tenant-uuid-here',
  'contact-uuid-here'
);

-- Test: get_whatsapp_config
SELECT * FROM public.get_whatsapp_config('tenant-uuid-here');
```

### Edge Function Integration

```bash
# Test webhook endpoint locally
curl -X POST http://localhost:54321/functions/v1/whatsapp-webhook \
  -H "Content-Type: application/json" \
  -H "X-Waha-Signature: test-signature" \
  -d '{
    "event": "message",
    "session": "tenant_test",
    "payload": {
      "id": "msg123",
      "from": "966501234567@c.us",
      "to": "966509876543@c.us",
      "body": "مرحبا",
      "fromMe": false,
      "timestamp": 1704844800
    }
  }'

# Test send endpoint
curl -X POST http://localhost:54321/functions/v1/whatsapp-send \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <service-role-key>" \
  -d '{
    "tenant_id": "tenant-uuid-here",
    "phone_number": "+966501234567",
    "message": "Test message"
  }'
```

---

## 3. End-to-End Tests

### Test Scenario 1: New Customer Message

```
1. Customer sends message to WhatsApp number
2. WAHA forwards webhook to HSA
3. System creates new contact (unauthenticated)
4. System creates chat session
5. AI generates response
6. Response sent back to customer
7. Message stored in chat_messages

Expected:
- New whatsapp_contacts record created
- New chat_sessions record (channel='whatsapp')
- 2 chat_messages records (user + assistant)
```

### Test Scenario 2: Authenticated Customer

```
1. Customer with linked account sends message
2. System resolves contact with user_id
3. AI receives full customer context
4. Personalized response with ticket history

Expected:
- auth_status = 'authenticated'
- AI response includes customer name
- Recent tickets visible in context
```

### Test Scenario 3: Agent Reply

```
1. Agent views ticket with WhatsApp source
2. Agent types reply in conversation panel
3. Message sent via whatsapp-send
4. Customer receives message
5. Ticket comment added

Expected:
- chat_messages record with role='agent'
- ticket_comments record created
- delivery_status updated
```

### Test Scenario 4: Rate Limiting

```
1. Send 31 messages in 1 minute
2. 31st message should be queued

Expected:
- First 30: success
- 31st: queued=true
- whatsapp_message_queue record created
```

---

## 4. Security Tests

### Signature Verification

| Test | Expected |
|------|----------|
| Valid WAHA signature | 200 OK |
| Invalid signature | 401 Unauthorized |
| Missing signature | 401 Unauthorized |
| Expired timestamp | 401 Unauthorized |

### Input Sanitization

| Input | Expected Output |
|-------|-----------------|
| `<script>alert(1)</script>` | `` (removed) |
| `<img onerror="...">` | `&lt;img...` |
| Very long message (10KB) | Truncated to 4KB |

### Multi-Tenant Isolation

```
1. Tenant A sends message
2. Message stored in tenant_a schema
3. Tenant B cannot access Tenant A messages

Verify:
- RLS policies enforced
- Cross-tenant queries fail
- Public RPCs use SET search_path
```

---

## 5. Manual Verification Checklist

### WAHA Setup
- [ ] WAHA Docker deployed
- [ ] Session created and QR scanned
- [ ] Webhook URL configured
- [ ] API key secured

### Admin UI
- [ ] Can enable/disable WhatsApp
- [ ] Can configure provider settings
- [ ] Can see connection status
- [ ] Rate limits configurable

### Agent UI  
- [ ] Conversation panel appears for WhatsApp tickets
- [ ] Messages display correctly (RTL)
- [ ] Can send replies
- [ ] Delivery status shows

### Customer Experience
- [ ] Initial greeting received
- [ ] AI responses are helpful
- [ ] Can request ticket creation
- [ ] Account linking works

---

## 6. Performance Benchmarks

| Metric | Target |
|--------|--------|
| Webhook processing | < 2s |
| AI response time | < 5s |
| Message delivery | < 3s |
| Rate limit check | < 100ms |

---

## 7. Test Commands

```bash
# Run unit tests
npm test -- --testPathPattern=whatsapp

# Run integration tests
npm run test:integration -- whatsapp

# E2E tests (requires WAHA running)
npm run test:e2e -- whatsapp

# Coverage report
npm test -- --coverage --testPathPattern=whatsapp
```

---

## 8. Test Data

### Sample Webhook Payloads

```json
// WAHA Message
{
  "event": "message",
  "session": "tenant_acme",
  "payload": {
    "id": "true_966501234567@c.us_3A123456",
    "from": "966501234567@c.us",
    "to": "966509876543@c.us",
    "body": "مرحبا، أحتاج مساعدة",
    "fromMe": false,
    "hasMedia": false,
    "timestamp": 1704844800
  }
}

// WAHA ACK
{
  "event": "message.ack",
  "session": "tenant_acme",
  "payload": {
    "id": "true_966501234567@c.us_3A123456",
    "ack": 3
  }
}
```

---

## Status

| Test Category | Status |
|---------------|--------|
| Unit Tests | ⏳ Pending |
| Integration Tests | ⏳ Pending |
| E2E Tests | ⏳ Pending |
| Security Tests | ⏳ Pending |
| Manual Verification | ⏳ Pending |
