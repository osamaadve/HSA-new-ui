-- =====================================================
-- PHASE 6: MESSENGER INTEGRATION MIGRATION
-- Creates Messenger-specific tables and functions
-- Following the same patterns as WhatsApp integration
-- =====================================================

-- =====================================================
-- PART 1: UPDATE TEMPLATE SCHEMA
-- These changes will be applied to new tenant schemas
-- =====================================================

-- Add messenger tables to template_tenant_schema
DO $$
BEGIN
    -- Create messenger_contacts table if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template_tenant_schema' 
        AND table_name = 'messenger_contacts'
    ) THEN
        CREATE TABLE template_tenant_schema.messenger_contacts (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            psid VARCHAR NOT NULL UNIQUE,              -- Facebook Page-Scoped ID
            user_id UUID REFERENCES template_tenant_schema.users(id) ON DELETE SET NULL,
            display_name VARCHAR,
            first_name VARCHAR,
            last_name VARCHAR,
            profile_pic_url VARCHAR,
            locale VARCHAR,
            auth_status VARCHAR DEFAULT 'unauthenticated' 
                CHECK (auth_status IN ('unauthenticated', 'pending_verification', 'authenticated')),
            verification_code VARCHAR,
            verification_expires_at TIMESTAMPTZ,
            verification_attempts INTEGER DEFAULT 0,
            pending_email VARCHAR,
            last_verified_at TIMESTAMPTZ,
            last_message_at TIMESTAMPTZ,
            total_messages INTEGER DEFAULT 0,
            is_blocked BOOLEAN DEFAULT FALSE,
            metadata JSONB DEFAULT '{}',
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE INDEX idx_messenger_contacts_psid ON template_tenant_schema.messenger_contacts(psid);
        CREATE INDEX idx_messenger_contacts_user_id ON template_tenant_schema.messenger_contacts(user_id);
        CREATE INDEX idx_messenger_contacts_auth_status ON template_tenant_schema.messenger_contacts(auth_status);

        RAISE NOTICE 'Created messenger_contacts table in template';
    END IF;

    -- Create messenger_messages table for history
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template_tenant_schema' 
        AND table_name = 'messenger_messages'
    ) THEN
        CREATE TABLE template_tenant_schema.messenger_messages (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            contact_id UUID NOT NULL REFERENCES template_tenant_schema.messenger_contacts(id) ON DELETE CASCADE,
            message_id VARCHAR UNIQUE,                 -- Facebook message ID
            direction VARCHAR NOT NULL CHECK (direction IN ('inbound', 'outbound')),
            content TEXT,
            message_type VARCHAR DEFAULT 'text',       -- text, image, button, quick_reply, etc.
            attachments JSONB,
            delivery_status VARCHAR DEFAULT 'sent' 
                CHECK (delivery_status IN ('pending', 'sent', 'delivered', 'read', 'failed')),
            failure_reason VARCHAR,
            metadata JSONB DEFAULT '{}',
            created_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE INDEX idx_messenger_messages_contact_id ON template_tenant_schema.messenger_messages(contact_id);
        CREATE INDEX idx_messenger_messages_message_id ON template_tenant_schema.messenger_messages(message_id);
        CREATE INDEX idx_messenger_messages_created_at ON template_tenant_schema.messenger_messages(created_at);

        RAISE NOTICE 'Created messenger_messages table in template';
    END IF;

    -- Create processed_messenger_messages table for deduplication
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'template_tenant_schema' 
        AND table_name = 'processed_messenger_messages'
    ) THEN
        CREATE TABLE template_tenant_schema.processed_messenger_messages (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            message_id VARCHAR NOT NULL UNIQUE,
            contact_id UUID REFERENCES template_tenant_schema.messenger_contacts(id),
            processed_at TIMESTAMPTZ DEFAULT NOW()
        );

        CREATE INDEX idx_processed_messenger_msg_id ON template_tenant_schema.processed_messenger_messages(message_id);

        RAISE NOTICE 'Created processed_messenger_messages table in template';
    END IF;
