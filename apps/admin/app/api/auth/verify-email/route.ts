import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

// =====================================================
// NOTE: NO CONTEXT WRAPPER - BY DESIGN
// =====================================================
// This route does NOT use withAuthenticatedContext because:
// - User is verifying their email before full authentication
// - Token-based verification doesn't require session
// - Called from email link before user has tenant context
// =====================================================

interface VerifyEmailRequest {
  token: string
  type: string
}

/**
 * POST /api/auth/verify-email
 * Verify user email with token
 */
export async function POST(request: NextRequest) {
  try {
    const body: VerifyEmailRequest = await request.json()
    
    if (!body.token || body.type !== 'signup') {
      return NextResponse.json(
        { error: 'Invalid token or token type' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    try {
      // Verify the email confirmation token
      const { data: verifyData, error: verifyError } = await supabaseAdmin.auth.verifyOtp({
        token_hash: body.token,
        type: 'signup'
      })

      if (verifyError || !verifyData.user) {
        console.error('Email verification error:', verifyError)
        
        if (verifyError?.message?.includes('expired')) {
          return NextResponse.json(
            { error: 'Verification link has expired. Please request a new one.' },
            { status: 400 }
          )
        }
        
        return NextResponse.json(
          { error: 'Invalid or expired verification link' },
          { status: 400 }
        )
      }

      // Update user's email_confirmed_at if not already set
      if (!verifyData.user.email_confirmed_at) {
        const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
          verifyData.user.id,
          { email_confirm: true }
        )

        if (updateError) {
          console.error('Error confirming email:', updateError)
        }
      }

      // Log the email verification for security auditing
      try {
        await supabaseAdmin
          .from('audit_logs')
          .insert({
            action: 'email_verified',
            table_name: 'auth.users',
            user_id: verifyData.user.id,
            ip_address: request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       request.ip,
            changes: {
              user_id: verifyData.user.id,
              email: verifyData.user.email,
              verified_at: new Date().toISOString(),
              user_agent: request.headers.get('user-agent')
            }
          })
      } catch (auditError) {
        console.error('Audit log error:', auditError)
        // Don't fail the request for audit logging issues
      }

      // Email verification is handled by Supabase auth.users automatically
      // Tenant-specific user data will be managed in Phase 2 when tenant schemas are implemented

      return NextResponse.json({
        success: true,
        message: 'Email verified successfully',
        user: {
          id: verifyData.user.id,
          email: verifyData.user.email,
          email_confirmed: true,
          email_confirmed_at: verifyData.user.email_confirmed_at || new Date().toISOString()
        }
      })

    } catch (authError) {
      console.error('Authentication error during email verification:', authError)
      return NextResponse.json(
        { error: 'Invalid or expired verification token' },
        { status: 400 }
      )
    }

  } catch (error) {
    console.error('Verify email error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred during verification' },
      { status: 500 }
    )
  }
}
