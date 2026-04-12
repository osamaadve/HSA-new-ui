// =====================================================
// ES ROUTE CONFIGURATION
// =====================================================
// Defines which routes are accessible by which roles
// =====================================================

export type UserRole = 'system_admin' | 'support_manager' | 'support_agent' | 'customer'

export interface RouteConfig {
  path: string
  allowedRoles: UserRole[]
  requiresTenant?: boolean
  redirectTo?: string
}

/**
 * Route protection configuration
 * Order matters - more specific routes should come first
 */
export const routeConfig: RouteConfig[] = [
  // ========== PUBLIC ROUTES (empty allowedRoles) ==========
  { path: '/', allowedRoles: [] as UserRole[] },  // Root landing page - public for unauthenticated users
  { path: '/login', allowedRoles: [] as UserRole[] },
  { path: '/signup', allowedRoles: [] as UserRole[] },
  { path: '/forgot-password', allowedRoles: [] as UserRole[] },
  { path: '/reset-password', allowedRoles: [] as UserRole[] },
  { path: '/verify-email', allowedRoles: [] as UserRole[] },
  { path: '/auth', allowedRoles: [] as UserRole[] },
  { path: '/design-system', allowedRoles: [] as UserRole[] },
  { path: '/landing', allowedRoles: [] as UserRole[] },

  // ========== SYSTEM ADMIN ONLY ==========
  {
    path: '/tenants',
    allowedRoles: ['system_admin'],
    requiresTenant: false,
    redirectTo: '/dashboard'
  },
  {
    path: '/templates',
    allowedRoles: ['system_admin'],
    requiresTenant: false,
    redirectTo: '/dashboard'
  },
  {
    path: '/system-admins',
    allowedRoles: ['system_admin'],
    requiresTenant: false,
    redirectTo: '/dashboard'
  },
  {
    path: '/global-users',
    allowedRoles: ['system_admin'],
    requiresTenant: false,
    redirectTo: '/dashboard'
  },
  {
    path: '/audit-logs',
    allowedRoles: ['system_admin'],
    requiresTenant: false,
    redirectTo: '/dashboard'
  },

  // ========== MANAGER + ADMIN ROUTES ==========
  {
    path: '/knowledge-base',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/team',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/tickets'
  },
  {
    path: '/users',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/tickets'
  },
  {
    path: '/analytics',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/escalations',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/tickets'
  },
  {
    path: '/settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: false,
    redirectTo: '/dashboard'
  },

  // ========== AGENT + MANAGER + ADMIN ROUTES ==========
  {
    path: '/queue',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/tickets'
  },
  {
    path: '/knowledge',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/tickets'
  },
  {
    path: '/teams',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },

  // ========== SYSTEM ADMIN DASHBOARD ==========
  {
    path: '/dashboard',
    allowedRoles: ['system_admin'],  // Only system_admin - managers go to /manager-dashboard, agents go to /agent-dashboard
    requiresTenant: false,
    redirectTo: '/agent-dashboard' // Non-admins go to their role-specific dashboard
  },

  // ========== CUSTOMER SPECIFIC ROUTES ==========
  {
    path: '/my-tickets',
    allowedRoles: ['customer'],
    requiresTenant: true,
    redirectTo: '/dashboard' // Non-customers go to dashboard
  },
  {
    path: '/my-profile',
    allowedRoles: ['customer'],
    requiresTenant: true,
    redirectTo: '/profile'
  },

  // ========== MANAGER SPECIFIC ROUTES ==========
  {
    path: '/manager-dashboard',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/manager-team',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/manager-escalations',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/manager-analytics',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/manager-tickets',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-conversations',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-sla-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-sla-analytics',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-escalation-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-team-permissions',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-whatsapp-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-messenger-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-instagram-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-telegram-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-tiktok-settings',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-broadcasts',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-contact-lists',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-whatsapp-templates',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-social-contacts',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-customers',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-ai-conversations',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-services',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-products',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-bulk-products',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },
  {
    path: '/manager-company-profile',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },

  {
    path: '/manager-media',
    allowedRoles: ['system_admin', 'support_manager'],
    requiresTenant: true,
    redirectTo: '/manager-dashboard'
  },

  // ========== AGENT SPECIFIC ROUTES ==========
  {
    path: '/agent-dashboard',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/agent-queue',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/agent-tickets',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/agent-knowledge',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/dashboard'
  },
  {
    path: '/agent-extension-requests',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
    requiresTenant: true,
    redirectTo: '/agent-dashboard'
  },

  // ========== ALL AUTHENTICATED USERS ==========
  {
    path: '/tickets',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
    requiresTenant: true
  },
  {
    path: '/profile',
    allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
    requiresTenant: false
  },
]

// =====================================================
// IN-MEMORY ROUTE LOOKUP OPTIMIZATION
// =====================================================
// Pre-compute sorted routes and create lookup maps for O(1) access
const sortedRoutes = [...routeConfig].sort((a, b) => b.path.length - a.path.length)

// Create a Map for exact path lookups (O(1) instead of O(n))
const exactRouteMap = new Map<string, RouteConfig>()
routeConfig.forEach(route => {
  exactRouteMap.set(route.path, route)
})

// Create a Set for public routes (O(1) lookup)
const publicRoutePaths = new Set<string>(
  routeConfig.filter(r => r.allowedRoles.length === 0).map(r => r.path)
)

// Create a Set of ALL known route prefixes (for tenant path-based routing detection)
export const knownRoutePrefixes = new Set<string>(
  routeConfig.map(r => r.path)
)

/**
 * Get the default redirect path for a role
 */
export function getDefaultPathForRole(role: UserRole | string): string {
  switch (role) {
    case 'system_admin':
      return '/dashboard'
    case 'support_manager':
      return '/manager-dashboard'
    case 'support_agent':
      return '/agent-dashboard'
    case 'customer':
      return '/my-tickets'
    default:
      return '/login'
  }
}

/**
 * Find matching route config for a path - OPTIMIZED with in-memory lookups
 */
export function findRouteConfig(pathname: string): RouteConfig | null {
  // Try exact match first (O(1))
  if (exactRouteMap.has(pathname)) {
    return exactRouteMap.get(pathname)!
  }

  // Fall back to prefix matching (O(n) but with sorted routes)
  for (const route of sortedRoutes) {
    if (pathname.startsWith(route.path + '/')) {
      return route
    }
  }

  return null
}

/**
 * Check if a role has access to a route - OPTIMIZED
 */
export function canAccessRoute(role: UserRole | string, pathname: string): boolean {
  const config = findRouteConfig(pathname)

  if (!config) {
    // No config = protected by default, only system_admin
    return role === 'system_admin'
  }

  // Empty allowedRoles means public route
  if (config.allowedRoles.length === 0) {
    return true
  }

  return config.allowedRoles.includes(role as UserRole)
}

/**
 * Check if a route is public (no authentication required) - OPTIMIZED
 */
export function isPublicRoute(pathname: string): boolean {
  // Try exact match first (O(1))
  if (publicRoutePaths.has(pathname)) {
    return true
  }

  // Fall back to config lookup
  const config = findRouteConfig(pathname)
  return config?.allowedRoles.length === 0
}

/**
 * Get redirect path for unauthorized access
 * Always uses role-based default path for better UX
 */
export function getUnauthorizedRedirect(role: UserRole | string): string {
  // Always redirect to the user's role-appropriate default page
  return getDefaultPathForRole(role)
}

// =====================================================
// TENANT-SCOPED PATH UTILITIES
// =====================================================

/**
 * Parse a tenant-scoped path like /{tenantSlug}/manager-dashboard
 * Returns { tenantSlug, cleanPath } if the path matches a tenant-scoped pattern,
 * or null if it's a regular (non-tenant-scoped) path.
 * 
 * Examples:
 *   /acmecorp/manager-dashboard → { tenantSlug: 'acmecorp', cleanPath: '/manager-dashboard' }
 *   /acmecorp/my-tickets/new    → { tenantSlug: 'acmecorp', cleanPath: '/my-tickets/new' }
 *   /acmecorp/login             → { tenantSlug: 'acmecorp', cleanPath: '/login' }
 *   /manager-dashboard          → null (no tenant prefix)
 *   /acmecorp                   → null (single segment = landing page, handled separately)
 */
export function parseTenantScopedPath(pathname: string): { tenantSlug: string; cleanPath: string } | null {
  const segments = pathname.split('/').filter(Boolean)

  // Need at least 2 segments: /{tenantSlug}/{something}
  if (segments.length < 2) return null

  const possibleSlug = segments[0]
  const restPath = '/' + segments.slice(1).join('/')

  // The slug must NOT be a known route prefix (otherwise /dashboard/sub would wrongly match)
  if (knownRoutePrefixes.has(`/${possibleSlug}`)) return null

  // The slug must not look like a file or system path
  if (possibleSlug.includes('.') || possibleSlug.startsWith('_') || possibleSlug.startsWith('api')) return null

  // Skip common system paths
  const systemPaths = ['error', 'tenant-not-found', 'suspended', 'public', 'favicon', 'landing']
  if (systemPaths.includes(possibleSlug)) return null

  // The rest path must start with a known route OR be a public auth page
  const isKnownRoute = knownRoutePrefixes.has(restPath) ||
    Array.from(knownRoutePrefixes).some(prefix => restPath.startsWith(prefix + '/'))
  const isAuthPage = ['/login', '/signup', '/register', '/forgot-password'].some(
    p => restPath === p || restPath.startsWith(p + '/')
  )

  if (!isKnownRoute && !isAuthPage) return null

  return { tenantSlug: possibleSlug, cleanPath: restPath }
}

/**
 * Generate a tenant-aware path.
 * - If tenantSlug is provided and NOT on a custom domain: prepends /{tenantSlug}
 * - If on a custom domain (no slug needed): returns the path as-is
 * 
 * @param path - The base path (e.g., '/manager-dashboard')
 * @param tenantSlug - The tenant slug (e.g., 'acmecorp'), or null if on custom domain
 */
export function getTenantAwarePath(path: string, tenantSlug: string | null): string {
  if (!tenantSlug) return path
  return `/${tenantSlug}${path}`
}

/**
 * Get the default redirect path for a role, with tenant prefix if applicable.
 */
export function getTenantAwareDefaultPath(role: UserRole | string, tenantSlug: string | null): string {
  const basePath = getDefaultPathForRole(role)
  return getTenantAwarePath(basePath, tenantSlug)
}
