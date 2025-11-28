// =====================================================
// HSA LOGIN API WITH SECURITY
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
    const { data, error } = await supabase.auth.signInWithPassword({
      email: sanitizedEmail,
      password
    })

    const loginSuccess = !error && data.session !== null

    // ✅ SECURITY: Record login attempt for lockout tracking
    recordLoginAttempt(sanitizedEmail, ipAddress, loginSuccess, userAgent)

    if (!loginSuccess) {
      const remaining = getRemainingAttempts(sanitizedEmail)
      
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
      return NextResponse.json(
        { error: 'Authentication failed' },
        { status: 401 }
      )
    }

    // Get tenant context from user metadata or user_tenant_mapping
    let tenantId = user.user_metadata?.tenant_id

    if (!tenantId) {
      // Fetch tenant mapping
      const { data: mapping } = await supabase
        .from('user_tenant_mapping')
        .select('tenant_id, role')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .single()

      if (mapping) {
        tenantId = mapping.tenant_id
      }
    }

    if (!tenantId) {
      return NextResponse.json(
        { error: 'No tenant association found for this user' },
        { status: 403 }
      )
    }

    // ✅ SESSION: Create persistent session
    const expiresInHours = rememberMe ? 168 : 24 // 7 days if remember me, otherwise 24 hours
    
    try {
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
    } catch (sessionError) {
      console.error('Failed to create persistent session:', sessionError)
      // Don't fail login if session creation fails, just log it
    }

    // ✅ AUDIT: Log successful login
    try {
      await supabase.from('audit_logs').insert({
        user_id: user.id,
        action: 'USER_LOGIN',
        table_name: 'auth.users',
        record_id: user.id,
        changes: {
          ip_address: ipAddress,
          user_agent: userAgent,
          tenant_id: tenantId,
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
        role: user.user_metadata?.role,
        tenant_id: tenantId
      },
      message: 'Login successful'
    })

  } catch (error) {
    console.error('Login error:', error)
    return errorResponse(error, 500)
  }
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
