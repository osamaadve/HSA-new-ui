# Requirements Document: Permissions Integration

## Introduction

This document specifies the requirements for integrating granular permission controls throughout the HSA admin application. The feature builds upon the existing permissions foundation (Phase 1) to implement comprehensive access control across navigation, pages, UI components, and API routes. The integration follows a phased approach covering navigation filtering, page protection, component-level controls, and API security.

## Glossary

- **System_Admin**: A user with administrative access to the HSA platform with specific granular permissions
- **Permission_Key**: A string identifier following the `{resource}.{action}` pattern (e.g., `tenants.view`, `templates.create`)
- **Permission_Gate**: A UI component that conditionally renders content based on permission checks
- **Protected_Page**: A page component wrapped with permission verification that redirects unauthorized users
- **API_Guard**: Middleware that validates permissions before executing API route handlers
- **Navigation_Item**: A sidebar menu entry that may be filtered based on permissions
- **Tenant_Settings_Tab**: A tab within the tenant detail page managing specific tenant configuration areas
- **Fallback_Mode**: The behavior when a user lacks required permissions (hide, disable, message, blur)
- **Super_Admin**: A system admin with `can_access_all_data` flag that bypasses permission checks
- **Resource**: The entity being accessed (tenants, templates, system_admins, analytics, billing, settings, activity_logs, tenant_settings, global_users)
- **Action**: The operation being performed (view, create, edit, delete, manage, export, set_default, manage_permissions, manage_settings)

## Requirements

### Requirement 1: Navigation Permission Filtering

**User Story:** As a system admin, I want the sidebar navigation to only show menu items I have permission to access, so that I am not confused by options I cannot use.

#### Acceptance Criteria

1. WHEN THE System_Admin views the sidebar, THE Navigation_System SHALL filter menu items based on the admin's permissions
2. THE Navigation_System SHALL hide the "المستأجرين" (Tenants) menu item WHEN the admin lacks `tenants.view` permission
3. THE Navigation_System SHALL hide the "المستخدمين" (Global Users) menu item WHEN the admin lacks `global_users.view` permission
4. THE Navigation_System SHALL hide the "مسؤولي النظام" (System Admins) menu item WHEN the admin lacks `system_admins.view` permission
5. THE Navigation_System SHALL always show the "لوحة التحكم" (Dashboard) menu item regardless of permissions
6. WHEN a Super_Admin with `can_access_all_data` views the sidebar, THE Navigation_System SHALL show all menu items
7. THE Navigation_System SHALL update the visible menu items WHEN the admin's permissions change

### Requirement 2: Core Page Permission Protection

**User Story:** As a system admin, I want to be prevented from accessing pages I don't have permission for, so that the system enforces proper access control.

#### Acceptance Criteria

1. WHEN THE System_Admin navigates to the Tenants list page, THE Page_Protection_System SHALL require `tenants.view` permission
2. WHEN THE System_Admin navigates to the System Admins list page, THE Page_Protection_System SHALL require `system_admins.view` permission
3. WHEN THE System_Admin navigates to the Templates list page, THE Page_Protection_System SHALL require `templates.view` permission
4. WHEN THE System_Admin navigates to the Global Users page, THE Page_Protection_System SHALL require `global_users.view` permission
5. WHEN THE System_Admin lacks the required permission, THE Page_Protection_System SHALL display an Arabic message "لا تملك صلاحية الوصول لهذه الصفحة"
6. WHEN THE System_Admin lacks the required permission, THE Page_Protection_System SHALL provide a button to return to the dashboard
7. THE Page_Protection_System SHALL allow Super_Admin with `can_access_all_data` to access all pages

### Requirement 3: Tenant List Action Permissions

**User Story:** As a system admin, I want action buttons on the tenants list to be controlled by my permissions, so that I can only perform actions I'm authorized for.

#### Acceptance Criteria

1. WHEN THE System_Admin views the tenants list, THE UI_System SHALL hide the "إنشاء مستأجر" (Create Tenant) button WHEN the admin lacks `tenants.create` permission
2. WHEN THE System_Admin views a tenant row, THE UI_System SHALL disable the edit action with a tooltip WHEN the admin lacks `tenants.edit` permission
3. WHEN THE System_Admin views a tenant row, THE UI_System SHALL disable the delete action with a tooltip WHEN the admin lacks `tenants.delete` permission
4. WHEN THE System_Admin views a tenant row, THE UI_System SHALL disable the settings action with a tooltip WHEN the admin lacks `tenants.manage_settings` permission
5. THE UI_System SHALL display the Arabic tooltip "لا تملك صلاحية الوصول لهذه الميزة" for disabled actions
6. THE UI_System SHALL allow all actions for Super_Admin with `can_access_all_data`

