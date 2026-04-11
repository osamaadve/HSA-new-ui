import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import {
  withAuthenticatedContext,
  withSystemAdminContext,
  getRouteId
} from '@/lib/api/with-schema-context'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Users Individual API using Database Functions
// =====================================================
// Uses: get_tenant_user(), update_tenant_user(), deactivate_tenant_user()
// Benefits: Audit logging, validation, schema isolation
// =====================================================

// GET /api/users/[id] - Get user by ID
export const GET = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const userId = getRouteId(params)

    // Check permissions - users can view themselves, managers/admins can view all
    if (context.userId !== userId && !['system_admin', 'support_manager'].includes(context.userRole || '')) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('get_tenant_user', {
      p_tenant_id: context.tenantId,
      p_user_id: userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to fetch user' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/users/[id] - Update user
export const PATCH = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const userId = getRouteId(params)
    const updates = await request.json()

    // Check permissions
    const isSelfUpdate = context.userId === userId
    const isAdmin = context.userRole === 'system_admin'
    const isManager = context.userRole === 'support_manager'

    if (!isSelfUpdate && !isAdmin && !isManager) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      )
    }

    // Validate updates based on permissions
    const allowedUpdates: Record<string, unknown> = {}

    if (isSelfUpdate) {
      // Users can update their own profile fields
      const selfFields = ['name', 'phone', 'avatar_url', 'settings']
      Object.keys(updates).forEach(key => {
        if (selfFields.includes(key)) {
          allowedUpdates[key] = updates[key]
        }
      })
    }

    if (isManager || isAdmin) {
      // Managers can update team members, admins can update anyone
      const managerFields = ['name', 'role', 'status', 'team_id', 'district_id', 'phone', 'settings', 'email']  // Added district_id

      Object.keys(updates).forEach(key => {
        if (managerFields.includes(key)) {
          // Managers can't promote to admin
          if (key === 'role' && isManager && !isAdmin && updates[key] === 'system_admin') {
            return // Skip this update
          }
          allowedUpdates[key] = updates[key]
        }
      })
    }

    if (Object.keys(allowedUpdates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('update_tenant_user', {
      p_tenant_id: context.tenantId,
      p_user_id: userId,
      p_updates: allowedUpdates,
      p_updater_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to update user' },
        { status: 500 }
      )
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_USER_UPDATE,
      tableName: 'users',
      recordId: userId,
      changes: { role: context.userRole, status: 'success', updated_fields: Object.keys(allowedUpdates), is_self_update: isSelfUpdate },
    })

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// DELETE /api/users/[id] - Deactivate user (admin only)
export const DELETE = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const userId = getRouteId(params)

    // Prevent self-deactivation
    if (context.userId === userId) {
      return NextResponse.json(
        { error: 'Cannot deactivate your own account' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('deactivate_tenant_user', {
      p_tenant_id: context.tenantId,
      p_user_id: userId,
      p_deactivator_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }
      if (error.message?.includes('active assigned tickets')) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to deactivate user' },
        { status: 500 }
      )
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_USER_DEACTIVATE,
      tableName: 'users',
      recordId: userId,
      changes: { role: 'system_admin', status: 'success', deactivated_user_id: userId },
    })

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
