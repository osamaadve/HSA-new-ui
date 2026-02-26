// =====================================================
// HSA HOOKS MODULE EXPORTS
// =====================================================

// Admin permissions hook (granular system admin permissions)
export { 
  useAdminPermissions,
  type PermissionKey,
  type UseAdminPermissionsReturn,
} from './use-admin-permissions'

// Dashboard data hook
export { useDashboardStats } from './use-dashboard-data'

// Navigation state hook
export { useNavigationState } from './use-navigation-state'

// Notification hooks
export { useNotifications } from './use-notifications'
export { useNotificationPreferences } from './use-notification-preferences'
export { useNotificationRealtime } from './use-notification-realtime'

// Ticket realtime hook
export { useTicketRealtime } from './use-ticket-realtime'

// Assignment hook
export { useAssignment } from './use-assignment'

// Performance monitoring hook
export { usePerformanceMonitor } from './use-performance-monitor'
