# Implementation Plan: Permissions Integration

## Overview

This implementation plan integrates the existing permissions foundation (Phase 1) across all UI components, pages, and API routes in the HSA admin application. The plan follows a structured 6-phase approach, building incrementally from navigation to API protection, with comprehensive testing throughout.

**Implementation Language:** TypeScript (React/Next.js)

**Existing Foundation (Phase 1 - Already Complete):**
- `useAdminPermissions` hook
- `AdminPermissionGate` component
- `AdminPermissionButton` component
- `AdminProtectedPage` component
- `withPermissionCheck` API middleware

## Tasks

- [x] 1. Phase 2: Navigation Integration
  - [x] 1.1 Implement navigation filtering with permission checks
    - Locate the sidebar/navigation component (likely `apps/admin/app/(admin)/admin-shell.tsx` or similar)
    - Import `useAdminPermissions` hook
    - Define navigation items array with permission mappings
    - Implement filtering logic using `useMemo` to show only permitted items
    - Ensure Dashboard is always visible regardless of permissions
    - Test with various permission combinations
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.7_

  - [ ]* 1.2 Write property test for navigation filtering
    - **Property 1: Navigation Filtering**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
    - Use fast-check to generate random permission sets
    - Verify only items with granted permissions are visible
    - Verify Dashboard is always visible
    - Run 100+ iterations with different permission combinations

  - [ ]* 1.3 Write unit tests for navigation edge cases
    - Test empty permission set (only Dashboard visible)
    - Test full permission set (all items visible)
    - Test permission updates trigger re-render
    - Test loading state handling
    - _Requirements: 1.7, 15.7_

- [x] 2. Phase 3: Core Pages Integration
  - [x] 2.1 Protect Tenants page with AdminProtectedPage
    - Wrap `apps/admin/app/(admin)/tenants/page.tsx` with `AdminProtectedPage`
    - Set required permission to `tenants.view`
    - Verify access denial shows Arabic message
    - Test navigation to dashboard button
    - _Requirements: 2.1, 2.5, 2.6_

  - [x] 2.2 Protect System Admins page with AdminProtectedPage
    - Wrap `apps/admin/app/(admin)/system-admins/page.tsx` with `AdminProtectedPage`
    - Set required permission to `system_admins.view`
    - _Requirements: 2.2_

  - [x] 2.3 Protect Templates page with AdminProtectedPage
    - Wrap `apps/admin/app/(admin)/templates/page.tsx` with `AdminProtectedPage`
    - Set required permission to `templates.view`
    - _Requirements: 2.3_

  - [x] 2.4 Protect Global Users page with AdminProtectedPage
    - Wrap `apps/admin/app/(admin)/global-users/page.tsx` with `AdminProtectedPage`
    - Set required permission to `global_users.view`
    - _Requirements: 2.4_

  - [ ]* 2.5 Write property test for page access control
    - **Property 5: Page Access Control**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**
    - Generate random permission sets
    - Verify access granted only when permission present
    - Test all four core pages
    - Verify denial message displayed correctly

  - [ ]* 2.6 Write unit tests for page protection
    - Test page renders when permission granted
    - Test denial message when permission denied
    - Test return to dashboard button functionality
    - Test Super Admin bypass
    - _Requirements: 2.5, 2.6, 2.7, 15.2_

- [x] 3. Checkpoint - Verify navigation and page protection
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Phase 3: Tenants List Action Buttons
  - [x] 4.1 Implement Create Tenant button permission
    - Locate Create Tenant button in tenants list component
    - Wrap with `AdminPermissionButton` component
    - Set permission to `tenants.create`
    - Set `hideWhenDenied` prop
    - _Requirements: 3.1_

  - [x] 4.2 Implement Tenants row action permissions
    - Locate edit, delete, and settings action buttons in tenant rows
    - Wrap each with `AdminPermissionGate` or create `AdminActionButton` helper
    - Set permissions: `tenants.edit`, `tenants.delete`, `tenants.manage_settings`
    - Use `disable` fallback mode with Arabic tooltips
    - _Requirements: 3.2, 3.3, 3.4, 3.5_

  - [ ]* 4.3 Write unit tests for tenant action buttons
    - Test Create button hidden when permission denied
    - Test row actions disabled with tooltips
    - Test Super Admin bypass
    - Test tooltip displays correct Arabic message
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 15.2, 15.3_

