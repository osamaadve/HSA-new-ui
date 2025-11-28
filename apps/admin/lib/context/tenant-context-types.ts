/**
 * Tenant Context Management Types
 * 
 * Type definitions for the tenant context management system
 */

export interface TenantContext {
  tenantId: string
  userId?: string
  userRole?: UserRole
  tenantName?: string
  tenantSlug?: string
  isActive: boolean
  setAt: Date
}

export type UserRole = 
  | 'system_admin'
  | 'support_manager'
  | 'support_agent'
  | 'customer'

export interface ContextValidationResult {
  isValid: boolean
  errors?: string[]
  context?: TenantContext
}

export interface SetContextOptions {
  tenantId: string
  userId?: string
  userRole?: UserRole
  validate?: boolean
}

export interface ContextManagerConfig {
  enableAuditLog?: boolean
  autoValidate?: boolean
  throwOnInvalid?: boolean
}

export class ContextNotSetError extends Error {
  constructor(message = 'Tenant context not set') {
    super(message)
    this.name = 'ContextNotSetError'
  }
}

export class ContextValidationError extends Error {
  constructor(message: string, public errors?: string[]) {
    super(message)
    this.name = 'ContextValidationError'
  }
}

export class UnauthorizedTenantAccessError extends Error {
  constructor(userId: string, tenantId: string) {
    super(`User ${userId} does not have access to tenant ${tenantId}`)
    this.name = 'UnauthorizedTenantAccessError'
  }
}
