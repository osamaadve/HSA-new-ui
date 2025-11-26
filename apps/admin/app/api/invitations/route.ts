// =====================================================
// HSA TENANT INVITATIONS API
// =====================================================
// API routes for managing tenant invitations
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { requireRole, getTenantContextFromHeaders } from '@/lib/auth/middleware-utils'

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
 * Create a new tenant invitation
 */
export async function POST(request: NextRequest) {
  try {
    // Require manager or admin role
    const { tenant, user } = requireRole(['system_admin', 'support_manager'])
    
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

    const userRoleWeight = roleHierarchy[user.role as keyof typeof roleHierarchy] || 1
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
        tenant_id_param: tenant.id,
        email_param: body.email,
        name_param: body.name,
        role_param: body.role,
        invited_by_param: user.id,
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
        tenantId: tenant.id,
        tenantName: tenant.name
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
}

/**
 * GET /api/invitations
 * List tenant invitations with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    // Require manager or admin role for listing invitations
    const { tenant, user } = requireRole(['system_admin', 'support_manager'])
    
    const { searchParams } = new URL(request.url)
    const includeUsed = searchParams.get('includeUsed') === 'true'
    const email = searchParams.get('email')
    const role = searchParams.get('role')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')
    const offset = (page - 1) * limit

    const supabaseAdmin = createSupabaseAdminClient()
    
    // Build query
    let query = supabaseAdmin
      .from('tenant_invitations')
      .select(`
        id,
        email,
        role,
        invitation_code,
        expires_at,
        used_at,
        used_by,
        invited_by,
        created_at,
        updated_at
      `)
      .eq('tenant_id', tenant.id)
      .order('created_at', { ascending: false })

    // Apply filters
    if (!includeUsed) {
      query = query.is('used_at', null)
    }

    if (email) {
      query = query.ilike('email', `%${email}%`)
    }

    if (role) {
      query = query.eq('role', role)
    }

    // Apply pagination
    query = query.range(offset, offset + limit - 1)

    const { data: invitations, error } = await query

    if (error) {
      console.error('List invitations error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch invitations' },
        { status: 500 }
      )
    }

    // Get total count for pagination
    let countQuery = supabaseAdmin
      .from('tenant_invitations')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenant.id)

    if (!includeUsed) {
      countQuery = countQuery.is('used_at', null)
    }

    if (email) {
      countQuery = countQuery.ilike('email', `%${email}%`)
    }

    if (role) {
      countQuery = countQuery.eq('role', role)
    }

    const { count } = await countQuery

    const totalPages = Math.ceil((count || 0) / limit)

    return NextResponse.json({
      data: invitations?.map(invitation => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        invitationCode: invitation.invitation_code,
        expiresAt: invitation.expires_at,
        used: !!invitation.used_at,
        usedAt: invitation.used_at,
        usedBy: invitation.used_by,
        invitedBy: invitation.invited_by,
        createdAt: invitation.created_at,
        updatedAt: invitation.updated_at
      })) || [],
      meta: {
        total: count || 0,
        page,
        limit,
        hasMore: page < totalPages,
        totalPages,
        currentPage: page,
        itemsPerPage: limit,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1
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
}

/**
 * DELETE /api/invitations
 * Cancel (soft delete) invitations
 */
export async function DELETE(request: NextRequest) {
  try {
    // Require manager or admin role
    const { tenant, user } = requireRole(['system_admin', 'support_manager'])
    
    const { searchParams } = new URL(request.url)
    const invitationIds = searchParams.get('ids')?.split(',') || []

    if (invitationIds.length === 0) {
      return NextResponse.json(
        { error: 'No invitation IDs provided' },
        { status: 400 }
      )
    }

    const supabaseAdmin = createSupabaseAdminClient()

    // Mark invitations as expired (soft delete)
    const { data, error } = await supabaseAdmin
      .from('tenant_invitations')
      .update({ 
        expires_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('tenant_id', tenant.id)
      .in('id', invitationIds)
      .is('used_at', null) // Only cancel unused invitations
      .select('id')

    if (error) {
      console.error('Cancel invitations error:', error)
      return NextResponse.json(
        { error: 'Failed to cancel invitations' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: `${data?.length || 0} invitation(s) cancelled successfully`,
      cancelledIds: data?.map(inv => inv.id) || []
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
}