- [x] 5. Phase 3: System Admins Action Buttons
  - [x] 5.1 Implement Add Admin button permission
    - Locate Add Admin button in system admins list
    - Wrap with `AdminPermissionButton`
    - Set permission to `system_admins.create`
    - Set `hideWhenDenied` prop
    - _Requirements: 4.1_

  - [x] 5.2 Implement System Admins row action permissions
    - Locate edit, delete, and manage permissions buttons
    - Wrap with `AdminPermissionGate` with `disable` fallback
    - Set permissions: `system_admins.edit`, `system_admins.delete`, `system_admins.manage_permissions`
    - _Requirements: 4.2, 4.3, 4.4_

  - [x] 5.3 Implement self-permission edit prevention
    - Add logic to prevent admin from editing their own permissions
    - Check if target admin ID matches current admin ID
    - Show disabled state with special tooltip: "لا يمكنك تعديل صلاحياتك الخاصة"
    - Apply regardless of `system_admins.manage_permissions` permission
    - _Requirements: 4.5_

  - [ ]* 5.4 Write unit tests for system admin actions
    - Test Add button hidden when permission denied
    - Test row actions disabled with tooltips
    - Test self-edit prevention logic
    - Test Super Admin bypass (except self-edit)
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 15.2, 15.3_

- [x] 6. Phase 3: Templates Action Buttons
  - [x] 6.1 Implement Create Template button permission
    - Locate Create Template button
    - Wrap with `AdminPermissionButton`
    - Set permission to `templates.create`
    - Set `hideWhenDenied` prop
    - _Requirements: 5.1_

  - [x] 6.2 Implement Templates row action permissions
    - Locate edit, delete, and set default buttons
    - Wrap with `AdminPermissionGate` with `disable` fallback
    - Set permissions: `templates.edit`, `templates.delete`, `templates.set_default`
    - _Requirements: 5.2, 5.3, 5.4_

  - [ ]* 6.3 Write unit tests for template actions
    - Test Create button hidden when permission denied
    - Test row actions disabled with tooltips
    - Test Super Admin bypass
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 15.2, 15.3_

- [ ] 7. Checkpoint - Verify core pages and action buttons
  - Ensure all tests pass, ask the user if questions arise.

- [x] 8. Phase 4: Secondary Pages Integration
  - [x] 8.1 Protect Analytics page with permissions
    - Wrap `apps/admin/app/(admin)/analytics/page.tsx` with `AdminProtectedPage`
    - Set required permission to `analytics.view`
    - _Requirements: 7.1_

  - [x] 8.2 Implement Analytics export button permission
    - Locate export/download buttons in analytics page
    - Wrap with `AdminPermissionButton` with `hideWhenDenied`
    - Set permission to `analytics.export`
    - _Requirements: 7.2, 7.3_

  - [x] 8.3 Protect Billing page with permissions (if exists)
    - Wrap billing page with `AdminProtectedPage`
    - Set required permission to `billing.view`
    - Locate modification actions and wrap with permission gates
    - Set permission to `billing.manage` for edit actions
    - _Requirements: 8.1, 8.2, 8.3_

  - [x] 8.4 Protect Settings page with permissions (if exists)
    - Wrap settings page with `AdminProtectedPage`
    - Set required permission to `settings.view`
    - Implement read-only mode when `settings.edit` is denied
    - Disable all form inputs when lacking edit permission
    - Hide save buttons when lacking edit permission
    - _Requirements: 9.1, 9.2, 9.3_

  - [x] 8.5 Protect Activity Logs page with permissions (if exists)
    - Wrap activity logs page with `AdminProtectedPage`
    - Set required permission to `activity_logs.view`
    - Wrap export buttons with permission gates
    - Set permission to `activity_logs.export`
    - _Requirements: 10.1, 10.2, 10.3_

  - [ ]* 8.6 Write unit tests for secondary pages
    - Test each page protection
    - Test export button hiding
    - Test read-only mode for settings
    - Test Super Admin bypass
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 8.1, 8.2, 8.3, 8.4, 9.1, 9.2, 9.3, 9.4, 10.1, 10.2, 10.3, 10.4, 15.2_

