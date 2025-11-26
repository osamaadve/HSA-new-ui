// =====================================================
// HSA MULTI-TENANT USER MANAGEMENT API
// =====================================================
// API routes for comprehensive user management across tenants
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { requireRole, getTenantContextFromHeaders } from '@/lib/auth/middleware-utils'

interface CreateUserRequest {
  email: string
  password: string
  name: string
  role: string
  tenantId?: string
}

interface UpdateUserRoleRequest {
  userId: string
  tenantId: string
  newRole: string
}

interface BulkInviteRequest {
  emails: string[]
  role: string
  tenantId?: string
  expiresInHours?: number
}

interface TenantUser {
  user_id: string
  auth_user_id: string
  email: string
  name: string
  tenant_role: string
  status: string
  is_active: boolean
  created_at: string
  updated_at: string
  last_login?: string
  team_id?: string
  avatar_url?: string
  total_count: number
}

/**
 * GET /api/admin/users
 * List users for a tenant with filtering and pagination
 */
export async function GET(request: NextRequest) {
  try {
    // Require manager or admin role
    const { tenant, user } = requireRole(['system_admin', 'support_manager'])
    
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')
    const search = searchParams.get('search') || null
    const roleFilter = searchParams.get('role') || null
    const statusFilter = searchParams.get('status') || null
    const tenantId = searchParams.get('tenantId') || tenant.id

    // System admins can view users across tenants
    if (user.role !== 'system_admin' && tenantId !== tenant.id) {
      return NextResponse.json(
        { error: 'Cannot access users from other tenants' },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()
    
    const { data: users, error }: { data: TenantUser[] | null, error: any } = await supabase.rpc('get_tenant_users', {
      tenant_id_param: tenantId,
      requesting_user_id: user.id,
      page_param: page,
      limit_param: limit,
      search_param: search,
      role_filter: roleFilter,
      status_filter: statusFilter
    })

    if (error) {
      console.error('Failed to get tenant users:', error)
      return NextResponse.json(
        { error: 'Failed to retrieve users', details: error.message },
        { status: 500 }
      )
    }

    const totalCount = users && users.length > 0 ? users[0].total_count : 0
    const totalPages = Math.ceil(totalCount / limit)

    return NextResponse.json({
      success: true,
      data: {
        users: (users || []).map((u: TenantUser) => ({
          id: u.user_id,
          authUserId: u.auth_user_id,
          email: u.email,
          name: u.name,
          role: u.tenant_role,
          status: u.status,
          avatarUrl: u.avatar_url,
          lastLogin: u.last_login,
          createdAt: u.created_at
        })),
        pagination: {
          page,
          limit,
          totalCount,
          totalPages
        }
      }
    })

  } catch (error) {
    console.error('User list error:', error)
    return NextResponse.json(
      { error: 'Failed to retrieve users' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/users
 * Create a new user (direct creation by admin)
 */
export async function POST(request: NextRequest) {
  try {
    // Only system admins can directly create users
    const { tenant, user } = requireRole(['system_admin'])
    
    const body: CreateUserRequest = await request.json()
    
    // Validate input
    if (!body.email || !body.password || !body.name || !body.role) {
      return NextResponse.json(
        { error: 'Email, password, name, and role are required' },
        { status: 400 }
      )
    }

    const targetTenantId = body.tenantId || tenant.id
    const supabase = createSupabaseAdminClient()

    // Create auth user
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: {
        name: body.name
      }
    })

    if (authError || !authUser.user) {
      console.error('Failed to create auth user:', authError)
      return NextResponse.json(
        { error: 'Failed to create user account', details: authError?.message },
        { status: 400 }
      )
    }

    // Create tenant user using existing function
    const { data: tenantUserResult, error: tenantError } = await supabase.rpc('create_tenant_user', {
      auth_user_id: authUser.user.id,
      tenant_id: targetTenantId,
      user_name: body.name,
      tenant_role: body.role,
      user_email: body.email
    })

    if (tenantError) {
      console.error('Failed to create tenant user:', tenantError)
      
      // Cleanup auth user
      await supabase.auth.admin.deleteUser(authUser.user.id)
      
      return NextResponse.json(
        { error: 'Failed to create tenant user', details: tenantError.message },
        { status: 400 }
      )
    }

    const result = tenantUserResult[0]
    if (!result.success) {
      // Cleanup auth user
      await supabase.auth.admin.deleteUser(authUser.user.id)
      
      return NextResponse.json(
        { error: result.message || 'Failed to create tenant user' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      data: {
        authUserId: authUser.user.id,
        email: body.email,
        name: body.name,
        role: body.role,
        tenantId: targetTenantId
      }
    })

  } catch (error) {
    console.error('User creation error:', error)
    return NextResponse.json(
      { error: 'Failed to create user' },
      { status: 500 }
    )
  }
}
