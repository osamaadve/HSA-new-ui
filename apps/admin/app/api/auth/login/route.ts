// =====================================================
// ES LOGIN API WITH SECURITY
// =====================================================
// Secure login endpoint with account lockout, rate limiting,
// CSRF protection, and persistent session management
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP, sanitizeInput } from '@/lib/security/api-helpers'
import {
  checkAccountLockout,
  recordLoginAttempt,
  getRemainingAttempts
} from '@/lib/security/account-lockout'
import { logFailedAttempt, AuditAction } from '@/lib/audit/audit-logger'

interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
}

/**
 * POST /api/auth/login
 * Secure login with account lockout and session management
 */
async function handleLogin(request: NextRequest) {
  try {
    const body: LoginRequest = await request.json()
    const { email, password, rememberMe } = body

    // Validate required fields
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email and password are required' },
        { status: 400 }
      )
    }

    // Sanitize email
    const sanitizedEmail = sanitizeInput(email.toLowerCase().trim())
    const ipAddress = getClientIP(request)
    const userAgent = request.headers.get('user-agent') || 'Unknown'

    // ✅ SECURITY: Check account lockout status
    const lockStatus = checkAccountLockout(sanitizedEmail)
    if (!lockStatus.allowed) {
      void logFailedAttempt({
        supabase: createSupabaseAdminClient(),
        action: AuditAction.ACCOUNT_LOCKED_ATTEMPT,
        tableName: 'auth.users',
        changes: { email: sanitizedEmail, role: 'unknown', ip_address: ipAddress, user_agent: userAgent, time_left_ms: lockStatus.timeLeft },
        errorMessage: lockStatus.error || 'Account locked',
        request,
      })
      return NextResponse.json(
        {
          error: lockStatus.error,
          locked: true,
          timeLeft: lockStatus.timeLeft
        },
        { status: 403 }
      )
    }

    // Authenticate with Supabase
    const supabase = createSupabaseAdminClient()

    console.log('🔐 Login attempt:', {
      email: sanitizedEmail,
      ipAddress,
      userAgent
    })

    const { data, error } = await supabase.auth.signInWithPassword({
      email: sanitizedEmail,
      password
    })

    const loginSuccess = !error && data.session !== null

    // ✅ SECURITY: Record login attempt for lockout tracking
    recordLoginAttempt(sanitizedEmail, ipAddress, loginSuccess, userAgent)

    if (!loginSuccess) {
      const remaining = getRemainingAttempts(sanitizedEmail)

      console.error('❌ Login failed:', {
        email: sanitizedEmail,
        error: error?.message || 'Unknown error',
        errorCode: error?.status,
        hasSession: !!data.session,
        hasUser: !!data.user
      })

      void logFailedAttempt({
        supabase: createSupabaseAdminClient(),
        action: AuditAction.LOGIN_FAILED,
        tableName: 'auth.users',
        changes: { email: sanitizedEmail, role: 'unknown', ip_address: ipAddress, user_agent: userAgent, attempts_remaining: remaining },
        errorMessage: error?.message || 'Invalid credentials',
        request,
      })

      return NextResponse.json(
        {
          error: 'Invalid email or password',
          attemptsRemaining: remaining,
          warning: remaining <= 2 ? `Only ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining before account lockout` : undefined
        },
        { status: 401 }
      )
    }

    // Get user data
    const user = data.user
    if (!user) {
      console.error('❌ No user data after successful auth')
      return NextResponse.json(
        { error: 'Authentication failed' },
        { status: 401 }
      )
    }

    console.log('✅ Authentication successful:', {
      userId: user.id,
      email: user.email,
      hasMetadata: !!user.user_metadata,
      hasAppMetadata: !!user.app_metadata,
      emailConfirmed: !!user.email_confirmed_at
    })

    // ✅ EDGE CASE: Check if user account is banned
    const bannedUntil = (user as unknown as Record<string, unknown>).banned_until as string | undefined
    if (bannedUntil) {
      const bannedDate = new Date(bannedUntil)
      if (bannedDate > new Date()) {
        return NextResponse.json(
          {
            error: 'Account is temporarily banned',
            banned_until: bannedUntil
          },
          { status: 403 }
        )
      }
    }

    // ✅ EDGE CASE: Check if email is verified (except for system admins)
    const isSystemAdmin = user.user_metadata?.role === 'system_admin' ||
      user.app_metadata?.role === 'system_admin'

    if (!isSystemAdmin && !user.email_confirmed_at) {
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

    // Note: isSystemAdmin already checked above during email verification

    // Get tenant context from user metadata or user_tenant_mapping
    let tenantId = user.user_metadata?.tenant_id
    let userRole = user.user_metadata?.role

    if (!tenantId && !isSystemAdmin) {
      // Fetch tenant mapping for regular users
      // ✅ EDGE CASE: Handle multiple mappings - get first active one
      const { data: mappings, error: mappingError } = await supabase
        .from('user_tenant_mapping')
        .select('tenant_id, role')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .limit(1)

      if (mappingError) {
        console.error('Error fetching tenant mapping:', mappingError)
      }

      if (mappings && mappings.length > 0) {
        tenantId = mappings[0].tenant_id
        userRole = mappings[0].role
      }
    }

    // ✅ SYSTEM ADMIN: Allow login without tenant association
    if (!tenantId && !isSystemAdmin) {
      return NextResponse.json(
        { error: 'No tenant association found for this user' },
        { status: 403 }
      )
    }

    // ✅ EDGE CASE: Validate tenant status for regular users
    let schemaName: string | null = null
    if (tenantId && !isSystemAdmin) {
      const { data: tenantData, error: tenantError } = await supabase
        .from('tenants')
        .select('status, schema_name')
        .eq('id', tenantId)
        .single()

      schemaName = tenantData?.schema_name || null

      if (tenantError || !tenantData) {
        return NextResponse.json(
          { error: 'Tenant not found' },
          { status: 403 }
        )
      }

      if (tenantData.status === 'suspended') {
        return NextResponse.json(
          { error: 'Your organization account is suspended. Please contact support.' },
          { status: 403 }
        )
      }

      if (tenantData.status !== 'active') {
        return NextResponse.json(
          { error: 'Your organization account is not active' },
          { status: 403 }
        )
      }
    }

    // ✅ SCHEMA ISOLATION: Update user's JWT app_metadata with schema context
    if (tenantId && schemaName && !isSystemAdmin) {
      try {
        await supabase.auth.admin.updateUserById(user.id, {
          app_metadata: {
            tenant_id: tenantId,
            schema_name: schemaName,
            tenant_role: userRole,
            tenant_verified: true,
            role_weight: getRoleWeight(userRole || 'customer'),
            last_login: new Date().toISOString()
          }
        })
      } catch (metadataError) {
        console.error('Failed to update user metadata:', metadataError)
        // Continue anyway - metadata can be synced on next login
      }
    }

    // ✅ SESSION: Create persistent session
    const expiresInHours = rememberMe ? 168 : 24 // 7 days if remember me, otherwise 24 hours

    try {
      if (isSystemAdmin) {
        // Get system admin record
        const { data: adminData, error: adminError } = await supabase
          .rpc('get_system_admin_by_auth_user', { auth_user_id_param: user.id })
          .single()

        // ✅ EDGE CASE: System admin role exists but no admin record
        if (adminError || !adminData) {
          console.error('System admin role exists but no admin record found:', adminError)
          return NextResponse.json(
            {
              error: 'System admin configuration error',
              message: 'Admin role detected but admin record is missing. Please contact system administrator.'
            },
            { status: 500 }
          )
        }

        // ✅ EDGE CASE: Check if system admin is active
        if (adminData && typeof adminData === 'object' && 'status' in adminData) {
          if (adminData.status === 'suspended') {
            return NextResponse.json(
              { error: 'Your admin account is suspended' },
              { status: 403 }
            )
          }
          if (adminData.status !== 'active') {
            return NextResponse.json(
              { error: 'Your admin account is not active' },
              { status: 403 }
            )
          }
        }

        if (adminData && typeof adminData === 'object' && 'id' in adminData) {
          // Create admin session
          await supabase.rpc('create_admin_session', {
            session_id_param: data.session.access_token,
            user_id_param: user.id,
            admin_id_param: (adminData as Record<string, unknown>).id,
            device_info_param: {
              userAgent,
              platform: request.headers.get('sec-ch-ua-platform') || 'Unknown',
              mobile: request.headers.get('sec-ch-ua-mobile') === '?1'
            },
            ip_address_param: ipAddress,
            user_agent_param: userAgent,
            expires_in_hours_param: expiresInHours
          })

          // Update admin login activity
          await supabase.rpc('update_admin_login_activity', {
            auth_user_id_param: user.id,
            ip_address_param: ipAddress,
            user_agent_param: userAgent
          })
        }
      } else if (tenantId) {
        // Create tenant user session
        await supabase.rpc('create_persistent_session', {
          session_id_param: data.session.access_token,
          user_id_param: user.id,
          tenant_id_param: tenantId,
          device_info_param: JSON.stringify({
            userAgent,
            platform: request.headers.get('sec-ch-ua-platform') || 'Unknown',
            mobile: request.headers.get('sec-ch-ua-mobile') === '?1'
          }),
          ip_address_param: ipAddress,
          expires_in_hours_param: expiresInHours
        })
      }
    } catch (sessionError) {
      console.error('Failed to create persistent session:', sessionError)
      // Don't fail login if session creation fails, just log it
    }

    // ✅ AUDIT: Log successful login
    try {
      await supabase.from('audit_logs').insert({
        user_id: user.id,
        action: isSystemAdmin ? 'SYSTEM_ADMIN_LOGIN' : 'USER_LOGIN',
        table_name: 'auth.users',
        record_id: user.id,
        changes: {
          ip_address: ipAddress,
          user_agent: userAgent,
          tenant_id: tenantId || null,
          role: isSystemAdmin ? 'system_admin' : userRole,
          is_system_admin: isSystemAdmin,
          remember_me: rememberMe
        }
      })
    } catch (auditError) {
      console.error('Failed to log audit event:', auditError)
    }

    // Return success with session and user data
    return NextResponse.json({
      success: true,
      session: data.session,
      user: {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.name,
        role: isSystemAdmin ? 'system_admin' : userRole,
        tenant_id: tenantId || null,
        is_system_admin: isSystemAdmin
      },
      message: isSystemAdmin ? 'System admin login successful' : 'Login successful'
    })

  } catch (error) {
    console.error('Login error:', error)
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
export const POST = withSecurity(handleLogin, {
  rateLimit: {
    limit: 5,
    windowMs: 15 * 60 * 1000 // 5 attempts per 15 minutes per IP
  },
  csrf: true // Enable CSRF protection
})

/**
 * GET /api/auth/login/status
 * Check login status and session validity
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseAdminClient()
    const authHeader = request.headers.get('authorization')

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      )
    }

    const token = authHeader.substring(7)

    // Verify token
    const { data: { user }, error } = await supabase.auth.getUser(token)

    if (error || !user) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      )
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.user_metadata?.name
      }
    })

  } catch (error) {
    return errorResponse(error, 500)
  }
}