- [x] 9. Phase 5: Tenant Settings Tabs Integration
  - [x] 9.1 Create tenant settings tabs configuration
    - Locate tenant detail page (likely `apps/admin/app/(admin)/tenants/[id]/page.tsx`)
    - Define `TenantSettingsTab` interface with permission mapping
    - Create array of 14 tabs with their respective permissions
    - Ensure Overview tab has no permission requirement
    - _Requirements: 6.14_

  - [x] 9.2 Implement tab filtering logic
    - Import `useAdminPermissions` hook
    - Use `useMemo` to filter tabs based on permissions
    - Implement logic to detect when only Overview is visible
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10, 6.11, 6.12, 6.13_

  - [x] 9.3 Implement limited access message
    - Create message component with shield icon
    - Display when `visibleTabs.length === 1` and only tab is Overview
    - Use Arabic text: "صلاحيات محدودة" and explanation message
    - Style with amber/warning colors
    - _Requirements: 6.15_

  - [x] 9.4 Implement lazy loading for tab components
    - Use React.lazy() for each tab component
    - Wrap with Suspense and loading skeleton
    - Optimize performance for large tenant settings
    - _Requirements: 13.5_

  - [ ]* 9.5 Write property test for tab filtering
    - **Property 12: Tab Filtering**
    - **Validates: Requirements 6.1-6.13**
    - Generate random permission sets for tenant settings
    - Verify only permitted tabs are visible
    - Verify Overview always visible
    - Test limited access message appears correctly

  - [ ]* 9.6 Write unit tests for tenant settings tabs
    - Test tab filtering with various permission combinations
    - Test Overview always visible
    - Test limited access message display logic
    - Test Super Admin sees all tabs
    - _Requirements: 6.1-6.16, 15.7_

- [x] 10. Checkpoint - Verify secondary pages and tenant tabs
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Phase 6: API Routes Protection - Tenants
  - [x] 11.1 Protect GET /api/admin/tenants
    - Locate `apps/admin/app/api/admin/tenants/route.ts`
    - Wrap GET handler with `withPermissionCheck`
    - Set permission to `tenants.view`
    - Enable `logAccess: true`
    - _Requirements: 11.1_

  - [x] 11.2 Protect POST /api/admin/tenants
    - Wrap POST handler with `withPermissionCheck`
    - Set permission to `tenants.create`
    - Enable `logAccess: true`
    - _Requirements: 11.2_

  - [x] 11.3 Protect PATCH /api/admin/tenants/[id]
    - Locate `apps/admin/app/api/admin/tenants/[id]/route.ts`
    - Wrap PATCH handler with `withPermissionCheck`
    - Set permission to `tenants.edit`
    - Enable `logAccess: true`
    - _Requirements: 11.3_

  - [x] 11.4 Protect DELETE /api/admin/tenants/[id]
    - Wrap DELETE handler with `withPermissionCheck`
    - Set permission to `tenants.delete`
    - Enable `logAccess: true`
    - _Requirements: 11.4_

  - [ ]* 11.5 Write API tests for tenants endpoints
    - Test each endpoint returns 200 when permission granted
    - Test each endpoint returns 403 when permission denied
    - Test 403 response includes correct error structure
    - Test Super Admin bypass
    - Test permission denial logging
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.17, 11.18, 11.19, 11.20, 15.3_

