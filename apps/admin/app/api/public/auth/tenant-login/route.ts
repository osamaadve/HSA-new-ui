// =====================================================
// TENANT LOGIN API — Public endpoint for tenant landing page auth
// =====================================================
// Tenant-scoped login: resolves tenant from slug, verifies user
// belongs to tenant, sets JWT metadata, creates persistent session.
// Uses same security patterns as the main login API.
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP, sanitizeInput } from '@/lib/security/api-helpers'
import {
  checkAccountLockout,
  recordLoginAttempt,
  getRemainingAttempts
} from '@/lib/security/account-lockout'

interface TenantLoginRequest {
  email: string
  password: string
  tenantSlug: string
  rememberMe?: boolean
  sessionHours?: number
}

/**
 * POST /api/public/auth/tenant-login
 * Tenant-scoped login from landing page
 */
async function handleTenantLogin(request: NextRequest) {
  try {
    const body: TenantLoginRequest = await request.json()
    const { email, password, tenantSlug, rememberMe } = body

    // Validate required fields
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      )
    }
    if (!tenantSlug) {
      return NextResponse.json(
        { error: 'Tenant identifier is required' },
        { status: 400 }
      )
    }

    const sanitizedEmail = sanitizeInput(email.toLowerCase().trim())
    const sanitizedSlug = sanitizeInput(tenantSlug.toLowerCase().trim())
    const ipAddress = getClientIP(request)
    const userAgent = request.headers.get('user-agent') || 'Unknown'

    // ✅ SECURITY: Check account lockout status
    const lockStatus = checkAccountLockout(sanitizedEmail)
    if (!lockStatus.allowed) {
      return NextResponse.json(
        {
          error: lockStatus.error,
          locked: true,
          timeLeft: lockStatus.timeLeft
        },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()

    // ── Step 1: Resolve tenant from slug ──
    const { data: tenantData, error: tenantError } = await supabase
      .from('tenants')
      .select('id, name, subdomain, schema_name, status')
      .eq('subdomain', sanitizedSlug)
      .single()

    if (tenantError || !tenantData) {
      return NextResponse.json(
        { error: 'Organization not found' },
        { status: 404 }
      )
    }

    if (tenantData.status === 'suspended') {
      return NextResponse.json(
        { error: 'This organization is currently suspended. Please contact support.' },
        { status: 403 }
      )
    }

    if (tenantData.status !== 'active') {
      return NextResponse.json(
        { error: 'This organization is not active' },
        { status: 403 }
      )
    }

    // ── Step 2: Authenticate with Supabase ──
    console.log('🔐 Tenant login attempt:', {
      email: sanitizedEmail,
      tenant: sanitizedSlug,
      ipAddress
    })

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: sanitizedEmail,
      password
    })

    const loginSuccess = !authError && authData.session !== null

    // ✅ SECURITY: Record login attempt for lockout tracking
    recordLoginAttempt(sanitizedEmail, ipAddress, loginSuccess, userAgent)

    if (!loginSuccess) {
      const remaining = getRemainingAttempts(sanitizedEmail)

      console.error('❌ Tenant login failed:', {
        email: sanitizedEmail,
        tenant: sanitizedSlug,
        error: authError?.message || 'Unknown error'
      })

      return NextResponse.json(
        {
          error: 'Invalid email or password',
          attemptsRemaining: remaining,
          warning: remaining <= 2
            ? `Only ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining before account lockout`
            : undefined
        },
        { status: 401 }
      )
    }

    const user = authData.user
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication failed' },
        { status: 401 }
      )
    }

    // ✅ EDGE CASE: Check if user is banned
    const bannedUntil = (user as unknown as Record<string, unknown>).banned_until as string | undefined
    if (bannedUntil) {
      const bannedDate = new Date(bannedUntil)
      if (bannedDate > new Date()) {
        return NextResponse.json(
          { error: 'Account is temporarily banned', banned_until: bannedUntil },
          { status: 403 }
        )
      }
    }

    // ✅ EDGE CASE: Check if email is verified
    if (!user.email_confirmed_at) {
      return NextResponse.json(
        {
          error: 'Email not verified',
          message: 'Please verify your email address before logging in',
          email: user.email,
          requires_verification: true
        },
        { status: 403 }
      )
    }

    // ── Step 3: Verify user belongs to this tenant ──
    const { data: mappings, error: mappingError } = await supabase
      .from('user_tenant_mapping')
      .select('tenant_id, role, is_active')
      .eq('user_id', user.id)
      .eq('tenant_id', tenantData.id)
      .limit(1)

    if (mappingError) {
      console.error('Error fetching tenant mapping:', mappingError)
    }

    if (!mappings || mappings.length === 0) {
      return NextResponse.json(
        { error: 'You do not have access to this organization' },
        { status: 403 }
      )
    }

    const mapping = mappings[0]
    if (!mapping.is_active) {
      return NextResponse.json(
        { error: 'Your account in this organization has been deactivated' },
        { status: 403 }
      )
    }

    const userRole = mapping.role

    // ── Step 4: Update JWT app_metadata with tenant context ──
    try {
      await supabase.auth.admin.updateUserById(user.id, {
        app_metadata: {
          tenant_id: tenantData.id,
          schema_name: tenantData.schema_name,
          tenant_role: userRole,
          tenant_verified: true,
          role_weight: getRoleWeight(userRole || 'customer'),
          last_login: new Date().toISOString()
        }
      })
    } catch (metadataError) {
      console.error('Failed to update user metadata:', metadataError)
    }

    // ── Step 5: Create persistent session ──
    const expiresInHours = body.sessionHours || (rememberMe ? 168 : 24)

    try {
      await supabase.rpc('create_persistent_session', {
        session_id_param: authData.session.access_token,
        user_id_param: user.id,
        tenant_id_param: tenantData.id,
        device_info_param: JSON.stringify({
          userAgent,
          platform: request.headers.get('sec-ch-ua-platform') || 'Unknown',
          mobile: request.headers.get('sec-ch-ua-mobile') === '?1'
        }),
        ip_address_param: ipAddress,
        expires_in_hours_param: expiresInHours
      })
    } catch (sessionError) {
      console.error('Failed to create persistent session:', sessionError)
    }

    // ── Step 6: Audit log ──
    try {
      await supabase.from('audit_logs').insert({
        user_id: user.id,
        action: 'TENANT_USER_LOGIN',
        table_name: 'auth.users',
        record_id: user.id,
        changes: {
          ip_address: ipAddress,
          user_agent: userAgent,
          tenant_id: tenantData.id,
          tenant_slug: sanitizedSlug,
          role: userRole,
          remember_me: rememberMe
        }
      })
    } catch (auditError) {
      console.error('Failed to log audit event:', auditError)
    }

    console.log('✅ Tenant login successful:', {
      userId: user.id,
      email: user.email,
      tenant: sanitizedSlug,
      role: userRole
    })

    // Return success with session and user data
    return NextResponse.json({
      success: true,
      session: authData.session,
      user: {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.name,
        role: userRole,
        tenant_id: tenantData.id,
        tenant_slug: tenantData.subdomain,
        is_system_admin: false
      },
      message: 'Login successful'
    })

  } catch (error) {
    console.error('Tenant login error:', error)
    return errorResponse(error, 500)
  }
}

/**
 * Helper function to get role weight for JWT claims
 */
function getRoleWeight(role: string): number {
  const roleHierarchy: Record<string, number> = {
    system_admin: 4,
    support_manager: 3,
    support_agent: 2,
    customer: 1
  }
  return roleHierarchy[role] || 1
}

// ✅ SECURITY: Export rate-limited + CSRF-protected handler
export const POST = withSecurity(handleTenantLogin, {
  rateLimit: {
    limit: 5,
    windowMs: 15 * 60 * 1000 // 5 attempts per 15 minutes per IP
  },
  csrf: true
})
