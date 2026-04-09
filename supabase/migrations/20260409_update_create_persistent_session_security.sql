-- ============================================================
-- Migration: Add auth.uid() security check to create_persistent_session
-- ============================================================
-- Prevents authenticated users from creating sessions for other users.
-- Service-role calls (auth.uid() = NULL) are still allowed for all users.
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_persistent_session(
    session_id_param text,
    user_id_param uuid,
    tenant_id_param uuid,
    device_info_param jsonb DEFAULT '{}'::jsonb,
    ip_address_param inet DEFAULT NULL::inet,
    expires_in_hours_param integer DEFAULT 24
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    new_session_id UUID;
    user_mapping RECORD;
    calling_uid UUID;
BEGIN
    -- ✅ SECURITY: If called by an authenticated user (not service_role),
    -- ensure they can only create a session for themselves.
    -- Service-role calls have auth.uid() = NULL and are always allowed.
    calling_uid := auth.uid();
    IF calling_uid IS NOT NULL AND calling_uid != user_id_param THEN
        RAISE EXCEPTION 'Cannot create session for another user';
    END IF;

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
$function$;
