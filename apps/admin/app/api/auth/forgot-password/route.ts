import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSecurity, errorResponse, isValidEmail, getClientIP, logSecurityEvent } from '@/lib/security/api-helpers'

interface ForgotPasswordRequest {
  email: string
}

/**
 * POST /api/auth/forgot-password
 * Send password reset email with rate limiting
 */
async function handleForgotPassword(request: NextRequest) {
  try {
    const body: ForgotPasswordRequest = await request.json()
    
    if (!body.email) {
      return NextResponse.json(
        { error: 'Email is required' },
        { status: 400 }
      )
    }

    // Basic email validation
    if (!isValidEmail(body.email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    // Generate password reset link
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({
      type: 'recovery',
      email: body.email,
      options: {
        redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/reset-password`,
      }
    })

    if (error) {
      console.error('Password reset link generation error:', error)
      
      // For security, we don't reveal if the email exists or not
      // Return success regardless
      return NextResponse.json({
        success: true,
        message: 'If an account with that email exists, a reset link has been sent.'
      })
    }

    // Log the reset attempt for security auditing
    await logSecurityEvent({
      action: 'password_reset_requested',
      ipAddress: getClientIP(request),
      userAgent: request.headers.get('user-agent') || undefined,
      details: {
        email: body.email,
        timestamp: new Date().toISOString()
      }
    })

    // Always return success for security (don't reveal if email exists)
    return NextResponse.json({
      data: {
        emailSent: true,
        // In development, we can optionally include the link for testing
        ...(process.env.NODE_ENV === 'development' && data?.properties?.action_link ? {
          resetLink: data.properties.action_link
        } : {})
      },
      meta: {
        message: 'If an account with that email exists, a password reset link has been sent.'
      }
    })

  } catch (error) {
    return errorResponse(error, 500)
  }
}

// ✅ SECURITY: Export rate-limited + CSRF-protected handler
export const POST = withSecurity(handleForgotPassword, { 
  rateLimit: { limit: 3, windowMs: 60 * 60 * 1000 }, // 3 attempts per hour
  csrf: true // Enable CSRF protection
})
