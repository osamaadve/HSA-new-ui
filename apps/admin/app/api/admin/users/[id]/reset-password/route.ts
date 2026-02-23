// =====================================================
// HSA USER PASSWORD RESET API
// =====================================================
// Send password reset email to user (system admin only)
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'

/**
 * POST /api/admin/users/[id]/reset-password
 * Send password reset email to a user (system admin only)
 */
export const POST = withSystemAdminContext(async (request, context, params) => {
  try {
    const userId = getRouteId(params)
    const supabase = createSupabaseAdminClient()

    // Get user data
    const { data: userMapping, error: fetchError } = await supabase
      .from('user_tenant_mapping')
      .select('auth_user_id')
      .eq('id', userId)
      .is('deleted_at', null)
      .single()

    if (fetchError || !userMapping) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Get auth user email
    const { data: authData, error: authError } = await supabase.auth.admin.getUserById(
      userMapping.auth_user_id
    )

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: 'Auth user not found' },
        { status: 404 }
      )
    }

    const userEmail = authData.user.email
    if (!userEmail) {
      return NextResponse.json(
        { error: 'User email not found' },
        { status: 400 }
      )
    }

    // Send password reset email
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(userEmail, {
      redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/reset-password`
    })

    if (resetError) {
      console.error('Failed to send password reset email:', resetError)
      return NextResponse.json(
        { error: 'Failed to send password reset email', details: resetError.message },
        { status: 500 }
      )
    }

    // Log audit trail
    try {
      await supabase
        .from('audit_logs')
        .insert({
          table_name: 'users',
          record_id: userId,
          action: 'password_reset_requested',
          user_id: context.userId,
          changes: {
            user_email: userEmail,
            requested_by_system_admin: true
          },
          created_at: new Date().toISOString()
        })
    } catch (error) {
      console.error('Failed to log audit trail:', error)
    }

    return NextResponse.json({
      success: true,
      message: 'Password reset email sent'
    })

  } catch (error) {
    console.error('Password reset error:', error)
    return NextResponse.json(
      { error: 'Failed to send password reset email' },
      { status: 500 }
    )
  }
})
