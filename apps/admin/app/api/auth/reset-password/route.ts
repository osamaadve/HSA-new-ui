import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, getClientIP } from '@/lib/security/api-helpers'

interface ResetPasswordRequest {
  token: string
  password: string
  confirmPassword?: string
  type: string
}

/**
 * POST /api/auth/reset-password
 * Reset user password with token and rate limiting
 */
async function handleResetPassword(request: NextRequest) {
  try {
    const body: ResetPasswordRequest = await request.json()
    
    if (!body.token || !body.password || body.type !== 'recovery') {
      return NextResponse.json(
        { error: 'Missing required fields or invalid token type' },
        { status: 400 }
      )
    }

    // ✅ EDGE CASE: Validate password confirmation if provided
    if (body.confirmPassword && body.password !== body.confirmPassword) {
      return NextResponse.json(
        { error: 'Passwords do not match' },
        { status: 400 }
      )
    }

    // Validate password strength
    if (body.password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long' },
        { status: 400 }
      )
    }

    const hasUpperCase = /[A-Z]/.test(body.password)
    const hasLowerCase = /[a-z]/.test(body.password)
    const hasNumbers = /\d/.test(body.password)
    
    if (!hasUpperCase || !hasLowerCase || !hasNumbers) {
      return NextResponse.json(
        { error: 'Password must contain uppercase, lowercase, and numeric characters' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    try {
      // First, verify the token by exchanging it for a session
      const { data: sessionData, error: sessionError } = await supabaseAdmin.auth.verifyOtp({
        token_hash: body.token,
        type: 'recovery'
      })

      if (sessionError || !sessionData.user) {
        console.error('Token verification error:', sessionError)
        
        // ✅ EDGE CASE: Provide more specific error messages
        if (sessionError?.message?.includes('expired')) {
          return NextResponse.json(
            { error: 'Reset token has expired. Please request a new password reset link.' },
            { status: 400 }
          )
        }
        
        return NextResponse.json(
          { error: 'Invalid or expired reset token' },
          { status: 400 }
        )
      }

      // ✅ EDGE CASE: Check if user is banned
      const bannedUntil = (sessionData.user as unknown as Record<string, unknown>).banned_until as string | undefined
      if (bannedUntil) {
        const bannedDate = new Date(bannedUntil)
        if (bannedDate > new Date()) {
          return NextResponse.json(
            { 
              error: 'Account is temporarily banned',
              message: 'Cannot reset password for banned accounts'
            },
            { status: 403 }
          )
        }
      }

      // Update the user's password
      const { data: updateData, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        sessionData.user.id,
        { password: body.password }
      )

      if (updateError) {
        console.error('Password update error:', updateError)
        return NextResponse.json(
          { error: 'Failed to update password. Please try again.' },
          { status: 500 }
        )
      }

      // Log the successful password reset for security auditing
      try {
        await supabaseAdmin
          .from('audit_logs')
          .insert({
            action: 'password_reset_completed',
            table_name: 'auth.users',
            user_id: sessionData.user.id,
            ip_address: request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       request.ip,
            changes: {
              user_id: sessionData.user.id,
              email: sessionData.user.email,
              timestamp: new Date().toISOString(),
              user_agent: request.headers.get('user-agent')
            }
          })
      } catch (auditError) {
        console.error('Audit log error:', auditError)
        // Don't fail the request for audit logging issues
      }

      // Password reset is handled by Supabase auth.users automatically
      // Tenant-specific user updates will be managed in Phase 2 when tenant schemas are implemented

      return NextResponse.json({
        success: true,
        message: 'Password has been reset successfully',
        user: {
          id: updateData.user.id,
          email: updateData.user.email
        }
      })

    } catch (authError) {
      console.error('Authentication error during password reset:', authError)
      return NextResponse.json(
        { error: 'Invalid or expired reset token' },
        { status: 400 }
      )
    }

  } catch (error) {
    return errorResponse(error, 500)
  }
}

// ✅ SECURITY: Export rate-limited + CSRF-protected handler
export const POST = withSecurity(handleResetPassword, {
  rateLimit: { limit: 5, windowMs: 15 * 60 * 1000 }, // 5 attempts per 15 minutes
  csrf: true // Enable CSRF protection
})
