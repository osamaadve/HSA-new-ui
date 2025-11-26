-- =====================================================
-- HSA TENANT REGISTRATION SYSTEM
-- =====================================================
-- This migration implements tenant-aware user registration
-- with invitation codes, email validation, and security
-- =====================================================

-- =====================================================
-- 1. TENANT INVITATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL CHECK (email ~ '^[^@]+@[^@]+\.[^@]+$'),
    role VARCHAR(50) NOT NULL CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    invitation_code VARCHAR(100) UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by UUID, -- Will reference auth.users.id when used
    invited_by UUID NOT NULL, -- References user who created invitation
    metadata JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Ensure one active invitation per email per tenant
    UNIQUE(tenant_id, email, used_at)
);

-- Create indexes for tenant invitations
CREATE INDEX idx_tenant_invitations_tenant ON public.tenant_invitations(tenant_id);
CREATE INDEX idx_tenant_invitations_email ON public.tenant_invitations(email);
CREATE INDEX idx_tenant_invitations_code ON public.tenant_invitations(invitation_code);
CREATE INDEX idx_tenant_invitations_expires ON public.tenant_invitations(expires_at);
CREATE INDEX idx_tenant_invitations_used ON public.tenant_invitations(used_at) WHERE used_at IS NULL;

-- Add updated_at trigger
CREATE TRIGGER update_tenant_invitations_updated_at 
    BEFORE UPDATE ON public.tenant_invitations 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 2. TENANT DOMAIN RESTRICTIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_domain_restrictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    domain VARCHAR(255) NOT NULL CHECK (LENGTH(domain) >= 3),
    restriction_type VARCHAR(50) NOT NULL CHECK (restriction_type IN ('allowed', 'blocked')),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    UNIQUE(tenant_id, domain)
);

-- Create indexes for domain restrictions
CREATE INDEX idx_tenant_domain_restrictions_tenant ON public.tenant_domain_restrictions(tenant_id);
CREATE INDEX idx_tenant_domain_restrictions_domain ON public.tenant_domain_restrictions(domain);
CREATE INDEX idx_tenant_domain_restrictions_active ON public.tenant_domain_restrictions(is_active);

-- =====================================================
-- 3. FUNCTION TO CREATE TENANT INVITATION
-- =====================================================

CREATE OR REPLACE FUNCTION create_tenant_invitation(
    tenant_id_param UUID,
    email_param TEXT,
    role_param TEXT,
    invited_by_param UUID,
    expires_in_hours INTEGER DEFAULT 168 -- 7 days default
) RETURNS TABLE(
    invitation_id UUID,
    invitation_code TEXT,
    expires_at TIMESTAMPTZ,
    success BOOLEAN,
    message TEXT
) AS $$
DECLARE
    new_invitation_id UUID;
    new_invitation_code TEXT;
    expiry_time TIMESTAMPTZ;
    domain_check_result BOOLEAN;
BEGIN
    -- Validate inputs
    IF tenant_id_param IS NULL OR email_param IS NULL OR role_param IS NULL THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, false, 'Missing required parameters'::TEXT;
        RETURN;
    END IF;

    -- Validate tenant exists and is active
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = tenant_id_param AND status = 'active') THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, false, 'Tenant not found or inactive'::TEXT;
        RETURN;
    END IF;

    -- Validate email format
    IF email_param !~ '^[^@]+@[^@]+\.[^@]+$' THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, false, 'Invalid email format'::TEXT;
        RETURN;
    END IF;

    -- Check email domain restrictions
    SELECT validate_email_domain(tenant_id_param, email_param) INTO domain_check_result;
    IF NOT domain_check_result THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, false, 'Email domain not allowed for this tenant'::TEXT;
        RETURN;
    END IF;

    -- Check if user already exists with this email
    IF EXISTS (
        SELECT 1 FROM public.user_tenant_mappings utm
        JOIN public.tenants t ON utm.tenant_id = t.id
        WHERE utm.tenant_id = tenant_id_param
        AND EXISTS (
            SELECT 1 FROM auth.users au 
            WHERE au.id = utm.auth_user_id 
            AND au.email = email_param
        )
    ) THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, false, 'User already exists in this tenant'::TEXT;
        RETURN;
    END IF;

    -- Check for existing unused invitation
    IF EXISTS (
        SELECT 1 FROM public.tenant_invitations 
        WHERE tenant_id = tenant_id_param 
        AND email = email_param 
        AND used_at IS NULL 
        AND expires_at > NOW()
    ) THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ, false, 'Active invitation already exists for this email'::TEXT;
        RETURN;
    END IF;

    -- Generate invitation code and expiry
    new_invitation_code := 'INV_' || UPPER(ENCODE(GEN_RANDOM_BYTES(16), 'hex'));
    expiry_time := NOW() + (expires_in_hours * INTERVAL '1 hour');

    -- Create invitation
    INSERT INTO public.tenant_invitations (
        tenant_id,
        email,
        role,
        invitation_code,
        expires_at,
        invited_by,
        metadata
    ) VALUES (
        tenant_id_param,
        email_param,
        role_param,
        new_invitation_code,
        expiry_time,
        invited_by_param,
        jsonb_build_object(
            'created_ip', current_setting('request.headers', true)::jsonb->>'x-forwarded-for',
            'user_agent', current_setting('request.headers', true)::jsonb->>'user-agent'
        )
    ) RETURNING id INTO new_invitation_id;

    RETURN QUERY SELECT 
        new_invitation_id,
        new_invitation_code,
        expiry_time,
        true,
        'Invitation created successfully'::TEXT;