END $$;

-- =====================================================
-- PART 2: PUBLIC SCHEMA FUNCTIONS
-- RPC functions accessible from Edge Functions
-- =====================================================

-- Drop existing functions for clean replacement
DROP FUNCTION IF EXISTS public.get_messenger_config(UUID);
DROP FUNCTION IF EXISTS public.get_messenger_channel_by_page_id(VARCHAR);
DROP FUNCTION IF EXISTS public.resolve_messenger_contact(UUID, VARCHAR, VARCHAR);

-- Get Messenger config for a tenant
CREATE OR REPLACE FUNCTION public.get_messenger_config(
    p_tenant_id UUID
)
RETURNS TABLE (
    id UUID,
    tenant_id UUID,
    tenant_schema_name VARCHAR,
    provider_type VARCHAR,
    config JSONB,
    webhook_secret VARCHAR,
    is_enabled BOOLEAN,
    auth_settings JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema VARCHAR;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    -- Return messenger channel config
    RETURN QUERY EXECUTE format($q$
        SELECT 
            mc.id,
            %L::UUID as tenant_id,
            %L::VARCHAR as tenant_schema_name,
            mc.provider_type::VARCHAR,
            mc.config,
            mc.webhook_secret,
            mc.is_enabled,
            mc.auth_settings
        FROM %I.messaging_channels mc
        WHERE mc.channel_type = 'messenger'
        AND mc.is_enabled = true
        LIMIT 1
    $q$, p_tenant_id, v_schema, v_schema);
END;
$$;

-- Get Messenger channel by Facebook Page ID
CREATE OR REPLACE FUNCTION public.get_messenger_channel_by_page_id(
    p_page_id VARCHAR
)
RETURNS TABLE (
    id UUID,
    tenant_id UUID,
    tenant_schema_name VARCHAR,
    provider_type VARCHAR,
    config JSONB,
    webhook_secret VARCHAR,
    is_enabled BOOLEAN,
    auth_settings JSONB
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    tenant_rec RECORD;
    channel_rec RECORD;
BEGIN
    -- Search through all active tenants
    FOR tenant_rec IN 
        SELECT t.id, t.schema_name 
        FROM public.tenants t 
        WHERE t.status = 'active'
    LOOP
        BEGIN
            EXECUTE format($q$
                SELECT 
                    mc.id,
                    mc.provider_type,
                    mc.config,
                    mc.webhook_secret,
                    mc.is_enabled,
                    mc.auth_settings
                FROM %I.messaging_channels mc
                WHERE mc.channel_type = 'messenger'
                AND mc.is_enabled = true
                AND (
                    mc.config->>'page_id' = $1 OR
                    mc.config->>'pageId' = $1
                )
                LIMIT 1
            $q$, tenant_rec.schema_name)
            INTO channel_rec
            USING p_page_id;

            IF channel_rec.id IS NOT NULL THEN
                RETURN QUERY SELECT 
                    channel_rec.id,
                    tenant_rec.id,
                    tenant_rec.schema_name::VARCHAR,
                    channel_rec.provider_type::VARCHAR,
                    channel_rec.config,
                    channel_rec.webhook_secret,
                    channel_rec.is_enabled,
                    channel_rec.auth_settings;
                RETURN;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            -- Continue to next tenant if error
            NULL;
        END;
    END LOOP;
END;
$$;

-- Resolve or create Messenger contact
CREATE OR REPLACE FUNCTION public.resolve_messenger_contact(
    p_tenant_id UUID,
    p_psid VARCHAR,
    p_display_name VARCHAR DEFAULT NULL
)
RETURNS TABLE (
    contact_id UUID,
    user_id UUID,
    auth_status VARCHAR,
    display_name VARCHAR,
    is_new_contact BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema VARCHAR;
    v_contact_id UUID;
    v_user_id UUID;
    v_auth_status VARCHAR;
    v_display_name VARCHAR;
    v_is_new BOOLEAN := FALSE;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema
    FROM public.tenants t
    WHERE t.id = p_tenant_id;

    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;

    -- Try to find existing contact
    EXECUTE format($q$
        SELECT id, user_id, auth_status, display_name
        FROM %I.messenger_contacts
        WHERE psid = $1
    $q$, v_schema)
    INTO v_contact_id, v_user_id, v_auth_status, v_display_name
    USING p_psid;

    -- Create new contact if not exists
    IF v_contact_id IS NULL THEN
        v_is_new := TRUE;
        v_auth_status := 'unauthenticated';
        v_display_name := p_display_name;

        EXECUTE format($q$
            INSERT INTO %I.messenger_contacts (psid, display_name, auth_status, last_message_at)
            VALUES ($1, $2, 'unauthenticated', NOW())
            RETURNING id
        $q$, v_schema)
        INTO v_contact_id
        USING p_psid, p_display_name;
    ELSE
        -- Update last message time and display name if provided
        EXECUTE format($q$
            UPDATE %I.messenger_contacts
            SET 
                last_message_at = NOW(),
                display_name = COALESCE($2, display_name),
                total_messages = total_messages + 1,
                updated_at = NOW()
            WHERE id = $1
        $q$, v_schema)
        USING v_contact_id, p_display_name;

        -- Use new display name if provided
        IF p_display_name IS NOT NULL THEN
            v_display_name := p_display_name;
        END IF;
    END IF;

    RETURN QUERY SELECT 
        v_contact_id,
        v_user_id,
        v_auth_status,
        v_display_name,
        v_is_new;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.get_messenger_config(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_messenger_channel_by_page_id(VARCHAR) TO service_role;
GRANT EXECUTE ON FUNCTION public.resolve_messenger_contact(UUID, VARCHAR, VARCHAR) TO service_role;

COMMENT ON FUNCTION public.get_messenger_config IS 'Get Messenger channel configuration for a tenant';
COMMENT ON FUNCTION public.get_messenger_channel_by_page_id IS 'Find tenant by Facebook Page ID';
COMMENT ON FUNCTION public.resolve_messenger_contact IS 'Get or create a Messenger contact';

-- =====================================================
-- PART 3: UPDATE messaging_channels CONSTRAINT
-- Allow 'messenger' as a channel type
-- =====================================================

DO $$
BEGIN
    -- Check if constraint exists and update it
    IF EXISTS (
        SELECT 1 FROM information_schema.check_constraints
        WHERE constraint_name = 'messaging_channels_channel_type_check'
    ) THEN
        -- Drop old constraint
        ALTER TABLE template_tenant_schema.messaging_channels 
        DROP CONSTRAINT IF EXISTS messaging_channels_channel_type_check;
    END IF;

    -- Add updated constraint (if column exists)
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'template_tenant_schema'
        AND table_name = 'messaging_channels'
        AND column_name = 'channel_type'
    ) THEN
        ALTER TABLE template_tenant_schema.messaging_channels
        ADD CONSTRAINT messaging_channels_channel_type_check 
        CHECK (channel_type IN ('whatsapp', 'messenger', 'instagram', 'email', 'web'));
        
        RAISE NOTICE 'Updated messaging_channels channel_type constraint';
    END IF;
END $$;

-- =====================================================
-- VERIFICATION
-- =====================================================

-- Verify template tables
SELECT 'messenger_contacts' as table_name, COUNT(*) as column_count
FROM information_schema.columns
WHERE table_schema = 'template_tenant_schema' AND table_name = 'messenger_contacts'
UNION ALL
SELECT 'messenger_messages', COUNT(*)
FROM information_schema.columns
WHERE table_schema = 'template_tenant_schema' AND table_name = 'messenger_messages'
UNION ALL
SELECT 'processed_messenger_messages', COUNT(*)
FROM information_schema.columns
WHERE table_schema = 'template_tenant_schema' AND table_name = 'processed_messenger_messages';

-- Verify public functions
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name LIKE '%messenger%'
ORDER BY routine_name;

RAISE NOTICE '✅ Phase 6 Messenger Integration migration completed!';
