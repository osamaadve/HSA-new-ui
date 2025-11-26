-- =====================================================
-- HSA SESSION PERSISTENCE SYSTEM
-- =====================================================
-- This migration implements session persistence with tenant context
-- for maintaining user sessions across app restarts and network issues
-- =====================================================

-- =====================================================
-- 1. PERSISTENT SESSIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.persistent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(100) UNIQUE NOT NULL,
    auth_user_id UUID NOT NULL, -- References auth.users.id
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL, -- References user in tenant schema
    tenant_role VARCHAR(50) NOT NULL,
    schema_name VARCHAR(100) NOT NULL,
    session_data JSONB DEFAULT '{}' NOT NULL,
    device_info JSONB DEFAULT '{}' NOT NULL,
    ip_address INET,
    user_agent TEXT,
    last_activity TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Constraint to ensure user belongs to tenant
    CONSTRAINT valid_tenant_user CHECK (
        EXISTS (
            SELECT 1 FROM public.user_tenant_mappings utm
            WHERE utm.auth_user_id = auth_user_id
            AND utm.tenant_id = persistent_sessions.tenant_id
            AND utm.is_active = true
        )
    )
);

-- Create indexes for session management
CREATE INDEX idx_persistent_sessions_session_id ON public.persistent_sessions(session_id);
CREATE INDEX idx_persistent_sessions_auth_user ON public.persistent_sessions(auth_user_id);
CREATE INDEX idx_persistent_sessions_tenant ON public.persistent_sessions(tenant_id);
CREATE INDEX idx_persistent_sessions_active ON public.persistent_sessions(is_active, expires_at);
CREATE INDEX idx_persistent_sessions_last_activity ON public.persistent_sessions(last_activity DESC);

-- Add updated_at trigger
CREATE TRIGGER update_persistent_sessions_updated_at 
    BEFORE UPDATE ON public.persistent_sessions 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 2. SESSION DEVICE TRACKING TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.session_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL,
    device_fingerprint VARCHAR(255) UNIQUE NOT NULL,
    device_type VARCHAR(50) CHECK (device_type IN ('web', 'mobile', 'tablet', 'desktop')) NOT NULL,
    browser_info JSONB DEFAULT '{}' NOT NULL,
    os_info JSONB DEFAULT '{}' NOT NULL,
    first_seen TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    last_seen TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    is_trusted BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Create indexes for device tracking
CREATE INDEX idx_session_devices_user ON public.session_devices(auth_user_id);
CREATE INDEX idx_session_devices_fingerprint ON public.session_devices(device_fingerprint);
CREATE INDEX idx_session_devices_trusted ON public.session_devices(is_trusted);

-- =====================================================
-- 3. FUNCTION TO CREATE PERSISTENT SESSION
-- =====================================================

CREATE OR REPLACE FUNCTION create_persistent_session(
    session_id_param TEXT,
    auth_user_id_param UUID,
    tenant_id_param UUID,
    device_info_param JSONB DEFAULT '{}',
    ip_address_param INET DEFAULT NULL,
    user_agent_param TEXT DEFAULT NULL,
    expires_in_hours INTEGER DEFAULT 168 -- 7 days default
) RETURNS TABLE(
    success BOOLEAN,
    session_id TEXT,
    expires_at TIMESTAMPTZ,
    tenant_context JSONB,
    message TEXT
) AS $$
DECLARE
    user_mapping RECORD;
    session_expiry TIMESTAMPTZ;
    tenant_info RECORD;
