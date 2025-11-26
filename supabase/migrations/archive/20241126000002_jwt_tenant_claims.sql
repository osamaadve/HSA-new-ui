-- =====================================================
-- HSA JWT TENANT CLAIMS MIGRATION
-- =====================================================
-- This migration implements JWT custom claims with tenant context
-- to ensure proper multi-tenant authentication and authorization
-- =====================================================

-- =====================================================
-- 1. USER-TENANT MAPPING TABLE
-- =====================================================
-- Create a mapping table in public schema to link Supabase auth.users with tenant context

CREATE TABLE IF NOT EXISTS public.user_tenant_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL, -- References auth.users.id
    tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL, -- References the user in tenant schema
    tenant_role VARCHAR(50) NOT NULL CHECK (tenant_role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    
    -- Ensure one-to-one mapping per tenant
    UNIQUE(auth_user_id, tenant_id)
);

-- Create indexes for performance
CREATE INDEX idx_user_tenant_mappings_auth_user ON public.user_tenant_mappings(auth_user_id);
CREATE INDEX idx_user_tenant_mappings_tenant ON public.user_tenant_mappings(tenant_id);
CREATE INDEX idx_user_tenant_mappings_active ON public.user_tenant_mappings(is_active);

-- Add updated_at trigger
CREATE TRIGGER update_user_tenant_mappings_updated_at 
    BEFORE UPDATE ON public.user_tenant_mappings 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- 2. FUNCTION TO GET USER TENANT CONTEXT
-- =====================================================

CREATE OR REPLACE FUNCTION get_user_tenant_context(auth_user_id_param UUID)
RETURNS TABLE(
    tenant_id UUID,
    tenant_name TEXT,
    tenant_subdomain TEXT,
    schema_name TEXT,
    tenant_mode TEXT,
    tenant_role TEXT,
    subscription_tier TEXT,
    tenant_status TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        t.id as tenant_id,
        t.name as tenant_name,
        t.subdomain as tenant_subdomain,
        t.schema_name,
        t.mode as tenant_mode,
        utm.tenant_role,
        t.subscription_tier,
        t.status as tenant_status
    FROM public.user_tenant_mappings utm
    JOIN public.tenants t ON utm.tenant_id = t.id
    WHERE utm.auth_user_id = auth_user_id_param
    AND utm.is_active = true
    AND t.status = 'active'
    ORDER BY utm.created_at
    LIMIT 1; -- For now, users belong to one tenant
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 3. JWT CUSTOM CLAIMS FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION get_custom_claims(auth_user_id UUID)
RETURNS JSONB AS $$
DECLARE
    tenant_context RECORD;
    claims JSONB;
BEGIN
    -- Get user's tenant context
    SELECT * INTO tenant_context 
    FROM get_user_tenant_context(auth_user_id);
    
    -- If no tenant context found, return minimal claims
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'tenant_id', NULL,
            'schema_name', NULL,
            'tenant_role', 'customer',
            'tenant_name', NULL,
            'subscription_tier', 'basic'
        );
    END IF;
    
    -- Build custom claims with tenant context
    claims := jsonb_build_object(
        'tenant_id', tenant_context.tenant_id,
        'schema_name', tenant_context.schema_name,
        'tenant_role', tenant_context.tenant_role,
        'tenant_name', tenant_context.tenant_name,
        'tenant_subdomain', tenant_context.tenant_subdomain,
        'tenant_mode', tenant_context.tenant_mode,
        'subscription_tier', tenant_context.subscription_tier,
        'tenant_status', tenant_context.tenant_status
    );
    
    RETURN claims;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. FUNCTION TO SET USER TENANT MAPPING
-- =====================================================

CREATE OR REPLACE FUNCTION set_user_tenant_mapping(
    auth_user_id_param UUID,
    tenant_id_param UUID,
    user_id_param UUID,
    tenant_role_param TEXT DEFAULT 'customer'
) RETURNS BOOLEAN AS $$
BEGIN
    -- Validate tenant exists
    IF NOT EXISTS (SELECT 1 FROM public.tenants WHERE id = tenant_id_param AND status = 'active') THEN
        RAISE EXCEPTION 'Invalid or inactive tenant';
    END IF;
    
    -- Insert or update mapping
    INSERT INTO public.user_tenant_mappings (auth_user_id, tenant_id, user_id, tenant_role)
    VALUES (auth_user_id_param, tenant_id_param, user_id_param, tenant_role_param)
    ON CONFLICT (auth_user_id, tenant_id) 
    DO UPDATE SET 
        user_id = EXCLUDED.user_id,
        tenant_role = EXCLUDED.tenant_role,
        is_active = true,
        updated_at = NOW();
    
    RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 5. FUNCTION TO REMOVE USER TENANT MAPPING
