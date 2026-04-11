import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Users API using Database Functions
// =====================================================
// Uses: list_tenant_users(), create_tenant_user(), etc.
// Benefits: Audit logging, validation, schema isolation
// =====================================================

// GET /api/users - List users with filtering and pagination (managers and above)
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    const search = searchParams.get('search')
    const role = searchParams.get('role')
    const status = searchParams.get('status')
    const team = searchParams.get('team')
    const district = searchParams.get('district')  // NEW: district filter
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // For system admins, we need to handle cross-tenant queries differently
    if (context.userRole === 'system_admin' && !context.tenantId) {
      return NextResponse.json(
        {
          data: [],
          totalCount: 0,
          page,
          totalPages: 0,
          message: 'System admin cross-tenant user listing not yet implemented'
        },
        { status: 200 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('list_tenant_users', {
      p_tenant_id: context.tenantId,
      p_filters: {
        search: search || null,
        role: role || null,
        status: status || null,
        team_id: team || null,
        district_id: district || null,  // NEW: district filter
        sortBy,
        sortOrder
      },
      p_pagination: {
        page,
        limit
      }
    })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch users' },
        { status: 500 }
      )
    }

    const users = data || []
    const total = users.length > 0 ? users[0].total_count : 0
    const hasMore = (page * limit) < total

    return NextResponse.json({
      data: users.map(({ ...user }: { total_count: number;[key: string]: unknown }) => user),
      meta: {
        total,
        page,
        limit,
        hasMore,
        totalPages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// POST /api/users - Create new user (managers and above)
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const {
      email,
      name,
      role = 'customer',
      team_id,
      district_id,  // NEW: Services district
      password,
      phone,
      settings = {}
    } = body

    // Validation
    if (!email || !name) {
      return NextResponse.json(
        { error: 'Email and name are required' },
        { status: 400 }
      )
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      )
    }

    // Role validation - managers can't create admins
    if (context.userRole === 'support_manager' && role === 'system_admin') {
      return NextResponse.json(
        { error: 'Cannot create admin users' },
        { status: 403 }
      )
    }

    // Team validation for agent/manager roles
    if (['support_agent', 'support_manager'].includes(role) && !team_id) {
      return NextResponse.json(
        { error: 'Team is required for support staff' },
        { status: 400 }
      )
    }

    // Call RPC function to create user
    const { data, error } = await supabase.rpc('create_tenant_user', {
      p_tenant_id: context.tenantId,
      p_user_data: {
        email: email.toLowerCase(),
        name: name.trim(),
        role,
        team_id: team_id || null,
        district_id: district_id || null,  // NEW: Services district
        phone: phone || null,
        settings: {
          ...settings,
          created_by: context.userId,
          password_reset_required: !password
        }
      },
      p_creator_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      // Handle specific errors
      if (error.message?.includes('already exists')) {
        return NextResponse.json(
          { error: 'Email already exists' },
          { status: 409 }
        )
      }
      if (error.message?.includes('Invalid email')) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 }
        )
      }
      // Handle duplicate manager trigger error
      if (error.message?.includes('هذا الفريق لديه مدير بالفعل')) {
        return NextResponse.json(
          {
            error: error.message,
            hint: 'يمكنك إلغاء تفعيل المدير الحالي أولاً أو اختيار فريق آخر'
          },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to create user' },
        { status: 500 }
      )
    }

    // Create auth user after database record (for better error handling)
    const { error: authError } = await supabase.auth.admin.createUser({
      email: email.toLowerCase(),
      password: password || Math.random().toString(36).slice(-12),
      email_confirm: true,
      user_metadata: { name, role }
    })

    if (authError) {
      console.warn('Auth user creation failed, but database user exists:', authError)
      // User is in database but not in auth - they can be invited later
    }

    // Send welcome notification
    try {
      await supabase.functions.invoke('notifications', {
        body: {
          type: 'custom',
          recipients: [data.id],
          subject: `Welcome to ${process.env.NEXT_PUBLIC_APP_NAME || 'Enova Platform'}`,
          content: `Hello ${name}, your account has been created. ${!password ? 'Please check your email for password reset instructions.' : ''}`,
          channels: ['email'],
          priority: 'medium'
        }
      })
    } catch (notificationError) {
      console.warn('Welcome notification failed:', notificationError)
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_USER_CREATE,
      tableName: 'users',
      recordId: data?.id,
      changes: { role: context.userRole, status: 'success', created_role: role, email: email.toLowerCase() },
    })

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/users - Bulk update users (managers and above)
export const PATCH = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { user_ids, updates } = body

    if (!user_ids || !Array.isArray(user_ids) || user_ids.length === 0) {
      return NextResponse.json(
        { error: 'user_ids array is required' },
        { status: 400 }
      )
    }

    if (!updates || Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'updates object is required' },
        { status: 400 }
      )
    }

    // Validate updates
    const allowedFields = ['name', 'role', 'status', 'team_id', 'district_id', 'phone', 'settings']  // Added district_id
    const validUpdates: Record<string, unknown> = {}

    Object.keys(updates).forEach(key => {
      if (allowedFields.includes(key)) {
        validUpdates[key] = updates[key]
      }
    })

    if (Object.keys(validUpdates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      )
    }

    // Update each user using RPC
    const results = await Promise.all(
      user_ids.map(async (userId) => {
        const { data, error } = await supabase.rpc('update_tenant_user', {
          p_tenant_id: context.tenantId,
          p_user_id: userId,
          p_updates: validUpdates,
          p_updater_id: context.userId
        })
        return { userId, data, error }
      })
    )

    // Check for errors
    const errors = results.filter(r => r.error)
    if (errors.length > 0) {
      console.error('Some updates failed:', errors)
      return NextResponse.json(
        {
          error: 'Some users failed to update',
          details: errors.map(e => ({ userId: e.userId, error: e.error?.message || 'Unknown error' }))
        },
        { status: 500 }
      )
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_USER_BULK_UPDATE,
      tableName: 'users',
      changes: { role: context.userRole, status: 'success', user_ids, updated_fields: Object.keys(validUpdates) },
    })

    return NextResponse.json({
      data: results.map(r => r.data),
      message: `Updated ${results.length} users`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
