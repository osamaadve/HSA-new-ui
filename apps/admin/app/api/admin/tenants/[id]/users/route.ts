import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for user creation
const createUserSchema = z.object({
  auth_user_id: z.string().uuid('Invalid auth user ID'),
  email: z.string().email('Invalid email address'),
  full_name: z.string().min(1, 'Full name is required').max(255).optional(),
  role: z.enum(['customer', 'support_agent', 'support_manager'], {
    errorMap: () => ({ message: 'Role must be customer, support_agent, or support_manager' })
  }).default('customer'),
  team_id: z.string().uuid('Invalid team ID').optional().nullable(),
  avatar_url: z.string().url('Invalid avatar URL').optional().nullable(),
  is_active: z.boolean().default(true),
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
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
  try {
    const tenantId = params.id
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
})

/**
 * POST /api/admin/tenants/[id]/users
 * Create a new user in tenant's isolated schema and link to public.user_tenant_mapping
 * 
 * Body:
 * - auth_user_id: string (UUID from auth.users)
 * - email: string
 * - full_name: string (optional)
 * - role: customer|support_agent|support_manager (NOT system_admin - tenant users only)
 * - team_id: string UUID (optional)
 * - avatar_url: string URL (optional)
 * - is_active: boolean (default true)
 */
export const POST = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
  try {
    const tenantId = params.id
    const body = await request.json()
    
    // Validate request body
    const validated = createUserSchema.parse(body)
    
    console.log('➕ Creating tenant user:', {
      tenantId,
      email: validated.email,
      role: validated.role,
      adminId: context.userId
    })
    
    const supabase = createSupabaseAdminClient()
    
    // Call the database function
    const { data, error } = await supabase.rpc('admin_create_tenant_user', {
      tenant_id_param: tenantId,
      user_data: validated as any,
    })
    
    if (error) {
      console.error('❌ Error creating tenant user:', error)
      return NextResponse.json(
        { error: 'Failed to create user', details: error.message },
        { status: 500 }
      )
    }
    
    if (!data || !data.success) {
      const statusCode = data?.error?.includes('already exists') ? 409 : 400
      return NextResponse.json(
        { error: data?.error || 'Failed to create user' },
        { status: statusCode }
      )
    }
    
    console.log('✅ Created tenant user:', {
      userId: data.user?.id,
      email: validated.email
    })
    
    return NextResponse.json(data, { status: 201 })
    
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
})