-- =====================================================

CREATE OR REPLACE FUNCTION remove_user_tenant_mapping(
    auth_user_id_param UUID,
    tenant_id_param UUID
) RETURNS BOOLEAN AS $$
BEGIN
    UPDATE public.user_tenant_mappings 
    SET is_active = false, updated_at = NOW()
    WHERE auth_user_id = auth_user_id_param 
    AND tenant_id = tenant_id_param;
    
    RETURN FOUND;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 6. ENHANCED TENANT-AWARE USER CREATION
-- =====================================================

CREATE OR REPLACE FUNCTION create_tenant_user(
    tenant_id_param UUID,
    auth_user_id_param UUID,
    email_param TEXT,
    name_param TEXT,
    role_param TEXT DEFAULT 'customer'
) RETURNS TABLE(
    success BOOLEAN,
    user_id UUID,
    schema_name TEXT,
    message TEXT
) AS $$
DECLARE
    tenant_info RECORD;
    new_user_id UUID;
    user_exists BOOLEAN := FALSE;
BEGIN
    -- Get tenant info
    SELECT * INTO tenant_info 
    FROM public.tenants 
    WHERE id = tenant_id_param AND status = 'active';
    
    IF NOT FOUND THEN
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Invalid or inactive tenant'::TEXT;
        RETURN;
    END IF;
    
    BEGIN
        -- Set tenant context
        PERFORM set_config('search_path', tenant_info.schema_name || ', public', true);
        
        -- Check if user already exists in tenant schema
        EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.users WHERE id = $1)', tenant_info.schema_name)
        INTO user_exists
        USING auth_user_id_param;
        
        IF user_exists THEN
            -- Update existing user
            EXECUTE format('UPDATE %I.users SET name = $1, role = $2, status = ''active'', updated_at = NOW() WHERE id = $3 RETURNING id', tenant_info.schema_name)
            USING name_param, role_param, auth_user_id_param;
            new_user_id := auth_user_id_param;
        ELSE
            -- Create new user in tenant schema
            EXECUTE format('INSERT INTO %I.users (id, email, name, role, status) VALUES ($1, $2, $3, $4, ''active'') RETURNING id', tenant_info.schema_name)
            INTO new_user_id
            USING auth_user_id_param, email_param, name_param, role_param;
        END IF;
        
        -- Set user-tenant mapping
        PERFORM set_user_tenant_mapping(auth_user_id_param, tenant_id_param, new_user_id, role_param);
        
        -- Reset search path
        PERFORM set_config('search_path', 'public', true);
        
        RETURN QUERY SELECT TRUE, new_user_id, tenant_info.schema_name, 'User created successfully'::TEXT;
        
    EXCEPTION WHEN OTHERS THEN
        -- Reset search path on error
        PERFORM set_config('search_path', 'public', true);
        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, SQLERRM;
    END;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 7. FUNCTION TO VALIDATE JWT CLAIMS
-- =====================================================

CREATE OR REPLACE FUNCTION validate_jwt_claims(
    auth_user_id_param UUID,
    tenant_id_param UUID,
    schema_name_param TEXT
) RETURNS BOOLEAN AS $$
DECLARE
    mapping_exists BOOLEAN := FALSE;
BEGIN
    -- Check if the user-tenant mapping exists and is valid
    SELECT EXISTS(
        SELECT 1 
        FROM public.user_tenant_mappings utm
        JOIN public.tenants t ON utm.tenant_id = t.id
        WHERE utm.auth_user_id = auth_user_id_param
        AND utm.tenant_id = tenant_id_param
        AND t.schema_name = schema_name_param
        AND utm.is_active = true
        AND t.status = 'active'
    ) INTO mapping_exists;
    
    RETURN mapping_exists;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 8. AUDIT FUNCTIONS FOR JWT CLAIMS
-- =====================================================

