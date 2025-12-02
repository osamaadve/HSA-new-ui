# Priority 4: Role-Based Middleware Implementation

**Assignee:** ******\_******  
**Start Date:** ******\_******  
**Target Completion:** 1-2 days  
**Dependencies:** Can be implemented in parallel with other priorities

---

## 1. Objective

Implement a **comprehensive role-based access control (RBAC) middleware system** that:

- Protects routes based on user role
- Redirects unauthorized users to appropriate dashboards
- Validates tenant context for tenant-scoped operations
- Provides consistent access control across the application
- Integrates with existing authentication system

This is a **critical security component** that ensures users can only access resources appropriate to their role.

---

## 2. Prerequisites

Before starting, ensure:

- [ ] Understanding of Next.js middleware (`middleware.ts`)
- [ ] Review existing auth service (`lib/auth.ts`)
- [ ] Understanding of JWT claims structure
- [ ] Review tenant context (`lib/tenant-context.tsx`)
- [ ] Access to test users for each role

---

## 3. Architecture

### 3.1 File Structure

```
apps/admin/
├── middleware.ts                  # Main Next.js middleware
├── lib/
│   ├── auth/
│   │   ├── index.ts              # Auth exports
│   │   ├── middleware.ts         # Middleware helpers
│   │   ├── permissions.ts        # Permission definitions
│   │   ├── role-guards.ts        # Role validation functions
│   │   └── route-config.ts       # Route protection configuration
│   └── auth.ts                   # Existing auth service (extend)
```

### 3.2 Route Protection Strategy

```
┌─────────────────────────────────────────────────────────────┐
│                        All Requests                          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              1. Next.js Middleware (middleware.ts)           │
│              - Check authentication                          │
│              - Validate route access                         │
│              - Redirect if unauthorized                      │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              2. Layout Guard (layout.tsx)                    │
│              - Role-specific UI rendering                    │
│              - Navigation filtering                          │
│              - Context validation                            │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│              3. API Route Guard (route.ts)                   │
│              - Validate permissions per endpoint             │
│              - Enforce tenant boundaries                     │
│              - Log access attempts                           │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Implementation Specifications

### 4.1 Route Configuration (`route-config.ts`)

**Purpose:** Define which routes are accessible by which roles.

```typescript
// File: apps/admin/lib/auth/route-config.ts

export type UserRole =
  | "system_admin"
  | "support_manager"
  | "support_agent"
  | "customer";

export interface RouteConfig {
  path: string;
  allowedRoles: UserRole[];
  requiresTenant?: boolean;
  redirectTo?: string;
}

/**
 * Route protection configuration
 * Order matters - more specific routes should come first
 */
