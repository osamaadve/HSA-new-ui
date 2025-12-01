# Notification Settings Backend Specification

**Date:** December 1, 2024  
**Status:** Backend Required

---

## Overview

Backend API specification for tenant notification settings management. Allows tenants to configure email, Slack, Discord, and in-app notifications with event-specific preferences.

---

## API Endpoints

### 1. Get Notification Settings

**Endpoint:** `GET /api/admin/tenants/:id/notification-settings`

**Description:** Returns current notification settings for a tenant.

**Path Parameters:**
- `id`: Tenant UUID

**Response:**
```json
{
  "settings": {
    "email_enabled": true,
    "email_from_name": "Support Team",
    "email_from_address": "support@example.com",
    "email_reply_to": "support@example.com",
    "in_app_enabled": true,
    "in_app_retention_days": 30,
    "slack_enabled": false,
    "slack_webhook_url": "",
    "slack_channel": "#support",
    "discord_enabled": false,
    "discord_webhook_url": "",
    "events": {
      "ticket_created": {
        "email": true,
        "in_app": true,
        "slack": false,
        "discord": false
      },
      "ticket_assigned": {
        "email": true,
        "in_app": true,
        "slack": false,
        "discord": false
      },
      ...
    }
  }
}
```

**Default Settings:**
If no settings exist, return sensible defaults:
- Email: enabled
- In-app: enabled, 30-day retention
- Slack/Discord: disabled
- All events: email and in-app enabled

**Permissions:** System Admin or Tenant Owner

---

### 2. Update Notification Settings

**Endpoint:** `PATCH /api/admin/tenants/:id/notification-settings`

**Description:** Updates notification settings for a tenant.

**Path Parameters:**
- `id`: Tenant UUID

**Request Body:**
```json
{
  "email_enabled": true,
  "email_from_name": "Support Team",
  "email_from_address": "support@example.com",
  "email_reply_to": "support@example.com",
  "in_app_enabled": true,
  "in_app_retention_days": 30,
  "slack_enabled": true,
  "slack_webhook_url": "https://hooks.slack.com/services/...",
  "slack_channel": "#support-tickets",
  "discord_enabled": false,
  "discord_webhook_url": "",
  "events": {
    "ticket_created": {
      "email": true,
      "in_app": true,
      "slack": true,
      "discord": false
    },
    ...
  }
}
```

**Validation:**
- `email_from_address`: Must be valid email if email_enabled
- `email_reply_to`: Must be valid email if provided
- `in_app_retention_days`: Must be between 7 and 90
- `slack_webhook_url`: Must be valid HTTPS URL if slack_enabled
- `discord_webhook_url`: Must be valid HTTPS URL if discord_enabled
- `events`: Must contain all required event types

**Response:**
```json
{
  "success": true,
  "settings": { /* updated settings */ }
}
```

**Permissions:** System Admin or Tenant Owner

---

### 3. Test Notification

**Endpoint:** `POST /api/admin/tenants/:id/notification-settings/test`

**Description:** Sends a test notification to verify configuration.

**Path Parameters:**
- `id`: Tenant UUID

**Request Body:**
```json
{
  "channel": "email" | "slack" | "discord"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Test slack notification sent successfully"
}
```

**Behavior:**
- **Email**: Sends test email to `email_from_address`
- **Slack**: Posts test message to configured webhook
- **Discord**: Posts test message to configured webhook

**Error Responses:**
- 400: Invalid channel or missing configuration
- 500: Failed to send notification (webhook error, SMTP error, etc.)

**Rate Limiting:** 10 requests per minute per tenant

**Permissions:** System Admin or Tenant Owner

---

## Database Schema

### Option 1: JSONB Column (Recommended)

Add column to existing `public.tenants` table:

```sql
ALTER TABLE public.tenants 
ADD COLUMN notification_settings JSONB DEFAULT '{
  "email_enabled": true,
  "in_app_enabled": true,
  "in_app_retention_days": 30,
  "slack_enabled": false,
  "discord_enabled": false,
  "events": {}
}'::jsonb;

-- Index for querying specific settings
CREATE INDEX idx_tenants_notification_settings 
ON public.tenants USING GIN (notification_settings);
```

