// =====================================================
// SYSTEM ADMIN MFA MANAGEMENT API
// =====================================================
// Endpoints for managing system admin MFA settings
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/system-admins/[id]/mfa
 * Get MFA status for a system admin
 */
export const GET = withSuperAdminContext(async (request, context, params) => {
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

    // Get admin MFA details
    const { data: admin, error: adminError } = await supabase
      .from('system_admins')
      .select('id, auth_user_id, mfa_enabled, mfa_method')
      .eq('id', adminId)
      .is('deleted_at', null)
      .single()

    if (adminError || !admin) {
      return NextResponse.json(
        { error: 'System admin not found' },
        { status: 404 }
      )
    }

    // Get auth user MFA factors
    const { data: factors, error: factorsError } = await supabase.auth.admin.mfa.listFactors({
      userId: admin.auth_user_id
    })

    if (factorsError) {
      console.error('Error fetching MFA factors:', factorsError)
    }

    const verifiedFactors = factors?.factors?.filter(f => f.status === 'verified') || []

    return NextResponse.json({
      success: true,
      data: {
        admin_id: admin.id,
        mfa_enabled: admin.mfa_enabled || verifiedFactors.length > 0,
        mfa_method: admin.mfa_method,
        factors: verifiedFactors.map(f => ({
          id: f.id,
          type: f.factor_type,
          friendly_name: f.friendly_name,
          created_at: f.created_at
        }))
      }
    })

  } catch (error) {
    console.error('Get MFA status error:', error)
    return errorResponse(error, 500)
  }
})

/**
 * POST /api/admin/system-admins/[id]/mfa
 * Toggle MFA or remove MFA factors for a system admin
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

    const body: { action: 'enable' | 'disable' | 'reset'; factor_id?: string } = await request.json()

    // Get admin details
    const { data: admin, error: adminError } = await supabase
      .from('system_admins')
      .select('id, auth_user_id, email, mfa_enabled')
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

    switch (body.action) {
      case 'enable':
        // Update system_admins table to reflect MFA should be enabled
        // The actual enrollment happens on the user's side
        await supabase
          .from('system_admins')
          .update({
            mfa_enabled: true,
            mfa_method: 'totp',
            updated_by: context.userId,
            updated_at: new Date().toISOString()
          })
          .eq('id', adminId)

        result = {
          success: true,
          message: 'MFA requirement enabled. User will be prompted to set up MFA on next login.'
        }
        break

      case 'disable':
        // Remove all MFA factors and disable requirement
        const { data: factors } = await supabase.auth.admin.mfa.listFactors({
          userId: admin.auth_user_id
        })

        if (factors?.factors) {
          for (const factor of factors.factors) {
            await supabase.auth.admin.mfa.deleteFactor({
              userId: admin.auth_user_id,
              id: factor.id
            })
          }
        }

        await supabase
          .from('system_admins')
          .update({
            mfa_enabled: false,
            mfa_method: null,
            updated_by: context.userId,
            updated_at: new Date().toISOString()
          })
          .eq('id', adminId)

        result = {
          success: true,
          message: 'MFA has been disabled and all factors removed'
        }
        break

      case 'reset':
        // Remove all factors but keep MFA required
        const { data: existingFactors } = await supabase.auth.admin.mfa.listFactors({
          userId: admin.auth_user_id
        })

        if (existingFactors?.factors) {
          for (const factor of existingFactors.factors) {
            await supabase.auth.admin.mfa.deleteFactor({
              userId: admin.auth_user_id,
              id: factor.id
            })
          }
        }

        result = {
          success: true,
          message: 'MFA factors have been reset. User will need to set up MFA again.'
        }
        break

      default:
        return NextResponse.json(
          { error: 'Invalid action. Must be: enable, disable, or reset' },
          { status: 400 }
        )
    }

    // Log the activity
    await supabase.rpc('log_admin_activity', {
      admin_id_param: context.adminId,
      action_param: 'MFA_UPDATED',
      resource_type_param: 'system_admins',
      resource_id_param: adminId,
      details_param: {
        target_admin_email: admin.email,
        mfa_action: body.action
      },
      success_param: true
    })

    return NextResponse.json(result)

  } catch (error) {
    console.error('MFA management error:', error)
    return errorResponse(error, 500)
  }
})
