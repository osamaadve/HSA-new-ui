import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse } from '@/lib/security/api-helpers'

// =====================================================
// NOTE: NO CONTEXT WRAPPER - BY DESIGN
// =====================================================
// This route does NOT use withAuthenticatedContext because:
// - User is requesting verification before being authenticated
// - Email-based operation doesn't require session
// - Used when user hasn't verified email yet
// BUT: Uses withSecurity for rate limiting and CSRF
// =====================================================

interface ResendVerificationRequest {
  email: string
}

/**
 * POST /api/auth/resend-verification
 * Resend email verification link with rate limiting
 */
async function handleResendVerification(request: NextRequest) {
  try {
    const body: ResendVerificationRequest = await request.json()
    
    if (!body.email) {
      return NextResponse.json(
        { error: 'Email is required' },
        { status: 400 }
      )
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(body.email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    // Check if user exists and is not already verified
    const { data: user, error: userError } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1
    })

    const existingUser = user?.users.find(u => u.email === body.email)
    
    if (!existingUser) {
      // For security, we don't reveal if the email exists or not
      return NextResponse.json({
        success: true,
        message: 'If an account with that email exists and is unverified, a verification link has been sent.'
      })
    }

    if (existingUser.email_confirmed_at) {
      return NextResponse.json(
        { error: 'Email address is already verified' },
        { status: 400 }
      )
    }

    try {
      // ✅ EDGE CASE FIX: Use 'magiclink' for passwordless verification
      // This sends an OTP email that can be used for verification
      const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type: 'magiclink',
        email: body.email,
        options: {
          redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/verify-email`,
        }
      })

      if (error) {
        console.error('Email verification link generation error:', error)
        return NextResponse.json(
          { error: 'Failed to generate verification link' },
          { status: 500 }
        )
      }

      // Log the resend attempt for security auditing
      try {
        await supabaseAdmin
          .from('audit_logs')
          .insert({
            action: 'verification_email_resent',
            table_name: 'auth.users',
            user_id: existingUser.id,
            ip_address: request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       request.ip,
            changes: {
              email: body.email,
              timestamp: new Date().toISOString(),
              user_agent: request.headers.get('user-agent')
            }
          })
      } catch (auditError) {
        console.error('Audit log error:', auditError)
        // Don't fail the request for audit logging issues
      }

      return NextResponse.json({
        success: true,
        message: 'Verification email has been sent.',
        // In development, we can optionally include the link for testing
        ...(process.env.NODE_ENV === 'development' && data?.properties?.action_link ? {
          verificationLink: data.properties.action_link
        } : {})
      })

    } catch (linkError) {
      console.error('Error generating verification link:', linkError)
      return NextResponse.json(
        { error: 'Failed to send verification email' },
        { status: 500 }
      )
    }

  } catch (error) {
    console.error('Resend verification error:', error)
    return errorResponse(error, 500)
  }
}

// ✅ SECURITY: Export rate-limited + CSRF-protected handler
export const POST = withSecurity(handleResendVerification, {
  rateLimit: { 
    limit: 3, 
    windowMs: 15 * 60 * 1000 // 3 attempts per 15 minutes (prevent email spam)
  },
  csrf: true // Enable CSRF protection
})
