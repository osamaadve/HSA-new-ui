# 08 — Database Changes

> Required migrations and schema updates for full WAHA integration.

---

## Migration 1: Media Message Support

**File:** `supabase/migrations/YYYYMMDD_whatsapp_media_support.sql`

### 1.1 Extend chat_messages for media

The `chat_messages` table already has a `metadata` JSONB column. Media information should be stored there:

```sql
-- No schema change needed — use existing metadata JSONB column
-- Media messages will store:
-- {
--   "media_type": "image" | "video" | "audio" | "document" | "location" | "contact",
--   "media_url": "https://supabase-storage-url/...",
--   "media_mime_type": "image/jpeg",
--   "media_filename": "photo.jpg",
--   "media_caption": "Check this out",
--   "media_size_bytes": 245000,
--   "original_media_url": "https://waha-server/api/files/...",  -- For debugging
--   "location": { "lat": 24.7136, "lng": 46.6753 },            -- For location messages
--   "contact_vcard": "BEGIN:VCARD\n..."                          -- For contact messages
-- }

-- Add index for media messages lookup (optional, for analytics)
CREATE INDEX IF NOT EXISTS idx_chat_messages_has_media
ON {schema}.chat_messages ((metadata->>'media_type'))
WHERE metadata->>'media_type' IS NOT NULL;
```

### 1.2 Media storage bucket

```sql
-- Create storage bucket for chat media per tenant
-- This should be done via Supabase Storage API, not SQL
-- Pattern: chat-media/{tenant_id}/{contact_id}/{timestamp}_{filename}
--
-- Access policy: service_role only (edge functions upload/download)
-- Retention: configurable per tenant (default 90 days)
```

---

## Migration 2: Reactions Support

**File:** `supabase/migrations/YYYYMMDD_message_reactions.sql`

```sql
-- Add reactions to chat_messages metadata
-- No new table needed — store in metadata JSONB:
-- {
--   "reactions": [
--     { "emoji": "👍", "from": "+966501234567", "timestamp": "2025-01-01T..." },
--     { "emoji": "❤️", "from": "+966509876543", "timestamp": "2025-01-01T..." }
--   ]
-- }

-- Alternatively, if reactions need to be queried independently:
CREATE TABLE IF NOT EXISTS {schema}.message_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL REFERENCES {schema}.chat_messages(id) ON DELETE CASCADE,
    emoji TEXT NOT NULL,
    reactor_phone TEXT NOT NULL,
    reactor_contact_id UUID REFERENCES {schema}.social_media_contacts(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(message_id, reactor_phone)
);

CREATE INDEX idx_message_reactions_message ON {schema}.message_reactions(message_id);
```

---

## Migration 3: WAHA Provider Metadata

**File:** `supabase/migrations/YYYYMMDD_waha_provider_metadata.sql`

```sql
-- Extend messaging_channels config to store WAHA-specific metadata
-- These fields go in the existing config JSONB column:
-- {
--   "waha_server_url": "https://...",
--   "waha_api_key": "...",
--   "waha_session_name": "tenant_slug",
--   "waha_engine": "NOWEB" | "WEBJS" | "GOWS",           -- NEW
--   "waha_webhook_url": "https://.../whatsapp-webhook",   -- NEW (auto-generated)
--   "waha_server_version": "2025.1.0",                    -- NEW (from health check)
--   "waha_proxy_config": { ... },                          -- NEW (optional)
--   "waha_media_storage": "s3" | "local",                 -- NEW
--   "waha_auto_reject_calls": true,                        -- NEW
--   "waha_humanization_enabled": true,                     -- NEW
--   "waha_humanization_delay_min_ms": 800,                -- NEW
--   "waha_humanization_delay_max_ms": 5000,               -- NEW
-- }

-- No DDL changes — just documenting the JSONB structure
-- The config column is already flexible enough
```

---

## Migration 4: Call Events Log

**File:** `supabase/migrations/YYYYMMDD_call_events.sql`

```sql
-- Log incoming WhatsApp calls (auto-rejected or otherwise)
CREATE TABLE IF NOT EXISTS {schema}.call_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    contact_id UUID REFERENCES {schema}.social_media_contacts(id),
    caller_phone TEXT NOT NULL,
    call_waha_id TEXT,          -- WAHA call ID
    is_video BOOLEAN DEFAULT FALSE,
    is_group BOOLEAN DEFAULT FALSE,
    action TEXT NOT NULL,       -- 'rejected', 'received', 'missed'
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_call_events_contact ON {schema}.call_events(contact_id);
CREATE INDEX idx_call_events_created ON {schema}.call_events(created_at);
```

