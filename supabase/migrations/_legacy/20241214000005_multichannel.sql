-- ============================================================================
-- MULTI-CHANNEL SUPPORT - Widget config and messaging channels
-- Created: December 14, 2025
-- ============================================================================

SET search_path TO template;

-- Widget Configuration Table
CREATE TABLE IF NOT EXISTS widget_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    is_enabled BOOLEAN DEFAULT true,
    allowed_domains TEXT[] DEFAULT '{}',
    primary_color VARCHAR(20) DEFAULT '#3B82F6',
    greeting_message TEXT DEFAULT 'مرحباً! كيف يمكنني مساعدتك؟',
    position VARCHAR(20) DEFAULT 'bottom-right' CHECK (position IN ('bottom-right', 'bottom-left')),
    logo_url TEXT,
    custom_css TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Messaging Channels Table (WhatsApp, SMS, etc.)
CREATE TABLE IF NOT EXISTS messaging_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_type VARCHAR(30) NOT NULL CHECK (channel_type IN ('whatsapp', 'sms', 'telegram', 'messenger')),
    provider VARCHAR(30) NOT NULL CHECK (provider IN ('twilio', 'meta', 'messagebird', 'vonage', 'custom')),
    is_enabled BOOLEAN DEFAULT false,
    config JSONB DEFAULT '{}',
    -- Config examples:
    -- Twilio: { "account_sid": "...", "auth_token": "...", "phone_number": "..." }
    -- Meta: { "access_token": "...", "phone_number_id": "...", "verify_token": "..." }
    webhook_secret TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messaging_channels_type ON messaging_channels(channel_type);

-- Chat Attachments Table
CREATE TABLE IF NOT EXISTS chat_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID REFERENCES chat_messages(id) ON DELETE CASCADE,
    session_id UUID REFERENCES chat_sessions(id) ON DELETE CASCADE,
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_attachments_session ON chat_attachments(session_id);
CREATE INDEX IF NOT EXISTS idx_chat_attachments_message ON chat_attachments(message_id);

-- Add channel source to chat_sessions
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = 'template' AND table_name = 'chat_sessions' AND column_name = 'channel'
    ) THEN
        ALTER TABLE template.chat_sessions 
        ADD COLUMN channel VARCHAR(30) DEFAULT 'web' CHECK (channel IN ('web', 'widget', 'whatsapp', 'sms', 'telegram', 'messenger', 'email'));
    END IF;
    
    IF NOT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = 'template' AND table_name = 'chat_sessions' AND column_name = 'external_id'
    ) THEN
        ALTER TABLE template.chat_sessions ADD COLUMN external_id TEXT;
    END IF;
END $$;

SET search_path TO public;

-- ============================================================================
-- RPC FUNCTIONS
-- ============================================================================

