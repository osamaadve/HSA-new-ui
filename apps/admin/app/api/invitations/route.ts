// =====================================================
// HSA TENANT INVITATIONS API
// =====================================================
// API routes for managing tenant invitations
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

interface CreateInvitationRequest {
  email: string
  name: string
  role: string
  team_id?: string
  message?: string
  expiresInHours?: number
}

interface InvitationResponse {
  id: string
  email: string
  role: string
  invitationCode: string
  expiresAt: string
  createdAt: string
  used: boolean
  usedAt?: string
  usedBy?: string
}

/**
 * POST /api/invitations
 * Create a new tenant invitation (managers and above)
 */
export const POST = withManagerContext(async (request, context) => {
  try {
    // Manager context automatically validated
    
    const body: CreateInvitationRequest = await request.json()
    
    // Validate input
    if (!body.email || !body.name || !body.role) {
      return NextResponse.json(
        { error: 'Email, name and role are required' },
        { status: 400 }
      )
    }

    // Validate role
    const validRoles = ['system_admin', 'support_manager', 'support_agent', 'customer']
    if (!validRoles.includes(body.role)) {
      return NextResponse.json(
        { error: 'Invalid role' },
        { status: 400 }
      )
    }

    // Check role hierarchy - users can only invite users with lower or equal roles
    const roleHierarchy = {
      system_admin: 4,
      support_manager: 3,
      support_agent: 2,
      customer: 1
    }

    const userRoleWeight = roleHierarchy[context.userRole as keyof typeof roleHierarchy] || 1
    const inviteRoleWeight = roleHierarchy[body.role as keyof typeof roleHierarchy] || 1

    if (userRoleWeight < inviteRoleWeight) {
      return NextResponse.json(
        { error: 'Cannot invite users with higher privileges' },
        { status: 403 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()
    
    // Create invitation
    const { data: invitationResult, error: invitationError } = await supabaseAdmin
      .rpc('create_tenant_invitation_enhanced', {
        tenant_id_param: context.tenantId,
        email_param: body.email,
        name_param: body.name,
        role_param: body.role,
        invited_by_param: context.userId,
        team_id_param: body.team_id || null,
        message_param: body.message || null,
        expires_in_hours: body.expiresInHours || 168 // 7 days default
      })

    if (invitationError) {
      console.error('Invitation creation error:', invitationError)
      return NextResponse.json(
        { error: 'Failed to create invitation' },
        { status: 500 }
      )
    }

    const result = invitationResult[0]
    if (!result?.success) {
      return NextResponse.json(
        { error: result?.message || 'Failed to create invitation' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      data: {
        id: result.invitation_id,
        email: body.email,
        role: body.role,
        invitationCode: result.invitation_code,
        expiresAt: result.expires_at,
        tenantId: context.tenantId
      },
      meta: {
        message: 'Invitation created successfully'
      }
    })

  } catch (error) {
    console.error('Create invitation error:', error)
    
    if (error instanceof Error && error.message.includes('Required roles')) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to create invitation' },
      { status: 500 }
    )
  }
})

/**
 * GET /api/invitations
 * List tenant invitations with optional filters (managers and above)
 */
export const GET = withManagerContext(async (request, context) => {
  try {
    // Manager context automatically validated
    
    const { searchParams } = new URL(request.url)
    const includeUsed = searchParams.get('includeUsed') === 'true'
    const email = searchParams.get('email')
    const role = searchParams.get('role')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')

    const supabaseAdmin = createSupabaseAdminClient()
    
    // Use database function for listing invitations
    const { data: result, error } = await supabaseAdmin.rpc('list_tenant_invitations', {
      tenant_id_param: context.tenantId,
      page_param: page,
      limit_param: limit,
      include_used: includeUsed,
      email_filter: email || null,
      role_filter: role || null,
      requesting_user_id: context.userId
    })

    if (error) {
      console.error('List invitations error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch invitations' },
        { status: 500 }
      )
    }

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to fetch invitations' },
        { status: 500 }
      )
    }

    const invitations = result.invitations || []
    const pagination = result.pagination

    return NextResponse.json({
      data: invitations.map((invitation: { id: string; email: string; name: string; role: string; invitation_code: string; expires_at: string; is_used: boolean; used_at?: string; used_by?: string; invited_by?: string; message?: string; team_id?: string; created_at: string; updated_at?: string; is_expired: boolean }) => ({
        id: invitation.id,
        email: invitation.email,
        name: invitation.name,
        role: invitation.role,
        invitationCode: invitation.invitation_code,
        expiresAt: invitation.expires_at,
        used: invitation.is_used,
        usedAt: invitation.used_at,
        usedBy: invitation.used_by,
        invitedBy: invitation.invited_by,
        message: invitation.message,
        teamId: invitation.team_id,
        createdAt: invitation.created_at,
        updatedAt: invitation.updated_at,
        isExpired: invitation.is_expired
      })),
      meta: {
        total: pagination.total,
        page: pagination.page,
        limit: pagination.limit,
        hasMore: pagination.hasMore,
        totalPages: pagination.totalPages,
        currentPage: pagination.page,
        itemsPerPage: pagination.limit,
        hasNextPage: pagination.page < pagination.totalPages,
        hasPrevPage: pagination.page > 1
      }
    })

  } catch (error) {
    console.error('List invitations error:', error)
    
    if (error instanceof Error && error.message.includes('Required roles')) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to fetch invitations' },
      { status: 500 }
    )
  }
})

/**
 * DELETE /api/invitations
 * Cancel (soft delete) invitations (managers and above)
 */
export const DELETE = withManagerContext(async (request, context) => {
  try {
    // Manager context automatically validated
    
    const { searchParams } = new URL(request.url)
    const invitationIds = searchParams.get('ids')?.split(',') || []

    if (invitationIds.length === 0) {
      return NextResponse.json(
        { error: 'No invitation IDs provided' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    // Use database function for cancelling invitations (includes audit logging)
    const { data: result, error } = await supabaseAdmin.rpc('cancel_invitations', {
      tenant_id_param: context.tenantId,
      invitation_ids: invitationIds,
      requesting_user_id: context.userId
    })

    if (error) {
      console.error('Cancel invitations error:', error)
      return NextResponse.json(
        { error: 'Failed to cancel invitations' },
        { status: 500 }
      )
    }

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || 'Failed to cancel invitations' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: result.message,
      cancelledIds: result.cancelledIds || []
    })

  } catch (error) {
    console.error('Cancel invitations error:', error)
    
    if (error instanceof Error && error.message.includes('Required roles')) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to cancel invitations' },
      { status: 500 }
    )
  }
})
