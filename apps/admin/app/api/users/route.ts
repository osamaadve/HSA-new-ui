import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { getAuthService } from '@/lib/auth'

// GET /api/users - List users with filtering and pagination
export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Check permissions - only managers and admins can list users
    if (!['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const offset = (page - 1) * limit

    const search = searchParams.get('search')
    const role = searchParams.get('role')
    const status = searchParams.get('status')
    const team = searchParams.get('team')
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // Build query
    let query = supabase
      .from('users')
      .select(`
        id, name, email, role, status, avatar_url, phone, last_login, 
        login_attempts, created_at, updated_at,
        team:teams(id, name),
        _count_tickets:tickets!tickets_assignee_id_fkey(count),
        _count_customer_tickets:tickets!tickets_customer_id_fkey(count)
      `, { count: 'exact' })

    // Apply filters
    if (search) {
      query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`)
    }

    if (role) {
      const roles = role.split(',')
      query = query.in('role', roles)
    }

    if (status) {
      const statuses = status.split(',')
      query = query.in('status', statuses)
    }

    if (team) {
      query = query.eq('team_id', team)
    }

    // Apply sorting
    const ascending = sortOrder === 'asc'
    query = query.order(sortBy, { ascending })

    // Apply pagination
    query = query.range(offset, offset + limit - 1)

    const { data: users, error, count } = await query

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch users' },
        { status: 500 }
      )
    }

    const hasMore = count ? (offset + limit) < count : false

    return NextResponse.json({
      data: users,
      meta: {
        total: count || 0,
        page,
        limit,
        hasMore,
        totalPages: count ? Math.ceil(count / limit) : 0
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST /api/users - Create new user
export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Check permissions
    if (!['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const {
      email,
      name,
      role = 'customer',
      team_id,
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
    if (user.role === 'support_manager' && role === 'system_admin') {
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

    // Check if email already exists
    const { data: existingUser } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', email.toLowerCase())
      .single()

    if (existingUser) {
      return NextResponse.json(
        { error: 'Email already exists' },
        { status: 409 }
      )
    }

    // Create auth user first
    const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
      email: email.toLowerCase(),
      password: password || Math.random().toString(36).slice(-12),
      email_confirm: true,
      user_metadata: { name, role }
    })

    if (authError || !authUser.user) {
      console.error('Auth error:', authError)
      return NextResponse.json(
        { error: 'Failed to create authentication user' },
        { status: 500 }
      )
    }

    // Create user record
    const userData = {
      id: authUser.user.id,
      email: email.toLowerCase(),
      name: name.trim(),
      role,
      team_id: team_id || null,
      phone: phone || null,
      status: 'active',
      settings: {
        ...settings,
        created_by: user.id,
        password_reset_required: !password
      }
    }

    const { data: newUser, error: userError } = await supabase
      .from('users')
      .insert(userData)
      .select(`
        id, name, email, role, status, avatar_url, phone, created_at,
        team:teams(id, name)
      `)
      .single()

    if (userError) {
      // Clean up auth user if database insert fails
      await supabase.auth.admin.deleteUser(authUser.user.id)
      console.error('Database error:', userError)
      return NextResponse.json(
        { error: 'Failed to create user record' },
        { status: 500 }
      )
    }

    // Send welcome notification
    try {
      await supabase.functions.invoke('notifications', {
        body: {
          type: 'custom',
          recipients: [newUser.id],
          subject: `Welcome to ${process.env.NEXT_PUBLIC_APP_NAME || 'HSA System'}`,
          content: `Hello ${name}, your account has been created. ${!password ? 'Please check your email for password reset instructions.' : ''}`,
          channels: ['email'],
          priority: 'medium'
        }
      })
    } catch (notificationError) {
      console.warn('Welcome notification failed:', notificationError)
    }

    return NextResponse.json({ data: newUser }, { status: 201 })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PATCH /api/users - Bulk update users
export async function PATCH(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    if (!['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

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
    const allowedFields = ['name', 'role', 'status', 'team_id', 'phone', 'settings']
    const validUpdates: any = {}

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

    validUpdates.updated_at = new Date().toISOString()

    // Perform bulk update
    const { data: updatedUsers, error } = await supabase
      .from('users')
      .update(validUpdates)
      .in('id', user_ids)
      .select('id, name, email, role, status')

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to update users' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: updatedUsers,
      message: `Updated ${updatedUsers?.length || 0} users`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