- [x] 12. Phase 6: API Routes Protection - System Admins
  - [x] 12.1 Protect system admins list endpoint
    - Locate `apps/admin/app/api/admin/system-admins/route.ts`
    - Wrap GET with `withPermissionCheck('system_admins.view')`
    - Wrap POST with `withPermissionCheck('system_admins.create')`
    - Enable `logAccess: true`
    - _Requirements: 11.5, 11.6_

  - [x] 12.2 Protect system admins detail endpoints
    - Locate `apps/admin/app/api/admin/system-admins/[id]/route.ts`
    - Wrap PATCH with `withPermissionCheck('system_admins.edit')`
    - Wrap DELETE with `withPermissionCheck('system_admins.delete')`
    - Enable `logAccess: true`
    - _Requirements: 11.7, 11.8_

  - [x] 12.3 Protect system admins permissions endpoint
    - Locate `apps/admin/app/api/admin/system-admins/[id]/permissions/route.ts`
    - Wrap PATCH with `withPermissionCheck('system_admins.manage_permissions')`
    - Add self-edit prevention logic (return 403 if target ID === current admin ID)
    - Return error code `SELF_EDIT_DENIED` for self-edit attempts
    - Enable `logAccess: true`
    - _Requirements: 11.9, 4.5_

  - [ ]* 12.4 Write API tests for system admins endpoints
    - Test all endpoints with granted/denied permissions
    - Test self-edit prevention on permissions endpoint
    - Test Super Admin bypass
    - Test error response structure
    - _Requirements: 11.5, 11.6, 11.7, 11.8, 11.9, 11.17, 11.18, 11.19, 11.20, 15.3_

- [x] 13. Phase 6: API Routes Protection - Templates
  - [x] 13.1 Protect templates list endpoint
    - Locate `apps/admin/app/api/admin/templates/route.ts`
    - Wrap GET with `withPermissionCheck('templates.view')`
    - Wrap POST with `withPermissionCheck('templates.create')`
    - Enable `logAccess: true`
    - _Requirements: 11.10, 11.11_

  - [x] 13.2 Protect templates detail endpoints
    - Locate `apps/admin/app/api/admin/templates/[id]/route.ts`
    - Wrap PATCH with `withPermissionCheck('templates.edit')`
    - Wrap DELETE with `withPermissionCheck('templates.delete')`
    - Enable `logAccess: true`
    - _Requirements: 11.12, 11.13_

  - [x] 13.3 Protect templates set-default endpoint
    - Locate `apps/admin/app/api/admin/templates/[id]/set-default/route.ts`
    - Wrap POST with `withPermissionCheck('templates.set_default')`
    - Enable `logAccess: true`
    - _Requirements: 11.14_

  - [ ]* 13.4 Write API tests for templates endpoints
    - Test all endpoints with granted/denied permissions
    - Test Super Admin bypass
    - Test error response structure
    - _Requirements: 11.10, 11.11, 11.12, 11.13, 11.14, 11.17, 11.18, 11.19, 11.20, 15.3_

- [x] 14. Phase 6: API Routes Protection - Global Users
  - [x] 14.1 Protect global users endpoints
    - Locate `apps/admin/app/api/admin/users/route.ts`
    - Wrap GET with `withPermissionCheck('global_users.view')`
    - Wrap POST with `withPermissionCheck('global_users.manage')`
    - Enable `logAccess: true`
    - _Requirements: 11.15, 11.16_

  - [x] 14.2 Protect global users detail endpoints
    - Locate `apps/admin/app/api/admin/users/[id]/route.ts`
    - Wrap PATCH with `withPermissionCheck('global_users.manage')`
    - Wrap DELETE with `withPermissionCheck('global_users.manage')`
    - Enable `logAccess: true`
    - _Requirements: 11.16_

  - [ ]* 14.3 Write API tests for global users endpoints
    - Test all endpoints with granted/denied permissions
    - Test Super Admin bypass
    - Test error response structure
    - _Requirements: 11.15, 11.16, 11.17, 11.18, 11.19, 11.20, 15.3_

- [x] 15. Checkpoint - Verify core API protection
  - Ensure all tests pass, ask the user if questions arise.