---

## Migration 5: WhatsApp Labels Sync

**File:** `supabase/migrations/YYYYMMDD_whatsapp_labels_sync.sql`

```sql
-- Map WhatsApp Business labels to HSA conversation tags
-- The HSA system already has a conversation_tags table.
-- This migration adds a mapping between WhatsApp label IDs and HSA tag IDs.

CREATE TABLE IF NOT EXISTS {schema}.whatsapp_label_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    whatsapp_label_id TEXT NOT NULL,
    whatsapp_label_name TEXT NOT NULL,
    whatsapp_label_color TEXT,
    hsa_tag_id UUID REFERENCES {schema}.conversation_tags(id) ON DELETE SET NULL,
    auto_sync BOOLEAN DEFAULT TRUE,    -- Auto-sync changes bidirectionally
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(whatsapp_label_id)
);
```

---

## Migration 6: Contact Profile Enrichment

**File:** `supabase/migrations/YYYYMMDD_contact_profile_enrichment.sql`

```sql
-- Add profile fields to social_media_contacts
-- Check if columns exist before adding

DO $$
BEGIN
    -- Avatar URL from WhatsApp profile picture
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = '{schema}'
        AND table_name = 'social_media_contacts'
        AND column_name = 'avatar_url'
    ) THEN
        ALTER TABLE {schema}.social_media_contacts
        ADD COLUMN avatar_url TEXT;
    END IF;

    -- "About" text from WhatsApp profile
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = '{schema}'
        AND table_name = 'social_media_contacts'
        AND column_name = 'about_text'
    ) THEN
        ALTER TABLE {schema}.social_media_contacts
        ADD COLUMN about_text TEXT;
    END IF;

    -- Last profile sync timestamp
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = '{schema}'
        AND table_name = 'social_media_contacts'
        AND column_name = 'profile_synced_at'
    ) THEN
        ALTER TABLE {schema}.social_media_contacts
        ADD COLUMN profile_synced_at TIMESTAMPTZ;
    END IF;

    -- Is blocked flag
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = '{schema}'
        AND table_name = 'social_media_contacts'
        AND column_name = 'is_blocked'
    ) THEN
        ALTER TABLE {schema}.social_media_contacts
        ADD COLUMN is_blocked BOOLEAN DEFAULT FALSE;
    END IF;
END $$;
```

---

## Migration 7: Broadcast WAHA Enhancements

**File:** `supabase/migrations/YYYYMMDD_broadcast_waha_enhancements.sql`

```sql
-- Add WAHA-specific broadcast options
-- These go in the existing broadcasts table metadata

-- No DDL changes needed — use existing JSONB columns
-- Broadcast metadata structure for WAHA:
-- {
--   "provider_type": "waha",
--   "humanization_enabled": true,
--   "delay_between_messages_ms": { "min": 3000, "max": 10000 },
--   "warm_up_mode": false,
--   "phone_verification_enabled": true,  -- Pre-check numbers on WhatsApp
--   "failed_numbers": ["...", "..."],
--   "skip_non_whatsapp": true
-- }
```

---

## RPC Functions Needed

### RPC: Store Media Message

```sql
CREATE OR REPLACE FUNCTION {schema}.store_media_message(
    p_session_id UUID,
    p_role TEXT,
    p_content TEXT,
    p_media_type TEXT,
    p_media_url TEXT,
    p_media_mime_type TEXT,
    p_media_filename TEXT,
    p_media_caption TEXT DEFAULT NULL,
    p_external_message_id TEXT DEFAULT NULL,
    p_channel TEXT DEFAULT 'whatsapp'
) RETURNS UUID AS $$
DECLARE
    v_message_id UUID;
BEGIN
    INSERT INTO {schema}.chat_messages (
        session_id, role, content, channel,
        external_message_id, metadata
    ) VALUES (
        p_session_id, p_role,
        COALESCE(p_media_caption, p_content, '[media]'),
        p_channel, p_external_message_id,
        jsonb_build_object(
            'media_type', p_media_type,
            'media_url', p_media_url,
            'media_mime_type', p_media_mime_type,
            'media_filename', p_media_filename,
            'media_caption', p_media_caption
        )
    ) RETURNING id INTO v_message_id;

    RETURN v_message_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### RPC: Update Message Reaction

```sql
CREATE OR REPLACE FUNCTION {schema}.update_message_reaction(
    p_external_message_id TEXT,
    p_emoji TEXT,
    p_reactor_phone TEXT
) RETURNS VOID AS $$
BEGIN
    -- Upsert reaction in message_reactions table
    INSERT INTO {schema}.message_reactions (
        message_id, emoji, reactor_phone
    )
    SELECT id, p_emoji, p_reactor_phone
    FROM {schema}.chat_messages
    WHERE external_message_id = p_external_message_id
    LIMIT 1
    ON CONFLICT (message_id, reactor_phone)
    DO UPDATE SET emoji = p_emoji;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

