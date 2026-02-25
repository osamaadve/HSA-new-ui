// =====================================================
// HSA JWT CLAIMS UTILITIES
// =====================================================
// Client-side utilities for working with JWT tenant claims
// =====================================================

import { createSupabaseClient } from '../supabase'

/** Decoded JWT token payload with tenant claims */
export interface JWTPayload {
  // Standard JWT claims
  sub?: string
  exp?: number
  iat?: number
  // Tenant claims
  tenant_id?: string
  schema_name?: string
  tenant_role?: string
  tenant_name?: string
  tenant_subdomain?: string
  tenant_mode?: string
  subscription_tier?: string
  tenant_status?: string
  tenant_verified?: boolean
  role_weight?: number
  issued_at?: number
  [key: string]: unknown
}

export interface TenantClaims {
  tenant_id?: string
  schema_name?: string
  tenant_role?: string
  tenant_name?: string
  tenant_subdomain?: string
  tenant_mode?: string
  subscription_tier?: string
  tenant_status?: string
  tenant_verified?: boolean
  role_weight?: number
  issued_at?: number
}

export interface EnhancedUser {
  id: string
  email: string
  tenantClaims: TenantClaims
}

/**
 * Extract tenant claims from JWT token
 */
export async function getTenantClaims(): Promise<TenantClaims | null> {
  try {
    const supabase = createSupabaseClient()
    const { data: { session } } = await supabase.auth.getSession()
    
    if (!session?.access_token) {
      return null
    }

    // Decode JWT payload (client-side parsing)
    const payload = parseJWTPayload(session.access_token)
    if (!payload) {
      return null
    }

    return {
      tenant_id: payload.tenant_id,
      schema_name: payload.schema_name,
      tenant_role: payload.tenant_role,
      tenant_name: payload.tenant_name,
      tenant_subdomain: payload.tenant_subdomain,
      tenant_mode: payload.tenant_mode,
      subscription_tier: payload.subscription_tier,
      tenant_status: payload.tenant_status,
      tenant_verified: payload.tenant_verified,
      role_weight: payload.role_weight,
      issued_at: payload.issued_at
    }
  } catch (error) {
    console.error('Error extracting tenant claims:', error)
    return null
  }
}

/**
 * Get enhanced user with tenant context
 */
export async function getEnhancedUser(): Promise<EnhancedUser | null> {
  try {
    const supabase = createSupabaseClient()
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      return null
    }

    const tenantClaims = await getTenantClaims()
    
    return {
      id: user.id,
      email: user.email || '',
      tenantClaims: tenantClaims || {}
    }
  } catch (error) {
    console.error('Error getting enhanced user:', error)
    return null
  }
}

/**
 * Check if user has required tenant role
 */
export async function hasRequiredRole(requiredRoles: string[]): Promise<boolean> {
  try {
    const claims = await getTenantClaims()
    
    if (!claims?.tenant_role) {
      return false
    }

    return requiredRoles.includes(claims.tenant_role)
  } catch (error) {
    console.error('Error checking role:', error)
    return false
  }
}

/**
 * Check if user can manage another user (role hierarchy)
 */
export async function canManageUser(targetRoleWeight: number): Promise<boolean> {
  try {
    const claims = await getTenantClaims()
    
    if (!claims?.role_weight) {
      return false
    }

    // Can only manage users with lower role weight
    return claims.role_weight > targetRoleWeight
  } catch (error) {
    console.error('Error checking user management permission:', error)
    return false
  }
}

/**
 * Validate tenant context is active and valid
 */
export async function validateTenantContext(): Promise<boolean> {
  try {
    const claims = await getTenantClaims()
    
    if (!claims) {
      return false
    }

    // Check required fields
    if (!claims.tenant_id || !claims.schema_name || !claims.tenant_role) {
      return false
    }

    // Check tenant status
    if (claims.tenant_status !== 'active') {
      return false
    }

    // Check if tenant is verified
    if (!claims.tenant_verified) {
      return false
    }

    return true
  } catch (error) {
    console.error('Error validating tenant context:', error)
    return false
  }
}

/**
 * Get tenant subscription features
 */
export async function getTenantFeatures(): Promise<string[]> {
  try {
    const claims = await getTenantClaims()
    
    if (!claims?.subscription_tier) {
      return ['basic']
    }

    // Define features by subscription tier
    const tierFeatures: Record<string, string[]> = {
      basic: ['tickets', 'users', 'basic_analytics'],
      professional: ['tickets', 'users', 'analytics', 'teams', 'sla_management', 'automation'],
      enterprise: ['tickets', 'users', 'advanced_analytics', 'teams', 'sla_management', 'automation', 'api_access', 'custom_integrations']
    }

    return tierFeatures[claims.subscription_tier] || tierFeatures.basic
  } catch (error) {
    console.error('Error getting tenant features:', error)
    return ['basic']
  }
}

/**
 * Check if tenant has specific feature
 */
export async function hasTenantFeature(feature: string): Promise<boolean> {
  try {
    const features = await getTenantFeatures()
    return features.includes(feature)
  } catch (error) {
    console.error('Error checking tenant feature:', error)
    return false
  }
}

/**
 * Refresh JWT token to get updated claims
 */
export async function refreshTenantClaims(): Promise<TenantClaims | null> {
  try {
    const supabase = createSupabaseClient()
    
    // Refresh the session to get updated JWT
    const { data: { session }, error } = await supabase.auth.refreshSession()
    
    if (error || !session) {
      throw new Error('Failed to refresh session')
    }

    return getTenantClaims()
  } catch (error) {
    console.error('Error refreshing tenant claims:', error)
    return null
  }
}

/**
 * Parse JWT payload (client-side utility)
 */
function parseJWTPayload(token: string): JWTPayload | null {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    )
    return JSON.parse(jsonPayload) as JWTPayload
  } catch (error) {
    console.error('Error parsing JWT payload:', error)
    return null
  }
}

/**
 * Get role hierarchy weight
 */
export function getRoleWeight(role: string): number {
  const roleHierarchy: Record<string, number> = {
    system_admin: 4,
    support_manager: 3,
    support_agent: 2,
    customer: 1
  }
  return roleHierarchy[role] || 1
}

/**
 * Compare roles for hierarchy
 */
export function isHigherRole(role1: string, role2: string): boolean {
  return getRoleWeight(role1) > getRoleWeight(role2)
}

/**
 * Hook for React components to use tenant claims
 */
export function useTenantClaims() {
  // This would be implemented as a React hook in a real app
  // For now, we'll return the async functions
  return {
    getTenantClaims,
    getEnhancedUser,
    hasRequiredRole,
    canManageUser,
    validateTenantContext,
    getTenantFeatures,
    hasTenantFeature,
    refreshTenantClaims
  }
}