- [-] 16. Phase 6: API Routes Protection - Tenant Settings (13 endpoints)
  - [x] 16.1 Protect tenant users endpoints
    - Locate `apps/admin/app/api/admin/tenants/[id]/users/route.ts`
    - Wrap all methods with `withPermissionCheck('tenant_settings.users')`
    - Enable `logAccess: true`
    - _Requirements: 12.1_

  - [x] 16.2 Protect tenant teams endpoints
    - Locate tenant teams API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.teams')`
    - Enable `logAccess: true`
    - _Requirements: 12.2_

  - [x] 16.3 Protect tenant tickets endpoints
    - Locate tenant tickets API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.tickets')`
    - Enable `logAccess: true`
    - _Requirements: 12.3_

  - [ ] 16.4 Protect tenant knowledge base endpoints
    - Locate tenant knowledge base API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.knowledge_base')`
    - Enable `logAccess: true`
    - _Requirements: 12.4_

  - [ ] 16.5 Protect tenant integrations endpoints
    - Locate tenant integrations API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.integrations')`
    - Enable `logAccess: true`
    - _Requirements: 12.5_

  - [ ] 16.6 Protect tenant notifications endpoints
    - Locate tenant notifications API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.notifications')`
    - Enable `logAccess: true`
    - _Requirements: 12.6_

  - [x] 16.7 Protect tenant landing pages endpoints
    - Locate tenant landing pages API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.landing_pages')`
    - Enable `logAccess: true`
    - _Requirements: 12.7_

  - [x] 16.8 Protect tenant products endpoints
    - Locate tenant products API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.products')`
    - Enable `logAccess: true`
    - _Requirements: 12.8_

  - [x] 16.9 Protect tenant categories endpoints
    - Locate tenant categories API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.categories')`
    - Enable `logAccess: true`
    - _Requirements: 12.9_

  - [x] 16.10 Protect tenant districts endpoints
    - Locate tenant districts API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.districts')`
    - Enable `logAccess: true`
    - _Requirements: 12.10_

  - [x] 16.11 Protect tenant priorities endpoints
    - Locate tenant priorities API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.priorities')`
    - Enable `logAccess: true`
    - _Requirements: 12.11_

  - [x] 16.12 Protect tenant business settings endpoints
    - Locate tenant business settings API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.business_settings')`
    - Enable `logAccess: true`
    - _Requirements: 12.12_

  - [x] 16.13 Protect tenant escalations endpoints
    - Locate tenant escalations API routes
    - Wrap all methods with `withPermissionCheck('tenant_settings.escalations')`
    - Enable `logAccess: true`
    - _Requirements: 12.13_

  - [ ]* 16.14 Write property test for API permission enforcement
    - **Property 16: API Permission Enforcement**
    - **Validates: Requirements 11.1-11.20, 12.1-12.13**
    - Generate random permission sets
    - Test random API endpoints with granted/denied permissions
    - Verify 200 response when granted, 403 when denied
    - Verify error response structure
    - Test Super Admin bypass across all endpoints

  - [ ]* 16.15 Write integration tests for tenant settings APIs
    - Test all 13 tenant settings endpoints
    - Test permission enforcement for each
    - Test Super Admin bypass
    - Test error logging
    - _Requirements: 12.1-12.13, 11.17, 11.18, 11.19, 11.20, 15.3_

- [ ] 17. Phase 7: Testing & Refinement - Property-Based Tests
  - [ ]* 17.1 Write property test for Super Admin bypass
    - **Property 7: Super Admin Page Bypass**
    - **Property 18: Super Admin API Bypass**
    - **Validates: Requirements 2.7, 3.6, 4.6, 5.5, 6.16, 7.4, 8.4, 9.4, 10.4, 11.19**
    - Generate random permission sets with all permissions set to false
    - Set `can_access_all_data: true` and `admin_level: 'super_admin'`
    - Verify access granted to all pages and API endpoints
    - Test navigation shows all items

  - [ ]* 17.2 Write property test for permission caching
    - **Property 21: Permission Caching**
    - **Property 22: Cache Invalidation**
    - **Validates: Requirements 13.2, 13.3**
    - Test permission data retrieved from cache on subsequent checks
    - Test cache invalidation when permissions updated
    - Verify no redundant database queries

  - [ ]* 17.3 Write property test for permission check performance
    - **Property 20: Permission Check Performance**
    - **Validates: Requirements 13.1**
    - Measure time for permission checks to complete
    - Verify all checks complete within 100ms
    - Test with various permission set sizes

  - [ ]* 17.4 Write property test for UI fallback modes
    - **Property 23: Hidden Element Non-Rendering**
    - **Property 24: Disabled Element Visual State**
    - **Validates: Requirements 14.1, 14.2, 14.3**
    - Test hide mode: element not in DOM
    - Test disable mode: element rendered with 50% opacity
    - Test tooltip displays on hover for disabled elements