-- Get Widget Config
CREATE OR REPLACE FUNCTION get_widget_config(
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
    v_config JSONB;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT to_jsonb(wc.*) FROM %I.widget_config wc LIMIT 1
    ', v_schema) INTO v_config;

    IF v_config IS NULL THEN
        -- Return defaults
        RETURN jsonb_build_object(
            'is_enabled', true,
            'allowed_domains', '[]'::jsonb,
            'primary_color', '#3B82F6',
            'greeting_message', 'مرحباً! كيف يمكنني مساعدتك؟',
            'position', 'bottom-right'
        );
    END IF;

    RETURN v_config;
END;
$$;

-- Update Widget Config
CREATE OR REPLACE FUNCTION update_widget_config(
    p_tenant_id UUID,
    p_config JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Upsert config
    EXECUTE format('
        INSERT INTO %I.widget_config (
            is_enabled, allowed_domains, primary_color, greeting_message, position, logo_url, custom_css
        ) VALUES (
            COALESCE(($1->>''is_enabled'')::boolean, true),
            COALESCE(ARRAY(SELECT jsonb_array_elements_text($1->''allowed_domains'')), ''{}''),
            COALESCE($1->>''primary_color'', ''#3B82F6''),
            COALESCE($1->>''greeting_message'', ''مرحباً! كيف يمكنني مساعدتك؟''),
            COALESCE($1->>''position'', ''bottom-right''),
            $1->>''logo_url'',
            $1->>''custom_css''
        )
        ON CONFLICT (id) DO UPDATE SET
            is_enabled = EXCLUDED.is_enabled,
            allowed_domains = EXCLUDED.allowed_domains,
            primary_color = EXCLUDED.primary_color,
            greeting_message = EXCLUDED.greeting_message,
            position = EXCLUDED.position,
            logo_url = EXCLUDED.logo_url,
            custom_css = EXCLUDED.custom_css,
            updated_at = NOW()
        RETURNING id
    ', v_schema) INTO v_id USING p_config;

    RETURN jsonb_build_object('success', true, 'id', v_id);
END;
$$;

-- Get Messaging Channel Config
CREATE OR REPLACE FUNCTION get_messaging_channel(
    p_tenant_id UUID,
    p_channel_type VARCHAR(30)
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER STABLE AS $$
DECLARE
    v_schema TEXT;
    v_channel JSONB;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found');
    END IF;

    EXECUTE format('
        SELECT jsonb_build_object(
            ''id'', id,
            ''channel_type'', channel_type,
            ''provider'', provider,
            ''is_enabled'', is_enabled
        ) FROM %I.messaging_channels WHERE channel_type = $1 LIMIT 1
    ', v_schema) INTO v_channel USING p_channel_type;

    RETURN COALESCE(v_channel, jsonb_build_object('is_enabled', false));
END;
$$;

-- Save Chat Attachment
CREATE OR REPLACE FUNCTION save_chat_attachment(
    p_tenant_id UUID,
    p_session_id UUID,
    p_message_id UUID,
    p_file_name TEXT,
    p_file_path TEXT,
    p_file_type TEXT,
    p_file_size INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema TEXT;
    v_id UUID;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.chat_attachments (session_id, message_id, file_name, file_path, file_type, file_size)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
    ', v_schema) INTO v_id USING p_session_id, p_message_id, p_file_name, p_file_path, p_file_type, p_file_size;

    RETURN jsonb_build_object('success', true, 'attachment_id', v_id);
END;
$$;

-- ============================================================================
-- Helper: Add multichannel tables to existing schemas
-- ============================================================================

CREATE OR REPLACE FUNCTION add_multichannel_to_schema(p_schema_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_changes INTEGER := 0;
BEGIN
    -- Widget config
    IF NOT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'widget_config'
    ) THEN
        EXECUTE format('
            CREATE TABLE %I.widget_config (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                is_enabled BOOLEAN DEFAULT true,
                allowed_domains TEXT[] DEFAULT ''{}'',
                primary_color VARCHAR(20) DEFAULT ''#3B82F6'',
                greeting_message TEXT DEFAULT ''مرحباً! كيف يمكنني مساعدتك؟'',
                position VARCHAR(20) DEFAULT ''bottom-right'',
                logo_url TEXT,
                custom_css TEXT,
                metadata JSONB DEFAULT ''{}'',
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            )', p_schema_name);
        v_changes := v_changes + 1;
    END IF;

    -- Messaging channels
    IF NOT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'messaging_channels'
    ) THEN
        EXECUTE format('
            CREATE TABLE %I.messaging_channels (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                channel_type VARCHAR(30) NOT NULL,
                provider VARCHAR(30) NOT NULL,
                is_enabled BOOLEAN DEFAULT false,
                config JSONB DEFAULT ''{}'',
                webhook_secret TEXT,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            )', p_schema_name);
        v_changes := v_changes + 1;
    END IF;

    -- Attachments
    IF NOT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = p_schema_name AND table_name = 'chat_attachments'
    ) THEN
        EXECUTE format('
            CREATE TABLE %I.chat_attachments (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                message_id UUID REFERENCES %I.chat_messages(id) ON DELETE CASCADE,
                session_id UUID REFERENCES %I.chat_sessions(id) ON DELETE CASCADE,
                file_name TEXT NOT NULL,
                file_path TEXT NOT NULL,
                file_type TEXT,
                file_size INTEGER,
                created_at TIMESTAMPTZ DEFAULT NOW()
            )', p_schema_name, p_schema_name, p_schema_name);
        v_changes := v_changes + 1;
    END IF;

    -- Add channel column
    IF NOT EXISTS (
        SELECT FROM information_schema.columns 
        WHERE table_schema = p_schema_name AND table_name = 'chat_sessions' AND column_name = 'channel'
    ) THEN
        EXECUTE format('ALTER TABLE %I.chat_sessions ADD COLUMN channel VARCHAR(30) DEFAULT ''web''', p_schema_name);
        v_changes := v_changes + 1;
    END IF;

    RETURN jsonb_build_object('success', true, 'changes', v_changes);
END;
$$;

-- Apply to all schemas
CREATE OR REPLACE FUNCTION add_multichannel_to_all_schemas()
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
    v_schema RECORD;
    v_results JSONB := '[]'::jsonb;
BEGIN
    -- Process only schemas that actually exist
    FOR v_schema IN 
        SELECT t.schema_name 
        FROM public.tenants t
        WHERE t.status = 'active'
        AND EXISTS (
            SELECT 1 FROM information_schema.schemata s 
            WHERE s.schema_name = t.schema_name
        )
    LOOP
        v_results := v_results || jsonb_build_array(add_multichannel_to_schema(v_schema.schema_name));
    END LOOP;
    RETURN v_results;
END;
$$;

-- ============================================================================
-- GRANTS
-- ============================================================================

GRANT EXECUTE ON FUNCTION get_widget_config TO authenticated;
GRANT EXECUTE ON FUNCTION update_widget_config TO authenticated;
GRANT EXECUTE ON FUNCTION get_messaging_channel TO authenticated;
GRANT EXECUTE ON FUNCTION save_chat_attachment TO authenticated;
GRANT EXECUTE ON FUNCTION add_multichannel_to_schema TO service_role;
GRANT EXECUTE ON FUNCTION add_multichannel_to_all_schemas TO service_role;

-- Apply
SELECT add_multichannel_to_all_schemas();
