import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'

interface ForgotPasswordRequest {
  email: string
}

/**
 * POST /api/auth/forgot-password
 * Send password reset email
 */
export async function POST(request: NextRequest) {
  try {
    const body: ForgotPasswordRequest = await request.json()
    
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
    try {
      await supabaseAdmin
        .from('audit_logs')
        .insert({
          action: 'password_reset_requested',
          table_name: 'auth.users',
          user_id: null, // Don't reveal if user exists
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
    console.error('Forgot password error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 }
    )
  }
}
