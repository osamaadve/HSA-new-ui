// =====================================================
// SYSTEM ADMIN PERMISSIONS API
// =====================================================
// Endpoints for managing system admin permissions
// Protected: Requires system_admins.manage_permissions
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { errorResponse } from '@/lib/security/api-helpers'
import type { AdminPermissions } from '@/lib/types/system-admin'

/**
 * GET /api/admin/system-admins/[id]/permissions
 * Get system admin permissions
 */
export const GET = withPermissionCheck(
  'system_admins.view',
  async (request, { admin, supabase: authSupabase }) => {
    try {
      const supabase = createSupabaseAdminClient()
      
      // Extract admin ID from URL
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      const adminId = pathParts[pathParts.indexOf('system-admins') + 1]

      if (!adminId) {
        return NextResponse.json(
          { error: 'Admin ID is required' },
          { status: 400 }
        )
      }

      // Get admin permissions
      const { data, error } = await supabase
        .rpc('get_admin_permissions', {
          admin_id_param: adminId
        })
        .single<{
          admin_id: string
          admin_level: string
          permissions: AdminPermissions
          can_create_tenants: boolean
          can_delete_tenants: boolean
          can_manage_billing: boolean
          can_access_all_data: boolean
        }>()

      if (error) {
        console.error('Error fetching admin permissions:', error)
        return errorResponse(error, 500)
      }

      if (!data) {
        return NextResponse.json(
          { error: 'System admin not found' },
          { status: 404 }
        )
      }

      return NextResponse.json({
        success: true,
        data: {
          admin_id: data.admin_id,
          admin_level: data.admin_level,
          permissions: data.permissions,
          can_create_tenants: data.can_create_tenants,
          can_delete_tenants: data.can_delete_tenants,
          can_manage_billing: data.can_manage_billing,
          can_access_all_data: data.can_access_all_data
        }
      })

    } catch (error) {
      console.error('Get admin permissions error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)

/**
 * PATCH /api/admin/system-admins/[id]/permissions
 * Update system admin permissions
 */
export const PATCH = withPermissionCheck(
  'system_admins.manage_permissions',
  async (request, { admin, supabase: authSupabase }) => {
    try {
      const supabase = createSupabaseAdminClient()
      
      // Extract admin ID from URL
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      const targetAdminId = pathParts[pathParts.indexOf('system-admins') + 1]

      if (!targetAdminId) {
        return NextResponse.json(
          { error: 'Admin ID is required' },
          { status: 400 }
        )
      }

      // Prevent self-permission editing
      if (targetAdminId === admin.id) {
        return NextResponse.json(
          { 
            success: false, 
            message: 'Cannot modify your own permissions',
            code: 'SELF_EDIT_DENIED'
          },
          { status: 403 }
        )
      }

      const body: { permissions: Partial<AdminPermissions> } = await request.json()

      if (!body.permissions || typeof body.permissions !== 'object') {
        return NextResponse.json(
          { error: 'Permissions object is required' },
          { status: 400 }
        )
      }

      // Get current permissions to merge with updates
      const { data: currentAdmin, error: fetchError } = await supabase
        .from('system_admins')
        .select('permissions')
        .eq('id', targetAdminId)
        .is('deleted_at', null)
        .single()

      if (fetchError || !currentAdmin) {
        return NextResponse.json(
          { error: 'System admin not found' },
          { status: 404 }
        )
      }

      // Merge current permissions with updates
      const mergedPermissions = {
        ...currentAdmin.permissions,
        ...body.permissions
      }

      // Call database function
      const { data, error } = await supabase
        .rpc('update_admin_permissions', {
          admin_id_param: targetAdminId,
          permissions_param: mergedPermissions,
          updated_by_param: admin.auth_user_id
        })
        .single()

      if (error) {
        console.error('Error updating admin permissions:', error)
        return errorResponse(error, 500)
      }

      const result = data as { success: boolean; message: string }

      if (!result.success) {
        return NextResponse.json(
          { error: result.message },
          { status: 400 }
        )
      }

      return NextResponse.json({
        success: true,
        message: result.message,
        data: {
          permissions: mergedPermissions
        }
      })

    } catch (error) {
      console.error('Update admin permissions error:', error)
      return errorResponse(error, 500)
    }
  },
  { logAccess: true }
)