- [ ] 18. Phase 7: Testing & Refinement - Integration Tests
  - [ ]* 18.1 Write end-to-end navigation test
    - Test complete navigation flow with limited permissions
    - Verify only permitted pages accessible
    - Test navigation updates when permissions change
    - _Requirements: 1.1-1.7, 15.6, 15.7_

  - [ ]* 18.2 Write end-to-end tenant management test
    - Test complete tenant CRUD flow with various permissions
    - Test UI buttons show/hide/disable correctly
    - Test API calls succeed/fail based on permissions
    - _Requirements: 3.1-3.6, 11.1-11.4, 15.5_

  - [ ]* 18.3 Write end-to-end tenant settings test
    - Test tenant detail page with various permission combinations
    - Test tab filtering and limited access message
    - Test API calls for each tenant setting area
    - _Requirements: 6.1-6.16, 12.1-12.13, 15.7_

  - [ ]* 18.4 Write permission change reactivity test
    - Simulate permission update for logged-in admin
    - Verify UI updates immediately (navigation, buttons, tabs)
    - Verify cache invalidation occurs
    - _Requirements: 1.7, 13.3, 15.6_

- [ ] 19. Phase 7: Testing & Refinement - Performance Optimization
  - [ ] 19.1 Optimize permission check memoization
    - Review all `useMemo` and `useCallback` usage
    - Ensure permission checks don't cause unnecessary re-renders
    - Add React.memo to permission gate components if needed
    - _Requirements: 13.5_

  - [ ] 19.2 Implement permission data prefetching
    - Ensure permission data loaded early in app initialization
    - Add loading states to prevent flash of unauthorized content
    - Optimize Supabase query for admin permissions
    - _Requirements: 13.1, 13.2_

  - [ ]* 19.3 Run performance benchmarks
    - Measure permission check execution time
    - Measure page load time with permission checks
    - Verify 100ms target met
    - Identify and fix any performance bottlenecks
    - _Requirements: 13.1, 15.8_

- [ ] 20. Phase 7: Testing & Refinement - Code Coverage
  - [ ]* 20.1 Generate code coverage report
    - Run all unit, integration, and property tests
    - Generate coverage report with Istanbul/NYC
    - Identify uncovered code paths
    - _Requirements: 15.8_

  - [ ]* 20.2 Write additional tests for uncovered code
    - Add tests to reach 90%+ overall coverage
    - Ensure 95%+ coverage for permission-related code
    - Focus on edge cases and error paths
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.5, 15.8_

- [ ] 21. Final Checkpoint - Complete testing and verification
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional testing tasks and can be skipped for faster MVP delivery
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key milestones
- Property tests validate universal correctness properties using fast-check
- Unit tests validate specific examples and edge cases
- Integration tests validate end-to-end flows across multiple components
- Performance tests ensure the 100ms permission check target is met
- All API routes must use `withPermissionCheck` middleware with `logAccess: true`
- All UI components must use existing foundation components (AdminPermissionGate, AdminPermissionButton, AdminProtectedPage)
- Super Admin bypass (`can_access_all_data: true`) must be tested across all permission checks
- Self-permission editing prevention is a special case that applies regardless of permissions
- Arabic language must be used for all user-facing permission denial messages
- Permission caching and memoization are critical for performance
