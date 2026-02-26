// =====================================================
// HSA AUTH MODULE EXPORTS
// =====================================================
// Central export for all auth-related utilities
// =====================================================

// Route configuration
export {
  type UserRole,
  type RouteConfig,
  routeConfig,
  getDefaultPathForRole,
  findRouteConfig,
  canAccessRoute,
  isPublicRoute,
  getUnauthorizedRedirect,
} from './route-config'

// Permissions
export {
  PERMISSIONS,
  type Permission,
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  getPermissionsForRole,
  getRolesWithPermission,
} from './permissions'

// Role guards
export {
  ROLE_HIERARCHY,
  canManageRole,
  isAtLeastRole,
  getRoleWeight,
  isStaffRole,
  isManagerRole,
  isSystemAdmin,
  type GuardOptions,
  checkGuard,
  getManageableRoles,
  getAssignableRoles,
  formatRoleLabel,
  getRoleBadgeVariant,
} from './role-guards'

// Middleware utilities
export {
  type MiddlewareTenantContext,
  type MiddlewareUserContext,
  type MiddlewareContext,
  getTenantContextFromHeaders,
  getUserContextFromHeaders,
  getMiddlewareContext,
  hasRequiredRoleFromHeaders,
  hasTenantFeatureFromHeaders,
  getTenantBrandingFromHeaders,
  validateMiddlewareContext,
  createTenantContextFromHeaders,
  requireAuth,
  requireRole,
  requireFeature,
} from './middleware-utils'

// JWT utilities
export {
  getTenantClaims,
  validateTenantContext,
  type TenantClaims,
} from './jwt-claims'

// Session management
export {
  sessionManager,
  type PersistentSessionData,
} from './session-manager'

// API Permission Guard (for route handlers)
export {
  withPermissionCheck,
  checkAdminPermission,
  logAdminActivity,
  type PermissionContext,
  type AdminContextData,
} from './api-permission-guard'
