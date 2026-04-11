/**
 * Schema-Based Tenant Context Types
 * 
 * Type definitions for schema-based multi-tenant context management.
 * Compatible with Phase 1 (RLS) and Phase 2 (schema isolation).
 */

// =====================================================
// CORE TYPES
// =====================================================

export type UserRole = 'system_admin' | 'support_manager' | 'support_agent' | 'customer'

export interface SchemaContext {
  tenantId: string
  schemaName: string
  tenantName?: string
  subdomain?: string
  userId?: string
  userRole?: UserRole
  isActive: boolean
  setAt: Date
}

export interface SetSchemaContextOptions {
  tenantId: string
  schemaName: string
  userId?: string
  userRole?: UserRole
  validate?: boolean
}

export interface SchemaContextValidationResult {
  isValid: boolean
  context?: SchemaContext
  errors?: string[]
}

export interface SchemaContextManagerConfig {
  enableAuditLog?: boolean
  autoValidate?: boolean
  throwOnInvalid?: boolean
  phaseMode?: 'phase1' | 'phase2' // Phase 1 = RLS, Phase 2 = schemas
}

// =====================================================
// ERROR CLASSES
// =====================================================

export class SchemaContextError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SchemaContextError'
  }
}

export class ContextNotSetError extends SchemaContextError {
  constructor(message: string = 'Tenant context is not set') {
    super(message)
    this.name = 'ContextNotSetError'
  }
}

export class ContextValidationError extends SchemaContextError {
  public readonly errors: string[]
  
  constructor(message: string, errors: string[] = []) {
    super(message)
    this.name = 'ContextValidationError'
    this.errors = errors
  }
}

export class UnauthorizedTenantAccessError extends SchemaContextError {
  public readonly tenantId: string
  public readonly userId?: string
  
  constructor(tenantId: string, userId?: string) {
    super(`User ${userId || 'unknown'} does not have access to tenant ${tenantId}`)
    this.name = 'UnauthorizedTenantAccessError'
    this.tenantId = tenantId
    this.userId = userId
  }
}

export class InvalidSchemaNameError extends SchemaContextError {
  public readonly schemaName: string
  
  constructor(schemaName: string) {
    super(`Invalid schema name format: ${schemaName}. Must match pattern: tenant_[a-z0-9_]+`)
    this.name = 'InvalidSchemaNameError'
    this.schemaName = schemaName
  }
}

// =====================================================
// CONTEXT HEADERS
// =====================================================

export interface SchemaContextHeaders {
  'x-tenant-id': string
  'x-tenant-schema': string
  'x-user-id'?: string
  'x-user-role'?: string
}

// =====================================================
// AUDIT LOG TYPES
// =====================================================

export interface ContextAuditLog {
  id: string
  tenantId: string
  schemaName: string
  userId?: string
  userRole?: string
  action: 'set_schema_context' | 'clear_context' | 'validate_context'
  sessionId?: string
  ipAddress?: string
  userAgent?: string
  createdAt: Date
}

// =====================================================
// DATABASE FUNCTION PARAMETERS
// =====================================================

export interface SetSchemaContextParams {
  tenant_id_param: string
  schema_name_param: string
  user_id_param?: string | null
  user_role_param?: string | null
}

export interface EnsureContextParams {
  user_id_param: string
}

// =====================================================
// UTILITY TYPES
// =====================================================

export interface TenantSchemaInfo {
  tenantId: string
  tenantName: string
  schemaName: string
  subdomain: string
  isActive: boolean
}