CREATE OR REPLACE FUNCTION log_jwt_claim_access(
    auth_user_id_param UUID,
    tenant_id_param UUID,
    action_param TEXT,
    ip_address_param INET DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
    INSERT INTO public.audit_logs (
        tenant_id,
        schema_name,
        action,
        table_name,
        user_id,
        ip_address,
        changes
    )
    SELECT 
        tenant_id_param,
        t.schema_name,
        action_param,
        'jwt_claims',
        auth_user_id_param,
        ip_address_param,
        jsonb_build_object('timestamp', NOW(), 'auth_user_id', auth_user_id_param)
    FROM public.tenants t
    WHERE t.id = tenant_id_param;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 9. MIGRATION DATA FOR EXISTING USERS (IF ANY)
-- =====================================================
-- Note: This would typically be run after the migration to map existing users
-- For now, we'll create a function that can be called manually

CREATE OR REPLACE FUNCTION migrate_existing_users_to_mappings()
RETURNS TEXT AS $$
DECLARE
    tenant_record RECORD;
    user_record RECORD;
    migration_count INTEGER := 0;
BEGIN
    -- For each active tenant
    FOR tenant_record IN 
        SELECT * FROM public.tenants WHERE status = 'active'
    LOOP
        -- Set context to tenant schema
        EXECUTE format('SET search_path TO %I, public', tenant_record.schema_name);
        
        -- For each user in the tenant schema
        FOR user_record IN 
            EXECUTE format('SELECT id, email, role FROM %I.users', tenant_record.schema_name)
        LOOP
            -- Create mapping if it doesn't exist
            INSERT INTO public.user_tenant_mappings (auth_user_id, tenant_id, user_id, tenant_role)
            VALUES (user_record.id, tenant_record.id, user_record.id, user_record.role)
            ON CONFLICT (auth_user_id, tenant_id) DO NOTHING;
            
            GET DIAGNOSTICS migration_count = ROW_COUNT;
            IF migration_count > 0 THEN
                migration_count := migration_count + 1;
            END IF;
        END LOOP;
    END LOOP;
    
    -- Reset search path
    SET search_path TO public;
    
    RETURN format('Migrated %s user mappings', migration_count);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- GRANTS AND PERMISSIONS
-- =====================================================

-- Grant necessary permissions
GRANT SELECT ON public.user_tenant_mappings TO authenticated;
GRANT SELECT ON public.tenants TO authenticated;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION get_user_tenant_context(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_custom_claims(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION validate_jwt_claims(UUID, UUID, TEXT) TO authenticated;

-- These functions should only be available to service role
GRANT EXECUTE ON FUNCTION set_user_tenant_mapping(UUID, UUID, UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION remove_user_tenant_mapping(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION create_tenant_user(UUID, UUID, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION log_jwt_claim_access(UUID, UUID, TEXT, INET) TO service_role;
GRANT EXECUTE ON FUNCTION migrate_existing_users_to_mappings() TO service_role;

-- =====================================================
-- VALIDATION AND TESTING
-- =====================================================

-- Create a test function to validate the JWT claims implementation
CREATE OR REPLACE FUNCTION test_jwt_claims_implementation()
RETURNS TABLE(
    test_name TEXT,
    result BOOLEAN,
    message TEXT
) AS $$
BEGIN
    -- Test 1: Verify functions exist
    RETURN QUERY SELECT 
        'Functions Exist'::TEXT,
        (
            SELECT COUNT(*) = 7
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'public'
            AND p.proname IN (
                'get_user_tenant_context',
                'get_custom_claims', 
                'set_user_tenant_mapping',
                'remove_user_tenant_mapping',
                'create_tenant_user',
                'validate_jwt_claims',
                'log_jwt_claim_access'
            )
        ),
        'All JWT claim functions created successfully'::TEXT;
    
    -- Test 2: Verify table exists
    RETURN QUERY SELECT 
        'Mapping Table Exists'::TEXT,
        EXISTS(
            SELECT 1 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = 'user_tenant_mappings'
        ),
        'User tenant mappings table created successfully'::TEXT;
    
    -- Test 3: Verify indexes exist
    RETURN QUERY SELECT 
        'Indexes Created'::TEXT,
        (
            SELECT COUNT(*) >= 3
            FROM pg_indexes 
            WHERE tablename = 'user_tenant_mappings'
            AND schemaname = 'public'
        ),
        'Required indexes created successfully'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Run the validation test
SELECT * FROM test_jwt_claims_implementation();