END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. FUNCTION TO VALIDATE EMAIL DOMAIN
-- =====================================================

CREATE OR REPLACE FUNCTION validate_email_domain(
    tenant_id_param UUID,
    email_param TEXT
) RETURNS BOOLEAN AS $$
DECLARE
    email_domain TEXT;
    has_restrictions BOOLEAN;
    is_allowed BOOLEAN := true;
BEGIN
    -- Extract domain from email
    email_domain := SPLIT_PART(email_param, '@', 2);
    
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
    
    -- Default allow if no specific restrictions
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. FUNCTION TO VALIDATE AND USE INVITATION
-- =====================================================

CREATE OR REPLACE FUNCTION validate_invitation_code(
    invitation_code_param TEXT,
    email_param TEXT
) RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    schema_name TEXT,
    user_role TEXT,
    is_valid BOOLEAN,
    message TEXT
) AS $$
DECLARE
    invitation_record RECORD;
BEGIN
    -- Get invitation details
    SELECT 
        ti.*,
        t.name as tenant_name,
        t.schema_name as tenant_schema
    INTO invitation_record
    FROM public.tenant_invitations ti
    JOIN public.tenants t ON ti.tenant_id = t.id
    WHERE ti.invitation_code = invitation_code_param
    AND ti.email = email_param;

    -- Check if invitation exists
    IF NOT FOUND THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, false, 'Invalid invitation code or email'::TEXT;
        RETURN;
    END IF;

    -- Check if invitation is already used
    IF invitation_record.used_at IS NOT NULL THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, false, 'Invitation has already been used'::TEXT;
        RETURN;
    END IF;

    -- Check if invitation is expired
    IF invitation_record.expires_at < NOW() THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, false, 'Invitation has expired'::TEXT;
        RETURN;
    END IF;

    -- Check if tenant is still active
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = invitation_record.tenant_id AND status = 'active') THEN
        RETURN QUERY SELECT NULL::UUID, NULL::TEXT, NULL::TEXT, NULL::TEXT, false, 'Tenant is no longer active'::TEXT;
        RETURN;
    END IF;

    -- Return valid invitation details
    RETURN QUERY SELECT 
        invitation_record.tenant_id,
        invitation_record.tenant_name,
        invitation_record.tenant_schema,
        invitation_record.role,
        true,
        'Invitation is valid'::TEXT;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. FUNCTION TO COMPLETE REGISTRATION WITH INVITATION
-- =====================================================

CREATE OR REPLACE FUNCTION complete_invited_registration(
    invitation_code_param TEXT,
    auth_user_id_param UUID,
    email_param TEXT,
    name_param TEXT
) RETURNS TABLE(
    success BOOLEAN,
    tenant_id UUID,
    user_id UUID,
    schema_name TEXT,
    user_role TEXT,
    message TEXT
) AS $$
DECLARE
    invitation_record RECORD;
    tenant_record RECORD;
    new_user_result RECORD;
BEGIN
    -- Validate invitation first
    SELECT * INTO invitation_record
    FROM validate_invitation_code(invitation_code_param, email_param);
    
    IF NOT invitation_record.is_valid THEN
        RETURN QUERY SELECT false, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, invitation_record.message;
        RETURN;
    END IF;

    -- Get full tenant details
    SELECT * INTO tenant_record
    FROM public.tenants 
    WHERE id = invitation_record.tenant_id;

    BEGIN
        -- Create user in tenant schema
        SELECT * INTO new_user_result
        FROM create_tenant_user(
            tenant_record.id,
            auth_user_id_param,
            email_param,
            name_param,
            invitation_record.user_role
        );

        IF NOT new_user_result.success THEN
            RETURN QUERY SELECT false, NULL::UUID, NULL::UUID, NULL::TEXT, NULL::TEXT, new_user_result.message;
            RETURN;
        END IF;

        -- Mark invitation as used
        UPDATE public.tenant_invitations 
        SET 
            used_at = NOW(),
            used_by = auth_user_id_param,
            updated_at = NOW()
        WHERE invitation_code = invitation_code_param;

        -- Log the registration
        INSERT INTO public.audit_logs (
            tenant_id,
            schema_name,
            action,
            table_name,
            user_id,
            changes
        ) VALUES (
            tenant_record.id,
            tenant_record.schema_name,
            'USER_REGISTERED',
            'users',
            auth_user_id_param,
            jsonb_build_object(
                'invitation_code', invitation_code_param,
                'user_role', invitation_record.user_role,
                'registration_time', NOW()
            )
        );

        RETURN QUERY SELECT 
            true,
            tenant_record.id,
            new_user_result.user_id,
            tenant_record.schema_name,
            invitation_record.user_role,
            'Registration completed successfully'::TEXT;

    EXCEPTION WHEN OTHERS THEN
        RETURN QUERY SELECT 
            false, 
            NULL::UUID, 
            NULL::UUID, 
            NULL::TEXT, 
            NULL::TEXT, 
            ('Registration failed: ' || SQLERRM)::TEXT;
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 7. FUNCTION TO MANAGE DOMAIN RESTRICTIONS
-- =====================================================

