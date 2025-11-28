-- =====================================================
-- COMPLETE DATABASE RESET AND SETUP
-- =====================================================
-- This migration:
-- 1. Drops all existing data (DESTRUCTIVE!)
-- 2. Creates all missing tables with consistent naming
-- 3. Adds all required functions
-- 4. Inserts seed data for testing
-- =====================================================

-- =====================================================
-- STEP 1: CLEAN UP (Delete all data)
-- =====================================================

-- Drop existing tables if they exist (in correct order due to foreign keys)
DROP TABLE IF EXISTS public.session_devices CASCADE;
DROP TABLE IF EXISTS public.persistent_sessions CASCADE;
DROP TABLE IF EXISTS public.tenant_domain_restrictions CASCADE;
DROP TABLE IF EXISTS public.tenant_invitations CASCADE;
DROP TABLE IF EXISTS public.user_tenant_mappings CASCADE; -- Old name (plural)
DROP TABLE IF EXISTS public.user_tenant_mapping CASCADE;  -- New name (singular)
DROP TABLE IF EXISTS public.audit_logs CASCADE;

-- Note: We keep public.tenants table structure but will truncate data later

-- =====================================================
-- STEP 2: CREATE MISSING TABLES
-- =====================================================

-- 2.1 USER-TENANT MAPPING (Consistent naming: singular)
CREATE TABLE public.user_tenant_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,  -- Consistent: user_id not auth_user_id
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL DEFAULT 'customer' 
        CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    is_active BOOLEAN DEFAULT true NOT NULL,
    joined_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    UNIQUE(user_id, tenant_id)
);

CREATE INDEX idx_user_tenant_mapping_user_id ON public.user_tenant_mapping(user_id);
CREATE INDEX idx_user_tenant_mapping_tenant_id ON public.user_tenant_mapping(tenant_id);
CREATE INDEX idx_user_tenant_mapping_active ON public.user_tenant_mapping(is_active) WHERE is_active = true;

COMMENT ON TABLE public.user_tenant_mapping IS 'Maps Supabase auth.users to tenants with roles';
COMMENT ON COLUMN public.user_tenant_mapping.user_id IS 'References auth.users.id';

-- 2.2 TENANT INVITATIONS
CREATE TABLE public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL CHECK (email ~ '^[^@]+@[^@]+\.[^@]+$'),
    name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    invitation_code VARCHAR(50) UNIQUE NOT NULL,
    invited_by UUID NOT NULL,  -- References auth.users.id
    message TEXT,
    team_id UUID,  -- Optional: for assigning to specific team
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by UUID,  -- References auth.users.id
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_tenant_invitations_tenant_id ON public.tenant_invitations(tenant_id);
CREATE INDEX idx_tenant_invitations_email ON public.tenant_invitations(email);
CREATE INDEX idx_tenant_invitations_code ON public.tenant_invitations(invitation_code);
CREATE INDEX idx_tenant_invitations_expires_at ON public.tenant_invitations(expires_at);
CREATE INDEX idx_tenant_invitations_used_at ON public.tenant_invitations(used_at);

-- Partial unique index: only one active invitation per email per tenant
-- Note: Cannot use NOW() in index predicate as it's not IMMUTABLE
-- Instead we only ensure uniqueness for unused invitations and let application handle expiry
CREATE UNIQUE INDEX idx_unique_active_invitation 
    ON public.tenant_invitations(tenant_id, email) 
    WHERE used_at IS NULL;

COMMENT ON TABLE public.tenant_invitations IS 'Invitation codes for tenant user registration';

-- 2.3 TENANT DOMAIN RESTRICTIONS (For email validation)
CREATE TABLE public.tenant_domain_restrictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    domain VARCHAR(255) NOT NULL CHECK (LENGTH(domain) >= 3),
    restriction_type VARCHAR(50) NOT NULL CHECK (restriction_type IN ('allowed', 'blocked')),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_tenant_domain_restrictions_tenant ON public.tenant_domain_restrictions(tenant_id);
CREATE INDEX idx_tenant_domain_restrictions_domain ON public.tenant_domain_restrictions(domain);
CREATE INDEX idx_tenant_domain_restrictions_active ON public.tenant_domain_restrictions(is_active) WHERE is_active = true;
CREATE UNIQUE INDEX idx_unique_tenant_domain ON public.tenant_domain_restrictions(tenant_id, domain, restriction_type) WHERE is_active = true;

COMMENT ON TABLE public.tenant_domain_restrictions IS 'Email domain allow/block lists for tenant registration';

-- 2.4 PERSISTENT SESSIONS (Enhanced with full Phase 1 features)
CREATE TABLE public.persistent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(100) UNIQUE NOT NULL,
    user_id UUID NOT NULL,  -- References auth.users.id
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    tenant_user_id UUID,  -- User ID in tenant schema (optional)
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
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_persistent_sessions_session_id ON public.persistent_sessions(session_id);
CREATE INDEX idx_persistent_sessions_user_id ON public.persistent_sessions(user_id);
CREATE INDEX idx_persistent_sessions_tenant_id ON public.persistent_sessions(tenant_id);
CREATE INDEX idx_persistent_sessions_expires_at ON public.persistent_sessions(expires_at);
CREATE INDEX idx_persistent_sessions_active ON public.persistent_sessions(user_id, is_active) WHERE is_active = true;
CREATE INDEX idx_persistent_sessions_last_activity ON public.persistent_sessions(last_activity DESC);

COMMENT ON TABLE public.persistent_sessions IS 'Tracks active user sessions across devices with full tenant context';

-- 2.5 SESSION DEVICES (Device tracking and fingerprinting)
CREATE TABLE public.session_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,  -- References auth.users.id
    device_fingerprint VARCHAR(255) UNIQUE NOT NULL,
    device_type VARCHAR(50) NOT NULL CHECK (device_type IN ('web', 'mobile', 'tablet', 'desktop')),
    browser_info JSONB DEFAULT '{}' NOT NULL,
    os_info JSONB DEFAULT '{}' NOT NULL,
    first_seen TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    last_seen TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    is_trusted BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_session_devices_user_id ON public.session_devices(user_id);
CREATE INDEX idx_session_devices_fingerprint ON public.session_devices(device_fingerprint);
CREATE INDEX idx_session_devices_last_seen ON public.session_devices(last_seen DESC);
CREATE INDEX idx_session_devices_trusted ON public.session_devices(is_trusted) WHERE is_trusted = true;

COMMENT ON TABLE public.session_devices IS 'Tracks known devices for security and trust management';

-- 2.4 AUDIT LOGS (Recreate with consistent structure)
CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID,  -- References auth.users.id (nullable for system actions)
    action VARCHAR(50) NOT NULL,
    table_name VARCHAR(100),
    record_id UUID,
    changes JSONB DEFAULT '{}' NOT NULL,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_audit_logs_tenant_id ON public.audit_logs(tenant_id);
CREATE INDEX idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX idx_audit_logs_table_name ON public.audit_logs(table_name);

COMMENT ON TABLE public.audit_logs IS 'Audit trail for all system actions';

-- =====================================================
-- STEP 3: CREATE ALL FUNCTIONS
-- =====================================================