export const routeConfig: RouteConfig[] = [
  // ========== PUBLIC ROUTES ==========
  { path: "/login", allowedRoles: [], redirectTo: null },
  { path: "/register", allowedRoles: [], redirectTo: null },
  { path: "/forgot-password", allowedRoles: [], redirectTo: null },
  { path: "/reset-password", allowedRoles: [], redirectTo: null },
  { path: "/verify-email", allowedRoles: [], redirectTo: null },

  // ========== SYSTEM ADMIN ONLY ==========
  {
    path: "/tenants",
    allowedRoles: ["system_admin"],
    requiresTenant: false,
    redirectTo: "/dashboard",
  },
  {
    path: "/templates",
    allowedRoles: ["system_admin"],
    requiresTenant: false,
    redirectTo: "/dashboard",
  },
  {
    path: "/system-admins",
    allowedRoles: ["system_admin"],
    requiresTenant: false,
    redirectTo: "/dashboard",
  },
  {
    path: "/global-users",
    allowedRoles: ["system_admin"],
    requiresTenant: false,
    redirectTo: "/dashboard",
  },

  // ========== MANAGER ROUTES ==========
  {
    path: "/team",
    allowedRoles: ["system_admin", "support_manager"],
    requiresTenant: true,
    redirectTo: "/tickets",
  },
  {
    path: "/users",
    allowedRoles: ["system_admin", "support_manager"],
    requiresTenant: true,
    redirectTo: "/tickets",
  },
  {
    path: "/analytics",
    allowedRoles: ["system_admin", "support_manager"],
    requiresTenant: true,
    redirectTo: "/tickets",
  },
  {
    path: "/escalations",
    allowedRoles: ["system_admin", "support_manager"],
    requiresTenant: true,
    redirectTo: "/tickets",
  },
  {
    path: "/settings",
    allowedRoles: ["system_admin", "support_manager"],
    requiresTenant: true,
    redirectTo: "/dashboard",
  },

  // ========== AGENT ROUTES ==========
  {
    path: "/queue",
    allowedRoles: ["system_admin", "support_manager", "support_agent"],
    requiresTenant: true,
    redirectTo: "/tickets",
  },
  {
    path: "/knowledge",
    allowedRoles: ["system_admin", "support_manager", "support_agent"],
    requiresTenant: true,
    redirectTo: "/tickets",
  },

  // ========== SHARED ROUTES (ALL AUTHENTICATED) ==========
  {
    path: "/dashboard",
    allowedRoles: ["system_admin", "support_manager", "support_agent"],
    requiresTenant: false, // System admin doesn't need tenant
  },
  {
    path: "/tickets",
    allowedRoles: [
      "system_admin",
      "support_manager",
      "support_agent",
      "customer",
    ],
    requiresTenant: true,
  },
  {
    path: "/profile",
    allowedRoles: [
      "system_admin",
      "support_manager",
      "support_agent",
      "customer",
    ],
    requiresTenant: false,
  },

  // ========== CUSTOMER ROUTES ==========
  // Customers have limited access - only /tickets and /profile
  // Any other route redirects to /tickets
];

/**
 * Get the default redirect path for a role
 */
export function getDefaultPathForRole(role: UserRole): string {
  switch (role) {
    case "system_admin":
      return "/dashboard";
    case "support_manager":
      return "/dashboard";
    case "support_agent":
      return "/dashboard";
    case "customer":
      return "/tickets";
    default:
      return "/login";
  }
}

/**
 * Find matching route config for a path
 */
export function findRouteConfig(pathname: string): RouteConfig | null {
  // Sort by specificity (longer paths first)
  const sortedRoutes = [...routeConfig].sort(
    (a, b) => b.path.length - a.path.length
  );

  for (const route of sortedRoutes) {
    if (pathname === route.path || pathname.startsWith(route.path + "/")) {
      return route;
    }
  }

  return null;
}

/**
 * Check if a role has access to a route
 */
export function canAccessRoute(role: UserRole, pathname: string): boolean {
  const config = findRouteConfig(pathname);

  if (!config) {
    // No config = protected by default, only system_admin
    return role === "system_admin";
  }

  if (config.allowedRoles.length === 0) {
    // Public route
    return true;
  }

  return config.allowedRoles.includes(role);
}
```

### 4.2 Middleware Implementation (`middleware.ts`)

**Purpose:** Main Next.js middleware for route protection.

```typescript
// File: apps/admin/middleware.ts

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import {
  canAccessRoute,
  findRouteConfig,
  getDefaultPathForRole,
  type UserRole,
} from "@/lib/auth/route-config";

// Paths that should bypass middleware entirely
const publicPaths = [
  "/api/auth",
  "/_next",
  "/favicon.ico",
  "/images",
  "/fonts",
];