CREATE OR REPLACE FUNCTION manage_tenant_domain_restriction(
    tenant_id_param UUID,
    domain_param TEXT,
    restriction_type_param TEXT, -- 'allowed' or 'blocked'
    action_param TEXT -- 'add' or 'remove'
) RETURNS TABLE(
    success BOOLEAN,
    message TEXT
) AS $$
BEGIN
    -- Validate inputs
    IF tenant_id_param IS NULL OR domain_param IS NULL OR restriction_type_param IS NULL OR action_param IS NULL THEN
        RETURN QUERY SELECT false, 'Missing required parameters'::TEXT;
        RETURN;
    END IF;

    -- Validate tenant exists
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = tenant_id_param) THEN
        RETURN QUERY SELECT false, 'Tenant not found'::TEXT;
        RETURN;
    END IF;

    -- Validate domain format (basic check)
    IF domain_param !~ '^[a-zA-Z0-9][a-zA-Z0-9\-]*[a-zA-Z0-9]*\.[a-zA-Z]{2,}$' THEN
        RETURN QUERY SELECT false, 'Invalid domain format'::TEXT;
        RETURN;
    END IF;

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
        ) ON CONFLICT (tenant_id, domain) DO UPDATE SET
            restriction_type = EXCLUDED.restriction_type,
            is_active = true;

        RETURN QUERY SELECT true, 'Domain restriction added successfully'::TEXT;

    ELSIF action_param = 'remove' THEN
        -- Remove domain restriction
        UPDATE public.tenant_domain_restrictions
        SET is_active = false
        WHERE tenant_id = tenant_id_param 
        AND domain = LOWER(domain_param);

        IF NOT FOUND THEN
            RETURN QUERY SELECT false, 'Domain restriction not found'::TEXT;
        ELSE
            RETURN QUERY SELECT true, 'Domain restriction removed successfully'::TEXT;
        END IF;

    ELSE
        RETURN QUERY SELECT false, 'Invalid action. Use "add" or "remove"'::TEXT;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 8. CLEANUP EXPIRED INVITATIONS FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION cleanup_expired_invitations()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    -- Delete expired invitations older than 30 days
    DELETE FROM public.tenant_invitations 
    WHERE expires_at < NOW() - INTERVAL '30 days';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- GRANTS AND PERMISSIONS
-- =====================================================

-- Grant necessary permissions
GRANT SELECT ON public.tenant_invitations TO authenticated;
GRANT SELECT ON public.tenant_domain_restrictions TO authenticated;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION validate_email_domain(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION validate_invitation_code(TEXT, TEXT) TO authenticated;

-- These functions should only be available to service role and authenticated users with proper permissions
GRANT EXECUTE ON FUNCTION create_tenant_invitation(UUID, TEXT, TEXT, UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION complete_invited_registration(TEXT, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION manage_tenant_domain_restriction(UUID, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION cleanup_expired_invitations() TO service_role;

-- =====================================================
-- VALIDATION AND TESTING
-- =====================================================

-- Create a test function to validate the registration implementation
CREATE OR REPLACE FUNCTION test_tenant_registration_implementation()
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
            AND table_name IN ('tenant_invitations', 'tenant_domain_restrictions')
        ),
        'Tenant registration tables created successfully'::TEXT;
    
    -- Test 2: Verify functions exist
    RETURN QUERY SELECT 
        'Functions Created'::TEXT,
        (
            SELECT COUNT(*) = 6
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname IN (
                'create_tenant_invitation',
                'validate_email_domain', 
                'validate_invitation_code',
                'complete_invited_registration',
                'manage_tenant_domain_restriction',
                'cleanup_expired_invitations'
            )
        ),
        'All tenant registration functions created successfully'::TEXT;
    
    -- Test 3: Verify indexes exist
    RETURN QUERY SELECT 
        'Indexes Created'::TEXT,
        (
            SELECT COUNT(*) >= 8
            FROM pg_indexes 
            WHERE schemaname = 'public'
            AND tablename IN ('tenant_invitations', 'tenant_domain_restrictions')
        ),
        'Required indexes created successfully'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Run the validation test
SELECT * FROM test_tenant_registration_implementation();
