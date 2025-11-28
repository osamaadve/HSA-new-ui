-- =====================================================
-- QUICK DATABASE SETUP FOR TESTING
-- =====================================================
-- Run this in your Supabase SQL Editor to set up
-- the minimum required tables for authentication testing
-- =====================================================

-- =====================================================
-- 1. CREATE TENANTS TABLE (if not exists)
-- =====================================================

-- Tenants table should already exist from initial migration
-- Just verify it exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'tenants' AND table_schema = 'public') THEN
        RAISE EXCEPTION 'Tenants table does not exist. Please run initial migrations first.';
    END IF;
END $$;

-- =====================================================
-- 2. CREATE USER-TENANT MAPPING TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.user_tenant_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    role VARCHAR(50) DEFAULT 'customer',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, tenant_id)
);

CREATE INDEX IF NOT EXISTS idx_user_tenant_user_id ON public.user_tenant_mapping(user_id);
CREATE INDEX IF NOT EXISTS idx_user_tenant_tenant_id ON public.user_tenant_mapping(tenant_id);

-- =====================================================
-- 3. CREATE TENANT INVITATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    name TEXT,
    role TEXT NOT NULL CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    invitation_code TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by UUID,
    invited_by UUID NOT NULL,
    message TEXT,
    team_id UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant_id ON public.tenant_invitations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON public.tenant_invitations(email);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_code ON public.tenant_invitations(invitation_code);

-- =====================================================
-- 4. CREATE PERSISTENT SESSIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.persistent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT UNIQUE NOT NULL,
    user_id UUID NOT NULL,
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    device_info JSONB DEFAULT '{}',
    ip_address INET,
    last_activity TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_persistent_sessions_user_id ON public.persistent_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_session_id ON public.persistent_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_expires_at ON public.persistent_sessions(expires_at);

-- =====================================================
-- 5. CREATE AUDIT LOGS TABLE (if not exists)
-- =====================================================

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID,
    tenant_id UUID REFERENCES public.tenants(id) ON DELETE CASCADE,
    action VARCHAR(50) NOT NULL,
    table_name VARCHAR(100),
    record_id UUID,
    changes JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_id ON public.audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- =====================================================
-- 6. CREATE HELPER FUNCTIONS
-- =====================================================

-- Function to create persistent session
CREATE OR REPLACE FUNCTION create_persistent_session(
    session_id_param TEXT,
    user_id_param UUID,
    tenant_id_param UUID,
    device_info_param JSONB DEFAULT '{}',
    ip_address_param INET DEFAULT NULL,
    expires_in_hours_param INTEGER DEFAULT 24
) RETURNS UUID AS $$
DECLARE
    new_session_id UUID;
BEGIN
    INSERT INTO public.persistent_sessions (
        session_id,
        user_id,
        tenant_id,
        device_info,
        ip_address,
        expires_at
    ) VALUES (
        session_id_param,
        user_id_param,
        tenant_id_param,
        device_info_param,
        ip_address_param,
        NOW() + (expires_in_hours_param || ' hours')::INTERVAL
    )
    RETURNING id INTO new_session_id;
    
    RETURN new_session_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update session activity
CREATE OR REPLACE FUNCTION update_session_activity(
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

-- =====================================================
-- 7. INSERT TEST DATA
-- =====================================================

-- Create a test tenant (if not exists)
INSERT INTO public.tenants (id, name, subdomain, schema_name, subscription_tier, status)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'Test Tenant',
    'testtenant',
    'tenant_test',
    'professional',
    'active'
)
ON CONFLICT (id) DO NOTHING;

-- Create user-tenant mapping for existing admin user
INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
SELECT 
    u.id,
    '00000000-0000-0000-0000-000000000001',
    'system_admin',
    true
FROM auth.users u
WHERE u.email = 'admin@test.com'
ON CONFLICT (user_id, tenant_id) DO UPDATE
SET role = 'system_admin', is_active = true;

-- Create a test invitation code
INSERT INTO public.tenant_invitations (
    tenant_id,
    email,
    name,
    role,
    invitation_code,
    expires_at,
    invited_by
)
SELECT 
    '00000000-0000-0000-0000-000000000001',
    'newuser@test.com',
    'New Test User',
    'support_agent',
    'INV_TEST_' || substr(md5(random()::text), 1, 8),
    NOW() + INTERVAL '7 days',
    u.id
FROM auth.users u
WHERE u.email = 'admin@test.com'
LIMIT 1
ON CONFLICT (invitation_code) DO NOTHING
RETURNING invitation_code;

-- =====================================================
-- 8. VERIFICATION QUERIES
-- =====================================================

-- Check what was created
SELECT 'Tenants created:' as info, COUNT(*) as count FROM public.tenants;
SELECT 'User mappings created:' as info, COUNT(*) as count FROM public.user_tenant_mapping;
SELECT 'Invitations created:' as info, COUNT(*) as count FROM public.tenant_invitations WHERE used_at IS NULL;

-- Show the test user mapping
SELECT 
    u.email,
    t.name as tenant_name,
    utm.role,
    utm.is_active
FROM public.user_tenant_mapping utm
JOIN auth.users u ON u.id = utm.user_id
JOIN public.tenants t ON t.id = utm.tenant_id
WHERE u.email = 'admin@test.com';

-- Show available invitation codes
SELECT 
    invitation_code,
    email,
    role,
    expires_at,
    CASE 
        WHEN used_at IS NOT NULL THEN 'Used'
        WHEN expires_at < NOW() THEN 'Expired'
        ELSE 'Active'
    END as status
FROM public.tenant_invitations
ORDER BY created_at DESC
LIMIT 5;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '✅ Database setup complete!';
    RAISE NOTICE '📧 Admin user email: admin@test.com';
    RAISE NOTICE '🏢 Tenant: Test Tenant';
    RAISE NOTICE '🎫 Check invitation codes above for registration testing';
    RAISE NOTICE '';
    RAISE NOTICE 'You can now:';
    RAISE NOTICE '1. Login with admin@test.com (password from Supabase dashboard)';
    RAISE NOTICE '2. Use invitation code to register new users';
END $$;
