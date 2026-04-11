import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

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
  plan: z.string().min(1).max(50),
  owner_email: z.string().email(),
  owner_name: z.string().min(2).max(100),
  owner_password: z.string().min(6).max(100).optional(),
  company_size: z.string().optional(),
  industry: z.string().optional(),
  template_id: z.string().uuid().optional(),
})

/**
 * GET /api/admin/tenants
 * List all tenants with filtering and pagination (system admin only)
 * Requires: tenants.view permission
 */
export const GET = withPermissionCheck(
  'tenants.view',
  async (request, { admin, supabase }) => {
    try {
      // Get query parameters
      const { searchParams } = new URL(request.url)
      const page = parseInt(searchParams.get('page') || '1')
      const limit = Math.min(parseInt(searchParams.get('limit') || '10'), 50)
      const search = searchParams.get('search') || ''
      const status = searchParams.get('status') || ''
      const plan = searchParams.get('plan') || ''

      // Use database function for listing tenants
      const { data: result, error } = await supabase.rpc('list_tenants', {
        page_param: page,
        limit_param: limit,
        search_param: search || null,
        status_param: status || null,
        plan_param: plan || null,
        requesting_user_id: admin.auth_user_id,
        admin_tenant_ids: admin.assigned_tenant_ids
      })

      if (error) {
        console.error('Error fetching tenants:', error)
        return NextResponse.json(
          { error: 'Failed to fetch tenants' },
          { status: 500 }
        )
      }

      if (!result.success) {
        return NextResponse.json(
          { error: result.error || 'Failed to fetch tenants' },
          { status: 500 }
        )
      }

      return NextResponse.json({
        tenants: result.tenants || [],
        pagination: result.pagination,
        filters: result.filters
      })

    } catch (error) {
      console.error('Tenant list error:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * POST /api/admin/tenants
 * Create a new tenant with complete provisioning (system admin only)
 * Requires: tenants.create permission
 */
export const POST = withPermissionCheck(
  'tenants.create',
  async (request, { admin, supabase }) => {
    const startTime = Date.now()
    
    try {
      const adminSupabase = createSupabaseAdminClient() // For user creation operations
      
      // Parse and validate request body
      const body = await request.json()
      console.log('🔍 Received tenant creation data:', body)
      const validatedData = createTenantSchema.parse(body)
      console.log('✅ Validated tenant data:', validatedData)
      // User is automatically validated as system_admin by wrapper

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
      const existingUserResponse = await adminSupabase.auth.admin.listUsers({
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
        const createUserData: {
          email: string
          password?: string
          user_metadata: { name: string; role: string }
          email_confirm: true
        } = {
          email: validatedData.owner_email,
          user_metadata: {
            name: validatedData.owner_name,
            role: 'support_manager'
          },
          email_confirm: true
        }
        
        // Add password if provided
        if (validatedData.owner_password) {
          createUserData.password = validatedData.owner_password
        }
        
        const { data: newUser, error: createUserError } = await adminSupabase.auth.admin.createUser(createUserData)

        if (createUserError || !newUser.user) {
          console.error('Error creating owner user:', createUserError)
          return NextResponse.json(
            { error: 'Failed to create tenant owner' },
            { status: 500 }
          )
        }

        ownerUserId = newUser.user.id
      }

      // Call provisioning function with optional template_id
      const { data: result, error } = await supabase
        .rpc('create_tenant_with_schema', {
          tenant_name_param: validatedData.name,
          tenant_subdomain_param: validatedData.subdomain,
          owner_user_id_param: ownerUserId,
          owner_email_param: validatedData.owner_email,
          owner_name_param: validatedData.owner_name,
          tenant_plan_param: validatedData.plan,
          company_size_param: validatedData.company_size,
          industry_param: validatedData.industry,
          template_id_param: validatedData.template_id || null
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

      // Auto-assign tenant to creating admin (non-super admins only)
      // Super admins leave tenants unassigned for manual distribution
      if (admin.admin_level !== 'super_admin' && result.tenant?.id) {
        try {
          await supabase.rpc('assign_tenants_to_admin', {
            admin_id_param: admin.id,
            tenant_ids_param: [result.tenant.id],
            assigned_by_param: admin.id,
          })
        } catch (assignError) {
          // Don't fail tenant creation if auto-assign fails — log and continue
          console.error('Auto-assign tenant to admin failed:', assignError)
        }
      }

      const endTime = Date.now()
      const provisioningTimeMs = endTime - startTime

      // Return success response (audit logging is handled by create_tenant_with_schema function)
      const response: TenantProvisioningResult = {
        success: true,
        tenant: result.tenant,
        owner_user_id: ownerUserId,
        provisioning_time_ms: provisioningTimeMs
      }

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
  },
  { logAccess: true }
)
