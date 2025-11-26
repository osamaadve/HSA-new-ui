// =====================================================
// HSA INDIVIDUAL USER MANAGEMENT API
// =====================================================
// API routes for individual user operations
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { requireRole } from '@/lib/auth/middleware-utils'

interface UpdateRoleRequest {
  newRole: string
  tenantId: string
}

interface TransferUserRequest {
  fromTenantId: string
  toTenantId: string
  newRole: string
}

/**
 * PUT /api/admin/users/[id]
 * Update user role in tenant
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Require manager or admin role
    const { tenant, user } = requireRole(['system_admin', 'support_manager'])
    
    const body: UpdateRoleRequest = await request.json()
    const targetUserId = params.id
    
    // Validate input
    if (!body.newRole || !body.tenantId) {
      return NextResponse.json(
        { error: 'New role and tenant ID are required' },
        { status: 400 }
      )
    }

    // Validate role
    const validRoles = ['system_admin', 'support_manager', 'support_agent', 'customer']
    if (!validRoles.includes(body.newRole)) {
      return NextResponse.json(
        { error: 'Invalid role specified' },
        { status: 400 }
      )
    }

    // System admins can modify users across tenants
    if (user.role !== 'system_admin' && body.tenantId !== tenant.id) {
      return NextResponse.json(
        { error: 'Cannot modify users in other tenants' },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()
    
    const { data: result, error } = await supabase.rpc('update_user_tenant_role', {
      target_user_id: targetUserId,
      tenant_id_param: body.tenantId,
      new_role: body.newRole,
      requesting_user_id: user.id
    })

    if (error) {
      console.error('Failed to update user role:', error)
      return NextResponse.json(
        { error: 'Failed to update user role', details: error.message },
        { status: 500 }
      )
    }

    const updateResult = result[0]
    if (!updateResult.success) {
      return NextResponse.json(
        { error: updateResult.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'User role updated successfully',
      data: {
        userId: targetUserId,
        newRole: body.newRole,
        tenantId: body.tenantId
      }
    })

  } catch (error) {
    console.error('Update user role error:', error)
    return NextResponse.json(
      { error: 'Failed to update user role' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/admin/users/[id]
 * Deactivate user in tenant
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Require manager or admin role
    const { tenant, user } = requireRole(['system_admin', 'support_manager'])
    
    const { searchParams } = new URL(request.url)
    const tenantId = searchParams.get('tenantId') || tenant.id
    const targetUserId = params.id

    // System admins can deactivate users across tenants
    if (user.role !== 'system_admin' && tenantId !== tenant.id) {
      return NextResponse.json(
        { error: 'Cannot deactivate users in other tenants' },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()
    
    const { data: result, error } = await supabase.rpc('deactivate_tenant_user', {
      target_user_id: targetUserId,
      tenant_id_param: tenantId,
      requesting_user_id: user.id
    })

    if (error) {
      console.error('Failed to deactivate user:', error)
      return NextResponse.json(
        { error: 'Failed to deactivate user', details: error.message },
        { status: 500 }
      )
    }

    const deactivateResult = result[0]
    if (!deactivateResult.success) {
      return NextResponse.json(
        { error: deactivateResult.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'User deactivated successfully',
      data: {
        userId: targetUserId,
        tenantId: tenantId
      }
    })

  } catch (error) {
    console.error('Deactivate user error:', error)
    return NextResponse.json(
      { error: 'Failed to deactivate user' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/users/[id]/transfer
 * Transfer user between tenants (system admin only)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Only system admins can transfer users
    const { user } = requireRole(['system_admin'])
    
    const body: TransferUserRequest = await request.json()
    const targetUserId = params.id
    
    // Validate input
    if (!body.fromTenantId || !body.toTenantId || !body.newRole) {
      return NextResponse.json(
        { error: 'From tenant ID, to tenant ID, and new role are required' },
        { status: 400 }
      )
    }

    if (body.fromTenantId === body.toTenantId) {
      return NextResponse.json(
        { error: 'Cannot transfer user to the same tenant' },
        { status: 400 }
      )
    }

    // Validate role
    const validRoles = ['system_admin', 'support_manager', 'support_agent', 'customer']
    if (!validRoles.includes(body.newRole)) {
      return NextResponse.json(
        { error: 'Invalid role specified' },
        { status: 400 }
      )
    }

    const supabase = createSupabaseAdminClient()
    
    const { data: result, error } = await supabase.rpc('transfer_user_between_tenants', {
      target_user_id: targetUserId,
      from_tenant_id: body.fromTenantId,
      to_tenant_id: body.toTenantId,
      new_role: body.newRole,
      requesting_user_id: user.id
    })

    if (error) {
      console.error('Failed to transfer user:', error)
      return NextResponse.json(
        { error: 'Failed to transfer user', details: error.message },
        { status: 500 }
      )
    }

    const transferResult = result[0]
    if (!transferResult.success) {
      return NextResponse.json(
        { error: transferResult.message },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: 'User transferred successfully',
      data: {
        userId: targetUserId,
        fromTenantId: body.fromTenantId,
        toTenantId: body.toTenantId,
        newRole: body.newRole
      }
    })

  } catch (error) {
    console.error('Transfer user error:', error)
    return NextResponse.json(
      { error: 'Failed to transfer user' },
      { status: 500 }
    )
  }
}