BEGIN
    -- Validate inputs
    IF session_id_param IS NULL OR auth_user_id_param IS NULL OR tenant_id_param IS NULL THEN
        RETURN QUERY SELECT false, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::JSONB, 'Missing required parameters'::TEXT;
        RETURN;
    END IF;

    -- Get user-tenant mapping
    SELECT * INTO user_mapping
    FROM public.user_tenant_mappings utm
    WHERE utm.auth_user_id = auth_user_id_param
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::JSONB, 'User not associated with tenant'::TEXT;
        RETURN;
    END IF;

    -- Get tenant information
    SELECT * INTO tenant_info
    FROM public.tenants t
    WHERE t.id = tenant_id_param
    AND t.status = 'active';

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, NULL::TEXT, NULL::TIMESTAMPTZ, NULL::JSONB, 'Tenant not found or inactive'::TEXT;
        RETURN;
    END IF;

    -- Calculate session expiry
    session_expiry := NOW() + (expires_in_hours * INTERVAL '1 hour');

    -- Deactivate existing sessions for this user-tenant combination
    UPDATE public.persistent_sessions 
    SET is_active = false, updated_at = NOW()
    WHERE auth_user_id = auth_user_id_param 
    AND tenant_id = tenant_id_param 
    AND is_active = true;

    -- Create new session
    INSERT INTO public.persistent_sessions (
        session_id,
        auth_user_id,
        tenant_id,
        user_id,
        tenant_role,
        schema_name,
        session_data,
        device_info,
        ip_address,
        user_agent,
        expires_at
    ) VALUES (
        session_id_param,
        auth_user_id_param,
        tenant_id_param,
        user_mapping.user_id,
        user_mapping.tenant_role,
        tenant_info.schema_name,
        jsonb_build_object(
            'created_at', NOW(),
            'tenant_name', tenant_info.name,
            'subscription_tier', tenant_info.subscription_tier
        ),
        device_info_param,
        ip_address_param,
        user_agent_param,
        session_expiry
    );

    -- Log session creation
    INSERT INTO public.audit_logs (
        tenant_id,
        schema_name,
        action,
        table_name,
        user_id,
        ip_address,
        changes
    ) VALUES (
        tenant_id_param,
        tenant_info.schema_name,
        'SESSION_CREATED',
        'persistent_sessions',
        auth_user_id_param,
        ip_address_param,
        jsonb_build_object(
            'session_id', session_id_param,
            'device_info', device_info_param,
            'expires_at', session_expiry
        )
    );

    RETURN QUERY SELECT 
        true,
        session_id_param,
        session_expiry,
        jsonb_build_object(
            'tenant_id', tenant_id_param,
            'tenant_name', tenant_info.name,
            'schema_name', tenant_info.schema_name,
            'tenant_role', user_mapping.tenant_role,
            'subscription_tier', tenant_info.subscription_tier
        ),
        'Session created successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. FUNCTION TO RESTORE PERSISTENT SESSION
-- =====================================================

CREATE OR REPLACE FUNCTION restore_persistent_session(
    session_id_param TEXT,
    refresh_activity BOOLEAN DEFAULT true
) RETURNS TABLE(
    success BOOLEAN,
    auth_user_id UUID,
    tenant_context JSONB,
    session_data JSONB,
    expires_at TIMESTAMPTZ,
    message TEXT
) AS $$
DECLARE
    session_record RECORD;
    tenant_info RECORD;
