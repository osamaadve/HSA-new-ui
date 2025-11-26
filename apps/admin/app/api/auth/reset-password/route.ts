import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

interface ResetPasswordRequest {
  token: string
  password: string
  type: string
}

/**
 * POST /api/auth/reset-password
 * Reset user password with token
 */
export async function POST(request: NextRequest) {
  try {
    const body: ResetPasswordRequest = await request.json()
    
    if (!body.token || !body.password || body.type !== 'recovery') {
      return NextResponse.json(
        { error: 'Missing required fields or invalid token type' },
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
        return NextResponse.json(
          { error: 'Invalid or expired reset token' },
          { status: 400 }
        )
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

      // Update last login timestamp in user record if exists
      try {
        // Get tenant context to update user record
        const { data: userMapping } = await supabaseAdmin
          .from('user_tenant_mappings')
          .select('tenant_id, tenants!inner(schema_name)')
          .eq('auth_user_id', sessionData.user.id)
          .eq('is_active', true)
          .single()

        if (userMapping && userMapping.tenants) {
          await supabaseAdmin
            .from('users')
            .update({ 
              updated_at: new Date().toISOString(),
              // Reset login attempts on successful password reset
              login_attempts: 0
            })
            .eq('id', sessionData.user.id)
        }
      } catch (userUpdateError) {
        console.error('User record update error:', userUpdateError)
        // Don't fail the request for this
      }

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
    console.error('Reset password error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    )
  }
}