// Auth-related paths (public but with special handling)
const authPaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip middleware for public assets and API routes
  if (publicPaths.some((path) => pathname.startsWith(path))) {
    return NextResponse.next();
  }

  // Create Supabase client for server-side auth check
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          response.cookies.set({ name, value, ...options });
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: "", ...options });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          response.cookies.set({ name, value: "", ...options });
        },
      },
    }
  );

  // Get session
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  // Handle auth paths
  if (authPaths.some((path) => pathname.startsWith(path))) {
    // If user is already authenticated, redirect to their dashboard
    if (session?.user) {
      const role = await getUserRole(supabase, session.user.id);
      const redirectPath = getDefaultPathForRole(role);
      return NextResponse.redirect(new URL(redirectPath, request.url));
    }
    // Allow access to auth pages for unauthenticated users
    return response;
  }

  // For all other routes, user must be authenticated
  if (!session?.user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Get user role from JWT claims or database
  const role = await getUserRole(supabase, session.user.id);

  // Check if user can access this route
  if (!canAccessRoute(role, pathname)) {
    // Find the appropriate redirect path
    const routeConfig = findRouteConfig(pathname);
    const redirectPath = routeConfig?.redirectTo || getDefaultPathForRole(role);

    console.warn(
      `[Middleware] Access denied: ${role} attempted to access ${pathname}`
    );

    return NextResponse.redirect(new URL(redirectPath, request.url));
  }

  // Check tenant context if required
  const routeConfig = findRouteConfig(pathname);
  if (routeConfig?.requiresTenant && role !== "system_admin") {
    const tenantId = getTenantFromSession(session);

    if (!tenantId) {
      console.warn(`[Middleware] Missing tenant context for ${pathname}`);
      return NextResponse.redirect(
        new URL("/login?error=no_tenant", request.url)
      );
    }
  }

  // Add role to headers for downstream use
  response.headers.set("x-user-role", role);

  return response;
}

/**
 * Get user role from session/database
 */
async function getUserRole(supabase: any, userId: string): Promise<UserRole> {
  try {
    // First try to get from JWT claims
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const claims = session?.access_token
      ? JSON.parse(atob(session.access_token.split(".")[1]))
      : null;

    if (claims?.user_role) {
      return claims.user_role as UserRole;
    }

    // Fallback: Query from user_tenant_mapping
    const { data, error } = await supabase
      .from("user_tenant_mapping")
      .select("role")
      .eq("user_id", userId)
      .eq("is_active", true)
      .single();

    if (data?.role) {
      return data.role as UserRole;
    }

    // Default to customer (most restrictive)
    return "customer";
  } catch (error) {
    console.error("[Middleware] Error getting user role:", error);
    return "customer";
  }
}

/**
 * Get tenant ID from session
 */
function getTenantFromSession(session: any): string | null {
  try {
    const claims = session?.access_token
      ? JSON.parse(atob(session.access_token.split(".")[1]))
      : null;

    return claims?.tenant_id || null;
  } catch {
    return null;
  }
}

// Configure which paths the middleware runs on
export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
```

### 4.3 Permission Definitions (`permissions.ts`)

**Purpose:** Define granular permissions for feature-level access control.

```typescript
// File: apps/admin/lib/auth/permissions.ts

import type { UserRole } from "./route-config";

/**
 * Permission keys for fine-grained access control
 */
export const PERMISSIONS = {
  // Ticket permissions
  "tickets.create": [
    "system_admin",
    "support_manager",
    "support_agent",
    "customer",
  ],
  "tickets.read": [
    "system_admin",
    "support_manager",
    "support_agent",
    "customer",
  ],
  "tickets.read_all": ["system_admin", "support_manager", "support_agent"],
  "tickets.update": ["system_admin", "support_manager", "support_agent"],
  "tickets.delete": ["system_admin", "support_manager"],
  "tickets.assign": ["system_admin", "support_manager"],
  "tickets.escalate": ["system_admin", "support_manager", "support_agent"],
  "tickets.transfer": ["system_admin", "support_manager"],

  // User management permissions
  "users.create": ["system_admin", "support_manager"],
  "users.read": ["system_admin", "support_manager"],
  "users.update": ["system_admin", "support_manager"],
  "users.delete": ["system_admin"],
  "users.invite": ["system_admin", "support_manager"],
  "users.change_role": ["system_admin", "support_manager"],

  // Team permissions
  "teams.create": ["system_admin", "support_manager"],
  "teams.read": ["system_admin", "support_manager", "support_agent"],
  "teams.update": ["system_admin", "support_manager"],
  "teams.delete": ["system_admin", "support_manager"],

  // Analytics permissions
  "analytics.read": ["system_admin", "support_manager"],
  "analytics.export": ["system_admin", "support_manager"],

  // Settings permissions
  "settings.read": ["system_admin", "support_manager"],
  "settings.update": ["system_admin", "support_manager"],
  "settings.update_critical": ["system_admin"],

  // Tenant permissions
  "tenants.create": ["system_admin"],
  "tenants.read": ["system_admin"],
  "tenants.update": ["system_admin"],
  "tenants.delete": ["system_admin"],

  // System admin permissions
  "system.access": ["system_admin"],
  "system.users": ["system_admin"],
  "system.settings": ["system_admin"],
} as const;

