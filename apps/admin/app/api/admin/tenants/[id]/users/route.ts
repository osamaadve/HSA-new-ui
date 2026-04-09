import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schema for user creation - supports both "create new" and "assign existing"
const createUserSchema = z.object({
  // When creating new user: auth_user_id is optional (will be created)
  // When assigning existing: auth_user_id is required
  auth_user_id: z.string().uuid('Invalid auth user ID').optional(),
  email: z.string().email('Invalid email address'),
  full_name: z.string().min(1, 'Full name is required').max(255).optional(),
  role: z.enum(['customer', 'support_agent', 'support_manager'], {
    errorMap: () => ({ message: 'Role must be customer, support_agent, or support_manager' })
  }).default('customer'),
  team_id: z.string().uuid('Invalid team ID').optional().nullable(),
  phone: z.string().max(20, 'Phone number too long').optional().nullable(),
  avatar_url: z.string().url('Invalid avatar URL').optional().nullable(),
  is_active: z.boolean().default(true),
  // New fields for creating new users
  password: z.string().min(8, 'Password must be at least 8 characters').optional(),
  send_invite: z.boolean().default(true), // Send password reset email
  // Phase 2: District support
  district_id: z.string().uuid('Invalid district ID').optional().nullable(),
})

// Validation schema for search/filter params
const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  search: z.string().nullish(),
  role: z.enum(['customer', 'support_agent', 'support_manager']).nullish(),
  status: z.coerce.boolean().nullish(),
})

