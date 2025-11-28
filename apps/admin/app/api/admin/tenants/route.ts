import { NextRequest, NextResponse } from 'next/server'
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { withSecurity } from '@/lib/security/api-helpers'
import { z } from 'zod'

// Types
interface TenantCreationRequest {
  name: string
  subdomain: string
  plan: 'starter' | 'professional' | 'enterprise'
  owner_email: string
  owner_name: string
  company_size?: string
  industry?: string
}

interface TenantProvisioningResult {
  success: boolean
  tenant: {
    id: string
    name: string
    subdomain: string
    schema_name: string
    status: string
  } | null
  owner_user_id?: string
  error?: string
  provisioning_time_ms?: number
}

// Validation schemas
const createTenantSchema = z.object({
  name: z.string().min(2).max(100),
  subdomain: z.string().min(3).max(50).regex(/^[a-z0-9-]+$/),
  plan: z.enum(['starter', 'professional', 'enterprise']),
  owner_email: z.string().email(),
  owner_name: z.string().min(2).max(100),
  company_size: z.string().optional(),
  industry: z.string().optional(),
})

/**
 * GET /api/admin/tenants
 * List all tenants with filtering and pagination
 */
async function GET(request: NextRequest) {
  try {
    const supabase = createServerComponentClient({ cookies })
    
    // Get query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '10'), 50)
    const search = searchParams.get('search') || ''
    const status = searchParams.get('status') || ''
    const plan = searchParams.get('plan') || ''
    
    const offset = (page - 1) * limit

    // Build query
    let query = supabase
      .from('tenants')
      .select(`
        id,
        name,
        subdomain,
        plan,
        status,
        schema_name,
        created_at,
        updated_at,
        settings,
        user_tenant_mapping!inner(
          role,
          is_active,
          auth.users(
            id,
            email,
            raw_user_meta_data
          )
        )
      `)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    // Apply filters
    if (search) {
      query = query.or(`name.ilike.%${search}%,subdomain.ilike.%${search}%`)
    }
    if (status) {
      query = query.eq('status', status)
    }
    if (plan) {
      query = query.eq('plan', plan)
    }

    const { data: tenants, error, count } = await query

    if (error) {
      console.error('Error fetching tenants:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tenants' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      tenants: tenants || [],
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit)
      },
      filters: {
        search,
        status,
        plan
      }
    })

  } catch (error) {
    console.error('Tenant list error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/admin/tenants
 * Create a new tenant with complete provisioning
 */
async function POST(request: NextRequest) {
  const startTime = Date.now()
  
  try {
    const supabase = createServerComponentClient({ cookies })
    
    // Parse and validate request body
    const body = await request.json()
    const validatedData = createTenantSchema.parse(body)
    
    // Check authentication and permissions
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Verify user has system_admin role
    const { data: userMapping } = await supabase
      .from('user_tenant_mapping')
      .select('role')
      .eq('user_id', user.id)
      .eq('role', 'system_admin')
      .single()

    if (!userMapping) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

    // Check if subdomain is available
    const { data: existingTenant } = await supabase
      .from('tenants')
      .select('id')
      .eq('subdomain', validatedData.subdomain)
      .single()

    if (existingTenant) {
      return NextResponse.json(
        { error: 'Subdomain already exists' },
        { status: 409 }
      )
    }

    // Check if owner email already exists in auth
    let ownerUserId: string | undefined = undefined
    const existingUserResponse = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000 // Get all users to search by email
    })
    
    const existingUser = existingUserResponse.data.users?.find(
      u => u.email === validatedData.owner_email
    ) || null
    
    if (existingUser) {
      ownerUserId = existingUser.id
    } else {
      // Create new auth user for tenant owner
      const { data: newUser, error: createUserError } = await supabase.auth.admin.createUser({
        email: validatedData.owner_email,
        user_metadata: {
          name: validatedData.owner_name,
          role: 'support_manager'
        },
        email_confirm: true
      })

      if (createUserError || !newUser.user) {
        console.error('Error creating owner user:', createUserError)
        return NextResponse.json(
          { error: 'Failed to create tenant owner' },
          { status: 500 }
        )
      }

      ownerUserId = newUser.user.id
    }

    // Call provisioning function
    const { data: result, error } = await supabase
      .rpc('create_tenant_with_schema', {
        tenant_name_param: validatedData.name,
        tenant_subdomain_param: validatedData.subdomain,
        owner_user_id_param: ownerUserId,
        owner_email_param: validatedData.owner_email,
        owner_name_param: validatedData.owner_name,
        tenant_plan_param: validatedData.plan,
        company_size_param: validatedData.company_size,
        industry_param: validatedData.industry
      })

    if (error || !result?.success) {
      console.error('Tenant provisioning failed:', error, result)
      
      // Cleanup: Delete auth user if we created one
      if (!existingUser && ownerUserId) {
        await supabase.auth.admin.deleteUser(ownerUserId)
      }
      
      return NextResponse.json(
        { 
          error: 'Tenant provisioning failed',
          details: result?.error || error?.message
        },
        { status: 500 }
      )
    }

    const endTime = Date.now()
    const provisioningTimeMs = endTime - startTime

    // Return success response
    const response: TenantProvisioningResult = {
      success: true,
      tenant: result.tenant,
      owner_user_id: ownerUserId,
      provisioning_time_ms: provisioningTimeMs
    }

    // Log successful provisioning
    await supabase
      .from('audit_logs')
      .insert({
        user_id: user.id,
        action: 'tenant_created',
        resource_type: 'tenant',
        resource_id: result.tenant.id,
        metadata: {
          tenant_name: validatedData.name,
          subdomain: validatedData.subdomain,
          provisioning_time_ms: provisioningTimeMs,
          owner_email: validatedData.owner_email
        }
      })

    return NextResponse.json(response, { status: 201 })

  } catch (error) {
    const endTime = Date.now()
    const errorTimeMs = endTime - startTime
    
    console.error('Tenant creation error:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { 
          error: 'Validation failed',
          details: error.errors
        },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { 
        error: 'Failed to create tenant',
        provisioning_time_ms: errorTimeMs
      },
      { status: 500 }
    )
  }
}

// Apply security middleware and export handlers
const securedGET = withSecurity(GET)
const securedPOST = withSecurity(POST)

export { securedGET as GET, securedPOST as POST }
