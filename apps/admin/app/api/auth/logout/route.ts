// =====================================================
// ES LOGOUT API WITH SESSION CLEANUP
// =====================================================
// Secure logout endpoint with proper session termination
// and audit logging
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP } from '@/lib/security/api-helpers'

/**
 * POST /api/auth/logout
 * Handle user logout with proper session cleanup and audit logging
 */
async function handleLogout(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient()
    
    // Get current session
    const { data: { session }, error: sessionError } = await supabase.auth.getSession()
    
    if (sessionError) {
      console.error('Error getting session:', sessionError)
      return NextResponse.json(
        { error: 'Failed to get session' },
        { status: 500 }
      )
    }

    // If no session, user is already logged out
    if (!session) {
      return NextResponse.json({
        success: true,
        message: 'Already logged out'
      })
    }

    const userId = session.user.id
    const sessionId = session.access_token
    const ipAddress = getClientIP(request)
    const userAgent = request.headers.get('user-agent') || 'Unknown'
    
    // Check if user is a system admin
    const isSystemAdmin = session.user.app_metadata?.is_system_admin === true ||
                         session.user.user_metadata?.role === 'system_admin'

    try {
      // 1. ✅ End persistent session in database
      const { data: sessionEnded, error: endError } = await supabase
        .rpc('end_session', {
          session_id_param: sessionId
        })

      if (endError) {
        console.error('Error ending session:', endError)
        // Continue with logout even if this fails
      } else {
        console.log(`Session ended successfully: ${sessionEnded}`)
      }

      // 2. ✅ Log logout event for audit trail
      try {
        await supabase.from('audit_logs').insert({
          user_id: userId,
          action: isSystemAdmin ? 'SYSTEM_ADMIN_LOGOUT' : 'USER_LOGOUT',
          table_name: 'persistent_sessions',
          record_id: sessionId,
          changes: {
            ip_address: ipAddress,
            user_agent: userAgent,
            logout_type: 'user_initiated',
            timestamp: new Date().toISOString(),
            is_system_admin: isSystemAdmin
          }
        })
      } catch (auditError) {
        console.error('Failed to log logout event:', auditError)
        // Don't fail the logout if audit logging fails
      }

      // 3. ✅ Sign out from Supabase Auth (invalidates JWT)
      const { error: signOutError } = await supabase.auth.signOut()
      
      if (signOutError) {
        console.error('Sign out error:', signOutError)
        // Don't return error - still clear cookies and return success
        // AuthSessionMissingError means user is already logged out
      }

      // 4. ✅ Return success response with cookie clearing headers
      const response = NextResponse.json({
        success: true,
        message: 'Logged out successfully'
      })
      
      // Explicitly clear all auth-related cookies
      const cookiesToClear = [
        'sb-access-token',
        'sb-refresh-token', 
        'supabase-auth-token',
        'sb-qgzptpenxndjcsekrbur-auth-token',
        'sb-qgzptpenxndjcsekrbur-auth-token-code-verifier'
      ]
      
      cookiesToClear.forEach(cookieName => {
        response.cookies.set(cookieName, '', {
          expires: new Date(0),
          path: '/',
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax'
        })
      })
      
      return response

    } catch (cleanupError) {
      console.error('Error during logout cleanup:', cleanupError)
      
      // Still try to sign out even if cleanup fails
      await supabase.auth.signOut()
      
      // Return success with cookie clearing even on error
      const response = NextResponse.json({
        success: true,
        message: 'Logged out (with partial cleanup)',
        warning: 'Some cleanup operations failed'
      })
      
      // Explicitly clear all auth-related cookies
      const cookiesToClear = [
        'sb-access-token',
        'sb-refresh-token', 
        'supabase-auth-token',
        'sb-qgzptpenxndjcsekrbur-auth-token',
        'sb-qgzptpenxndjcsekrbur-auth-token-code-verifier'
      ]
      
      cookiesToClear.forEach(cookieName => {
        response.cookies.set(cookieName, '', {
          expires: new Date(0),
          path: '/',
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax'
        })
      })
      
      return response
    }

  } catch (error) {
    console.error('Logout error:', error)
    return errorResponse(error, 500)
  }
}

// ✅ SECURITY: Export rate-limited + CSRF-protected handler
export const POST = withSecurity(handleLogout, {
  rateLimit: { 
    limit: 10, 
    windowMs: 60 * 1000 // 10 attempts per minute (generous for logout)
  },
  csrf: true // Enable CSRF protection
})
