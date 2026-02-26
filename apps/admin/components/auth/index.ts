// =====================================================
// HSA AUTH COMPONENTS EXPORTS
// =====================================================

// Role-based permission components (tenant users)
export { PermissionGate, PermissionDeny, withPermission } from './permission-gate'
export { ProtectedRoute, withAuth } from './protected-route'

// System admin permission components (granular permissions)
export { 
  AdminPermissionGate, 
  AdminPermissionDeny, 
  withAdminPermission 
} from './admin-permission-gate'

export { 
  AdminPermissionButton, 
  AdminActionButton 
} from './admin-permission-button'

export { 
  AdminProtectedPage, 
  withAdminPageProtection 
} from './admin-protected-page'
