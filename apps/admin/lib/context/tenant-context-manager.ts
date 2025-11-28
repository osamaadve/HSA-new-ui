/**
 * Tenant Context Manager
 * 
 * Manages tenant context for the application, ensuring proper
 * data isolation and security in multi-tenant operations.
 */

import { createClient } from '@supabase/supabase-js'
import {
  TenantContext,
  SetContextOptions,
  ContextValidationResult,
  ContextManagerConfig,
  ContextNotSetError,
  ContextValidationError,
  UnauthorizedTenantAccessError,
  UserRole
} from './tenant-context-types'

class TenantContextManager {
  private context: TenantContext | null = null
  private config: ContextManagerConfig

  constructor(config: ContextManagerConfig = {}) {
    this.config = {
      enableAuditLog: true,
      autoValidate: true,
      throwOnInvalid: true,
      ...config
    }
  }

  /**
   * Set the tenant context
   */
  async setContext(options: SetContextOptions): Promise<TenantContext> {
    const { tenantId, userId, userRole, validate = this.config.autoValidate } = options

    // Validate if required
    if (validate) {
      const validation = await this.validateContext(tenantId, userId)
      if (!validation.isValid) {
        const error = new ContextValidationError(
          'Context validation failed',
          validation.errors
        )
        if (this.config.throwOnInvalid) {
          throw error
        }
        console.error('Context validation failed:', validation.errors)
      }
    }

    // Create context object
    const context: TenantContext = {
      tenantId,
      userId,
      userRole,
      isActive: true,
      setAt: new Date()
    }

    // Store in memory
    this.context = context

    // Set in database session (if using Supabase)
    await this.setDatabaseContext(tenantId, userId, userRole)

    // Log if enabled
    if (this.config.enableAuditLog) {
      await this.logContextAction('set', context)
    }

    return context
  }

  /**
   * Get the current tenant context
   */
  getContext(): TenantContext | null {
    return this.context
  }

  /**
   * Get current tenant ID
   */
  getTenantId(): string {
    if (!this.context) {
      throw new ContextNotSetError()
    }
    return this.context.tenantId
  }

  /**
   * Get current user ID
   */
  getUserId(): string | undefined {
    return this.context?.userId
  }

  /**
   * Get current user role
   */
  getUserRole(): UserRole | undefined {
    return this.context?.userRole
  }

  /**
   * Check if context is set
   */
  isContextSet(): boolean {
    return this.context !== null
  }

  /**
   * Clear the tenant context
   */
  async clearContext(): Promise<void> {
    if (this.context && this.config.enableAuditLog) {
      await this.logContextAction('clear', this.context)
    }

    this.context = null

    // Clear database session
    await this.clearDatabaseContext()
  }

  /**
   * Validate tenant context
   */
  async validateContext(
    tenantId: string,
    userId?: string
  ): Promise<ContextValidationResult> {
    const errors: string[] = []

    try {
      // Create Supabase client
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      // Check if tenant exists and is active
      const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .select('id, name, slug, is_active')
        .eq('id', tenantId)
        .single()

      if (tenantError || !tenant) {
        errors.push(`Tenant ${tenantId} not found`)
      } else if (!tenant.is_active) {
        errors.push(`Tenant ${tenantId} is not active`)
      }

      // If user provided, check access
      if (userId) {
        const { data: mapping, error: mappingError } = await supabase
          .from('user_tenant_mapping')
          .select('*')
          .eq('user_id', userId)
          .eq('tenant_id', tenantId)
          .eq('is_active', true)
          .single()

        if (mappingError || !mapping) {
          errors.push(`User ${userId} does not have access to tenant ${tenantId}`)
        }
      }

      if (errors.length > 0) {
        return {
          isValid: false,
          errors
        }
      }

      return {
        isValid: true,
        context: {
          tenantId,
          userId,
          tenantName: tenant?.name,
          tenantSlug: tenant?.slug,
          isActive: true,
          setAt: new Date()
        }
      }
    } catch (error) {
      errors.push(`Validation error: ${error instanceof Error ? error.message : 'Unknown error'}`)
      return {
        isValid: false,
        errors
      }
    }
  }

  /**
   * Set context in database session
   */
  private async setDatabaseContext(
    tenantId: string,
    userId?: string,
    userRole?: UserRole
  ): Promise<void> {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      // Call the PostgreSQL function to set context
      const { error } = await supabase.rpc('set_tenant_context', {
        tenant_id_param: tenantId,
        user_id_param: userId || null,
        user_role_param: userRole || null
      })

      if (error) {
        console.error('Failed to set database context:', error)
      }
    } catch (error) {
      console.error('Error setting database context:', error)
    }
  }

  /**
   * Clear context in database session
   */
  private async clearDatabaseContext(): Promise<void> {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      await supabase.rpc('clear_tenant_context')
    } catch (error) {
      console.error('Error clearing database context:', error)
    }
  }

  /**
   * Log context action for auditing
   */
  private async logContextAction(
    action: 'set' | 'clear' | 'validate',
    context: TenantContext
  ): Promise<void> {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      await supabase.rpc('log_context_action', {
        action_param: action
      })
    } catch (error) {
      // Don't throw on logging errors
      console.warn('Failed to log context action:', error)
    }
  }

  /**
   * Ensure context is set for a user
   * Automatically looks up and sets the user's primary tenant
   */
  async ensureContext(userId: string): Promise<TenantContext> {
    // If context already set, return it
    if (this.isContextSet()) {
      return this.getContext()!
    }

    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      // Get user's primary tenant mapping
      const { data: mapping, error } = await supabase
        .from('user_tenant_mapping')
        .select('tenant_id, role')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .single()

      if (error || !mapping) {
        throw new Error(`No active tenant found for user ${userId}`)
      }

      // Set context
      return await this.setContext({
        tenantId: mapping.tenant_id,
        userId,
        userRole: mapping.role as UserRole,
        validate: true
      })
    } catch (error) {
      throw new Error(
        `Failed to ensure context: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * Create a scoped context manager for a specific tenant
   * Useful for background jobs or migrations
   */
  static async createScoped(
    tenantId: string,
    userId?: string,
    userRole?: UserRole
  ): Promise<TenantContextManager> {
    const manager = new TenantContextManager()
    await manager.setContext({ tenantId, userId, userRole })
    return manager
  }
}

// Export singleton instance
export const tenantContextManager = new TenantContextManager()

// Export class for creating scoped instances
export { TenantContextManager }