export type Permission = keyof typeof PERMISSIONS;

/**
 * Check if a role has a specific permission
 */
export function hasPermission(role: UserRole, permission: Permission): boolean {
  const allowedRoles = PERMISSIONS[permission];
  return allowedRoles?.includes(role) ?? false;
}

/**
 * Check if a role has all specified permissions
 */
export function hasAllPermissions(
  role: UserRole,
  permissions: Permission[]
): boolean {
  return permissions.every((p) => hasPermission(role, p));
}

/**
 * Check if a role has any of the specified permissions
 */
export function hasAnyPermission(
  role: UserRole,
  permissions: Permission[]
): boolean {
  return permissions.some((p) => hasPermission(role, p));
}

/**
 * Get all permissions for a role
 */
export function getPermissionsForRole(role: UserRole): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((permission) =>
    PERMISSIONS[permission].includes(role)
  );
}
```

### 4.4 Role Guards (`role-guards.ts`)

**Purpose:** Reusable guard functions for components and API routes.

```typescript
// File: apps/admin/lib/auth/role-guards.ts

import type { UserRole } from "./route-config";
import { hasPermission, type Permission } from "./permissions";

/**
 * Role hierarchy for comparison
 */
export const ROLE_HIERARCHY: Record<UserRole, number> = {
  system_admin: 4,
  support_manager: 3,
  support_agent: 2,
  customer: 1,
};

/**
 * Check if role A can manage role B
 * (can only manage roles with lower hierarchy)
 */
export function canManageRole(
  managerRole: UserRole,
  targetRole: UserRole
): boolean {
  return ROLE_HIERARCHY[managerRole] > ROLE_HIERARCHY[targetRole];
}

/**
 * Check if user is at least a certain role level
 */
export function isAtLeastRole(
  userRole: UserRole,
  minimumRole: UserRole
): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[minimumRole];
}

/**
 * Guard function for React components
 * Returns true if user has required role/permission
 */
export function useGuard(
  userRole: UserRole | undefined,
  options: {
    roles?: UserRole[];
    permissions?: Permission[];
    requireAll?: boolean;
  }
): boolean {
  if (!userRole) return false;

  const { roles, permissions, requireAll = false } = options;

  // Check roles
  if (roles && roles.length > 0) {
    const hasRole = roles.includes(userRole);
    if (!hasRole) return false;
  }

  // Check permissions
  if (permissions && permissions.length > 0) {
    if (requireAll) {
      return permissions.every((p) => hasPermission(userRole, p));
    } else {
      return permissions.some((p) => hasPermission(userRole, p));
    }
  }

  return true;
}

/**
 * Create a guard HOC for API routes
 */
