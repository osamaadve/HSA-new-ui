// =====================================================
// ES GLOBAL SINGLE USER MANAGEMENT API
// =====================================================
// Get, Update, Delete individual users across tenants
// System administrators only
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck, assertTenantAccess } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// =====================================================
// VALIDATION SCHEMAS
// =====================================================

const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(['customer', 'support_agent', 'support_manager', 'system_admin']).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  tenant_id: z.string().uuid().optional(),
  phone: z.string().optional(),
  avatar_url: z.string().url().optional()
})

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function sanitizeInput(input: string): string {
  return input.trim().replace(/[<>"']/g, '')
}

function extractUserIdFromPath(pathname: string): string | null {
  const pathParts = pathname.split('/')
  const userId = pathParts[pathParts.length - 1]
  return userId || null
}


/**
 * GET /api/admin/users/[id]
 * Get detailed information about a specific user (system admin only)
 * Requires: global_users.view permission
 */
export const GET = withPermissionCheck(
  'global_users.view',
  async (request, { admin, supabase: permissionSupabase }) => {
    try {
      const userId = extractUserIdFromPath(request.nextUrl.pathname)
      
      if (!userId) {
        return NextResponse.json(
          { error: 'User ID is required' },
          { status: 400 }
        )
      }

      const supabase = createSupabaseAdminClient()

      // Use database function to get user
      const { data: userMapping, error: mappingError } = await supabase.rpc('get_global_user', {
        p_requesting_user_id: admin.auth_user_id,
        p_user_id: userId
      })

      if (mappingError || !userMapping) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }

      // Tenant scoping: verify admin has access to user's tenant
      if (userMapping.tenant_id) {
        const accessDenied = assertTenantAccess(admin, userMapping.tenant_id)
        if (accessDenied) return accessDenied
      }

      // Get auth user details
      const { data: authData } = await supabase.auth.admin.getUserById(userMapping.user_id)
      
      if (!authData.user) {
        return NextResponse.json(
          { error: 'Auth user not found' },
          { status: 404 }
        )
      }

      return NextResponse.json({
        user: {
          id: userMapping.id,
          auth_user_id: userMapping.user_id,
          name: authData.user.user_metadata?.name || authData.user.email || 'Unknown',
          email: authData.user.email || '',
          role: userMapping.role,
          status: userMapping.is_active ? 'active' : 'inactive', // Map boolean to status string
          tenant_id: userMapping.tenant_id,
          tenant_name: userMapping.tenant_name,
          avatar_url: authData.user.user_metadata?.avatar_url || null,
          phone: authData.user.user_metadata?.phone || null,
          last_login: userMapping.last_login,
          created_at: userMapping.created_at,
          updated_at: userMapping.updated_at
        }
      })

    } catch (error) {
      console.error('Get user error:', error)
      return NextResponse.json(
        { error: 'Failed to retrieve user' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * PATCH /api/admin/users/[id]
 * Update user information (system admin only)
 * Requires: global_users.manage permission
 */
export const PATCH = withPermissionCheck(
  'global_users.manage',
  async (request, { admin, supabase: permissionSupabase }) => {
    try {
      const userId = extractUserIdFromPath(request.nextUrl.pathname)
      
      if (!userId) {
        return NextResponse.json(
          { error: 'User ID is required' },
          { status: 400 }
        )
      }

      const body = await request.json()

      // Validate input
      const validation = updateUserSchema.safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: 'Validation error', details: validation.error.errors },
          { status: 400 }
        )
      }

      const validatedData = validation.data
      const supabase = createSupabaseAdminClient()

      // Get current user data
      const { data: currentMapping, error: fetchError } = await supabase
        .from('user_tenant_mapping')
        .select('user_id, tenant_id')
        .eq('id', userId)
        .single()

      if (fetchError || !currentMapping) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }

      // Tenant scoping: verify admin has access to user's tenant
      if (currentMapping.tenant_id) {
        const accessDenied = assertTenantAccess(admin, currentMapping.tenant_id)
        if (accessDenied) return accessDenied
      }

      // Prevent self-modification of critical fields
      const { data: currentAuth } = await supabase.auth.admin.getUserById(currentMapping.user_id)
      if (currentAuth.user?.id === admin.auth_user_id) {
        if (validatedData.status || validatedData.role) {
          return NextResponse.json(
            { error: 'Cannot change own status or role' },
            { status: 403 }
          )
        }
      }

      // Build updates object for database function
      const dbUpdates: Record<string, unknown> = {}
      if (validatedData.role) dbUpdates.role = validatedData.role
      if (validatedData.status) {
        // Convert status string to is_active boolean
        dbUpdates.is_active = validatedData.status === 'active'
      }
      if (validatedData.tenant_id) dbUpdates.tenant_id = validatedData.tenant_id

      // Update user mapping using database function (if there are mapping updates)
      if (Object.keys(dbUpdates).length > 0) {
        const { error: updateError } = await supabase.rpc('update_global_user', {
          p_requesting_user_id: admin.auth_user_id,
          p_user_id: userId,
          p_updates: dbUpdates
        })

        if (updateError) {
          console.error('Failed to update user mapping:', updateError)
          return NextResponse.json(
            { error: 'Failed to update user', details: updateError.message },
            { status: 500 }
          )
        }
      }

      const changes: Record<string, unknown> = { ...dbUpdates }

      // Update auth user metadata
      const metadataUpdates: Record<string, unknown> = {}
      if (validatedData.name) {
        metadataUpdates.name = sanitizeInput(validatedData.name)
        changes.name = validatedData.name
      }
      if (validatedData.phone !== undefined) {
        metadataUpdates.phone = validatedData.phone
        changes.phone = validatedData.phone
      }
      if (validatedData.avatar_url !== undefined) {
        metadataUpdates.avatar_url = validatedData.avatar_url
        changes.avatar_url = validatedData.avatar_url
      }

      if (Object.keys(metadataUpdates).length > 0) {
        const { error: authError } = await supabase.auth.admin.updateUserById(
          currentMapping.user_id,
          { user_metadata: metadataUpdates }
        )

        if (authError) {
          console.error('Failed to update auth user:', authError)
          return NextResponse.json(
            { error: 'Failed to update user metadata', details: authError.message },
            { status: 500 }
          )
        }
      }

      // If status changed to suspended, invalidate sessions
      if (validatedData.status === 'suspended') {
        try {
          await supabase.auth.admin.signOut(currentMapping.user_id)
        } catch (error) {
          console.error('Failed to sign out user:', error)
        }
      }

      // Audit logging is handled by update_global_user function

      return NextResponse.json({
        user: {
          id: userId,
          ...changes,
          updated_at: new Date().toISOString()
        }
      })

    } catch (error) {
      console.error('Update user error:', error)
      return NextResponse.json(
        { error: 'Failed to update user' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * DELETE /api/admin/users/[id]
 * Soft delete a user (system admin only)
 * Requires: global_users.manage permission
 */
export const DELETE = withPermissionCheck(
  'global_users.manage',
  async (request, { admin, supabase: permissionSupabase }) => {
    try {
      const userId = extractUserIdFromPath(request.nextUrl.pathname)
      
      if (!userId) {
        return NextResponse.json(
          { error: 'User ID is required' },
          { status: 400 }
        )
      }

      const supabase = createSupabaseAdminClient()

      // Tenant scoping: get user's tenant and verify access
      const { data: userCheck } = await supabase
        .from('user_tenant_mapping')
        .select('tenant_id')
        .eq('id', userId)
        .single()
      if (userCheck?.tenant_id) {
        const accessDenied = assertTenantAccess(admin, userCheck.tenant_id)
        if (accessDenied) return accessDenied
      }

      // Use database function to delete user (includes all safety checks)
      const { error: deleteError } = await supabase.rpc('delete_global_user', {
        p_requesting_user_id: admin.auth_user_id,
        p_user_id: userId
      })

      if (deleteError) {
        console.error('Failed to delete user:', deleteError)
        // Check if it's a permission error
        if (deleteError.message?.includes('Cannot delete yourself')) {
          return NextResponse.json(
            { error: 'Cannot delete yourself' },
            { status: 403 }
          )
        }
        if (deleteError.message?.includes('last system admin')) {
          return NextResponse.json(
            { error: 'Cannot delete the last system admin' },
            { status: 403 }
          )
        }
        return NextResponse.json(
          { error: 'Failed to delete user', details: deleteError.message },
          { status: 500 }
        )
      }

      // Note: Session invalidation is handled by the database function's audit logging
      // The auth.users entry remains for potential future access

      return NextResponse.json({
        success: true,
        message: 'User deleted successfully'
      })

    } catch (error) {
      console.error('Delete user error:', error)
      return NextResponse.json(
        { error: 'Failed to delete user' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)
