/**
 * Schema-Based Tenant Context Manager
 * 
 * Manages tenant context using PostgreSQL schema isolation.
 * Compatible with Phase 1 (RLS fallback) and Phase 2 (true schema isolation).
 */

import { createClient } from '@supabase/supabase-js'
import {
  SchemaContext,
  SetSchemaContextOptions,
  SchemaContextValidationResult,
  SchemaContextManagerConfig,
  ContextNotSetError,
  ContextValidationError,
  UnauthorizedTenantAccessError,
  InvalidSchemaNameError,
  UserRole,
  SetSchemaContextParams
} from './schema-context-types'

class SchemaContextManager {
  private context: SchemaContext | null = null
  private config: SchemaContextManagerConfig

  constructor(config: SchemaContextManagerConfig = {}) {
    this.config = {
      enableAuditLog: true,
      autoValidate: true,
      throwOnInvalid: true,
      phaseMode: 'phase1', // Default to Phase 1 (will auto-detect)
      ...config
    }
  }

  /**
   * Set the schema-based tenant context
   */
  async setSchemaContext(options: SetSchemaContextOptions): Promise<SchemaContext> {
    const { tenantId, schemaName, userId, userRole, validate = this.config.autoValidate } = options

    // Validate schema name format
    if (!this.isValidSchemaName(schemaName)) {
      throw new InvalidSchemaNameError(schemaName)
    }

    // Validate if required
    if (validate) {
      const validation = await this.validateContext(tenantId, schemaName, userId)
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
    const context: SchemaContext = {
      tenantId,
      schemaName,
      userId,
      userRole,
      isActive: true,
      setAt: new Date()
    }

    // Store in memory
    this.context = context

    // Set in database session (schema switching)
    await this.setDatabaseContext(tenantId, schemaName, userId, userRole)

    return context
  }

  /**
   * Get the current schema context
   */
  getContext(): SchemaContext | null {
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
   * Get current schema name
   */
  getSchemaName(): string {
    if (!this.context) {
      throw new ContextNotSetError()
    }
    return this.context.schemaName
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
   * Clear the schema context
   */
  async clearContext(): Promise<void> {
    if (this.context && this.config.enableAuditLog) {
      // Audit log is handled by the database function
    }

    this.context = null

    // Clear database session
    await this.clearDatabaseContext()
  }

  /**
   * Validate schema name format
   */
  private isValidSchemaName(schemaName: string): boolean {
    return /^tenant_[a-z0-9_]+$/.test(schemaName)
  }

  /**
   * Validate tenant context
   */
  async validateContext(
    tenantId: string,
    schemaName: string,
    userId?: string
  ): Promise<SchemaContextValidationResult> {
    const errors: string[] = []

    try {
      // Create Supabase client
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      // Validate schema name format
      if (!this.isValidSchemaName(schemaName)) {
        errors.push(`Invalid schema name format: ${schemaName}`)
      }

      // Check if tenant exists and is active
      const { data: tenant, error: tenantError } = await supabase
        .from('tenants')
        .select('id, name, subdomain, schema_name, status')
        .eq('id', tenantId)
        .single()

      if (tenantError || !tenant) {
        console.error('Tenant validation error:', tenantError)
        errors.push(`Tenant ${tenantId} not found`)
      } else if (tenant.status !== 'active') {
        errors.push(`Tenant ${tenantId} is not active (status: ${tenant.status})`)
      } else if (tenant.schema_name !== schemaName) {
        errors.push(`Schema name mismatch: expected ${tenant.schema_name}, got ${schemaName}`)
      }

      // If user provided, check access
      if (userId && tenant) {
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
          schemaName,
          userId,
          tenantName: tenant?.name,
          subdomain: tenant?.subdomain,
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
   * Set context in database session (schema switching)
   */
  private async setDatabaseContext(
    tenantId: string,
    schemaName: string,
    userId?: string,
    userRole?: UserRole
  ): Promise<void> {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      // Call the PostgreSQL function to set schema context
      const { error } = await supabase.rpc('set_tenant_context_schema', {
        tenant_id_param: tenantId,
        schema_name_param: schemaName,
        user_id_param: userId || null,
        user_role_param: userRole || null
      } as SetSchemaContextParams)

      if (error) {
        console.error('Failed to set database schema context:', error)
        throw new Error(`Failed to set database context: ${error.message}`)
      }
    } catch (error) {
      console.error('Error setting database schema context:', error)
      throw error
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
   * Ensure context is set for a user
   * Automatically looks up and sets the user's primary tenant
   */
  async ensureContext(userId: string): Promise<SchemaContext> {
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
        .select(`
          tenant_id,
          role,
          tenants:tenant_id (
            id,
            schema_name
          )
        `)
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('created_at', { ascending: true })
        .limit(1)
        .single()

      if (error || !mapping || !mapping.tenants) {
        throw new Error(`No active tenant found for user ${userId}`)
      }

      const tenant = Array.isArray(mapping.tenants) ? mapping.tenants[0] : mapping.tenants

      // Set context
      return await this.setSchemaContext({
        tenantId: mapping.tenant_id,
        schemaName: tenant.schema_name,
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
   * Validate that the current database context is properly set
   */
  async validateDatabaseContext(): Promise<boolean> {
    try {
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
      )

      const { data, error } = await supabase.rpc('validate_tenant_context')

      if (error) {
        console.error('Database context validation error:', error)
        return false
      }

      return data === true
    } catch (error) {
      console.error('Error validating database context:', error)
      return false
    }
  }

  /**
   * Create a scoped context manager for a specific tenant
   * Useful for background jobs or migrations
   */
  static async createScoped(
    tenantId: string,
    schemaName: string,
    userId?: string,
    userRole?: UserRole
  ): Promise<SchemaContextManager> {
    const manager = new SchemaContextManager()
    await manager.setSchemaContext({ tenantId, schemaName, userId, userRole })
    return manager
  }

  /**
   * Create scoped context from tenant subdomain
   */
  static async createScopedBySubdomain(
    subdomain: string,
    userId?: string
  ): Promise<SchemaContextManager> {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    const { data: tenant, error } = await supabase
      .from('tenants')
      .select('id, schema_name')
      .eq('subdomain', subdomain)
      .eq('is_active', true)
      .single()

    if (error || !tenant) {
      throw new Error(`Tenant with subdomain ${subdomain} not found`)
    }

    let userRole: UserRole | undefined

    if (userId) {
      const { data: mapping } = await supabase
        .from('user_tenant_mapping')
        .select('role')
        .eq('user_id', userId)
        .eq('tenant_id', tenant.id)
        .eq('is_active', true)
        .single()

      userRole = mapping?.role as UserRole
    }

    return SchemaContextManager.createScoped(
      tenant.id,
      tenant.schema_name,
      userId,
      userRole
    )
  }
}

// Export singleton instance
export const schemaContextManager = new SchemaContextManager()

// Export class for creating scoped instances
export { SchemaContextManager }