export function createApiGuard(options: {
  roles?: UserRole[];
  permissions?: Permission[];
  requireTenant?: boolean;
}) {
  return async function guard(
    handler: (req: Request, context: any) => Promise<Response>,
    req: Request,
    context: any
  ): Promise<Response> {
    const userRole = req.headers.get("x-user-role") as UserRole | null;
    const tenantId = req.headers.get("x-tenant-id");

    // Check authentication
    if (!userRole) {
      return new Response(
        JSON.stringify({
          error: "Unauthorized",
          message: "Authentication required",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    // Check roles
    if (options.roles && !options.roles.includes(userRole)) {
      return new Response(
        JSON.stringify({ error: "Forbidden", message: "Insufficient role" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    // Check permissions
    if (options.permissions) {
      const hasRequiredPermissions = options.permissions.every((p) =>
        hasPermission(userRole, p)
      );
      if (!hasRequiredPermissions) {
        return new Response(
          JSON.stringify({
            error: "Forbidden",
            message: "Insufficient permissions",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    // Check tenant context
    if (options.requireTenant && !tenantId && userRole !== "system_admin") {
      return new Response(
        JSON.stringify({
          error: "Bad Request",
          message: "Tenant context required",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // Call the actual handler
    return handler(req, context);
  };
}
```

### 4.5 React Hook for Permission Checking (`usePermissions.ts`)

**Purpose:** React hook for checking permissions in components.

```typescript
// File: apps/admin/lib/auth/hooks/usePermissions.ts

"use client";

import { useMemo } from "react";
import { useAuth } from "@/app/providers";
import {
  hasPermission,
  hasAllPermissions,
  hasAnyPermission,
  getPermissionsForRole,
  type Permission,
} from "../permissions";
import { canManageRole, isAtLeastRole, ROLE_HIERARCHY } from "../role-guards";
import type { UserRole } from "../route-config";

export function usePermissions() {
  const { user } = useAuth();
  const role = (user?.role || "customer") as UserRole;

  return useMemo(
    () => ({
      // Basic role info
      role,
      roleLevel: ROLE_HIERARCHY[role],

      // Permission checks
      can: (permission: Permission) => hasPermission(role, permission),
      canAll: (permissions: Permission[]) =>
        hasAllPermissions(role, permissions),
      canAny: (permissions: Permission[]) =>
        hasAnyPermission(role, permissions),

      // Role checks
      isAtLeast: (minimumRole: UserRole) => isAtLeastRole(role, minimumRole),
      canManage: (targetRole: UserRole) => canManageRole(role, targetRole),

      // All permissions for current role
      permissions: getPermissionsForRole(role),

      // Convenience booleans
      isSystemAdmin: role === "system_admin",
      isManager: role === "support_manager" || role === "system_admin",
      isAgent: role === "support_agent",
      isCustomer: role === "customer",
      isStaff: ["system_admin", "support_manager", "support_agent"].includes(
        role
      ),
    }),
    [role]
  );
}

// Example usage in component:
// const { can, isManager, isAtLeast } = usePermissions()
// if (can('users.create')) { ... }
// if (isAtLeast('support_agent')) { ... }
```

### 4.6 Permission Gate Component (`PermissionGate.tsx`)

**Purpose:** Declarative component for conditional rendering based on permissions.

```typescript
// File: apps/admin/components/auth/permission-gate.tsx

"use client";

import { type ReactNode } from "react";
import { usePermissions } from "@/lib/auth/hooks/usePermissions";
import type { Permission } from "@/lib/auth/permissions";
import type { UserRole } from "@/lib/auth/route-config";

interface PermissionGateProps {
  children: ReactNode;
  fallback?: ReactNode;

  // Permission-based
  permission?: Permission;
  permissions?: Permission[];
  requireAll?: boolean;

  // Role-based
  roles?: UserRole[];
  minimumRole?: UserRole;
}

export function PermissionGate({
  children,
  fallback = null,
  permission,
  permissions,
  requireAll = true,
  roles,
  minimumRole,
}: PermissionGateProps) {
  const { can, canAll, canAny, isAtLeast, role } = usePermissions();

  let hasAccess = true;

  // Check single permission
  if (permission) {
    hasAccess = hasAccess && can(permission);
  }

  // Check multiple permissions
  if (permissions && permissions.length > 0) {
    hasAccess =
      hasAccess && (requireAll ? canAll(permissions) : canAny(permissions));
  }

  // Check roles
  if (roles && roles.length > 0) {
    hasAccess = hasAccess && roles.includes(role);
  }

  // Check minimum role
  if (minimumRole) {
    hasAccess = hasAccess && isAtLeast(minimumRole);
  }

  if (!hasAccess) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// Usage examples:
//
// <PermissionGate permission="users.create">
//   <Button>Create User</Button>
// </PermissionGate>
//
// <PermissionGate roles={['system_admin', 'support_manager']}>
//   <AdminPanel />
// </PermissionGate>
//
// <PermissionGate minimumRole="support_agent" fallback={<UpgradePrompt />}>
//   <AgentDashboard />
// </PermissionGate>
```

---

## 5. API Route Protection Pattern

### 5.1 Protected API Route Example

```typescript
// File: apps/admin/app/api/manager/users/route.ts

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase";
import { hasPermission } from "@/lib/auth/permissions";
import type { UserRole } from "@/lib/auth/route-config";

export async function GET(request: NextRequest) {
  const supabase = createSupabaseServerClient();

  // Get authenticated user
  const {
    data: { session },
    error: authError,
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Get user role from claims or database
  const userRole = await getUserRole(supabase, session.user.id);

  // Check permission
  if (!hasPermission(userRole, "users.read")) {
    return NextResponse.json(
      {
        error: "Forbidden",
        message: "You do not have permission to view users",
      },
      { status: 403 }
    );
  }

  // Get tenant context
  const tenantId = getTenantIdFromClaims(session);

  if (!tenantId && userRole !== "system_admin") {
    return NextResponse.json(
      { error: "Bad Request", message: "Tenant context required" },
      { status: 400 }
    );
  }

  // Fetch users - scoped to tenant
  const query = supabase.from("users").select("*");

  // System admin sees all, others see only their tenant
  if (userRole !== "system_admin" && tenantId) {
    // This assumes RLS is set up, but we double-check
    query.eq("tenant_id", tenantId);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ data });
}

// Helper function to get user role
async function getUserRole(supabase: any, userId: string): Promise<UserRole> {
  const { data } = await supabase
    .from("user_tenant_mapping")
    .select("role")
    .eq("user_id", userId)
    .eq("is_active", true)
    .single();

  return (data?.role || "customer") as UserRole;
}

// Helper to extract tenant ID from JWT claims
function getTenantIdFromClaims(session: any): string | null {
  try {
    const payload = JSON.parse(atob(session.access_token.split(".")[1]));
    return payload.tenant_id || null;
  } catch {
    return null;
  }
}
```

### 5.2 API Route Guard Wrapper (Alternative Pattern)

```typescript
// File: apps/admin/lib/auth/api-guard.ts

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase";
import { hasPermission, type Permission } from "./permissions";
import type { UserRole } from "./route-config";

interface GuardOptions {
  permissions?: Permission[];
  roles?: UserRole[];
  requireTenant?: boolean;
}

interface AuthContext {
  user: {
    id: string;
    email: string;
    role: UserRole;
  };
  tenantId: string | null;
  session: any;
}

type ProtectedHandler = (
  request: NextRequest,
  context: AuthContext
) => Promise<NextResponse>;

export function withAuth(options: GuardOptions, handler: ProtectedHandler) {
  return async function protectedRoute(
    request: NextRequest
  ): Promise<NextResponse> {
    const supabase = createSupabaseServerClient();

    // Authenticate
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get role
    const role = await getUserRole(supabase, session.user.id);
    const tenantId = getTenantIdFromClaims(session);

    // Check roles
    if (options.roles && !options.roles.includes(role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Check permissions
    if (options.permissions) {
      const hasAll = options.permissions.every((p) => hasPermission(role, p));
      if (!hasAll) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    // Check tenant
    if (options.requireTenant && !tenantId && role !== "system_admin") {
      return NextResponse.json({ error: "Tenant required" }, { status: 400 });
    }

    // Call handler with auth context
    return handler(request, {
      user: {
        id: session.user.id,
        email: session.user.email!,
        role,
      },
      tenantId,
      session,
    });
  };
}

// Usage:
// export const GET = withAuth(
//   { permissions: ['users.read'], requireTenant: true },
//   async (request, { user, tenantId }) => {
//     // Handler logic here
//   }
// )
```

---

## 6. Integration with Existing Code

### 6.1 Update `providers.tsx`

Add permission checking to the auth context:

```typescript
// Add to apps/admin/app/providers.tsx

import { usePermissions } from "@/lib/auth/hooks/usePermissions";

// Export permission hook alongside auth
export { usePermissions };

// Or add to existing AuthContext
interface AuthContextValue {
  user: User | null;
  loading: boolean;
  // Add permission utilities
  can: (permission: Permission) => boolean;
  isAtLeast: (role: UserRole) => boolean;
}
```

### 6.2 Update Navigation Filtering

```typescript
// Update apps/admin/lib/navigation.tsx

import { canAccessRoute, type UserRole } from "./auth/route-config";

export function getFilteredNavigation(role: UserRole): NavigationItem[] {
  const baseNavigation = getNavigationForRole(role);

  // Filter out items the user can't access
  return baseNavigation.filter((item) => canAccessRoute(role, item.href));
}
```

### 6.3 Protect Existing Components

```typescript
// Example: Update apps/admin/app/tenants/page.tsx

import { PermissionGate } from "@/components/auth/permission-gate";

export default function TenantsPage() {
  return (
    <PermissionGate roles={["system_admin"]} fallback={<AccessDenied />}>
      {/* Existing content */}
    </PermissionGate>
  );
}
```

---

## 7. Testing Checklist

### Unit Tests

- [ ] `canAccessRoute` returns correct values for all role/route combinations
- [ ] `hasPermission` correctly checks permission arrays
- [ ] `canManageRole` respects role hierarchy
- [ ] `findRouteConfig` matches routes correctly

### Integration Tests

- [ ] Middleware redirects unauthenticated users to login
- [ ] Middleware redirects unauthorized users to their dashboard
- [ ] API routes return 401 for unauthenticated requests
- [ ] API routes return 403 for unauthorized requests
- [ ] Tenant context is enforced for tenant-scoped routes

### E2E Tests

- [ ] Customer cannot navigate to /tenants
- [ ] Agent cannot navigate to /users
- [ ] Manager cannot navigate to /system-admins
- [ ] System admin can access all routes
- [ ] Redirect preserves intended destination after login

### Security Tests

- [ ] Cannot bypass middleware by manipulating cookies
- [ ] Cannot escalate privileges by modifying JWT
- [ ] Cross-tenant access is prevented
- [ ] Role changes take effect immediately

---

## 8. Acceptance Criteria

### Definition of Done

1. ✅ Middleware protects all routes based on role
2. ✅ Public routes (login, register) accessible without auth
3. ✅ Unauthorized access redirects to appropriate dashboard
4. ✅ Permission system provides granular control
5. ✅ React hook available for component-level checks
6. ✅ PermissionGate component for declarative UI gating
7. ✅ API routes validate permissions consistently
8. ✅ Tenant context enforced where required
9. ✅ No performance degradation from middleware
10. ✅ All tests pass

---

## 9. Security Considerations

### Do's

- ✅ Always validate on server side (never trust client)
- ✅ Use server-side session validation in middleware
- ✅ Log unauthorized access attempts
- ✅ Apply least privilege principle
- ✅ Double-check permissions in API routes (defense in depth)

### Don'ts

- ❌ Don't rely solely on client-side checks
- ❌ Don't expose role hierarchy logic to client
- ❌ Don't store sensitive permissions in localStorage
- ❌ Don't skip validation for "internal" routes
- ❌ Don't trust role information from request headers alone

---

## 10. Reference Files

| Purpose               | File Path                                     |
| --------------------- | --------------------------------------------- |
| Existing Auth Service | `apps/admin/lib/auth.ts`                      |
| Auth Context          | `apps/admin/app/providers.tsx`                |
| Navigation Config     | `apps/admin/lib/navigation.tsx`               |
| Existing Permissions  | `apps/admin/lib/auth.ts` (PERMISSIONS object) |
| Supabase Client       | `apps/admin/lib/supabase.ts`                  |
| Tenant Context        | `apps/admin/lib/tenant-context.tsx`           |
