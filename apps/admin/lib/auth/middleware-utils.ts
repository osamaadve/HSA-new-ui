// =====================================================
// HSA MIDDLEWARE UTILITIES
// =====================================================
// Utilities for working with enhanced middleware headers
// and tenant context in Next.js admin app
// =====================================================

import { headers } from 'next/headers'
import type { TenantContext } from '../auth'

export interface MiddlewareTenantContext {
  id: string
  name: string
  schema: string
  mode: 'single' | 'multi'
  tier: string
  settings: Record<string, unknown>
  features: Record<string, unknown>
  limits: Record<string, unknown>
  branding?: Record<string, unknown>
}

export interface MiddlewareUserContext {
  id: string
  role: string
  jwtVerified: boolean
  tenantRole?: string
}

export interface MiddlewareContext {
  tenant: MiddlewareTenantContext | null
  user: MiddlewareUserContext | null
  jwtClaimsValid: boolean
}

/**
 * Extract tenant context from middleware headers
 */
export function getTenantContextFromHeaders(): MiddlewareTenantContext | null {
  try {
    const headersList = headers()
    
    const tenantId = headersList.get('x-tenant-id')
    if (!tenantId) return null

    // Tenant name may contain non-ASCII characters (e.g., Arabic)
    const rawTenantName = headersList.get('x-tenant-name') || ''
    const tenantName = rawTenantName ? decodeURIComponent(rawTenantName) : ''
    
    const tenantSchema = headersList.get('x-tenant-schema') || ''
    const tenantMode = headersList.get('x-tenant-mode') as 'single' | 'multi' || 'single'
    const tenantTier = headersList.get('x-tenant-tier') || 'basic'
    
    // Parse JSON headers safely - they are URL-encoded for non-ASCII support
    const parseJsonHeader = (headerName: string, defaultValue: Record<string, unknown> = {}) => {
      try {
        const value = headersList.get(headerName)
        if (!value) return defaultValue
        // Decode URL-encoded value before parsing JSON
        const decoded = decodeURIComponent(value)
        return JSON.parse(decoded)
      } catch {
        return defaultValue
      }
    }

    return {
      id: tenantId,
      name: tenantName,
      schema: tenantSchema,
      mode: tenantMode,
      tier: tenantTier,
      settings: parseJsonHeader('x-tenant-settings'),
      features: parseJsonHeader('x-tenant-features'),
      limits: parseJsonHeader('x-tenant-limits'),
      branding: parseJsonHeader('x-tenant-branding')
    }
  } catch (error) {
    console.error('Error extracting tenant context from headers:', error)
    return null
  }
}

/**
 * Extract user context from middleware headers
 */
export function getUserContextFromHeaders(): MiddlewareUserContext | null {
  try {
    const headersList = headers()
    
    const userId = headersList.get('x-user-id')
    if (!userId) return null

    const userRole = headersList.get('x-user-role') || 'customer'
    const jwtClaimsValid = headersList.get('x-jwt-claims-valid') === 'true'
    const jwtTenantRole = headersList.get('x-jwt-tenant-role') || undefined

    return {
      id: userId,
      role: userRole,
      jwtVerified: headersList.get('x-jwt-tenant-verified') === 'true',
      tenantRole: jwtTenantRole
    }
  } catch (error) {
    console.error('Error extracting user context from headers:', error)
    return null
  }
}

/**
 * Get complete middleware context
 */
export function getMiddlewareContext(): MiddlewareContext {
  const headersList = headers()
  
  return {
    tenant: getTenantContextFromHeaders(),
    user: getUserContextFromHeaders(),
    jwtClaimsValid: headersList.get('x-jwt-claims-valid') === 'true'
  }
}

/**
 * Check if user has required role based on middleware context
 */
export function hasRequiredRoleFromHeaders(requiredRoles: string[]): boolean {
  const user = getUserContextFromHeaders()
  
  if (!user || !user.jwtVerified) return false
  
  // Check both user role and tenant role
  return requiredRoles.includes(user.role) || 
         Boolean(user.tenantRole && requiredRoles.includes(user.tenantRole))
}

/**
 * Check if tenant has specific feature
 */
export function hasTenantFeatureFromHeaders(feature: string): boolean {
  const tenant = getTenantContextFromHeaders()
  
  if (!tenant) return false
  
  // Check explicit features first
  if (tenant.features[feature] === true) return true
  
  // Check tier-based features
  const tierFeatures: Record<string, string[]> = {
    basic: ['tickets', 'users', 'basic_analytics'],
    professional: ['tickets', 'users', 'analytics', 'teams', 'sla_management', 'automation'],
    enterprise: ['tickets', 'users', 'advanced_analytics', 'teams', 'sla_management', 'automation', 'api_access', 'custom_integrations']
  }
  
  const availableFeatures = tierFeatures[tenant.tier] || tierFeatures.basic
  return availableFeatures.includes(feature)
}

/**
 * Get tenant branding configuration
 */
export function getTenantBrandingFromHeaders(): Record<string, unknown> {
  const tenant = getTenantContextFromHeaders()
  return tenant?.branding || {}
}

/**
 * Validate middleware context integrity
 */
export function validateMiddlewareContext(): {
  isValid: boolean
  errors: string[]
} {
  const errors: string[] = []
  const context = getMiddlewareContext()

  // Check JWT claims validity
  if (!context.jwtClaimsValid) {
    errors.push('JWT claims are invalid or missing')
  }

  // Check tenant context
  if (!context.tenant) {
    errors.push('Tenant context is missing')
  } else {
    if (!context.tenant.id) errors.push('Tenant ID is missing')
    if (!context.tenant.schema) errors.push('Tenant schema is missing')
  }

  // Check user context
  if (!context.user) {
    errors.push('User context is missing')
  } else {
    if (!context.user.jwtVerified) errors.push('JWT verification failed')
  }

  return {
    isValid: errors.length === 0,
    errors
  }
}

/**
 * Create enhanced TenantContext for auth service compatibility
 */
export function createTenantContextFromHeaders(): TenantContext | null {
  const tenant = getTenantContextFromHeaders()
  
  if (!tenant) return null

  return {
    id: tenant.id,
    name: tenant.name,
    schema_name: tenant.schema,
    mode: tenant.mode,
    subscription_tier: tenant.tier,
    status: 'active', // Middleware only passes active tenants
    verified: true // Middleware validates tenant access
  }
}

/**
 * Server-side authentication guard using middleware context
 */
export function requireAuth(): {
  tenant: MiddlewareTenantContext
  user: MiddlewareUserContext
} {
  const context = getMiddlewareContext()
  
  if (!context.tenant || !context.user) {
    throw new Error('Authentication required')
  }

  if (!context.jwtClaimsValid) {
    throw new Error('Invalid authentication token')
  }

  return {
    tenant: context.tenant,
    user: context.user
  }
}

/**
 * Server-side role guard using middleware context
 */
export function requireRole(requiredRoles: string[]): {
  tenant: MiddlewareTenantContext
  user: MiddlewareUserContext
} {
  const { tenant, user } = requireAuth()
  
  if (!hasRequiredRoleFromHeaders(requiredRoles)) {
    throw new Error(`Access denied. Required roles: ${requiredRoles.join(', ')}`)
  }

  return { tenant, user }
}

/**
 * Server-side feature guard using middleware context
 */
export function requireFeature(feature: string): {
  tenant: MiddlewareTenantContext
  user: MiddlewareUserContext
} {
  const { tenant, user } = requireAuth()
  
  if (!hasTenantFeatureFromHeaders(feature)) {
    throw new Error(`Feature not available: ${feature}`)
  }

  return { tenant, user }
}
