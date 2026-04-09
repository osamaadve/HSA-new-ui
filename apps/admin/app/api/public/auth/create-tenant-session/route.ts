// =====================================================
// CREATE TENANT SESSION API — Server-side persistent session
// =====================================================
// Called by the client after establishing a Supabase session
// (e.g. after verifyOtp in phone OTP flow) to create a
// persistent session record with full server-side context
// (real IP, full device info, remember-me support).
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP } from '@/lib/security/api-helpers'

/**
 * POST /api/public/auth/create-tenant-session
 * Creates a persistent session record server-side after client-side auth.
 */
async function handleCreateTenantSession(request: NextRequest) {
  try {
    // Read session from cookies (set by verifyOtp / setSession on client)
    const supabase = await createSupabaseServerClient()
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()

    if (sessionError || !session) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const userId = session.user.id
    const tenantId = session.user.app_metadata?.tenant_id

    if (!tenantId) {
      return NextResponse.json(
        { error: 'No tenant context found in session' },
        { status: 400 }
      )
    }

    const ipAddress = getClientIP(request)
    const userAgent = request.headers.get('user-agent') || 'Unknown'

    // Optional body params
    const body = await request.json().catch(() => ({}))
    const expiresInHours = body.sessionHours || (body.rememberMe ? 168 : 24)

    // Create persistent session with admin client (service_role) for full access
    const admin = createSupabaseAdminClient()
    const { data: sessionId, error: rpcError } = await admin.rpc('create_persistent_session', {
      session_id_param: session.access_token,
      user_id_param: userId,
      tenant_id_param: tenantId,
      device_info_param: JSON.stringify({
        userAgent,
        platform: request.headers.get('sec-ch-ua-platform') || 'Unknown',
        mobile: request.headers.get('sec-ch-ua-mobile') === '?1',
      }),
      ip_address_param: ipAddress,
      expires_in_hours_param: expiresInHours,
    })

    if (rpcError) {
      console.error('Failed to create persistent session:', rpcError)
      return NextResponse.json(
        { error: 'Failed to create session record' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      sessionId,
    })
  } catch (error) {
    console.error('Create tenant session error:', error)
    return errorResponse(error, 500)
  }
}

// ✅ SECURITY: Rate-limited + CSRF-protected
export const POST = withSecurity(handleCreateTenantSession, {
  rateLimit: {
    limit: 10,
    windowMs: 5 * 60 * 1000, // 10 per 5 minutes per IP
  },
  csrf: true,
})
