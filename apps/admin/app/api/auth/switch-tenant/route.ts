import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { getAuthService } from '@/lib/auth'

interface SwitchTenantRequest {
  tenantId: string
}

interface UserTenantMapping {
  tenant_role: string
  is_active: boolean
  created_at: string
  tenant: {
    id: string
    name: string
    schema_name: string
    subdomain: string
    status: string
    mode: string
    subscription_tier: string
    settings: any
    created_at: string
  }[]
}

/**
 * POST /api/auth/switch-tenant
 * Switch user's active tenant context and refresh JWT claims
 */
export async function POST(request: NextRequest) {
  try {
    const body: SwitchTenantRequest = await request.json()
    
    if (!body.tenantId) {
      return NextResponse.json(
        { error: 'Tenant ID is required' },
        { status: 400 }
      )
    }

    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    // Get current session
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    // Verify the user has access to the requested tenant
    const { data: userTenantMapping, error: mappingError } = await supabase
      .from('user_tenant_mappings')
      .select(`
        *,
        tenant:tenants!inner(
          id,
          name,
          schema_name,
          status,
          mode,
          subscription_tier
        )
      `)
      .eq('auth_user_id', user.id)
      .eq('tenant_id', body.tenantId)
      .eq('is_active', true)
      .single()

    if (mappingError || !userTenantMapping) {
      return NextResponse.json(
        { error: 'Access denied to the requested tenant' },
        { status: 403 }
      )
    }

    const tenant = userTenantMapping.tenant

    // Check if tenant is active
    if (tenant.status !== 'active') {
      return NextResponse.json(
        { error: 'The requested tenant is not active' },
        { status: 403 }
      )
    }

    try {
      // Update the user's JWT claims to reflect the new tenant context
      // This is done by updating the user's app_metadata in Supabase Auth
      const { error: updateError } = await supabase.auth.admin.updateUserById(
        user.id,
        {
          app_metadata: {
            tenant_id: tenant.id,
            tenant_name: tenant.name,
            tenant_subdomain: tenant.subdomain,
            schema_name: tenant.schema_name,
            tenant_mode: tenant.mode,
            tenant_role: userTenantMapping.tenant_role,
            subscription_tier: tenant.subscription_tier,
            tenant_status: tenant.status,
            tenant_verified: true,
            role_weight: getRoleWeight(userTenantMapping.tenant_role),
            last_context_switch: new Date().toISOString()
          }
        }
      )

      if (updateError) {
        console.error('Error updating user metadata:', updateError)
        return NextResponse.json(
          { error: 'Failed to update tenant context' },
          { status: 500 }
        )
      }

      // Set the tenant context for this session
      try {
        await supabase.rpc('set_tenant_context', {
          tenant_schema_name: tenant.schema_name
        })
      } catch (contextError) {
        console.error('Failed to set tenant context:', contextError)
        // Continue anyway - context will be set by subsequent API calls
      }

      // Log the tenant switch for auditing
      try {
        await supabase
          .from('audit_logs')
          .insert({
            tenant_id: tenant.id,
            schema_name: tenant.schema_name,
            action: 'tenant_context_switched',
            table_name: 'user_tenant_mappings',
            user_id: user.id,
            ip_address: request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       request.ip,
            changes: {
              from_tenant: null, // We could track the previous tenant if needed
              to_tenant: tenant.id,
              tenant_name: tenant.name,
              user_role: userTenantMapping.tenant_role,
              timestamp: new Date().toISOString()
            }
          })
      } catch (auditError) {
        console.error('Audit log error:', auditError)
        // Don't fail the request for audit logging issues
      }

      return NextResponse.json({
        success: true,
        message: 'Tenant context switched successfully',
        tenant: {
          id: tenant.id,
          name: tenant.name,
          schema_name: tenant.schema_name,
          mode: tenant.mode,
          subscription_tier: tenant.subscription_tier,
          status: tenant.status
        },
        userRole: userTenantMapping.tenant_role,
        // Instruct client to refresh the JWT token
        requiresTokenRefresh: true
      })

    } catch (error) {
      console.error('Error during tenant switch:', error)
      return NextResponse.json(
        { error: 'Failed to switch tenant context' },
        { status: 500 }
      )
    }

  } catch (error) {
    console.error('Switch tenant error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/auth/switch-tenant/available
 * Get list of tenants the user can switch to
 */
export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    // Get current session
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    // Get all tenants the user has access to
    const { data: userTenants, error }: { data: UserTenantMapping[] | null, error: any } = await supabase
      .from('user_tenant_mappings')
      .select(`
        tenant_role,
        is_active,
        created_at,
        tenant:tenants!inner(
          id,
          name,
          schema_name,
          subdomain,
          status,
          mode,
          subscription_tier,
          settings,
          created_at
        )
      `)
      .eq('auth_user_id', user.id)
      .eq('is_active', true)
      .eq('tenant.status', 'active')
      .order('tenant(name)')

    if (error) {
      console.error('Error fetching user tenants:', error)
      return NextResponse.json(
        { error: 'Failed to fetch available tenants' },
        { status: 500 }
      )
    }

    const availableTenants = (userTenants || []).map(mapping => {
      const tenantInfo = mapping.tenant[0] // Get first (and should be only) tenant
      return {
        id: tenantInfo?.id,
        name: tenantInfo?.name,
        subdomain: tenantInfo?.subdomain,
        mode: tenantInfo?.mode,
        subscriptionTier: tenantInfo?.subscription_tier,
        userRole: mapping.tenant_role,
        joinedAt: mapping.created_at,
        branding: tenantInfo?.settings?.branding || null
      }
    })

    return NextResponse.json({
      tenants: availableTenants,
      total: availableTenants.length
    })

  } catch (error) {
    console.error('Get available tenants error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred' },
      { status: 500 }
    )
  }
}

/**
 * Helper function to get role weight
 */
function getRoleWeight(role: string): number {
  const roleHierarchy: Record<string, number> = {
    system_admin: 4,
    support_manager: 3,
    support_agent: 2,
    customer: 1
  }
  return roleHierarchy[role] || 1
}
