// =====================================================
// SYSTEM ADMIN PASSWORD RESET API
// =====================================================
// Endpoint for resetting system admin password
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

interface ResetPasswordRequest {
  new_password?: string
  send_reset_email?: boolean
}

/**
 * POST /api/admin/system-admins/[id]/reset-password
 * Reset system admin password or send reset email
 */
export const POST = withSuperAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id

    if (!adminId) {
      return NextResponse.json(
        { error: 'Admin ID is required' },
        { status: 400 }
      )
    }

    const body: ResetPasswordRequest = await request.json()

    // Get admin details to find auth_user_id
    const { data: admin, error: adminError } = await supabase
      .from('system_admins')
      .select('id, auth_user_id, email, full_name')
      .eq('id', adminId)
      .is('deleted_at', null)
      .single()

    if (adminError || !admin) {
      return NextResponse.json(
        { error: 'System admin not found' },
        { status: 404 }
      )
    }

    let result: { success: boolean; message: string }

    if (body.send_reset_email) {
      // Send password reset email
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        admin.email,
        {
          redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/reset-password`
        }
      )

      if (resetError) {
        console.error('Error sending reset email:', resetError)
        return NextResponse.json(
          { error: 'Failed to send reset email', details: resetError.message },
          { status: 500 }
        )
      }

      result = {
        success: true,
        message: 'Password reset email sent successfully'
      }
    } else if (body.new_password) {
      // Validate password strength
      if (body.new_password.length < 8) {
        return NextResponse.json(
          { error: 'Password must be at least 8 characters long' },
          { status: 400 }
        )
      }

      // Update password directly
      const { error: updateError } = await supabase.auth.admin.updateUserById(
        admin.auth_user_id,
        { password: body.new_password }
      )

      if (updateError) {
        console.error('Error updating password:', updateError)
        return NextResponse.json(
          { error: 'Failed to update password', details: updateError.message },
          { status: 500 }
        )
      }

      // Update last_password_change in system_admins
      await supabase
        .from('system_admins')
        .update({
          last_password_change: new Date().toISOString(),
          updated_by: context.userId,
          updated_at: new Date().toISOString()
        })
        .eq('id', adminId)

      result = {
        success: true,
        message: 'Password updated successfully'
      }
    } else {
      return NextResponse.json(
        { error: 'Either new_password or send_reset_email must be provided' },
        { status: 400 }
      )
    }

    // Log the activity
    await supabase.rpc('log_admin_activity', {
      admin_id_param: context.adminId,
      action_param: 'PASSWORD_RESET',
      resource_type_param: 'system_admins',
      resource_id_param: adminId,
      details_param: {
        target_admin_email: admin.email,
        method: body.send_reset_email ? 'email' : 'direct'
      },
      success_param: true
    })

    return NextResponse.json(result)

  } catch (error) {
    console.error('Reset password error:', error)
    return errorResponse(error, 500)
  }
})