-- Drop any existing functions that might conflict
DROP FUNCTION IF EXISTS update_updated_at_column CASCADE;
DROP FUNCTION IF EXISTS generate_invitation_code CASCADE;
DROP FUNCTION IF EXISTS create_invitation CASCADE;
DROP FUNCTION IF EXISTS validate_invitation_code CASCADE;
DROP FUNCTION IF EXISTS complete_invited_registration CASCADE;
DROP FUNCTION IF EXISTS use_invitation CASCADE;
DROP FUNCTION IF EXISTS validate_email_domain CASCADE;
DROP FUNCTION IF EXISTS manage_tenant_domain_restriction CASCADE;
DROP FUNCTION IF EXISTS cleanup_expired_invitations CASCADE;
DROP FUNCTION IF EXISTS create_persistent_session CASCADE;
DROP FUNCTION IF EXISTS update_session_activity CASCADE;
DROP FUNCTION IF EXISTS end_session CASCADE;
DROP FUNCTION IF EXISTS cleanup_expired_sessions CASCADE;
DROP FUNCTION IF EXISTS restore_persistent_session CASCADE;
DROP FUNCTION IF EXISTS extend_session_expiry CASCADE;
DROP FUNCTION IF EXISTS invalidate_sessions CASCADE;
DROP FUNCTION IF EXISTS track_session_device CASCADE;
DROP FUNCTION IF EXISTS get_tenant_users CASCADE;
DROP FUNCTION IF EXISTS update_user_tenant_role CASCADE;
DROP FUNCTION IF EXISTS deactivate_tenant_user CASCADE;
DROP FUNCTION IF EXISTS get_tenant_user_statistics CASCADE;
DROP FUNCTION IF EXISTS transfer_user_between_tenants CASCADE;
DROP FUNCTION IF EXISTS create_bulk_tenant_invitations CASCADE;
DROP FUNCTION IF EXISTS create_tenant_user CASCADE;
DROP FUNCTION IF EXISTS set_tenant_context CASCADE;
DROP FUNCTION IF EXISTS get_custom_claims CASCADE;
DROP FUNCTION IF EXISTS get_tenant_by_subdomain CASCADE;
DROP FUNCTION IF EXISTS validate_jwt_claims CASCADE;
DROP FUNCTION IF EXISTS create_tenant_invitation CASCADE;
DROP FUNCTION IF EXISTS create_tenant_invitation_enhanced CASCADE;

-- 3.1 Utility function for updating timestamps
CREATE FUNCTION update_updated_at_column() 
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3.2 Apply updated_at triggers
DROP TRIGGER IF EXISTS update_tenants_updated_at ON public.tenants;
CREATE TRIGGER update_tenants_updated_at 
    BEFORE UPDATE ON public.tenants 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_user_tenant_mapping_updated_at ON public.user_tenant_mapping;
CREATE TRIGGER update_user_tenant_mapping_updated_at 
    BEFORE UPDATE ON public.user_tenant_mapping 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_tenant_invitations_updated_at ON public.tenant_invitations;
CREATE TRIGGER update_tenant_invitations_updated_at 
    BEFORE UPDATE ON public.tenant_invitations 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_persistent_sessions_updated_at ON public.persistent_sessions;
CREATE TRIGGER update_persistent_sessions_updated_at 
    BEFORE UPDATE ON public.persistent_sessions 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_tenant_domain_restrictions_updated_at ON public.tenant_domain_restrictions;
CREATE TRIGGER update_tenant_domain_restrictions_updated_at 
    BEFORE UPDATE ON public.tenant_domain_restrictions 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 3.3 Create persistent session function (Enhanced)
-- Drop any existing versions first to avoid conflicts
DROP FUNCTION IF EXISTS create_persistent_session CASCADE;

CREATE FUNCTION create_persistent_session(
    session_id_param TEXT,
    user_id_param UUID,
    tenant_id_param UUID,
    device_info_param JSONB DEFAULT '{}',
    ip_address_param INET DEFAULT NULL,
    expires_in_hours_param INTEGER DEFAULT 24
) RETURNS UUID AS $$
DECLARE
    new_session_id UUID;
    user_mapping RECORD;
BEGIN
    -- Get user's tenant mapping to populate role and schema_name
    SELECT 
        utm.role,
        t.schema_name
    INTO user_mapping
    FROM public.user_tenant_mapping utm
    JOIN public.tenants t ON t.id = utm.tenant_id
    WHERE utm.user_id = user_id_param
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true
    LIMIT 1;
    
    -- Create session with full tenant context
    INSERT INTO public.persistent_sessions (
        session_id,
        user_id,
        tenant_id,
        tenant_role,
        schema_name,
        device_info,
        ip_address,
        user_agent,
        last_activity,
        expires_at,
        is_active
    ) VALUES (
        session_id_param,
        user_id_param,
        tenant_id_param,
        COALESCE(user_mapping.role, 'customer'),
        COALESCE(user_mapping.schema_name, 'tenant_default'),
        device_info_param,
        ip_address_param,
        device_info_param->>'userAgent',
        NOW(),
        NOW() + (expires_in_hours_param || ' hours')::INTERVAL,
        true
    )
    RETURNING id INTO new_session_id;
    
    RETURN new_session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_persistent_session IS 'Create a new persistent session with full tenant context';

-- 3.4 Update session activity
CREATE FUNCTION update_session_activity(
    session_id_param TEXT
) RETURNS BOOLEAN AS $$
BEGIN
    UPDATE public.persistent_sessions
    SET last_activity = NOW()
    WHERE session_id = session_id_param
    AND expires_at > NOW();
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION update_session_activity IS 'Update last activity time for a session';

-- 3.5 End session
CREATE FUNCTION end_session(
    session_id_param TEXT
) RETURNS BOOLEAN AS $$
BEGIN
    UPDATE public.persistent_sessions
    SET expires_at = NOW()
    WHERE session_id = session_id_param;
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION end_session IS 'End a session by setting expiry to now';

-- 3.6 Cleanup expired sessions
CREATE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.persistent_sessions
    WHERE expires_at < NOW() - INTERVAL '7 days';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION cleanup_expired_sessions IS 'Delete sessions expired more than 7 days ago';

-- 3.7 Generate invitation code
CREATE FUNCTION generate_invitation_code()
RETURNS TEXT AS $$
BEGIN
    RETURN 'INV_' || UPPER(substr(md5(random()::text || NOW()::text), 1, 12));
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION generate_invitation_code IS 'Generate a unique invitation code';

-- 3.8 Create invitation
CREATE FUNCTION create_invitation(
    tenant_id_param UUID,
    email_param VARCHAR(255),
    name_param VARCHAR(255),
    role_param VARCHAR(50),
    invited_by_param UUID,
    message_param TEXT DEFAULT NULL,
    expires_in_days INTEGER DEFAULT 7
) RETURNS TABLE (
    invitation_id UUID,
    invitation_code TEXT,
    expires_at TIMESTAMPTZ
) AS $$
DECLARE
    new_code TEXT;
    new_id UUID;
    new_expires_at TIMESTAMPTZ;