### Requirement 4: System Admins Management Permissions

**User Story:** As a system admin, I want system admin management actions to be controlled by my permissions, so that only authorized admins can manage other admins.

#### Acceptance Criteria

1. WHEN THE System_Admin views the system admins list, THE UI_System SHALL hide the "إضافة مسؤول" (Add Admin) button WHEN the admin lacks `system_admins.create` permission
2. WHEN THE System_Admin views an admin row, THE UI_System SHALL disable the edit action WHEN the admin lacks `system_admins.edit` permission
3. WHEN THE System_Admin views an admin row, THE UI_System SHALL disable the delete action WHEN the admin lacks `system_admins.delete` permission
4. WHEN THE System_Admin views an admin row, THE UI_System SHALL disable the permissions management action WHEN the admin lacks `system_admins.manage_permissions` permission
5. THE UI_System SHALL prevent an admin from editing their own permissions regardless of `system_admins.manage_permissions`
6. THE UI_System SHALL allow all actions for Super_Admin with `can_access_all_data`

### Requirement 5: Templates Management Permissions

**User Story:** As a system admin, I want template management actions to be controlled by my permissions, so that only authorized admins can modify templates.

#### Acceptance Criteria

1. WHEN THE System_Admin views the templates list, THE UI_System SHALL hide the "إنشاء قالب" (Create Template) button WHEN the admin lacks `templates.create` permission
2. WHEN THE System_Admin views a template row, THE UI_System SHALL disable the edit action WHEN the admin lacks `templates.edit` permission
3. WHEN THE System_Admin views a template row, THE UI_System SHALL disable the delete action WHEN the admin lacks `templates.delete` permission
4. WHEN THE System_Admin views a template row, THE UI_System SHALL disable the "تعيين كافتراضي" (Set as Default) action WHEN the admin lacks `templates.set_default` permission
5. THE UI_System SHALL allow all actions for Super_Admin with `can_access_all_data`

### Requirement 6: Tenant Settings Tab Permissions

**User Story:** As a system admin, I want tenant settings tabs to be controlled by granular permissions, so that I can only access the configuration areas I'm authorized for.

#### Acceptance Criteria

1. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "المستخدمون" (Users) tab WHEN the admin lacks `tenant_settings.users` permission
2. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "الفرق" (Teams) tab WHEN the admin lacks `tenant_settings.teams` permission
3. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "التذاكر" (Tickets) tab WHEN the admin lacks `tenant_settings.tickets` permission
4. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "قاعدة المعرفة" (Knowledge Base) tab WHEN the admin lacks `tenant_settings.knowledge_base` permission
5. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "التكاملات" (Integrations) tab WHEN the admin lacks `tenant_settings.integrations` permission
6. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "الإشعارات" (Notifications) tab WHEN the admin lacks `tenant_settings.notifications` permission
7. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "الصفحة المقصودة" (Landing Pages) tab WHEN the admin lacks `tenant_settings.landing_pages` permission
8. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "المنتجات" (Products) tab WHEN the admin lacks `tenant_settings.products` permission
9. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "كتالوج الخدمات" (Services) tab WHEN the admin lacks `tenant_settings.categories` permission
10. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "المديريات" (Districts) tab WHEN the admin lacks `tenant_settings.districts` permission
11. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "الأولويات" (Priorities) tab WHEN the admin lacks `tenant_settings.priorities` permission
12. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "إعدادات العمل" (Business Settings) tab WHEN the admin lacks `tenant_settings.business_settings` permission
13. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL hide the "التصعيد" (Escalations) tab WHEN the admin lacks `tenant_settings.escalations` permission
14. WHEN THE System_Admin views the tenant detail page, THE Tab_System SHALL always show the "نظرة عامة" (Overview) tab regardless of permissions
15. WHEN THE System_Admin has no visible tabs except Overview, THE Tab_System SHALL display a message indicating limited access
16. THE Tab_System SHALL show all tabs for Super_Admin with `can_access_all_data`

### Requirement 7: Analytics and Reporting Permissions

**User Story:** As a system admin, I want analytics features to be controlled by permissions, so that sensitive business data is only accessible to authorized admins.

#### Acceptance Criteria

1. WHEN THE System_Admin navigates to the analytics page, THE Page_Protection_System SHALL require `analytics.view` permission
2. WHEN THE System_Admin views analytics data, THE UI_System SHALL hide export buttons WHEN the admin lacks `analytics.export` permission
3. WHEN THE System_Admin views analytics charts, THE UI_System SHALL disable data download options WHEN the admin lacks `analytics.export` permission
4. THE Analytics_System SHALL allow full access for Super_Admin with `can_access_all_data`