BEGIN
    -- Get session details
    SELECT ps.*, t.name as tenant_name, t.subscription_tier, t.status as tenant_status
    INTO session_record
    FROM public.persistent_sessions ps
    JOIN public.tenants t ON ps.tenant_id = t.id
    WHERE ps.session_id = session_id_param
    AND ps.is_active = true;

    -- Check if session exists
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::JSONB, NULL::JSONB, NULL::TIMESTAMPTZ, 'Session not found'::TEXT;
        RETURN;
    END IF;

    -- Check if session is expired
    IF session_record.expires_at < NOW() THEN
        -- Mark session as inactive
        UPDATE public.persistent_sessions 
        SET is_active = false, updated_at = NOW()
        WHERE session_id = session_id_param;
        
        RETURN QUERY SELECT false, NULL::UUID, NULL::JSONB, NULL::JSONB, NULL::TIMESTAMPTZ, 'Session expired'::TEXT;
        RETURN;
    END IF;

    -- Check if tenant is still active
    IF session_record.tenant_status != 'active' THEN
        -- Mark session as inactive
        UPDATE public.persistent_sessions 
        SET is_active = false, updated_at = NOW()
        WHERE session_id = session_id_param;
        
        RETURN QUERY SELECT false, NULL::UUID, NULL::JSONB, NULL::JSONB, NULL::TIMESTAMPTZ, 'Tenant no longer active'::TEXT;
        RETURN;
    END IF;

    -- Verify user-tenant mapping still exists
    IF NOT EXISTS (
        SELECT 1 FROM public.user_tenant_mappings utm
        WHERE utm.auth_user_id = session_record.auth_user_id
        AND utm.tenant_id = session_record.tenant_id
        AND utm.is_active = true
    ) THEN
        -- Mark session as inactive
        UPDATE public.persistent_sessions 
        SET is_active = false, updated_at = NOW()
        WHERE session_id = session_id_param;
        
        RETURN QUERY SELECT false, NULL::UUID, NULL::JSONB, NULL::JSONB, NULL::TIMESTAMPTZ, 'User access revoked'::TEXT;
        RETURN;
    END IF;

    -- Update last activity if requested
    IF refresh_activity THEN
        UPDATE public.persistent_sessions 
        SET last_activity = NOW(), updated_at = NOW()
        WHERE session_id = session_id_param;
    END IF;

    -- Return session context
    RETURN QUERY SELECT 
        true,
        session_record.auth_user_id,
        jsonb_build_object(
            'tenant_id', session_record.tenant_id,
            'tenant_name', session_record.tenant_name,
            'schema_name', session_record.schema_name,
            'tenant_role', session_record.tenant_role,
            'subscription_tier', session_record.subscription_tier,
            'user_id', session_record.user_id
        ),
        session_record.session_data,
        session_record.expires_at,
        'Session restored successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. FUNCTION TO EXTEND SESSION EXPIRY
-- =====================================================

CREATE OR REPLACE FUNCTION extend_session_expiry(
    session_id_param TEXT,
    extend_by_hours INTEGER DEFAULT 24
) RETURNS TABLE(
    success BOOLEAN,
    new_expires_at TIMESTAMPTZ,
    message TEXT
) AS $$
DECLARE
    new_expiry TIMESTAMPTZ;
BEGIN
    -- Calculate new expiry
    new_expiry := NOW() + (extend_by_hours * INTERVAL '1 hour');
    
    -- Update session expiry
    UPDATE public.persistent_sessions 
    SET 
        expires_at = new_expiry,
        last_activity = NOW(),
        updated_at = NOW()
    WHERE session_id = session_id_param
    AND is_active = true
    AND expires_at > NOW();

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, NULL::TIMESTAMPTZ, 'Session not found or expired'::TEXT;
        RETURN;
    END IF;

    RETURN QUERY SELECT true, new_expiry, 'Session extended successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. FUNCTION TO INVALIDATE SESSIONS
-- =====================================================

CREATE OR REPLACE FUNCTION invalidate_sessions(
    auth_user_id_param UUID,
    tenant_id_param UUID DEFAULT NULL,
    keep_current_session TEXT DEFAULT NULL
) RETURNS TABLE(
    success BOOLEAN,
    sessions_invalidated INTEGER,
    message TEXT
) AS $$
DECLARE
    invalidated_count INTEGER;
BEGIN
    -- Build the invalidation query
    IF tenant_id_param IS NOT NULL THEN
        -- Invalidate sessions for specific tenant
        UPDATE public.persistent_sessions 
        SET is_active = false, updated_at = NOW()
        WHERE auth_user_id = auth_user_id_param
        AND tenant_id = tenant_id_param
        AND is_active = true
        AND (keep_current_session IS NULL OR session_id != keep_current_session);
    ELSE
        -- Invalidate all sessions for user
        UPDATE public.persistent_sessions 
        SET is_active = false, updated_at = NOW()
        WHERE auth_user_id = auth_user_id_param
        AND is_active = true
        AND (keep_current_session IS NULL OR session_id != keep_current_session);
    END IF;

    GET DIAGNOSTICS invalidated_count = ROW_COUNT;

    RETURN QUERY SELECT true, invalidated_count, format('Invalidated %s sessions', invalidated_count);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 7. FUNCTION TO CLEANUP EXPIRED SESSIONS
