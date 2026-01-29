/**
 * Tenant Provisioning Service
 * Handles automated tenant creation and management
 */

import { createServerComponentClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { z } from 'zod'

// Types
export interface TenantProvisioningRequest {
  name: string
  subdomain: string
  plan: 'starter' | 'professional' | 'enterprise'
  owner_email: string
  owner_name: string
  company_size?: string
  industry?: string
  template_id?: string
}

export interface TenantProvisioningResult {
  success: boolean
  tenant?: {
    id: string
    name: string
    subdomain: string
    schema_name: string
    plan: string
    status: string
    created_at: string
    provisioning_duration_ms: number
  }
  owner_mapping_created?: boolean
  audit_logged?: boolean
  error?: string
}

export interface TenantValidationResult {
  valid: boolean
  tenant?: any
  user_mappings?: number
  audit_logs?: number
  has_owner?: boolean
  has_audit_trail?: boolean
  fully_provisioned?: boolean
  error?: string
}

export interface TenantStatus {
  found: boolean
  tenant?: any
  owner?: any
  provisioning?: any
  error?: string
}

// Validation schemas
export const tenantProvisioningSchema = z.object({
  name: z.string().min(2).max(100),
  subdomain: z.string().min(3).max(50).regex(/^[a-z0-9-]+$/),
  plan: z.enum(['starter', 'professional', 'enterprise']),
  owner_email: z.string().email(),
  owner_name: z.string().min(2).max(100),
  company_size: z.string().optional(),
  industry: z.string().optional(),
  template_id: z.string().uuid().optional(),
})

/**
 * Tenant Provisioning Service Class
 */
export class TenantProvisioningService {
  private supabase

  constructor() {
    this.supabase = createServerComponentClient({ cookies })
  }

  /**
   * Create a new tenant with complete provisioning
   */
  async createTenant(request: TenantProvisioningRequest): Promise<TenantProvisioningResult> {
    const startTime = Date.now()
    
    try {
      // Validate input
      const validatedData = tenantProvisioningSchema.parse(request)
      
      // Check if subdomain is available
      const { data: existingTenant } = await this.supabase
        .from('tenants')
        .select('id')
        .eq('subdomain', validatedData.subdomain)
        .single()

      if (existingTenant) {
        return {
          success: false,
          error: 'Subdomain already exists'
        }
      }

      // Create or get owner user
      const ownerUserId = await this.getOrCreateOwnerUser(
        validatedData.owner_email,
        validatedData.owner_name
      )

      if (!ownerUserId) {
        return {
          success: false,
          error: 'Failed to create or find owner user'
        }
      }

      // Call provisioning function
      const { data: result, error } = await this.supabase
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
        return {
          success: false,
          error: result?.error || error?.message || 'Provisioning failed'
        }
      }

      return result as TenantProvisioningResult

    } catch (error) {
      console.error('Tenant creation error:', error)
      
      if (error instanceof z.ZodError) {
        return {
          success: false,
          error: `Validation failed: ${error.errors.map(e => e.message).join(', ')}`
        }
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      }
    }
  }

  /**
   * Validate tenant provisioning
   */
  async validateTenantProvisioning(tenantId: string): Promise<TenantValidationResult> {
    try {
      const { data: result, error } = await this.supabase
        .rpc('validate_tenant_provisioning', {
          tenant_id_param: tenantId
        })

      if (error) {
        console.error('Validation error:', error)
        return {
          valid: false,
          error: error.message
        }
      }

      return result as TenantValidationResult

    } catch (error) {
      console.error('Tenant validation error:', error)
      return {
        valid: false,
        error: error instanceof Error ? error.message : 'Validation failed'
      }
    }
  }

  /**
   * Get tenant provisioning status
   */
  async getTenantStatus(tenantId: string): Promise<TenantStatus> {
    try {
      const { data: result, error } = await this.supabase
        .rpc('get_tenant_provisioning_status', {
          tenant_id_param: tenantId
        })

      if (error) {
        console.error('Status check error:', error)
        return {
          found: false,
          error: error.message
        }
      }

      return result as TenantStatus

    } catch (error) {
      console.error('Tenant status error:', error)
      return {
        found: false,
        error: error instanceof Error ? error.message : 'Status check failed'
      }
    }
  }

  /**
   * Cleanup failed provisioning
   */
  async cleanupFailedProvisioning(
    tenantId?: string, 
    subdomain?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data: result, error } = await this.supabase
        .rpc('cleanup_failed_provisioning', {
          tenant_id_param: tenantId,
          subdomain_param: subdomain
        })

      if (error) {
        console.error('Cleanup error:', error)
        return {
          success: false,
          error: error.message
        }
      }

      return result

    } catch (error) {
      console.error('Cleanup failed:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Cleanup failed'
      }
    }
  }

  /**
   * List all tenants with filtering
   */
  async listTenants(options: {
    page?: number
    limit?: number
    search?: string
    status?: string
    plan?: string
  } = {}) {
    try {
      const page = options.page || 1
      const limit = Math.min(options.limit || 10, 50)
      const offset = (page - 1) * limit

      let query = this.supabase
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
          settings
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1)

      // Apply filters
      if (options.search) {
        query = query.or(`name.ilike.%${options.search}%,subdomain.ilike.%${options.search}%`)
      }
      if (options.status) {
        query = query.eq('status', options.status)
      }
      if (options.plan) {
        query = query.eq('plan', options.plan)
      }

      const { data: tenants, error, count } = await query

      if (error) {
        throw error
      }

      return {
        tenants: tenants || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      }

    } catch (error) {
      console.error('List tenants error:', error)
      throw error
    }
  }

  /**
   * Get or create owner user
   */
  private async getOrCreateOwnerUser(email: string, name: string): Promise<string | null> {
    try {
      // Check if user exists
      const existingUserResponse = await this.supabase.auth.admin.listUsers({
        page: 1,
        perPage: 1000
      })
      
      const existingUser = existingUserResponse.data.users?.find(
        u => u.email === email
      )

      if (existingUser) {
        return existingUser.id
      }

      // Create new user
      const { data: newUser, error } = await this.supabase.auth.admin.createUser({
        email,
        user_metadata: {
          name,
          role: 'support_manager'
        },
        email_confirm: true
      })

      if (error || !newUser.user) {
        console.error('Error creating user:', error)
        return null
      }

      return newUser.user.id

    } catch (error) {
      console.error('Get/create user error:', error)
      return null
    }
  }

  /**
   * Check subdomain availability
   */
  async checkSubdomainAvailability(subdomain: string): Promise<{
    available: boolean
    error?: string
  }> {
    try {
      // Validate subdomain format
      if (!/^[a-z0-9-]+$/.test(subdomain) || subdomain.length < 3) {
        return {
          available: false,
          error: 'Invalid subdomain format'
        }
      }

      const { data: existingTenant } = await this.supabase
        .from('tenants')
        .select('id')
        .eq('subdomain', subdomain)
        .single()

      return {
        available: !existingTenant
      }

    } catch (error) {
      console.error('Subdomain check error:', error)
      return {
        available: false,
        error: 'Failed to check availability'
      }
    }
  }

  /**
   * Get tenant metrics
   */
  async getTenantMetrics(): Promise<{
    total: number
    by_status: Record<string, number>
    by_plan: Record<string, number>
    recent_creations: number
  }> {
    try {
      // Get total count and status breakdown
      const { data: statusData, error: statusError } = await this.supabase
        .from('tenants')
        .select('status, plan, created_at')

      if (statusError) {
        throw statusError
      }

      const total = statusData?.length || 0
      const by_status: Record<string, number> = {}
      const by_plan: Record<string, number> = {}
      let recent_creations = 0

      const oneDayAgo = new Date()
      oneDayAgo.setDate(oneDayAgo.getDate() - 1)

      statusData?.forEach(tenant => {
        // Count by status
        by_status[tenant.status] = (by_status[tenant.status] || 0) + 1
        
        // Count by plan
        by_plan[tenant.plan] = (by_plan[tenant.plan] || 0) + 1
        
        // Count recent creations
        if (new Date(tenant.created_at) > oneDayAgo) {
          recent_creations++
        }
      })

      return {
        total,
        by_status,
        by_plan,
        recent_creations
      }

    } catch (error) {
      console.error('Metrics error:', error)
      return {
        total: 0,
        by_status: {},
        by_plan: {},
        recent_creations: 0
      }
    }
  }
}

// Export singleton instance
export const tenantProvisioningService = new TenantProvisioningService()