/**
 * GET /api/admin/tenants/[id]/users
 * Get all users from tenant's isolated schema
 * 
 * Query params:
 * - limit: number (1-100, default 50)
 * - offset: number (default 0)
 * - search: string (searches email and full_name)
 * - role: customer|support_agent|support_manager
 * - status: boolean (is_active filter)
 * 
 * Requires: tenant_settings.users permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.users',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
  try {
    const tenantId = getRouteId(routeParams)
    const { searchParams } = new URL(request.url)
    
    // Validate and parse query parameters
    const queryParams = querySchema.parse({
      limit: searchParams.get('limit'),
      offset: searchParams.get('offset'),
      search: searchParams.get('search'),
      role: searchParams.get('role'),
      status: searchParams.get('status'),
    })
    
    console.log('🔍 Fetching tenant users:', {
      tenantId,
      params: queryParams,
      adminUserId: context.userId
    })
    
    const supabase = createSupabaseAdminClient()
    
    // Call the database function
    const { data, error } = await supabase.rpc('admin_get_tenant_users', {
      tenant_id_param: tenantId,
      limit_param: queryParams.limit,
      offset_param: queryParams.offset,
      search_param: queryParams.search || null,
      role_filter: queryParams.role || null,
      status_filter: queryParams.status ?? null,
    })
    
    if (error) {
      console.error('❌ Error fetching tenant users:', error)
      return NextResponse.json(
        { error: 'Failed to fetch users', details: error.message },
        { status: 500 }
      )
    }
    
    if (!data || !data.success) {
      return NextResponse.json(
        { error: data?.error || 'Failed to fetch users' },
        { status: 404 }
      )
    }
    
    console.log('✅ Fetched tenant users:', {
      count: data.users?.length || 0,
      total: data.total,
      page: data.page
    })
    
    return NextResponse.json(data)
    
  } catch (error) {
    console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/users:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      )
    }
    
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}),
{ logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/users
 * Create a new user in tenant's isolated schema and link to public.user_tenant_mapping
 * 
 * Supports two modes:
 * 1. Assign existing user: Provide auth_user_id of an existing auth user
 * 2. Create new user: Omit auth_user_id, provide email and optional password
 * 
 * Body:
 * - auth_user_id: string (UUID from auth.users) - OPTIONAL, if omitted creates new auth user
 * - email: string (required)
 * - full_name: string (optional)
 * - role: customer|support_agent|support_manager (NOT system_admin - tenant users only)
 * - team_id: string UUID (optional)
 * - avatar_url: string URL (optional)
 * - is_active: boolean (default true)
 * - password: string (optional, only for creating new users, min 8 chars)
 * - send_invite: boolean (default true, sends password reset email if no password provided)
 * 
 * Requires: tenant_settings.users permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.users',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
  try {
    const tenantId = getRouteId(routeParams)
    const body = await request.json()
    
    // Validate request body
    const validated = createUserSchema.parse(body)
    
    const supabase = createSupabaseAdminClient()
    let authUserId = validated.auth_user_id
    let createdNewAuthUser = false
    
    // If no auth_user_id provided, we need to create a new auth user
    if (!authUserId) {
      console.log('🆕 Creating new auth user for tenant:', {
        tenantId,
        email: validated.email,
        role: validated.role,
        adminId: context.userId
      })
      
      // Check if email already exists in auth
      const { data: { users: existingUsers } } = await supabase.auth.admin.listUsers()
      const existingUser = existingUsers?.find(u => u.email?.toLowerCase() === validated.email.toLowerCase())
      
      if (existingUser) {
        return NextResponse.json(
          { error: 'A user with this email already exists. Use "Assign Existing User" to add them to this tenant.' },
          { status: 409 }
        )
      }
      
      // Generate password if not provided
      const password = validated.password || Math.random().toString(36).slice(-12) + 'A1!'
      const shouldSendInvite = validated.send_invite && !validated.password
      
      // Create auth user
      const { data: newAuthUser, error: authError } = await supabase.auth.admin.createUser({
        email: validated.email,
        password,
        email_confirm: true,
        user_metadata: {
          name: validated.full_name || '',
          full_name: validated.full_name || '',
          avatar_url: validated.avatar_url || null
        }
      })
      
      if (authError || !newAuthUser.user) {
        console.error('❌ Error creating auth user:', authError)
        return NextResponse.json(
          { error: 'Failed to create user account', details: authError?.message },
          { status: 400 }
        )
      }
      
      authUserId = newAuthUser.user.id
      createdNewAuthUser = true
      
      console.log('✅ Created auth user:', { authUserId, email: validated.email })
      
      // Send password reset email if no password was provided
      if (shouldSendInvite) {
        try {
          await supabase.auth.resetPasswordForEmail(validated.email, {
            redirectTo: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/auth/reset-password`
          })
          console.log('📧 Sent password reset email to:', validated.email)
        } catch (emailError) {
          console.error('⚠️ Failed to send password reset email:', emailError)
          // Don't fail the request, just log the error
        }
      }
    } else {
      console.log('➕ Assigning existing user to tenant:', {
        tenantId,
        authUserId,
        email: validated.email,
        role: validated.role,
        adminId: context.userId
      })
    }
    
    // Prepare user data for tenant creation
    const userData = {
      auth_user_id: authUserId,
      email: validated.email,
      full_name: validated.full_name || '',
      phone: validated.phone || null,
      role: validated.role,
      team_id: validated.team_id || null,
      avatar_url: validated.avatar_url || null,
      is_active: validated.is_active,
      district_id: validated.district_id || null  // NEW: Services district
    }
    
    // Call the database function to create tenant user
    const { data, error } = await supabase.rpc('admin_create_tenant_user', {
      tenant_id_param: tenantId,
      user_data: userData as Record<string, unknown>,
    })
    
    if (error) {
      console.error('❌ Error creating tenant user:', error)
      
      // Cleanup: Delete auth user if we created one
      if (createdNewAuthUser && authUserId) {
        await supabase.auth.admin.deleteUser(authUserId)
        console.log('🗑️ Cleaned up auth user after tenant user creation failure')
      }
      
      return NextResponse.json(
        { error: 'Failed to create user', details: error.message },
        { status: 500 }
      )
    }
    
    if (!data || !data.success) {
      // Cleanup: Delete auth user if we created one
      if (createdNewAuthUser && authUserId) {
        await supabase.auth.admin.deleteUser(authUserId)
        console.log('🗑️ Cleaned up auth user after tenant user creation failure')
      }
      
      const statusCode = data?.error?.includes('already exists') ? 409 : 400
      return NextResponse.json(
        { error: data?.error || 'Failed to create user' },
        { status: statusCode }
      )
    }
    
    // NEW: If user was created with a team_id, also add to team_members junction table
    // Only for agent/manager roles — customers don't belong in team_members
    const isTeamRole = validated.role === 'support_agent' || validated.role === 'support_manager'
    if (data?.success && validated.team_id && isTeamRole) {
      const { data: addResult, error: addError } = await supabase.rpc('admin_add_team_member', {
        tenant_id_param: tenantId,
        team_id_param: validated.team_id,
        user_id_param: data.user?.id,
        role_in_team_param: validated.role === 'support_manager' ? 'manager' : 'agent'
      })

      if (addError) {
        console.error('❌ Error adding user to team_members junction table:', addError)
        // Don't fail the request, just log the error
      } else if (addResult?.success) {
        console.log('✅ User added to team_members junction table:', {
          user_id: data.user?.id,
          team_id: validated.team_id,
          role_in_team: validated.role === 'support_manager' ? 'manager' : 'agent'
        })
      }
    }

    console.log('✅ Created tenant user:', {
      userId: data.user?.id,
      email: validated.email,
      createdNewAuthUser
    })
    
    return NextResponse.json({
      ...data,
      created_new_auth_user: createdNewAuthUser
    }, { status: 201 })
    
  } catch (error) {
    console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/users:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request body', details: error.errors },
        { status: 400 }
      )
    }
    
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: 'Invalid JSON in request body' },
        { status: 400 }
      )
    }
    
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}),
{ logAccess: true }
)