### Requirement 8: Billing Management Permissions

**User Story:** As a system admin, I want billing features to be controlled by permissions, so that financial data is only accessible to authorized admins.

#### Acceptance Criteria

1. WHEN THE System_Admin navigates to billing pages, THE Page_Protection_System SHALL require `billing.view` permission
2. WHEN THE System_Admin views billing data, THE UI_System SHALL disable modification actions WHEN the admin lacks `billing.manage` permission
3. WHEN THE System_Admin views subscription details, THE UI_System SHALL hide payment method updates WHEN the admin lacks `billing.manage` permission
4. THE Billing_System SHALL allow full access for Super_Admin with `can_access_all_data`

### Requirement 9: Settings Management Permissions

**User Story:** As a system admin, I want system settings to be controlled by permissions, so that critical configurations are only modifiable by authorized admins.

#### Acceptance Criteria

1. WHEN THE System_Admin navigates to settings pages, THE Page_Protection_System SHALL require `settings.view` permission
2. WHEN THE System_Admin views settings, THE UI_System SHALL disable all form inputs WHEN the admin lacks `settings.edit` permission
3. WHEN THE System_Admin views settings, THE UI_System SHALL hide save buttons WHEN the admin lacks `settings.edit` permission
4. THE Settings_System SHALL allow full access for Super_Admin with `can_access_all_data`

### Requirement 10: Activity Logs Access Permissions

**User Story:** As a system admin, I want activity logs to be controlled by permissions, so that audit trails are only accessible to authorized admins.

#### Acceptance Criteria

1. WHEN THE System_Admin navigates to activity logs, THE Page_Protection_System SHALL require `activity_logs.view` permission
2. WHEN THE System_Admin views activity logs, THE UI_System SHALL hide export buttons WHEN the admin lacks `activity_logs.export` permission
3. WHEN THE System_Admin views activity logs, THE UI_System SHALL disable CSV download options WHEN the admin lacks `activity_logs.export` permission
4. THE Activity_Logs_System SHALL allow full access for Super_Admin with `can_access_all_data`

### Requirement 11: API Route Permission Protection

**User Story:** As a system admin, I want all API routes to enforce permission checks, so that unauthorized API access is prevented at the server level.

#### Acceptance Criteria

1. WHEN THE System_Admin calls GET `/api/admin/tenants`, THE API_Guard SHALL require `tenants.view` permission
2. WHEN THE System_Admin calls POST `/api/admin/tenants`, THE API_Guard SHALL require `tenants.create` permission
3. WHEN THE System_Admin calls PATCH `/api/admin/tenants/[id]`, THE API_Guard SHALL require `tenants.edit` permission
4. WHEN THE System_Admin calls DELETE `/api/admin/tenants/[id]`, THE API_Guard SHALL require `tenants.delete` permission
5. WHEN THE System_Admin calls GET `/api/admin/system-admins`, THE API_Guard SHALL require `system_admins.view` permission
6. WHEN THE System_Admin calls POST `/api/admin/system-admins`, THE API_Guard SHALL require `system_admins.create` permission
7. WHEN THE System_Admin calls PATCH `/api/admin/system-admins/[id]`, THE API_Guard SHALL require `system_admins.edit` permission
8. WHEN THE System_Admin calls DELETE `/api/admin/system-admins/[id]`, THE API_Guard SHALL require `system_admins.delete` permission
9. WHEN THE System_Admin calls PATCH `/api/admin/system-admins/[id]/permissions`, THE API_Guard SHALL require `system_admins.manage_permissions` permission
10. WHEN THE System_Admin calls GET `/api/admin/templates`, THE API_Guard SHALL require `templates.view` permission
11. WHEN THE System_Admin calls POST `/api/admin/templates`, THE API_Guard SHALL require `templates.create` permission
12. WHEN THE System_Admin calls PATCH `/api/admin/templates/[id]`, THE API_Guard SHALL require `templates.edit` permission
13. WHEN THE System_Admin calls DELETE `/api/admin/templates/[id]`, THE API_Guard SHALL require `templates.delete` permission
14. WHEN THE System_Admin calls POST `/api/admin/templates/[id]/set-default`, THE API_Guard SHALL require `templates.set_default` permission
15. WHEN THE System_Admin calls GET `/api/admin/users`, THE API_Guard SHALL require `global_users.view` permission
16. WHEN THE System_Admin calls any user management endpoint, THE API_Guard SHALL require `global_users.manage` permission
17. WHEN THE System_Admin lacks required permissions, THE API_Guard SHALL return HTTP 403 with error code `PERMISSION_DENIED`
18. WHEN THE System_Admin lacks required permissions, THE API_Guard SHALL return a JSON response with `success: false` and `required` array listing needed permissions
19. THE API_Guard SHALL bypass permission checks for Super_Admin with `can_access_all_data`
20. THE API_Guard SHALL log all permission denial attempts with admin ID, requested resource, and timestamp