---

## Migration 8: Compliance Events (Phase 4)

**File:** `supabase/migrations/YYYYMMDD_compliance_engine_tables.sql`

> Full spec: `11_COMPLIANCE_ENGINE.md` Section 4

```sql
-- High-volume event log for all compliance guard actions
CREATE TABLE IF NOT EXISTS {schema}.compliance_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    severity TEXT NOT NULL DEFAULT 'info',
    data JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_compliance_events_type ON {schema}.compliance_events(event_type);
CREATE INDEX idx_compliance_events_severity ON {schema}.compliance_events(severity)
    WHERE severity IN ('warning', 'error', 'critical');
CREATE INDEX idx_compliance_events_created ON {schema}.compliance_events(created_at);
```

---

## Migration 9: Compliance Scores (Phase 4)

```sql
-- Aggregated compliance scores (calculated every 5 min by health check cron)
CREATE TABLE IF NOT EXISTS {schema}.compliance_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    overall_score INTEGER NOT NULL,
    ban_risk_score INTEGER NOT NULL,
    categories JSONB NOT NULL,
    detected_patterns JSONB DEFAULT '[]',
    recommendations JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_compliance_scores_created ON {schema}.compliance_scores(created_at);
```

---

## Migration 10: Health Checks (Phase 4)

```sql
-- WAHA server health check results (from scheduled cron)
CREATE TABLE IF NOT EXISTS {schema}.waha_health_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    overall_status TEXT NOT NULL,
    checks JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_health_checks_created ON {schema}.waha_health_checks(created_at);
```

---

## Migration 11: Compliance Alerts (Phase 4)

```sql
-- Alerts with acknowledgment state and auto-remediation tracking
CREATE TABLE IF NOT EXISTS {schema}.compliance_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    message TEXT NOT NULL,
    data JSONB DEFAULT '{}',
    acknowledged BOOLEAN DEFAULT FALSE,
    acknowledged_by UUID,
    acknowledged_at TIMESTAMPTZ,
    auto_remediation_applied BOOLEAN DEFAULT FALSE,
    auto_remediation_action TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_compliance_alerts_unack ON {schema}.compliance_alerts(acknowledged)
    WHERE acknowledged = FALSE;
CREATE INDEX idx_compliance_alerts_severity ON {schema}.compliance_alerts(severity);
```

---

## Migration 12: Warmup State (Phase 4)

```sql
-- Per-tenant warm-up tracking for new WAHA accounts
CREATE TABLE IF NOT EXISTS {schema}.waha_warmup_state (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel TEXT NOT NULL DEFAULT 'whatsapp',
    first_message_at TIMESTAMPTZ,
    current_phase TEXT NOT NULL DEFAULT 'week_1',
    daily_limit INTEGER NOT NULL DEFAULT 10,
    is_warmup_complete BOOLEAN DEFAULT FALSE,
    warmup_override BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## Notes

1. All migrations use `{schema}` as placeholder — in production, this is replaced with the tenant's schema name via the template migration system.
2. Migrations should be idempotent (use `IF NOT EXISTS`, `CREATE OR REPLACE`).
3. Media storage quotas should be enforced at the application level, not DB level.
4. The `social_media_contacts` table structure should be verified before applying contact profile enrichment — column names may vary.
5. Compliance events (Migration 8) are high-volume — consider auto-cleanup of records older than 90 days via scheduled function.
6. Migrations 8-12 are part of Phase 4 (Compliance Engine). See `11_COMPLIANCE_ENGINE.md` for full table specs and `12_MONITORING_DASHBOARD.md` for the RPCs that query these tables.
