// =====================================================
// SYSTEM ADMIN INDIVIDUAL MANAGEMENT API
// =====================================================
// Endpoints for managing individual system administrators
// Protected: Requires system_admins permissions
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { errorResponse } from '@/lib/security/api-helpers'
import type { UpdateSystemAdminRequest } from '@/lib/types/system-admin'

/**
 * GET /api/admin/system-admins/[id]
 * Get system admin details
 */
export const GET = withPermissionCheck(
  'system_admins.view',
  async (request, { admin, supabase: authSupabase }) => {
    try {
      const supabase = createSupabaseAdminClient()
      
      // Extract admin ID from URL
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      const adminId = pathParts[pathParts.length - 1]
      
      // Get admin details
      const { data: adminData, error } = await supabase
        .from('system_admins')
        .select('*')
        .eq('id', adminId)
        .is('deleted_at', null)
        .single()

      if (error || !adminData) {
        return NextResponse.json(
          { error: 'System admin not found' },
          { status: 404 }
        )
      }

      return NextResponse.json({
        success: true,
        data: adminData
      })

    } catch (error) {
      console.error('Get system admin error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)

/**
 * PATCH /api/admin/system-admins/[id]
 * Update system admin
 */
export const PATCH = withPermissionCheck(
  'system_admins.edit',
  async (request, { admin, supabase: authSupabase }) => {
    try {
      const supabase = createSupabaseAdminClient()
      
      // Extract admin ID from URL
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      const adminId = pathParts[pathParts.length - 1]
      
      const body: UpdateSystemAdminRequest = await request.json()

      // Call database function
      const { data, error } = await supabase
        .rpc('update_system_admin', {
          admin_id_param: adminId,
          full_name_param: body.full_name || null,
          admin_level_param: body.admin_level || null,
          permissions_param: body.permissions ? JSON.stringify(body.permissions) : null,
          is_active_param: body.is_active ?? null,
          status_param: body.status || null,
          updated_by_param: admin.auth_user_id
        })
        .single()

      if (error || !data) {
        console.error('Error updating system admin:', error)
        return errorResponse(error, 500)
      }

      const result = data as { success: boolean; message: string }

      if (!result.success) {
        return NextResponse.json(
          { error: result.message },
          { status: 400 }
        )
      }

      // Log the activity
      await supabase.rpc('log_admin_activity', {
        admin_id_param: admin.id,
        action_param: 'SYSTEM_ADMIN_UPDATED',
        resource_type_param: 'system_admins',
        resource_id_param: adminId,
        details_param: {
          updated_fields: Object.keys(body).filter(k => body[k as keyof UpdateSystemAdminRequest] !== undefined)
        },
        success_param: true
      })

      return NextResponse.json({
        success: true,
        message: result.message
      })

    } catch (error) {
      console.error('Update system admin error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)

/**
 * DELETE /api/admin/system-admins/[id]
 * Revoke system admin access (soft delete)
 */
export const DELETE = withPermissionCheck(
  'system_admins.delete',
  async (request, { admin, supabase: authSupabase }) => {
    try {
      const supabase = createSupabaseAdminClient()
      
      // Extract admin ID from URL
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      const adminId = pathParts[pathParts.length - 1]
      
      // Prevent self-deletion
      if (admin.id === adminId) {
        return NextResponse.json(
          { error: 'Cannot revoke your own admin access' },
          { status: 400 }
        )
      }

      // Call database function
      const { data, error } = await supabase
        .rpc('revoke_system_admin', {
          admin_id_param: adminId,
          revoked_by_param: admin.auth_user_id
        })
        .single()

      if (error || !data) {
        console.error('Error revoking system admin:', error)
        return errorResponse(error, 500)
      }

      const result = data as { success: boolean; message: string }

      if (!result.success) {
        return NextResponse.json(
          { error: result.message },
          { status: 400 }
        )
      }

      // Log the activity
      await supabase.rpc('log_admin_activity', {
        admin_id_param: admin.id,
        action_param: 'SYSTEM_ADMIN_REVOKED',
        resource_type_param: 'system_admins',
        resource_id_param: adminId,
        details_param: { revoked_admin_id: adminId },
        success_param: true
      })

      return NextResponse.json({
        success: true,
        message: result.message
      })

    } catch (error) {
      console.error('Revoke system admin error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)