### Option 2: Separate Table

```sql
CREATE TABLE tenant_notification_settings (
  tenant_id UUID PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  
  -- Email Settings
  email_enabled BOOLEAN DEFAULT true,
  email_from_name VARCHAR(255),
  email_from_address VARCHAR(255),
  email_reply_to VARCHAR(255),
  
  -- In-App Settings
  in_app_enabled BOOLEAN DEFAULT true,
  in_app_retention_days INTEGER DEFAULT 30 CHECK (in_app_retention_days BETWEEN 7 AND 90),
  
  -- Slack Settings
  slack_enabled BOOLEAN DEFAULT false,
  slack_webhook_url TEXT,
  slack_channel VARCHAR(255),
  
  -- Discord Settings
  discord_enabled BOOLEAN DEFAULT false,
  discord_webhook_url TEXT,
  
  -- Event Configuration (JSONB)
  events JSONB DEFAULT '{}'::jsonb,
  
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Trigger to update updated_at
CREATE TRIGGER update_notification_settings_updated_at
  BEFORE UPDATE ON tenant_notification_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

**Recommendation:** Use Option 1 (JSONB column) for simplicity unless settings become very complex.

---

## Event Types

Required notification events:

```typescript
const NOTIFICATION_EVENTS = [
  'ticket_created',
  'ticket_assigned',
  'ticket_status_changed',
  'ticket_resolved',
  'new_customer_message',
  'sla_breach_warning',
  'team_assignment',
]
```

Each event has configuration for: `email`, `in_app`, `slack`, `discord`

---

## Security Considerations

### Webhook URL Encryption
- Webhook URLs contain sensitive tokens
- **Must** be encrypted at rest in database
- Use `pgcrypto` extension or application-level encryption

```sql
-- Example encryption (if using pgcrypto)
SELECT pgp_sym_encrypt(
  'https://hooks.slack.com/services/...',
  current_setting('app.settings.encryption_key')
);
```

### Validation
- Validate webhook URLs before saving
- Verify HTTPS protocol (reject HTTP)
- Consider implementing webhook signature verification

### Rate Limiting
- Test notification endpoint: 10/minute per tenant
- Actual notification sending: implement retry logic with exponential backoff

---

## Implementation Notes

### Email Sending
- Use existing email service (SendGrid, SES, etc.)
- Validate email settings before enabling
- Consider DKIM/SPF configuration for custom from addresses

### Slack Integration
- Webhook format: `POST https://hooks.slack.com/services/...`
- Payload example:
```json
{
  "text": "New ticket created: #1234",
  "username": "Support Bot",
  "channel": "#support-tickets"
}
```

### Discord Integration
- Webhook format: `POST https://discord.com/api/webhooks/...`
- Payload example:
```json
{
  "content": "New ticket created: #1234",
  "username": "Support Bot"
}
```

### Notification Retention
- Background job to clean up old in-app notifications
- Run daily, delete notifications older than `in_app_retention_days`

---

## Testing Checklist

- [ ] Create/update notification settings API route
- [ ] Implement GET handler
- [ ] Implement PATCH handler with validation
- [ ] Implement test notification endpoint
- [ ] Add encryption for webhook URLs
- [ ] Test email sending
- [ ] Test Slack webhook
- [ ] Test Discord webhook
- [ ] Implement rate limiting
- [ ] Add error handling for failed webhooks
- [ ] Test with invalid URLs/configurations
- [ ] Verify permissions (system admin, tenant owner)

---

## Error Handling

### Webhook Failures
- Log webhook errors but don't block user operations
- Retry failed webhooks (3 attempts with exponential backoff)
- Send alert to tenant owner if webhooks consistently fail

### Email Failures
- Log SMTP errors
- Queue failed emails for retry
- Alert tenant owner if email service is down

---

## Future Enhancements

- [ ] Email templates customization
- [ ] SMS notifications (Twilio integration)
- [ ] Push notifications (mobile apps)
- [ ] Microsoft Teams integration
- [ ] Notification history/logs
- [ ] User-level notification preferences
- [ ] Notification scheduling (quiet hours)
