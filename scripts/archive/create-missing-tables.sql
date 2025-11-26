-- =====================================================
-- CREATE MISSING AUTHENTICATION TABLES
-- =====================================================
-- Creates the essential tables needed for HSA Phase 1
-- authentication system
-- =====================================================

DO $$
BEGIN
  RAISE NOTICE 'Creating missing authentication tables...';
  RAISE NOTICE 'Database: %', current_database();
  RAISE NOTICE 'Timestamp: %', NOW();
END $$;

-- =====================================================
-- 1. USER TENANT MAPPINGS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.user_tenant_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL, -- References auth.users(id) 
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    tenant_role VARCHAR(50) CHECK (tenant_role IN ('system_admin', 'support_manager', 'support_agent', 'customer')) NOT NULL,
    user_email VARCHAR(255) NOT NULL,
    user_name VARCHAR(255) NOT NULL,
    avatar_url TEXT,
    status VARCHAR(20) CHECK (status IN ('active', 'inactive', 'suspended')) DEFAULT 'active' NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Constraints
    UNIQUE(auth_user_id, tenant_id), -- One mapping per user per tenant
    UNIQUE(user_email, tenant_id)    -- One email per tenant
);

-- Create indexes for user_tenant_mappings
CREATE INDEX IF NOT EXISTS idx_user_tenant_mappings_auth_user ON public.user_tenant_mappings(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_user_tenant_mappings_tenant ON public.user_tenant_mappings(tenant_id);
CREATE INDEX IF NOT EXISTS idx_user_tenant_mappings_email ON public.user_tenant_mappings(user_email);
CREATE INDEX IF NOT EXISTS idx_user_tenant_mappings_role ON public.user_tenant_mappings(tenant_role);
CREATE INDEX IF NOT EXISTS idx_user_tenant_mappings_status ON public.user_tenant_mappings(status);

-- =====================================================
-- 2. TENANT INVITATIONS TABLE  
-- =====================================================

CREATE TABLE IF NOT EXISTS public.tenant_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')) NOT NULL,
    invitation_code VARCHAR(100) UNIQUE NOT NULL,
    invited_by UUID NOT NULL, -- References auth.users(id)
    status VARCHAR(20) CHECK (status IN ('pending', 'used', 'expired', 'cancelled')) DEFAULT 'pending' NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Constraints  
    UNIQUE(email, tenant_id, status) -- Prevent duplicate pending invitations
);

-- Create indexes for tenant_invitations
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_code ON public.tenant_invitations(invitation_code);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_email ON public.tenant_invitations(email);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_tenant ON public.tenant_invitations(tenant_id);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_status ON public.tenant_invitations(status);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_expires ON public.tenant_invitations(expires_at);

-- =====================================================
-- 3. PERSISTENT SESSIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.persistent_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id VARCHAR(255) UNIQUE NOT NULL,
    auth_user_id UUID NOT NULL, -- References auth.users(id)
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    tenant_context JSONB NOT NULL DEFAULT '{}',
    session_data JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    status VARCHAR(20) CHECK (status IN ('active', 'expired', 'invalidated')) DEFAULT 'active' NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    last_accessed_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Constraints
    CHECK (expires_at > created_at)
);

-- Create indexes for persistent_sessions
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_session_id ON public.persistent_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_auth_user ON public.persistent_sessions(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_tenant ON public.persistent_sessions(tenant_id);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_status ON public.persistent_sessions(status);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_expires ON public.persistent_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_persistent_sessions_last_accessed ON public.persistent_sessions(last_accessed_at);

-- =====================================================
-- 4. UPDATE AUDIT_LOGS TABLE (if needed)
-- =====================================================

-- Update audit_logs to support authentication actions
ALTER TABLE public.audit_logs 
    DROP CONSTRAINT IF EXISTS audit_logs_action_check;

ALTER TABLE public.audit_logs 
    ADD CONSTRAINT audit_logs_action_check 
    CHECK (action IN (
        'INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 
        'CREATE_INVITATION', 'COMPLETE_REGISTRATION', 'SESSION_CREATE',
        'SESSION_RESTORE', 'SESSION_INVALIDATE', 'USER_ROLE_UPDATE',
        'USER_DEACTIVATE', 'USER_TRANSFER'
    ));

-- Make tenant_id optional for some system-level actions
ALTER TABLE public.audit_logs 
    ALTER COLUMN tenant_id DROP NOT NULL;

-- =====================================================
-- 5. ROW LEVEL SECURITY POLICIES
-- =====================================================

-- Enable RLS on new tables
ALTER TABLE public.user_tenant_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.persistent_sessions ENABLE ROW LEVEL SECURITY;

-- Basic RLS policies (these will be refined in later migrations)
CREATE POLICY "Users can view own tenant mappings" ON public.user_tenant_mappings
    FOR SELECT USING (auth.uid() = auth_user_id);

CREATE POLICY "Users can view own tenant invitations" ON public.tenant_invitations
    FOR SELECT USING (true); -- More restrictive policies will be added later

CREATE POLICY "Users can manage own sessions" ON public.persistent_sessions
    FOR ALL USING (auth.uid() = auth_user_id);

-- =====================================================
-- 6. UTILITY FUNCTIONS FOR TABLE MANAGEMENT
-- =====================================================

-- Function to safely update updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Add updated_at triggers
CREATE TRIGGER trigger_user_tenant_mappings_updated_at
    BEFORE UPDATE ON public.user_tenant_mappings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 7. CLEANUP FUNCTIONS
-- =====================================================

-- Function to clean up expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_sessions()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM public.persistent_sessions 
    WHERE expires_at < NOW() OR status = 'expired';
    
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    
    INSERT INTO public.audit_logs (action, table_name, changes)
    VALUES (
        'SESSION_CLEANUP', 
        'persistent_sessions',
        jsonb_build_object('deleted_count', deleted_count, 'cleanup_time', NOW())
    );
    
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to clean up expired invitations  
CREATE OR REPLACE FUNCTION cleanup_expired_invitations()
RETURNS INTEGER AS $$
DECLARE
    updated_count INTEGER;
BEGIN
    UPDATE public.tenant_invitations 
    SET status = 'expired'
    WHERE expires_at < NOW() AND status = 'pending';
    
    GET DIAGNOSTICS updated_count = ROW_COUNT;
    
    INSERT INTO public.audit_logs (action, table_name, changes)
    VALUES (
        'INVITATION_CLEANUP',
        'tenant_invitations', 
        jsonb_build_object('expired_count', updated_count, 'cleanup_time', NOW())
    );
    
    RETURN updated_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '✅ Authentication tables created successfully!';
    RAISE NOTICE '✅ user_tenant_mappings: User-tenant relationships';
    RAISE NOTICE '✅ tenant_invitations: Invitation system';
    RAISE NOTICE '✅ persistent_sessions: Cross-platform sessions';
    RAISE NOTICE '✅ RLS policies: Basic security enabled';
    RAISE NOTICE '✅ Utility functions: Cleanup and maintenance';
    RAISE NOTICE '🔧 Ready for authentication functions!';
END $$;