### Requirement 12: Tenant Settings API Protection

**User Story:** As a system admin, I want tenant settings API endpoints to enforce granular permissions, so that configuration changes are properly authorized.

#### Acceptance Criteria

1. WHEN THE System_Admin calls tenant user management endpoints, THE API_Guard SHALL require `tenant_settings.users` permission
2. WHEN THE System_Admin calls tenant team management endpoints, THE API_Guard SHALL require `tenant_settings.teams` permission
3. WHEN THE System_Admin calls tenant ticket settings endpoints, THE API_Guard SHALL require `tenant_settings.tickets` permission
4. WHEN THE System_Admin calls tenant knowledge base endpoints, THE API_Guard SHALL require `tenant_settings.knowledge_base` permission
5. WHEN THE System_Admin calls tenant integration endpoints, THE API_Guard SHALL require `tenant_settings.integrations` permission
6. WHEN THE System_Admin calls tenant notification endpoints, THE API_Guard SHALL require `tenant_settings.notifications` permission
7. WHEN THE System_Admin calls tenant landing page endpoints, THE API_Guard SHALL require `tenant_settings.landing_pages` permission
8. WHEN THE System_Admin calls tenant product endpoints, THE API_Guard SHALL require `tenant_settings.products` permission
9. WHEN THE System_Admin calls tenant category endpoints, THE API_Guard SHALL require `tenant_settings.categories` permission
10. WHEN THE System_Admin calls tenant district endpoints, THE API_Guard SHALL require `tenant_settings.districts` permission
11. WHEN THE System_Admin calls tenant priority endpoints, THE API_Guard SHALL require `tenant_settings.priorities` permission
12. WHEN THE System_Admin calls tenant business settings endpoints, THE API_Guard SHALL require `tenant_settings.business_settings` permission
13. WHEN THE System_Admin calls tenant escalation endpoints, THE API_Guard SHALL require `tenant_settings.escalations` permission

### Requirement 13: Permission Check Performance

**User Story:** As a system admin, I want permission checks to be performant, so that the application remains responsive.

#### Acceptance Criteria

1. WHEN THE System_Admin loads a page, THE Permission_System SHALL complete all permission checks within 100ms
2. WHEN THE System_Admin navigates between pages, THE Permission_System SHALL cache permission data to avoid redundant database queries
3. WHEN THE System_Admin's permissions are updated, THE Permission_System SHALL invalidate the cache and fetch fresh data
4. THE Permission_System SHALL use the existing `useAdminPermissions` hook for client-side checks to ensure consistency
5. THE Permission_System SHALL minimize re-renders by memoizing permission check results

### Requirement 14: Permission Denial User Experience

**User Story:** As a system admin, I want clear feedback when I lack permissions, so that I understand why I cannot access certain features.

#### Acceptance Criteria

1. WHEN THE System_Admin encounters a hidden element, THE UI_System SHALL not render any placeholder or indication
2. WHEN THE System_Admin encounters a disabled element, THE UI_System SHALL display it with 50% opacity and show a tooltip on hover
3. WHEN THE System_Admin hovers over a disabled element, THE UI_System SHALL display the Arabic message "لا تملك صلاحية الوصول لهذه الميزة" with a lock icon
4. WHEN THE System_Admin encounters a blocked page, THE UI_System SHALL display a centered message with a shield icon and return button
5. WHEN THE System_Admin encounters a blocked API call, THE API_System SHALL return a descriptive error message in Arabic
6. THE UI_System SHALL use consistent styling for all permission-related messages across the application

### Requirement 15: Permission Testing and Validation

**User Story:** As a developer, I want comprehensive testing for permission integration, so that access control works correctly across all scenarios.

#### Acceptance Criteria

1. THE Test_Suite SHALL include unit tests for each permission gate component
2. THE Test_Suite SHALL include integration tests for protected pages with various permission combinations
3. THE Test_Suite SHALL include API tests verifying permission enforcement on all protected routes
4. THE Test_Suite SHALL test Super_Admin bypass behavior across all permission checks
5. THE Test_Suite SHALL test permission denial scenarios for each resource and action combination
6. THE Test_Suite SHALL verify that permission changes are reflected immediately in the UI
7. THE Test_Suite SHALL test navigation filtering with different permission sets
8. THE Test_Suite SHALL achieve at least 90% code coverage for permission-related code