BEGIN
    -- Clean up any expired, unused invitations for this email/tenant
    -- This ensures we don't hit the unique index constraint when re-inviting
    DELETE FROM public.tenant_invitations
    WHERE tenant_id = tenant_id_param
    AND email = email_param
    AND used_at IS NULL
    AND expires_at < NOW();

    -- Generate unique code
    LOOP
        new_code := generate_invitation_code();
        EXIT WHEN NOT EXISTS (
            SELECT 1 FROM public.tenant_invitations WHERE invitation_code = new_code
        );
    END LOOP;
    
    new_expires_at := NOW() + (expires_in_days || ' days')::INTERVAL;
    
    INSERT INTO public.tenant_invitations (
        tenant_id,
        email,
        name,
        role,
        invitation_code,
        invited_by,
        message,
        expires_at
    ) VALUES (
        tenant_id_param,
        email_param,
        name_param,
        role_param,
        new_code,
        invited_by_param,
        message_param,
        new_expires_at
    )
    RETURNING id, invitation_code, public.tenant_invitations.expires_at 
    INTO new_id, new_code, new_expires_at;
    
    RETURN QUERY SELECT new_id, new_code, new_expires_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_invitation IS 'Create a new invitation with auto-generated code';

-- 3.9 Use invitation (mark as used)
CREATE FUNCTION use_invitation(
    invitation_code_param TEXT,
    used_by_param UUID
) RETURNS BOOLEAN AS $$
BEGIN
    UPDATE public.tenant_invitations
    SET 
        used_at = NOW(),
        used_by = used_by_param
    WHERE 
        invitation_code = invitation_code_param
        AND used_at IS NULL
        AND expires_at > NOW();
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION use_invitation IS 'Mark invitation as used';

-- 3.10 Validate invitation code (without using it)
CREATE FUNCTION validate_invitation_code(
    invitation_code_param TEXT,
    email_param TEXT
) RETURNS TABLE(
    is_valid BOOLEAN,
    tenant_id UUID,
    tenant_name TEXT,
    role TEXT,
    expires_at TIMESTAMPTZ,
    message TEXT
) AS $$
DECLARE
    invitation_record RECORD;
BEGIN
    SELECT 
        ti.id,
        ti.tenant_id,
        t.name as tenant_name,
        ti.role,
        ti.email,
        ti.expires_at,
        ti.used_at
    INTO invitation_record
    FROM public.tenant_invitations ti
    JOIN public.tenants t ON t.id = ti.tenant_id
    WHERE ti.invitation_code = invitation_code_param;
    
    -- Check if invitation exists
    IF NOT FOUND THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TIMESTAMPTZ, 'Invalid invitation code'::TEXT;
        RETURN;
    END IF;
    
    -- Check if already used
    IF invitation_record.used_at IS NOT NULL THEN
        RETURN QUERY SELECT false, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Invitation has already been used'::TEXT;
        RETURN;
    END IF;
    
    -- Check if expired
    IF invitation_record.expires_at < NOW() THEN
        RETURN QUERY SELECT false, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Invitation has expired'::TEXT;
        RETURN;
    END IF;
    
    -- Check if email matches
    IF LOWER(invitation_record.email) != LOWER(email_param) THEN
        RETURN QUERY SELECT false, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Email does not match invitation'::TEXT;
        RETURN;
    END IF;
    
    -- All checks passed
    RETURN QUERY SELECT true, invitation_record.tenant_id, invitation_record.tenant_name, invitation_record.role, invitation_record.expires_at, 'Invitation is valid'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION validate_invitation_code IS 'Validate invitation code without marking it as used';

-- 3.11 Complete invited registration
CREATE FUNCTION complete_invited_registration(
    invitation_code_param TEXT,
    user_id_param UUID,
    email_param TEXT,
    name_param TEXT
) RETURNS TABLE(
    success BOOLEAN,
    tenant_id UUID,
    tenant_user_id UUID,
    role TEXT,
    schema_name TEXT,
    message TEXT
) AS $$
DECLARE
    invitation_record RECORD;
    validation_result RECORD;
    new_mapping_id UUID;
BEGIN
    -- Validate invitation first
    SELECT * INTO validation_result
    FROM validate_invitation_code(invitation_code_param, email_param);
    
    IF NOT validation_result.is_valid THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, validation_result.message;
        RETURN;
    END IF;
    
    -- Get full invitation details
    SELECT * INTO invitation_record
    FROM public.tenant_invitations
    WHERE invitation_code = invitation_code_param;
    
    -- Create user-tenant mapping
    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active
    ) VALUES (
        user_id_param,
        invitation_record.tenant_id,
        invitation_record.role,
        true
    )
    RETURNING id INTO new_mapping_id;
    
    -- Mark invitation as used
    UPDATE public.tenant_invitations
    SET 
        used_at = NOW(),
        used_by = user_id_param
    WHERE invitation_code = invitation_code_param;
    
    -- Get schema name from tenant
    RETURN QUERY 
    SELECT 
        true,
        invitation_record.tenant_id,
        new_mapping_id,
        invitation_record.role,
        t.schema_name,
        'Registration completed successfully'::TEXT
    FROM public.tenants t
    WHERE t.id = invitation_record.tenant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION complete_invited_registration IS 'Complete user registration using invitation code';

-- 3.12 Validate email domain
CREATE FUNCTION validate_email_domain(
    tenant_id_param UUID,
    email_param TEXT
) RETURNS BOOLEAN AS $$
DECLARE
    email_domain TEXT;
    has_restrictions BOOLEAN;
BEGIN
    -- Extract domain from email
    email_domain := LOWER(SPLIT_PART(email_param, '@', 2));
    
    IF email_domain = '' THEN
        RETURN false;
    END IF;
    
    -- Check if tenant has any domain restrictions
    SELECT EXISTS(
        SELECT 1 FROM public.tenant_domain_restrictions 
        WHERE tenant_id = tenant_id_param AND is_active = true
    ) INTO has_restrictions;
    
    -- If no restrictions, allow all emails
    IF NOT has_restrictions THEN
        RETURN true;
    END IF;
    
    -- Check blocked domains first
    IF EXISTS(
        SELECT 1 FROM public.tenant_domain_restrictions 
        WHERE tenant_id = tenant_id_param 
        AND domain = email_domain 
        AND restriction_type = 'blocked' 
        AND is_active = true
    ) THEN
        RETURN false;
    END IF;
    
    -- Check if there are any allowed domains
    IF EXISTS(
        SELECT 1 FROM public.tenant_domain_restrictions 
        WHERE tenant_id = tenant_id_param 
        AND restriction_type = 'allowed' 
        AND is_active = true
    ) THEN
        -- If there are allowed domains, email must be in that list
        RETURN EXISTS(
            SELECT 1 FROM public.tenant_domain_restrictions 
            WHERE tenant_id = tenant_id_param 
            AND domain = email_domain 
            AND restriction_type = 'allowed' 
            AND is_active = true
        );
    END IF;
    
    -- Default: allow if no specific restrictions
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION validate_email_domain IS 'Validate email against tenant domain restrictions';