-- =====================================================

CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    -- Delete expired sessions older than 7 days
    DELETE FROM public.persistent_sessions 
    WHERE expires_at < NOW() - INTERVAL '7 days'
    OR (is_active = false AND updated_at < NOW() - INTERVAL '7 days');
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    -- Also cleanup old device tracking data
    DELETE FROM public.session_devices 
    WHERE last_seen < NOW() - INTERVAL '90 days';
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 8. FUNCTION TO TRACK DEVICE
-- =====================================================

CREATE OR REPLACE FUNCTION track_session_device(
    auth_user_id_param UUID,
    device_fingerprint_param TEXT,
    device_type_param TEXT,
    browser_info_param JSONB DEFAULT '{}',
    os_info_param JSONB DEFAULT '{}'
) RETURNS BOOLEAN AS $$
BEGIN
    -- Insert or update device tracking
    INSERT INTO public.session_devices (
        auth_user_id,
        device_fingerprint,
        device_type,
        browser_info,
        os_info,
        last_seen
    ) VALUES (
        auth_user_id_param,
        device_fingerprint_param,
        device_type_param,
        browser_info_param,
        os_info_param,
        NOW()
    ) ON CONFLICT (device_fingerprint) DO UPDATE SET
        last_seen = NOW(),
        browser_info = EXCLUDED.browser_info,
        os_info = EXCLUDED.os_info;
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- GRANTS AND PERMISSIONS
-- =====================================================

-- Grant necessary permissions
GRANT SELECT ON public.persistent_sessions TO authenticated;
GRANT SELECT ON public.session_devices TO authenticated;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION restore_persistent_session(TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION extend_session_expiry(TEXT, INTEGER) TO authenticated;

-- These functions should only be available to service role
GRANT EXECUTE ON FUNCTION create_persistent_session(TEXT, UUID, UUID, JSONB, INET, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION invalidate_sessions(UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_expired_sessions() TO service_role;
GRANT EXECUTE ON FUNCTION track_session_device(UUID, TEXT, TEXT, JSONB, JSONB) TO service_role;

-- =====================================================
-- VALIDATION AND TESTING
-- =====================================================

-- Create a test function to validate the session persistence implementation
CREATE OR REPLACE FUNCTION test_session_persistence_implementation()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
BEGIN
    -- Test 1: Verify tables exist
    RETURN QUERY SELECT 
        'Tables Created'::TEXT,
        (
            SELECT COUNT(*) = 2
            FROM information_schema.tables 
            WHERE table_schema = 'public'
            AND table_name IN ('persistent_sessions', 'session_devices')
        ),
        'Session persistence tables created successfully'::TEXT;
    
    -- Test 2: Verify functions exist
    RETURN QUERY SELECT 
        'Functions Created'::TEXT,
        (
            SELECT COUNT(*) = 6
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname IN (
                'create_persistent_session',
                'restore_persistent_session', 
                'extend_session_expiry',
                'invalidate_sessions',
                'cleanup_expired_sessions',
                'track_session_device'
            )
        ),
        'All session persistence functions created successfully'::TEXT;
    
    -- Test 3: Verify indexes exist
    RETURN QUERY SELECT 
        'Indexes Created'::TEXT,
        (
            SELECT COUNT(*) >= 8
            FROM pg_indexes 
            WHERE schemaname = 'public'
            AND tablename IN ('persistent_sessions', 'session_devices')
        ),
        'Required indexes created successfully'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Run the validation test
SELECT * FROM test_session_persistence_implementation();