-- 3.13 Manage tenant domain restrictions
CREATE FUNCTION manage_tenant_domain_restriction(
    tenant_id_param UUID,
    domain_param TEXT,
    restriction_type_param TEXT,
    action_param TEXT  -- 'add' or 'remove'
) RETURNS BOOLEAN AS $$
BEGIN
    IF action_param = 'add' THEN
        -- Add or update domain restriction
        INSERT INTO public.tenant_domain_restrictions (
            tenant_id,
            domain,
            restriction_type,
            is_active
        ) VALUES (
            tenant_id_param,
            LOWER(domain_param),
            restriction_type_param,
            true
        )
        ON CONFLICT (tenant_id, domain, restriction_type) 
        WHERE is_active = true
        DO UPDATE SET is_active = true;
        
        RETURN true;
        
    ELSIF action_param = 'remove' THEN
        -- Remove domain restriction
        UPDATE public.tenant_domain_restrictions
        SET is_active = false
        WHERE tenant_id = tenant_id_param 
        AND domain = LOWER(domain_param);
        
        RETURN FOUND;
    END IF;
    
    RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION manage_tenant_domain_restriction IS 'Add or remove email domain restrictions for a tenant';

-- 3.14 Cleanup expired invitations
CREATE FUNCTION cleanup_expired_invitations()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.tenant_invitations
    WHERE expires_at < NOW() - INTERVAL '30 days'
    AND used_at IS NULL;
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION cleanup_expired_invitations IS 'Delete invitations expired more than 30 days ago';

-- 3.15 Restore persistent session
CREATE FUNCTION restore_persistent_session(
    session_id_param TEXT
) RETURNS TABLE(
    success BOOLEAN,
    user_id UUID,
    tenant_id UUID,
    tenant_role TEXT,
    schema_name TEXT,
    session_data JSONB,
    expires_at TIMESTAMPTZ
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        true,
        ps.user_id,
        ps.tenant_id,
        ps.tenant_role,
        ps.schema_name,
        ps.session_data,
        ps.expires_at
    FROM public.persistent_sessions ps
    WHERE ps.session_id = session_id_param
    AND ps.expires_at > NOW()
    AND ps.is_active = true;
    
    -- Update last activity if session found
    IF FOUND THEN
        UPDATE public.persistent_sessions
        SET last_activity = NOW()
        WHERE session_id = session_id_param;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION restore_persistent_session IS 'Restore and validate a persistent session';

-- 3.16 Extend session expiry
CREATE FUNCTION extend_session_expiry(
    session_id_param TEXT,
    extend_by_hours INTEGER DEFAULT 24
) RETURNS BOOLEAN AS $$
BEGIN
    UPDATE public.persistent_sessions
    SET 
        expires_at = NOW() + (extend_by_hours || ' hours')::INTERVAL,
        last_activity = NOW()
    WHERE session_id = session_id_param
    AND expires_at > NOW()
    AND is_active = true;
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION extend_session_expiry IS 'Extend session expiration time';

-- 3.17 Invalidate sessions
CREATE FUNCTION invalidate_sessions(
    user_id_param UUID,
    tenant_id_param UUID DEFAULT NULL
) RETURNS INTEGER AS $$
DECLARE
    affected_count INTEGER;
BEGIN
    IF tenant_id_param IS NULL THEN
        -- Invalidate all sessions for user
        UPDATE public.persistent_sessions
        SET 
            is_active = false,
            expires_at = NOW()
        WHERE user_id = user_id_param
        AND is_active = true;
    ELSE
        -- Invalidate sessions for specific tenant
        UPDATE public.persistent_sessions
        SET 
            is_active = false,
            expires_at = NOW()
        WHERE user_id = user_id_param
        AND tenant_id = tenant_id_param
        AND is_active = true;
    END IF;
    
    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION invalidate_sessions IS 'Invalidate user sessions (optionally for specific tenant)';

-- 3.18 Track session device
CREATE FUNCTION track_session_device(
    user_id_param UUID,
    device_fingerprint_param TEXT,
    device_type_param TEXT,
    browser_info_param JSONB DEFAULT '{}',
    os_info_param JSONB DEFAULT '{}'
) RETURNS UUID AS $$
DECLARE
    device_id UUID;
BEGIN
    INSERT INTO public.session_devices (
        user_id,
        device_fingerprint,
        device_type,
        browser_info,
        os_info,
        first_seen,
        last_seen
    ) VALUES (
        user_id_param,
        device_fingerprint_param,
        device_type_param,
        browser_info_param,
        os_info_param,
        NOW(),
        NOW()
    )
    ON CONFLICT (device_fingerprint) DO UPDATE
    SET 
        last_seen = NOW(),
        browser_info = EXCLUDED.browser_info,
        os_info = EXCLUDED.os_info
    RETURNING id INTO device_id;
    
    RETURN device_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION track_session_device IS 'Track or update device information for session security';

-- 3.19 Get tenant users with filtering and pagination
CREATE FUNCTION get_tenant_users(
    tenant_id_param UUID,
    requesting_user_id UUID DEFAULT NULL,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 20,
    search_param TEXT DEFAULT NULL,
    role_filter TEXT DEFAULT NULL,
    status_filter TEXT DEFAULT NULL
) RETURNS TABLE(
    user_id UUID,
    email TEXT,
    name TEXT,
    tenant_role TEXT,
    is_active BOOLEAN,
    last_login TIMESTAMPTZ,
    created_at TIMESTAMPTZ,
    total_count BIGINT
) AS $$
DECLARE
    offset_val INTEGER;
    requesting_user_role TEXT;
BEGIN
    offset_val := (page_param - 1) * limit_param;
    
    -- Get requesting user role for authorization
    IF requesting_user_id IS NOT NULL THEN
        SELECT utm.role INTO requesting_user_role
        FROM public.user_tenant_mapping utm
        WHERE utm.user_id = requesting_user_id
        AND utm.tenant_id = tenant_id_param
        AND utm.is_active = true;
        
        -- Only managers and admins can view all users
        IF requesting_user_role NOT IN ('system_admin', 'support_manager') THEN
            RAISE EXCEPTION 'Insufficient permissions to view tenant users';
        END IF;
    END IF;

    RETURN QUERY
    WITH filtered_users AS (
        SELECT 
            utm.user_id,
            au.email,
            au.raw_user_meta_data->>'name' as name,
            utm.role as tenant_role,
            utm.is_active,
            utm.last_login,
            utm.created_at,
            COUNT(*) OVER() as total_count
        FROM public.user_tenant_mapping utm
        JOIN auth.users au ON utm.user_id = au.id
        WHERE utm.tenant_id = tenant_id_param
        AND (search_param IS NULL OR (
            au.email ILIKE '%' || search_param || '%' OR
            (au.raw_user_meta_data->>'name') ILIKE '%' || search_param || '%'
        ))
        AND (role_filter IS NULL OR utm.role = role_filter)
        AND (status_filter IS NULL OR (
            (status_filter = 'active' AND utm.is_active = true) OR
            (status_filter = 'inactive' AND utm.is_active = false)
        ))
        ORDER BY utm.created_at DESC
        LIMIT limit_param OFFSET offset_val
    )
    SELECT * FROM filtered_users;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_tenant_users IS 'Get paginated list of users for a tenant with filtering';

-- 3.20 Update user role in tenant with hierarchy validation
CREATE FUNCTION update_user_tenant_role(
    target_user_id UUID,
    tenant_id_param UUID,
    new_role TEXT,
    requesting_user_id UUID
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    requesting_user_role TEXT;
    target_user_role TEXT;
    role_hierarchy INTEGER;
    target_role_hierarchy INTEGER;
    new_role_hierarchy INTEGER;
BEGIN
    -- Validate new role
    IF new_role NOT IN ('system_admin', 'support_manager', 'support_agent', 'customer') THEN
        RETURN QUERY SELECT false, 'Invalid role specified'::TEXT;
        RETURN;
    END IF;

    -- Get requesting user role
    SELECT utm.role INTO requesting_user_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = requesting_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Requesting user not found or not active in tenant'::TEXT;
        RETURN;
    END IF;

    -- Get target user current role
    SELECT utm.role INTO target_user_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = target_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Target user not found in tenant'::TEXT;
        RETURN;
    END IF;

    -- Calculate role hierarchies
    role_hierarchy := CASE requesting_user_role
        WHEN 'system_admin' THEN 4
        WHEN 'support_manager' THEN 3
        WHEN 'support_agent' THEN 2
        WHEN 'customer' THEN 1
        ELSE 0
    END;

    target_role_hierarchy := CASE target_user_role
        WHEN 'system_admin' THEN 4
        WHEN 'support_manager' THEN 3
        WHEN 'support_agent' THEN 2
        WHEN 'customer' THEN 1
        ELSE 0
    END;

    new_role_hierarchy := CASE new_role
        WHEN 'system_admin' THEN 4
        WHEN 'support_manager' THEN 3
        WHEN 'support_agent' THEN 2
        WHEN 'customer' THEN 1
        ELSE 0
    END;

    -- Validate hierarchy: can only manage lower or equal roles
    IF role_hierarchy <= target_role_hierarchy THEN
        RETURN QUERY SELECT false, 'Cannot modify user with equal or higher role'::TEXT;
        RETURN;
    END IF;

    IF role_hierarchy <= new_role_hierarchy THEN
        RETURN QUERY SELECT false, 'Cannot assign equal or higher role'::TEXT;
        RETURN;
    END IF;

    -- Update role
    UPDATE public.user_tenant_mapping
    SET role = new_role, updated_at = NOW()
    WHERE user_id = target_user_id
    AND tenant_id = tenant_id_param;

    RETURN QUERY SELECT true, 'User role updated successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION update_user_tenant_role IS 'Update user role with hierarchy validation';

-- 3.21 Deactivate user in tenant
CREATE FUNCTION deactivate_tenant_user(
    target_user_id UUID,
    tenant_id_param UUID,
    requesting_user_id UUID
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    requesting_user_role TEXT;
    target_user_role TEXT;
    role_hierarchy INTEGER;
    target_role_hierarchy INTEGER;
BEGIN
    -- Get requesting user role
    SELECT utm.role INTO requesting_user_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = requesting_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Requesting user not found or not active in tenant'::TEXT;
        RETURN;
    END IF;

    -- Get target user role
    SELECT utm.role INTO target_user_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = target_user_id
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, 'Target user not found in tenant'::TEXT;
        RETURN;
    END IF;

    -- Calculate hierarchies
    role_hierarchy := CASE requesting_user_role
        WHEN 'system_admin' THEN 4
        WHEN 'support_manager' THEN 3
        ELSE 0
    END;

    target_role_hierarchy := CASE target_user_role
        WHEN 'system_admin' THEN 4
        WHEN 'support_manager' THEN 3
        WHEN 'support_agent' THEN 2
        WHEN 'customer' THEN 1
        ELSE 0
    END;

    -- Only managers and admins can deactivate users
    IF role_hierarchy < 3 THEN
        RETURN QUERY SELECT false, 'Insufficient permissions to deactivate users'::TEXT;
        RETURN;
    END IF;

    -- Cannot deactivate equal or higher role
    IF role_hierarchy <= target_role_hierarchy THEN
        RETURN QUERY SELECT false, 'Cannot deactivate user with equal or higher role'::TEXT;
        RETURN;
    END IF;

    -- Deactivate user
    UPDATE public.user_tenant_mapping
    SET is_active = false, updated_at = NOW()
    WHERE user_id = target_user_id
    AND tenant_id = tenant_id_param;

    -- Invalidate all sessions
    PERFORM invalidate_sessions(target_user_id, tenant_id_param);

    RETURN QUERY SELECT true, 'User deactivated successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION deactivate_tenant_user IS 'Deactivate user with permission validation';

-- 3.22 Get tenant user statistics
CREATE FUNCTION get_tenant_user_statistics(
    tenant_id_param UUID,
    requesting_user_id UUID DEFAULT NULL
) RETURNS TABLE(
    total_users INTEGER,
    active_users INTEGER,
    inactive_users INTEGER,
    system_admins INTEGER,
    support_managers INTEGER,
    support_agents INTEGER,
    customers INTEGER,
    users_joined_this_month INTEGER,
    users_active_today INTEGER
) AS $$
DECLARE
    requesting_user_role TEXT;
BEGIN
    -- Get requesting user role for authorization
    IF requesting_user_id IS NOT NULL THEN
        SELECT utm.role INTO requesting_user_role
        FROM public.user_tenant_mapping utm
        WHERE utm.user_id = requesting_user_id
        AND utm.tenant_id = tenant_id_param
        AND utm.is_active = true;
        
        -- Only managers and admins can view statistics
        IF requesting_user_role NOT IN ('system_admin', 'support_manager') THEN
            RAISE EXCEPTION 'Insufficient permissions to view statistics';
        END IF;
    END IF;

    RETURN QUERY
    SELECT 
        COUNT(*)::INTEGER as total_users,
        COUNT(*) FILTER (WHERE is_active = true)::INTEGER as active_users,
        COUNT(*) FILTER (WHERE is_active = false)::INTEGER as inactive_users,
        COUNT(*) FILTER (WHERE role = 'system_admin')::INTEGER as system_admins,
        COUNT(*) FILTER (WHERE role = 'support_manager')::INTEGER as support_managers,
        COUNT(*) FILTER (WHERE role = 'support_agent')::INTEGER as support_agents,
        COUNT(*) FILTER (WHERE role = 'customer')::INTEGER as customers,
        COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('month', NOW()))::INTEGER as users_joined_this_month,
        COUNT(*) FILTER (WHERE last_login >= CURRENT_DATE)::INTEGER as users_active_today
    FROM public.user_tenant_mapping
    WHERE tenant_id = tenant_id_param;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_tenant_user_statistics IS 'Get user statistics for a tenant';

-- 3.23 Transfer user between tenants (System admin only)
CREATE FUNCTION transfer_user_between_tenants(
    target_user_id UUID,
    from_tenant_id UUID,
    to_tenant_id UUID,
    new_role TEXT,
    requesting_user_id UUID
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    requesting_user_role TEXT;
    from_tenant_exists BOOLEAN;
    to_tenant_exists BOOLEAN;
BEGIN
    -- Validate new role
    IF new_role NOT IN ('system_admin', 'support_manager', 'support_agent', 'customer') THEN
        RETURN QUERY SELECT false, 'Invalid role specified'::TEXT;
        RETURN;
    END IF;

    -- Get requesting user role - must be system admin
    SELECT utm.role INTO requesting_user_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = requesting_user_id
    AND utm.is_active = true
    LIMIT 1;

    IF requesting_user_role != 'system_admin' THEN
        RETURN QUERY SELECT false, 'Only system administrators can transfer users between tenants'::TEXT;
        RETURN;
    END IF;

    -- Verify source tenant mapping exists
    SELECT EXISTS(
        SELECT 1 FROM public.user_tenant_mapping
        WHERE user_id = target_user_id
        AND tenant_id = from_tenant_id
    ) INTO from_tenant_exists;

    IF NOT from_tenant_exists THEN
        RETURN QUERY SELECT false, 'User not found in source tenant'::TEXT;
        RETURN;
    END IF;

    -- Verify target tenant exists
    SELECT EXISTS(
        SELECT 1 FROM public.tenants WHERE id = to_tenant_id
    ) INTO to_tenant_exists;

    IF NOT to_tenant_exists THEN
        RETURN QUERY SELECT false, 'Target tenant does not exist'::TEXT;
        RETURN;
    END IF;

    -- Check if user already exists in target tenant
    IF EXISTS(
        SELECT 1 FROM public.user_tenant_mapping
        WHERE user_id = target_user_id
        AND tenant_id = to_tenant_id
    ) THEN
        RETURN QUERY SELECT false, 'User already exists in target tenant'::TEXT;
        RETURN;
    END IF;

    -- Deactivate user in source tenant
    UPDATE public.user_tenant_mapping
    SET is_active = false, updated_at = NOW()
    WHERE user_id = target_user_id
    AND tenant_id = from_tenant_id;

    -- Invalidate all sessions for source tenant
    PERFORM invalidate_sessions(target_user_id, from_tenant_id);

    -- Create new mapping in target tenant
    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active
    ) VALUES (
        target_user_id,
        to_tenant_id,
        new_role,
        true
    );

    -- Log the transfer in audit logs
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        from_tenant_id,
        requesting_user_id,
        'USER_TRANSFER',
        'user_tenant_mapping',
        target_user_id,
        jsonb_build_object(
            'from_tenant', from_tenant_id,
            'to_tenant', to_tenant_id,
            'new_role', new_role,
            'transferred_by', requesting_user_id
        )
    );

    RETURN QUERY SELECT true, 'User transferred successfully'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION transfer_user_between_tenants IS 'Transfer user between tenants (system admin only)';

-- 3.24 Create bulk tenant invitations
CREATE FUNCTION create_bulk_tenant_invitations(
    tenant_id_param UUID,
    user_emails TEXT[],
    user_role TEXT,
    invited_by_param UUID,
    expires_in_days INTEGER DEFAULT 7
) RETURNS TABLE(
    email TEXT,
    invitation_code TEXT,
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    current_email TEXT;
    new_code TEXT;
    invitation_result RECORD;
    inviter_role TEXT;
    domain_valid BOOLEAN;
BEGIN
    -- Validate role
    IF user_role NOT IN ('system_admin', 'support_manager', 'support_agent', 'customer') THEN
        RETURN QUERY SELECT 
            NULL::TEXT, 
            NULL::TEXT, 
            false, 
            'Invalid role specified'::TEXT;
        RETURN;
    END IF;

    -- Get inviter role for authorization
    SELECT utm.role INTO inviter_role
    FROM public.user_tenant_mapping utm
    WHERE utm.user_id = invited_by_param
    AND utm.tenant_id = tenant_id_param
    AND utm.is_active = true;

    IF NOT FOUND THEN
        RETURN QUERY SELECT 
            NULL::TEXT, 
            NULL::TEXT, 
            false, 
            'Inviter not found or not active in tenant'::TEXT;
        RETURN;
    END IF;

    -- Only managers and admins can invite users
    IF inviter_role NOT IN ('system_admin', 'support_manager') THEN
        RETURN QUERY SELECT 
            NULL::TEXT, 
            NULL::TEXT, 
            false, 
            'Insufficient permissions to create invitations'::TEXT;
        RETURN;
    END IF;

    -- Process each email
    FOREACH current_email IN ARRAY user_emails
    LOOP
        BEGIN
            -- Validate email format
            IF current_email !~ '^[^@]+@[^@]+\.[^@]+$' THEN
                RETURN QUERY SELECT 
                    current_email, 
                    NULL::TEXT, 
                    false, 
                    'Invalid email format'::TEXT;
                CONTINUE;
            END IF;

            -- Validate email domain
            SELECT validate_email_domain(tenant_id_param, current_email) INTO domain_valid;
            IF NOT domain_valid THEN
                RETURN QUERY SELECT 
                    current_email, 
                    NULL::TEXT, 
                    false, 
                    'Email domain not allowed for this tenant'::TEXT;
                CONTINUE;
            END IF;

            -- Check if invitation already exists
            IF EXISTS(
                SELECT 1 FROM public.tenant_invitations
                WHERE tenant_id = tenant_id_param
                AND email = LOWER(current_email)
                AND used_at IS NULL
                AND expires_at > NOW()
            ) THEN
                RETURN QUERY SELECT 
                    current_email, 
                    NULL::TEXT, 
                    false, 
                    'Active invitation already exists for this email'::TEXT;
                CONTINUE;
            END IF;

            -- Create invitation
            SELECT * INTO invitation_result
            FROM create_invitation(
                tenant_id_param,
                current_email,
                NULL,  -- name
                user_role,
                invited_by_param,
                NULL,  -- message
                expires_in_days
            );

            RETURN QUERY SELECT 
                current_email, 
                invitation_result.invitation_code, 
                true, 
                'Invitation created successfully'::TEXT;

        EXCEPTION WHEN OTHERS THEN
            RETURN QUERY SELECT 
                current_email, 
                NULL::TEXT, 
                false, 
                'Error creating invitation: ' || SQLERRM;
        END;
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_bulk_tenant_invitations IS 'Create multiple invitations at once with validation';

-- 3.25 Create tenant user (Direct registration without invitation)
CREATE FUNCTION create_tenant_user(
    tenant_id_param UUID,
    user_id_param UUID,
    email_param TEXT,
    name_param TEXT,
    role_param TEXT
) RETURNS TABLE(
    success BOOLEAN,
    mapping_id UUID,
    tenant_id UUID,
    message TEXT
) AS $$
DECLARE
    new_mapping_id UUID;
BEGIN
    -- Validate role
    IF role_param NOT IN ('system_admin', 'support_manager', 'support_agent', 'customer') THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::UUID, 'Invalid role specified'::TEXT;
        RETURN;
    END IF;

    -- Check if user already exists in tenant
    IF EXISTS(
        SELECT 1 FROM public.user_tenant_mapping
        WHERE user_id = user_id_param
        AND tenant_id = tenant_id_param
    ) THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::UUID, 'User already exists in this tenant'::TEXT;
        RETURN;
    END IF;

    -- Create user-tenant mapping
    INSERT INTO public.user_tenant_mapping (
        user_id,
        tenant_id,
        role,
        is_active
    ) VALUES (
        user_id_param,
        tenant_id_param,
        role_param,
        true
    )
    RETURNING id INTO new_mapping_id;

    RETURN QUERY SELECT true, new_mapping_id, tenant_id_param, 'User created successfully in tenant'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_tenant_user IS 'Create user in tenant (direct registration without invitation)';

-- 3.26 Set tenant context for current session
CREATE FUNCTION set_tenant_context(
    tenant_schema_name TEXT
) RETURNS VOID AS $$
BEGIN
    -- Validate schema name format
    IF tenant_schema_name !~ '^tenant_[a-z0-9_]+$' THEN
        RAISE EXCEPTION 'Invalid tenant schema name format';
    END IF;

    -- Note: In Phase 1, we don't create tenant schemas
    -- This function is prepared for Phase 2 when schemas will be created
    -- For now, just set the search path (will default to public if schema doesn't exist)
    EXECUTE format('SET search_path TO %I, public', tenant_schema_name);
    
    -- Log the context setting (optional)
    RAISE NOTICE 'Set tenant context to schema: %', tenant_schema_name;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION set_tenant_context IS 'Set tenant schema context for current database session';

-- 3.27 Get custom claims for JWT token enhancement
CREATE FUNCTION get_custom_claims(user_id_param UUID)
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    schema_name TEXT,
    tenant_role TEXT,
    tenant_verified BOOLEAN,
    subscription_tier TEXT,
    tenant_status TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id as tenant_id,
        t.name as tenant_name,
        t.schema_name,
        utm.role as tenant_role,
        true as tenant_verified,
        t.subscription_tier,
        t.status as tenant_status
    FROM public.user_tenant_mapping utm
    JOIN public.tenants t ON t.id = utm.tenant_id
    WHERE utm.user_id = user_id_param
    AND utm.is_active = true
    ORDER BY utm.created_at DESC
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_custom_claims IS 'Get custom JWT claims for user with tenant context';

-- 3.28 Get tenant by subdomain for routing
CREATE FUNCTION get_tenant_by_subdomain(subdomain_input TEXT)
RETURNS TABLE(
    id UUID,
    name TEXT,
    subdomain TEXT,
    schema_name TEXT,
    status TEXT,
    mode TEXT,
    subscription_tier TEXT,
    settings JSONB,
    features JSONB
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id, 
        t.name, 
        t.subdomain, 
        t.schema_name, 
        t.status,
        t.mode,
        t.subscription_tier,
        t.settings,
        t.features
    FROM public.tenants t
    WHERE LOWER(t.subdomain) = LOWER(subdomain_input)
    AND t.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_tenant_by_subdomain IS 'Get tenant information by subdomain for routing';

-- 3.29 Validate JWT claims against database
CREATE FUNCTION validate_jwt_claims(
    user_id_param UUID,
    tenant_id_param UUID,
    schema_name_param TEXT
) RETURNS BOOLEAN AS $$
DECLARE
    is_valid BOOLEAN := false;
BEGIN
    -- Check if user has active mapping to tenant with correct schema
    SELECT EXISTS(
        SELECT 1 
        FROM public.user_tenant_mapping utm
        JOIN public.tenants t ON t.id = utm.tenant_id
        WHERE utm.user_id = user_id_param
        AND utm.tenant_id = tenant_id_param  
        AND t.schema_name = schema_name_param
        AND utm.is_active = true
        AND t.status = 'active'
    ) INTO is_valid;
    
    RETURN is_valid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION validate_jwt_claims IS 'Validate JWT claims against current database state';

-- 3.30 Create tenant invitation (alias for create_invitation for backward compatibility)
CREATE FUNCTION create_tenant_invitation(
    tenant_id_param UUID,
    email_param TEXT,
    role_param TEXT,
    invited_by_param UUID,
    expires_in_hours_param INTEGER DEFAULT 168
) RETURNS TABLE(
    invitation_code TEXT,
    expires_at TIMESTAMPTZ,
    tenant_id UUID,
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    invitation_result RECORD;
BEGIN
    -- Convert hours to days for create_invitation function
    SELECT * INTO invitation_result
    FROM create_invitation(
        tenant_id_param,
        email_param,
        NULL, -- name (optional)
        role_param,
        invited_by_param,
        NULL, -- message (optional)
        GREATEST(1, expires_in_hours_param / 24) -- convert hours to days, minimum 1 day
    );
    
    RETURN QUERY SELECT 
        invitation_result.invitation_code,
        invitation_result.expires_at,
        invitation_result.tenant_id,
        invitation_result.success,
        invitation_result.message;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_tenant_invitation IS 'Create tenant invitation (backward compatibility alias)';

-- 3.31 Create tenant invitation enhanced (for advanced invitation features)
CREATE FUNCTION create_tenant_invitation_enhanced(
    tenant_id_param UUID,
    email_param TEXT,
    name_param TEXT,
    role_param TEXT,
    invited_by_param UUID,
    team_id_param UUID DEFAULT NULL,
    message_param TEXT DEFAULT NULL,
    expires_in_hours INTEGER DEFAULT 168
) RETURNS TABLE(
    invitation_id UUID,
    invitation_code TEXT,
    expires_at TIMESTAMPTZ,
    tenant_id UUID,
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    invitation_result RECORD;
BEGIN
    -- Use the base create_invitation function with enhanced features
    SELECT * INTO invitation_result
    FROM create_invitation(
        tenant_id_param,
        email_param,
        name_param,
        role_param,
        invited_by_param,
        message_param,
        GREATEST(1, expires_in_hours / 24) -- convert hours to days, minimum 1 day
    );
    
    -- Note: team_id_param is reserved for Phase 2 when teams are implemented
    
    RETURN QUERY SELECT 
        invitation_result.invitation_id,
        invitation_result.invitation_code,
        invitation_result.expires_at,
        invitation_result.tenant_id,
        invitation_result.success,
        invitation_result.message;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_tenant_invitation_enhanced IS 'Create enhanced tenant invitation with additional features';

-- =====================================================
-- STEP 4: CLEAR EXISTING DATA
-- =====================================================

-- Truncate tenants (this will cascade to all dependent tables due to FK)
TRUNCATE TABLE public.tenants CASCADE;

-- Also truncate auth.users if you want completely fresh start
-- WARNING: This deletes all users!
-- UNCOMMENT if you want to delete all users:
-- TRUNCATE TABLE auth.users CASCADE;

-- =====================================================
-- STEP 5: SEED DATA
-- =====================================================

-- 5.1 Create default tenant
INSERT INTO public.tenants (
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    settings,
    features
) VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Default Company',
    'default',
    'tenant_default',
    'professional',
    'active',
    '{"timezone": "UTC", "currency": "USD"}',
    '{"tickets": true, "teams": true, "reports": true}'
);

-- 5.2 Create test tenant
INSERT INTO public.tenants (
    id,
    name,
    subdomain,
    schema_name,
    subscription_tier,
    status,
    settings,
    features
)
VALUES (
    '00000000-0000-0000-0000-000000000002',
    'Test Company',
    'testcompany',
    'tenant_testcompany',
    'enterprise',
    'active',
    '{"timezone": "America/New_York", "currency": "USD"}'::jsonb,
    '{"tickets": true, "teams": true, "reports": true, "analytics": true}'::jsonb
);

-- 5.3 Create admin user in Supabase Auth
-- NOTE: Cannot insert directly into auth.users - must use Supabase Admin SDK or Dashboard
-- The following are instructions for creating test users:

-- MANUAL STEPS TO CREATE TEST USERS:
-- 1. Go to Supabase Dashboard -> Authentication -> Users
-- 2. Click "Add User" and create:
--    - Email: admin@test.com
--    - Password: Test123456!
--    - Metadata: {"name": "System Admin", "role": "system_admin"}
-- 3. Create second user:
--    - Email: agent@test.com  
--    - Password: Test123456!
--    - Metadata: {"name": "Support Agent", "role": "support_agent"}

-- Or use Supabase Admin SDK in your application:
-- const { data, error } = await supabase.auth.admin.createUser({
--   email: 'admin@test.com',
--   password: 'Test123456!',
--   user_metadata: { name: 'System Admin', role: 'system_admin' }
-- })

DO $$
BEGIN
    RAISE NOTICE 'TEST USERS SETUP INSTRUCTIONS:';
    RAISE NOTICE '1. Create admin@test.com via Supabase Dashboard';
    RAISE NOTICE '2. Create agent@test.com via Supabase Dashboard';
    RAISE NOTICE '3. Both passwords: Test123456!';
    RAISE NOTICE '4. The user mappings below will connect them to tenants';
    RAISE NOTICE '';
END $$;

-- 5.4 Map users to tenants (will execute after users are manually created)
-- Note: These mappings will only work after you create the users manually

DO $$
BEGIN
    -- Map admin user to default tenant (if exists)
    IF EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@test.com') THEN
        INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
        SELECT 
            u.id,
            '00000000-0000-0000-0000-000000000001',
            'system_admin',
            true
        FROM auth.users u
        WHERE u.email = 'admin@test.com'
        ON CONFLICT (user_id, tenant_id) DO UPDATE
        SET 
            role = EXCLUDED.role,
            is_active = EXCLUDED.is_active;
        
        RAISE NOTICE 'Mapped admin@test.com to default tenant';
    ELSE
        RAISE NOTICE 'admin@test.com not found - create user manually first';
    END IF;

    -- Map agent user to test tenant (if exists)
    IF EXISTS (SELECT 1 FROM auth.users WHERE email = 'agent@test.com') THEN
        INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
        SELECT 
            u.id,
            '00000000-0000-0000-0000-000000000002',
            'support_agent',
            true
        FROM auth.users u
        WHERE u.email = 'agent@test.com'
        ON CONFLICT (user_id, tenant_id) DO UPDATE
        SET 
            role = EXCLUDED.role,
            is_active = EXCLUDED.is_active;
        
        RAISE NOTICE 'Mapped agent@test.com to test tenant';
    ELSE
        RAISE NOTICE 'agent@test.com not found - create user manually first';
    END IF;
END $$;

-- 5.5 Additional user mappings are handled above in the conditional logic

-- 5.6 Create sample invitations (if admin user exists)
DO $$
BEGIN
    -- Create sample invitation only if admin user exists
    IF EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@test.com') THEN
        INSERT INTO public.tenant_invitations (
            tenant_id,
            email,
            name,
            role,
            invitation_code,
            invited_by,
            message,
            expires_at
        )
        SELECT 
            '00000000-0000-0000-0000-000000000001',
            'newuser@test.com',
            'New User',
            'customer',
            generate_invitation_code(),
            u.id,
            'Welcome to our platform!',
            NOW() + INTERVAL '30 days'
        FROM auth.users u
        WHERE u.email = 'admin@test.com'
        LIMIT 1;
        
        RAISE NOTICE 'Created sample invitation for newuser@test.com';
    ELSE
        RAISE NOTICE 'Cannot create sample invitation - admin@test.com not found';
    END IF;
END $$;

-- =====================================================
-- STEP 6: VERIFICATION
-- =====================================================

-- Show created tenants
DO $$
DECLARE
    tenant_count INTEGER;
    user_count INTEGER;
    mapping_count INTEGER;
    invitation_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO tenant_count FROM public.tenants;
    SELECT COUNT(*) INTO user_count FROM auth.users WHERE email LIKE '%@test.com';
    SELECT COUNT(*) INTO mapping_count FROM public.user_tenant_mapping;
    SELECT COUNT(*) INTO invitation_count FROM public.tenant_invitations WHERE used_at IS NULL;
    
    RAISE NOTICE '';
    RAISE NOTICE '====================================================';
    RAISE NOTICE '✅ DATABASE RESET AND SETUP COMPLETE!';
    RAISE NOTICE '====================================================';
    RAISE NOTICE '';
    RAISE NOTICE '📊 Summary:';
    RAISE NOTICE '  - Tenants created: %', tenant_count;
    RAISE NOTICE '  - Users created: %', user_count;
    RAISE NOTICE '  - User-tenant mappings: %', mapping_count;
    RAISE NOTICE '  - Active invitations: %', invitation_count;
    RAISE NOTICE '';
    RAISE NOTICE '👤 Test Accounts:';
    RAISE NOTICE '  - Email: admin@test.com';
    RAISE NOTICE '  - Email: agent@test.com';
    RAISE NOTICE '  - Password: Test123456!';
    RAISE NOTICE '';
    RAISE NOTICE '🏢 Tenants:';
    RAISE NOTICE '  - Default Company (subdomain: default)';
    RAISE NOTICE '  - Test Company (subdomain: testcompany)';
    RAISE NOTICE '';
    RAISE NOTICE '🎫 Next Steps:';
    RAISE NOTICE '  1. Login at http://localhost:3000/login';
    RAISE NOTICE '  2. Use admin@test.com / Test123456!';
    RAISE NOTICE '  3. Check invitation codes below for registration testing';
    RAISE NOTICE '';
    RAISE NOTICE '====================================================';
END $$;

-- Show all created data
SELECT 
    'Tenants' as table_name,
    id,
    name,
    subdomain,
    subscription_tier,
    status
FROM public.tenants;

SELECT 
    'Users' as table_name,
    id,
    email,
    email_confirmed_at,
    raw_user_meta_data->>'name' as name,
    raw_user_meta_data->>'role' as role
FROM auth.users
WHERE email LIKE '%@test.com';

SELECT 
    'User-Tenant Mappings' as table_name,
    utm.id,
    u.email,
    t.name as tenant_name,
    utm.role,
    utm.is_active
FROM public.user_tenant_mapping utm
JOIN auth.users u ON u.id = utm.user_id
JOIN public.tenants t ON t.id = utm.tenant_id;

SELECT 
    'Active Invitations' as table_name,
    invitation_code,
    email,
    role,
    expires_at,
    CASE 
        WHEN expires_at < NOW() THEN 'Expired'
        ELSE 'Active'
    END as status
FROM public.tenant_invitations
WHERE used_at IS NULL
ORDER BY created_at DESC;
