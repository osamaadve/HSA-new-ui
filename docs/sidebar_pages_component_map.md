# Sidebar Pages & Full Component Tree

Full expansion of every sidebar page → its page component → all sub-components with exact file paths.

---

## 🔵 ADMIN Sidebar

### 1. Dashboard `/dashboard`

**Page:** `app/(admin)/dashboard/page.tsx`

| Component          | Path                                          | Notes             |
| ------------------ | --------------------------------------------- | ----------------- |
| [DashboardContent](file:///d:/Projects/Web/HSA/apps/admin/app/%28admin%29/dashboard/dashboard-content.tsx#21-215) | `app/(admin)/dashboard/dashboard-content.tsx` |                   |
| ↳ [Badge](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/page.tsx#179-192)          | `components/ui/badge`                         |                   |
| ↳ `useBranding()`  | `lib/branding/branding-context`               | ✅ Branding-aware |

---

### 2. Tenants `/tenants`

**Page:** `app/(admin)/tenants/page.tsx`

| Component                 | Path                                          | Notes                        |
| ------------------------- | --------------------------------------------- | ---------------------------- |
| [TenantsContent](file:///d:/Projects/Web/HSA/apps/admin/app/%28admin%29/tenants/tenants-content.tsx#48-820)          | `app/(admin)/tenants/tenants-content.tsx`     |                              |
| ↳ [StatCard](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-whatsapp-templates/page.tsx#400-415)              | `components/ui/card`                          |                              |
| ↳ [TenantsTable](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/tenants-table.tsx#39-111)          | [components/tenants/tenants-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/tenants-table.tsx)        | ✅ Uses semantic `COLOR_MAP` |
| ↳↳ `DataTable`            | `components/ui/table`                         |                              |
| ↳↳ `TenantStatusBadge`    | `components/tenants/tenant-status-badge.tsx`  |                              |
| ↳↳ `TenantActions`        | `components/tenants/tenant-actions.tsx`       |                              |
| ↳ `TemplateSelector`      | `components/tenants/template-selector.tsx`    |                              |
| ↳ `Modal / ModalContent`  | `components/ui/modal`                         |                              |
| ↳ `AdminPermissionButton` | `components/auth/admin-permission-button.tsx` |                              |

**Tenant Detail Page** `app/(admin)/tenants/[id]/page.tsx` (reached by clicking a row):

| Component                 | Path                                                    |
| ------------------------- | ------------------------------------------------------- |
| `TenantStatusBadge`       | `components/tenants/tenant-status-badge.tsx`            |
| `TenantActions`           | `components/tenants/tenant-actions.tsx`                 |
| `TenantSettingsSidebar`   | `components/tenants/tenant-settings-sidebar.tsx`        |
| `TenantSettingsMobileNav` | `components/tenants/tenant-settings-mobile-nav.tsx`     |
| **Lazy-loaded tabs:**     |                                                         |
| `UserManagementTab`       | `components/tenants/tabs/user-management-tab.tsx`       |
| `TeamManagementTab`       | `components/tenants/tabs/team-management-tab.tsx`       |
| `TicketSettingsTab`       | `components/tenants/tabs/ticket-settings-tab.tsx`       |
| `KnowledgeBaseTab`        | `components/tenants/tabs/knowledge-base-tab.tsx`        |
| `IntegrationsTab`         | `components/tenants/tabs/integrations-tab.tsx`          |
| `AIPlatformSettingsTab`   | `components/tenants/tabs/ai-platform-settings-tab.tsx`  |
| `AILimitsTab`             | `components/tenants/tabs/ai-limits-tab.tsx`             |
| `AICredentialsTab`        | `components/tenants/tabs/ai-credentials-tab.tsx`        |
| `NotificationSettingsTab` | `components/tenants/tabs/notification-settings-tab.tsx` |
| `BusinessSettingsTab`     | `components/tenants/tabs/business-settings-tab.tsx`     |
| `EscalationSettingsTab`   | `components/tenants/tabs/escalation-settings-tab.tsx`   |
| [LandingPageTab](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/tabs/landing-page-tab.tsx#36-522)          | [components/tenants/tabs/landing-page-tab.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/tabs/landing-page-tab.tsx)          |
| `DistrictsTab`            | `components/tenants/tabs/districts-tab.tsx`             |
| `ServiceCatalogTab`       | `components/tenants/tabs/service-catalog-tab.tsx`       |
| `ProductsTab`             | `components/tenants/tabs/products-tab.tsx`              |

**LandingPageTab sub-components** ([components/tenants/tabs/landing-page-tab.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/tabs/landing-page-tab.tsx)):

| Component               | Path                                                               |
| ----------------------- | ------------------------------------------------------------------ |
| `BrandingSection`       | `components/tenants/tabs/landing-page/branding-section.tsx`        |
| `SectionBuilder`        | `components/tenants/tabs/landing-page/section-builder.tsx`         |
| `CtaConfiguration`      | `components/tenants/tabs/landing-page/cta-configuration.tsx`       |
| `SeoSettings`           | `components/tenants/tabs/landing-page/seo-settings.tsx`            |
| `PreviewPanel`          | `components/tenants/tabs/landing-page/preview-panel.tsx`           |
| `ThemeSettingsSection`  | `components/tenants/tabs/landing-page/theme-settings.tsx`          |
| `HeaderSettingsSection` | `components/tenants/tabs/landing-page/header-settings.tsx`         |
| `FooterSettingsSection` | `components/tenants/tabs/landing-page/footer-settings.tsx`         |
| `BannerSettingsEditor`  | `components/tenants/tabs/landing-page/banner-settings.tsx`         |
| `VersionHistory`        | `components/tenants/tabs/landing-page/version-history.tsx`         |
| `ExportImport`          | `components/tenants/tabs/landing-page/export-import.tsx`           |
| `CustomDomainSettings`  | `components/tenants/tabs/landing-page/custom-domain-settings.tsx`  |
| _(also available)_      | `components/tenants/tabs/landing-page/color-template-selector.tsx` |
|                         | `components/tenants/tabs/landing-page/nav-items-editor.tsx`        |
|                         | `components/tenants/tabs/landing-page/section-style-editor.tsx`    |
|                         | `components/tenants/tabs/landing-page/section-item-editors.tsx`    |
|                         | `components/tenants/tabs/landing-page/social-links-editor.tsx`     |
|                         | `components/tenants/tabs/landing-page/hero-settings-editor.tsx`    |

**Other tenant-level modals** `components/tenants/`:

| File                                |
| ----------------------------------- |
| [add-team-members-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/add-team-members-modal.tsx)        |
| [create-category-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-category-modal.tsx)         |
| [create-district-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-district-modal.tsx)         |
| [create-priority-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-priority-modal.tsx)         |
| [create-product-category-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-product-category-modal.tsx) |
| [create-product-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-product-modal.tsx)          |
| [create-service-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-service-modal.tsx)          |
| [create-team-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-team-modal.tsx)             |
| [create-ticket-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-ticket-modal.tsx)           |
| [create-user-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/create-user-modal.tsx)             |
| [edit-category-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-category-modal.tsx)           |
| [edit-district-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-district-modal.tsx)           |
| [edit-priority-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-priority-modal.tsx)           |
| [edit-product-category-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-product-category-modal.tsx)   |
| [edit-product-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-product-modal.tsx)            |
| [edit-service-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-service-modal.tsx)            |
| [edit-team-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-team-modal.tsx)               |
| [edit-tenant-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-tenant-modal.tsx)             |
| [edit-ticket-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-ticket-modal.tsx)             |
| [edit-user-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/edit-user-modal.tsx)               |
| [hierarchical-categories-view.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/hierarchical-categories-view.tsx)  |
| [service-select.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/service-select.tsx)                |
| [district-select.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/district-select.tsx)               |

---

### 3. Global Users `/global-users`

**Page:** `app/(admin)/global-users/page.tsx`

| Component                                 | Path                                             | Notes                                                                          |
| ----------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| [UserManagementDashboard](file:///d:/Projects/Web/HSA/apps/admin/components/admin/user-management-dashboard.tsx#33-486)                 | [components/admin/user-management-dashboard.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/admin/user-management-dashboard.tsx) | ⚠️ Hardcoded role/workload color strings in `roles[]` and [getWorkloadBadge()](file:///d:/Projects/Web/HSA/apps/admin/components/admin/user-management-dashboard.tsx#126-133) |
| ↳ `Avatar / AvatarImage / AvatarFallback` | `components/ui/avatar`                           |                                                                                |
| ↳ [Badge](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/page.tsx#179-192)                                 | `components/ui/badge`                            |                                                                                |
| `InviteUserModal`                         | [components/admin/invite-user-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/admin/invite-user-modal.tsx)         |                                                                                |

---

### 4. System Admins `/system-admins`

**Page:** `app/(admin)/system-admins/page.tsx`

| Component                  | Path                                                      |
| -------------------------- | --------------------------------------------------------- |
| `CreateAdminModal`         | [components/system-admins/create-admin-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/create-admin-modal.tsx)         |
| [SystemAdminsTable](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/system-admins-table.tsx#48-402)        | [components/system-admins/system-admins-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/system-admins-table.tsx)        |
| ↳ `EditAdminModal`         | [components/system-admins/edit-admin-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/edit-admin-modal.tsx)           |
| ↳ `AdminActivityLog`      | [components/system-admins/admin-activity-log.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/admin-activity-log.tsx)         |
| ↳ `BulkActionsToolbar`    | [components/system-admins/bulk-actions-toolbar.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/bulk-actions-toolbar.tsx)       |
| `AdminStatsCards`          | [components/system-admins/admin-stats-cards.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/admin-stats-cards.tsx)          |
| `PermissionPresetsManager` | [components/system-admins/permission-presets-manager.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/permission-presets-manager.tsx) |
| `AdminProtectedPage`       | `components/auth/admin-protected-page.tsx`                |

**System Admin Detail Page** `app/(admin)/system-admins/[id]/page.tsx`:

| Component                  | Path                                                    |
| -------------------------- | ------------------------------------------------------- |
| `AdminDetailsPanel`        | [components/system-admins/admin-details-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/admin-details-panel.tsx)      |

**Other `components/system-admins/` files** (available, not directly imported by list page):

| File                              |
| --------------------------------- |
| [admin-permissions-editor.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/admin-permissions-editor.tsx)    |
| [admin-tenant-assignments.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/system-admins/admin-tenant-assignments.tsx)    |

---

### 5. Templates `/templates`

**Page:** `app/(admin)/templates/page.tsx` (self-contained)

| Component                   | Path                                             | Notes                                                  |
| --------------------------- | ------------------------------------------------ | ------------------------------------------------------ |
| `CreateTemplateModal`       | [components/templates/create-template-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/templates/create-template-modal.tsx) |                                                        |
| `EditTemplateModal`         | [components/templates/edit-template-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/templates/edit-template-modal.tsx)   |                                                        |
| [TemplatePreview](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/components/TemplatePicker.tsx#246-255)           | [components/templates/template-preview.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/templates/template-preview.tsx)      |                                                        |
| Inline `industryColors` map | page.tsx                                         | ⚠️ Raw Tailwind colors (e.g. `bg-red-50 text-red-700`) |

---

### 6. Analytics `/analytics`

**Page:** `app/(admin)/analytics/page.tsx` (self-contained)

| Component         | Path                                  | Notes                                                    |
| ----------------- | ------------------------------------- | -------------------------------------------------------- |
| `AreaChart`       | [components/charts/area-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/area-chart.tsx)    | ⚠️ Likely hardcoded hex stroke colors                    |
| `PieChart`        | [components/charts/pie-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/pie-chart.tsx)     | ⚠️ Hardcoded hex colors                                  |
| `BarChart`        | [components/charts/bar-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/bar-chart.tsx)     | ⚠️ Hardcoded hex colors                                  |
| `LineChart`       | [components/charts/line-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/line-chart.tsx)    |                                                          |
| `HeatmapChart`    | [components/charts/heatmap-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/heatmap-chart.tsx) |                                                          |
| Inline stat cards | page.tsx                              | ⚠️ `bg-blue-100`, `bg-green-100`, `text-purple-600` etc. |

---

### 7. AI Settings `/settings/ai-settings`

**Page:** `app/(admin)/settings/ai-settings/page.tsx` (self-contained, 1000+ lines)

| Component                | Path                                              | Notes                      |
| ------------------------ | ------------------------------------------------- | -------------------------- |
| `GlobalCredentialsTab`   | [components/settings/global-credentials-tab.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/settings/global-credentials-tab.tsx)  |                            |
| `AIUsageDashboardTab`    | [components/settings/ai-usage-dashboard-tab.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/settings/ai-usage-dashboard-tab.tsx)  |                            |
| `TierManagementSection`  | [components/settings/tier-management-section.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/settings/tier-management-section.tsx) |                            |
| All shadcn/ui primitives | `components/ui/*`                                 | ✅ Semantic color map used |

---

### 8. Branding `/settings/branding`

**Page:** `app/(admin)/settings/branding/page.tsx` (self-contained, 1020 lines)

| Component            | Path     | Notes                                                                              |
| -------------------- | -------- | ---------------------------------------------------------------------------------- |
| Inline color pickers | page.tsx | ✅ Intentional `style={{ backgroundColor: formData.color_primary }}`               |
| Preview boxes        | page.tsx | ✅ `bg-gray-900 / bg-white` — intentional contrast preview, not branding violation |

---

## 🟢 MANAGER Sidebar

### 1. Manager Dashboard `/manager-dashboard`

**Page:** `app/(manager)/manager-dashboard/page.tsx`

| Component                    | Path                                                            | Notes                                                                   |
| ---------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [ManagerDashboardContent](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-dashboard/manager-dashboard-content.tsx#79-417)    | `app/(manager)/manager-dashboard/manager-dashboard-content.tsx` |                                                                         |
| ↳ `KPICard`                  | [components/dashboard/kpi-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/kpi-card.tsx)                             |                                                                         |
| ↳ `AlertCard`                | [components/dashboard/alert-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/alert-card.tsx)                           |                                                                         |
| ↳ `SLAComplianceCard`        | [components/dashboard/sla-compliance-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/sla-compliance-card.tsx)                  |                                                                         |
| ↳ `SLATrendsChart`           | [components/dashboard/sla-trends-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/sla-trends-chart.tsx)                     |                                                                         |
| ↳ `TeamPerformanceTable`     | [components/dashboard/team-performance-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/team-performance-table.tsx)               |                                                                         |
| ↳ `BarChart`                 | [components/charts/bar-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/bar-chart.tsx)                               | ✅ Uses `hsl(var(--primary))` colors                                    |
| ↳ `MotionDiv`                | `components/lazy`                                               |                                                                         |
| Inline district/section bars | manager-dashboard-content.tsx                                   | ⚠️ `bg-blue-500`, `text-blue-600`, `bg-emerald-500`, `text-emerald-600` |

---

### 2. Tickets `/manager-tickets`

**Page:** `app/(manager)/manager-tickets/page.tsx` (self-contained)

| Component                                    | Path                                                  | Notes                                                                       |
| -------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------- |
| `TicketsTable`                               | [components/shared/tickets-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets-table.tsx)                 |                                                                             |
| ↳ `TicketCard`                               | [components/shared/tickets/ticket-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets/ticket-card.tsx)           |                                                                             |
| ↳ `TicketPriorityBadge`                      | [components/shared/tickets/ticket-priority-badge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets/ticket-priority-badge.tsx) |                                                                             |
| ↳ `TicketStatusBadge`                        | [components/shared/tickets/ticket-status-badge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets/ticket-status-badge.tsx)   |                                                                             |
| `AdvancedFilters`                            | [components/shared/advanced-filters.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/advanced-filters.tsx)              |                                                                             |
| [TicketDetailModal](file:///d:/Projects/Web/HSA/apps/admin/components/manager/ticket-detail-modal.tsx#349-915)                          | [components/manager/ticket-detail-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/ticket-detail-modal.tsx)          |                                                                             |
| ↳ `StatusHistoryTimeline`                    | `components/tickets/status-history-timeline.tsx`      |                                                                             |
| ↳ `TransferHistory`                          | [components/manager/transfer-history.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/transfer-history.tsx)             |                                                                             |
| ↳ `SlaTimer`                                 | [components/shared/sla/sla-timer.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/sla/sla-timer.tsx)                 |                                                                             |
| ↳ `SlaBadge`                                 | [components/shared/sla/sla-badge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/sla/sla-badge.tsx)                 |                                                                             |
| `EvaluationMetrics`                          | [components/dashboard/evaluation-metrics.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/evaluation-metrics.tsx)         |                                                                             |
| `TicketTrendsChart`                          | [components/dashboard/ticket-trends-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/ticket-trends-chart.tsx)        |                                                                             |
| `QuickStatsGrid`                             | [components/dashboard/quick-stats-grid.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/quick-stats-grid.tsx)           |                                                                             |
| `AgentLeaderboard`                           | [components/dashboard/agent-leaderboard.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/agent-leaderboard.tsx)          |                                                                             |
| `TimeRangeFilter`                            | [components/dashboard/time-range-filter.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/time-range-filter.tsx)          |                                                                             |
| `SlaAlertsWidget`                            | [components/dashboard/sla-alerts-widget.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/sla-alerts-widget.tsx)          |                                                                             |
| `ManagedTeamsCard`                           | [components/dashboard/managed-teams-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/managed-teams-card.tsx)         |                                                                             |
| `PendingStatusReviewPanel`                   | [components/manager/pending-status-review-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/pending-status-review-panel.tsx)  |                                                                             |
| Inline `statusConfig`                        | page.tsx                                              | ⚠️ `bg-blue-100 text-blue-700 dark:bg-blue-900/30`                          |
| Inline `convStatusConfig`                    | page.tsx                                              | ⚠️ `bg-emerald-500`, `bg-amber-50` etc.                                     |
| Inline stat mini-cards                       | page.tsx                                              | ⚠️ `from-blue-500/10`, `from-amber-500/10` etc.                             |
| `TicketDetailModal.statusConfig`             | ticket-detail-modal.tsx                               | ⚠️ `bg-blue-500`, `bg-amber-500`, `bg-emerald-500` etc.                     |
| [TicketDetailModal](file:///d:/Projects/Web/HSA/apps/admin/components/manager/ticket-detail-modal.tsx#349-915) requester/assignee cards | ticket-detail-modal.tsx                               | ⚠️ `bg-blue-50 dark:bg-blue-900/20`, `bg-emerald-50 dark:bg-emerald-900/20` |
| [TicketDetailModal](file:///d:/Projects/Web/HSA/apps/admin/components/manager/ticket-detail-modal.tsx#349-915) district/service badges  | ticket-detail-modal.tsx                               | ⚠️ `bg-blue-50`, `bg-emerald-50`, `border-blue-300` etc.                    |

---

### 3. AI Conversations `/manager-ai-conversations`

**Page:** `app/(manager)/manager-ai-conversations/page.tsx` (2082 lines, self-contained)

| Component                         | Path                                                                             | Notes                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `ContactTierBadge`                | [components/contacts/ContactTierBadge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/contacts/ContactTierBadge.tsx)                                       |                                                                            |
| `ContactTierManager`              | [components/contacts/ContactTierManager.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/contacts/ContactTierManager.tsx)                                     |                                                                            |
| ↳ `use-contact-tier`              | [components/contacts/use-contact-tier.ts](file:///d:/Projects/Web/HSA/apps/admin/components/contacts/use-contact-tier.ts)                                        |                                                                            |
| [TemplatePicker](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/components/TemplatePicker.tsx#93-699)                  | `app/(manager)/manager-ai-conversations/components/TemplatePicker.tsx`           |                                                                            |
| ↳ `WhatsAppTemplatePreview`       | [components/whatsapp/WhatsAppTemplatePreview.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/whatsapp/WhatsAppTemplatePreview.tsx)                                |                                                                            |
| ↳ `validateTemplateCompatibility` | `lib/utils/whatsapp-template-validation`                                         |                                                                            |
| `MessagingWindowIndicator`        | `app/(manager)/manager-ai-conversations/components/MessagingWindowIndicator.tsx` |                                                                            |
| `AIAlertsBadge`                   | `app/(manager)/manager-ai-conversations/components/AIAlertsBadge.tsx`            |                                                                            |
| `WhatsAppTemplatePreview`         | [components/whatsapp/WhatsAppTemplatePreview.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/whatsapp/WhatsAppTemplatePreview.tsx)                                |                                                                            |
| Inline `platformConfig`           | page.tsx                                                                         | ⚠️ `text-green-600 bg-green-50 border-green-200 dark:bg-green-950/30` etc. |
| Inline platform color classes     | page.tsx                                                                         | ⚠️ `bg-blue-50 dark:bg-blue-950/30`, `border-blue-200`                     |

**AI Conversation Analytics Sub-page** `app/(manager)/manager-ai-conversations/analytics/page.tsx` (417 lines, self-contained):

| Component                     | Path     | Notes                                                                                                 |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| Inline `platformConfig`       | page.tsx | ⚠️ `text-green-600`, `bg-green-50 dark:bg-green-950/30`, `bg-green-500` (per platform: green/blue/pink/sky/gray) |
| Inline stat cards             | page.tsx | ⚠️ `from-blue-500/10`, `text-blue-600`, `from-emerald-500/10`, `text-emerald-600`, `from-amber-500/10`, `from-purple-500/10` |

**AI Conversation Templates Sub-page** `app/(manager)/manager-ai-conversations/templates/page.tsx` (705 lines, self-contained):

| Component                     | Path     | Notes                                                                               |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------- |
| Inline `platformIcons`        | page.tsx | ⚠️ `text-green-600`, `text-blue-600`, `text-pink-600`, `text-sky-600`, `text-gray-700` |
| Inline `categoryColorMap`     | page.tsx | ⚠️ `bg-blue-100 text-blue-700 border-blue-200`, `bg-amber-100`, `bg-red-100`, `bg-green-100`, `bg-purple-100` etc. |

---

### 4. Customers `/manager-customers`

**Page:** `app/(manager)/manager-customers/page.tsx`

| Component             | Path                                                                 |
| --------------------- | -------------------------------------------------------------------- |
| `UnifiedCustomerTabs` | `app/(manager)/manager-customers/components/UnifiedCustomerTabs.tsx` |
| `CustomersTab`        | `app/(manager)/manager-customers/components/CustomersTab.tsx`        |
| `ContactListsTab`     | `app/(manager)/manager-customers/components/ContactListsTab.tsx`     |
| `CustomerGuide`       | `app/(manager)/manager-customers/components/CustomerGuide.tsx`       |
| `CustomerDetailPanel` | `app/(manager)/manager-customers/components/CustomerDetailPanel.tsx` |
| `AddToListDialog`     | `app/(manager)/manager-customers/components/AddToListDialog.tsx`     |
| `ConvertToUserDialog` | `app/(manager)/manager-customers/components/ConvertToUserDialog.tsx` |

---

### 5. Broadcasts `/manager-broadcasts`

**Page:** `app/(manager)/manager-broadcasts/page.tsx` (self-contained)

| Component                                                            | Path                             | Notes                                                  |
| -------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------ |
| `Table / TableBody / TableCell / TableHead / TableHeader / TableRow` | `components/ui/table-primitives` |                                                        |
| `AlertDialog` and variants                                           | `components/ui/alert-dialog`     |                                                        |
| [Select](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/components/TemplatePicker.tsx#166-177) and variants                                                | `components/ui/select`           |                                                        |
| Realtime indicator                                                   | page.tsx                         | ⚠️ `bg-emerald-50 border-emerald-200 text-emerald-700` |

---

### 6. WhatsApp Templates `/manager-whatsapp-templates`

**Page:** `app/(manager)/manager-whatsapp-templates/page.tsx` (self-contained, 1134 lines)

| Component                       | Path                          | Notes                                                                                    |
| ------------------------------- | ----------------------------- | ---------------------------------------------------------------------------------------- |
| [StatCard](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-whatsapp-templates/page.tsx#400-415) (inline)             | page.tsx                      | Uses prop `color` string like `text-emerald-600`                                         |
| [TemplateCard](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-whatsapp-templates/page.tsx#416-523) (inline)         | page.tsx                      | Uses `WA_TEMPLATE_STATUS_COLORS` from lib                                                |
| [TemplateDetailDialog](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-whatsapp-templates/page.tsx#524-677) (inline) | page.tsx                      | Uses same color consts                                                                   |
| [TemplateSetupGuide](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-whatsapp-templates/page.tsx#695-1092) (inline)   | page.tsx                      | ⚠️ `border-blue-200 bg-blue-50/30`, `text-blue-700`, `border-purple-200 bg-purple-50/30` |
| `WA_TEMPLATE_STATUS_COLORS`     | `lib/types/whatsapp-template` | Color classes stored in lib constants                                                    |
| `WA_TEMPLATE_CATEGORY_COLORS`   | `lib/types/whatsapp-template` |                                                                                          |
| `WA_TEMPLATE_QUALITY_COLORS`    | `lib/types/whatsapp-template` |                                                                                          |

---

### 7. Team `/manager-team`

**Page:** `app/(manager)/manager-team/page.tsx` (self-contained, 649 lines)

| Component                               | Path                     | Notes                                                                                   |
| --------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------- |
| `Progress`                              | `components/ui/progress` |                                                                                         |
| `Avatar / AvatarImage / AvatarFallback` | `components/ui/avatar`   |                                                                                         |
| Inline `statusConfig`                   | page.tsx                 | ⚠️ `bg-emerald-500`, `bg-amber-500`, `bg-purple-500`, `bg-slate-400`                    |
| Inline `workloadLevels`                 | page.tsx                 | ⚠️ `bg-emerald-500 → bg-rose-500` gradient                                              |
| Mini-card stat backgrounds              | page.tsx                 | ⚠️ `from-emerald-500/10`, `from-amber-500/10`, `from-blue-500/10`, `from-purple-500/10` |
| Text color classes                      | page.tsx                 | ⚠️ `text-emerald-600`, `text-amber-600`, `text-blue-600`, `text-purple-600`             |

---

### 8. Services `/manager-services`

**Page:** `app/(manager)/manager-services/page.tsx` (self-contained)

| Component                   | Path                                                              |
| --------------------------- | ----------------------------------------------------------------- |
| `DataTable`                 | `components/ui/data-table`                                        |
| `ManagerCreateServiceModal` | `app/(manager)/manager-services/manager-create-service-modal.tsx` |
| `ManagerEditServiceModal`   | `app/(manager)/manager-services/manager-edit-service-modal.tsx`   |

---

### 9. Products `/manager-products`

**Page:** `app/(manager)/manager-products/page.tsx` (self-contained)

| Component                           | Path                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `DataTable`                         | `components/ui/data-table`                                                 |
| `ManagerCreateProductModal`         | `app/(manager)/manager-products/manager-create-product-modal.tsx`          |
| `ManagerEditProductModal`           | `app/(manager)/manager-products/manager-edit-product-modal.tsx`            |
| `ManagerCreateProductCategoryModal` | `app/(manager)/manager-products/manager-create-product-category-modal.tsx` |
| `ManagerEditProductCategoryModal`   | `app/(manager)/manager-products/manager-edit-product-category-modal.tsx`   |

---

## 📊 Shared Component Libraries Referenced

### `components/dashboard/` (19 files)

| File                            | Used In           |
| ------------------------------- | ----------------- |
| [agent-leaderboard.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/agent-leaderboard.tsx)         | Manager Tickets   |
| [alert-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/alert-card.tsx)                | Manager Dashboard |
| [district-filter.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/district-filter.tsx)           | —                 |
| [evaluation-metrics.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/evaluation-metrics.tsx)        | Manager Tickets   |
| [kpi-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/kpi-card.tsx)                  | Manager Dashboard |
| [managed-teams-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/managed-teams-card.tsx)        | Manager Tickets   |
| [metric-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/metric-card.tsx)               | —                 |
| [quick-stats-grid.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/quick-stats-grid.tsx)          | Manager Tickets   |
| [recent-activity-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/recent-activity-table.tsx)     | —                 |
| [response-time-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/response-time-chart.tsx)       | —                 |
| [sla-alerts-widget.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/sla-alerts-widget.tsx)         | Manager Tickets   |
| [sla-compliance-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/sla-compliance-card.tsx)       | Manager Dashboard |
| [sla-trends-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/sla-trends-chart.tsx)          | Manager Dashboard |
| [team-performance-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/team-performance-table.tsx)    | Manager Dashboard |
| [tenant-distribution-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/tenant-distribution-chart.tsx) | —                 |
| [ticket-trends-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/ticket-trends-chart.tsx)       | Manager Tickets   |
| [tickets-by-district.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/tickets-by-district.tsx)       | —                 |
| [time-range-filter.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/time-range-filter.tsx)         | Manager Tickets   |
| [user-growth-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/dashboard/user-growth-chart.tsx)         | —                 |

### `components/shared/` sub-tree (20 files)

| Path                                         | Used In         |
| -------------------------------------------- | --------------- |
| [shared/tickets-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets-table.tsx)                   | Manager Tickets |
| [shared/advanced-filters.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/advanced-filters.tsx)                | Manager Tickets |
| [shared/district-filter.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/district-filter.tsx)                 | —               |
| [shared/ticket-badges.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/ticket-badges.tsx)                   | —               |
| [shared/performance-monitor-display.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/performance-monitor-display.tsx)     | —               |
| `shared/stats/stat-card.tsx`                 | —               |
| [shared/tickets/ticket-card.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets/ticket-card.tsx)             | TicketsTable    |
| [shared/tickets/ticket-priority-badge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets/ticket-priority-badge.tsx)   | TicketsTable    |
| [shared/tickets/ticket-status-badge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/tickets/ticket-status-badge.tsx)     | TicketsTable    |
| [shared/sla/sla-badge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/sla/sla-badge.tsx)                   | Tickets         |
| [shared/sla/sla-timer.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/sla/sla-timer.tsx)                   | Tickets         |
| [shared/conversation/conversation-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/conversation/conversation-panel.tsx) | —               |
| [shared/conversation/message-bubble.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/conversation/message-bubble.tsx)     | —               |
| [shared/conversation/message-input.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/conversation/message-input.tsx)      | —               |
| [shared/conversation/date-divider.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/conversation/date-divider.tsx)       | —               |
| [shared/messages/message-bubble.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/messages/message-bubble.tsx)         | —               |
| [shared/messages/message-input.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/messages/message-input.tsx)          | —               |
| [shared/users/user-avatar.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/shared/users/user-avatar.tsx)               | —               |

### `components/manager/` (7 files)

| File                                    | Used In           |
| --------------------------------------- | ----------------- |
| [ticket-detail-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/ticket-detail-modal.tsx)               | Manager Tickets   |
| [pending-status-review-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/pending-status-review-panel.tsx)       | Manager Tickets   |
| [transfer-history.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/transfer-history.tsx)                  | TicketDetailModal |
| [manager-escalation-settings-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/manager-escalation-settings-panel.tsx) | —                 |
| [pending-escalation-requests.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/pending-escalation-requests.tsx)       | —                 |
| [incoming-escalations.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/incoming-escalations.tsx)              | —                 |
| [team-status-permissions-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/team-status-permissions-panel.tsx)     | —                 |

### `components/charts/` (6 files)

| File                | Notes                     |
| ------------------- | ------------------------- |
| [area-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/area-chart.tsx)    | Used in Admin Analytics   |
| [bar-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/bar-chart.tsx)     | Used in Manager Dashboard |
| [pie-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/pie-chart.tsx)     | Used in Admin Analytics   |
| [line-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/line-chart.tsx)    | Available                 |
| [heatmap-chart.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/charts/heatmap-chart.tsx) | Available                 |

### `components/settings/` (3 files)

| File                          | Used In           |
| ----------------------------- | ----------------- |
| [global-credentials-tab.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/settings/global-credentials-tab.tsx)  | Admin AI Settings |
| [ai-usage-dashboard-tab.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/settings/ai-usage-dashboard-tab.tsx)  | Admin AI Settings |
| [tier-management-section.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/settings/tier-management-section.tsx) | Admin AI Settings |

### `components/whatsapp/` (5 files)

| File                              | Used In                                  |
| --------------------------------- | ---------------------------------------- |
| [WhatsAppTemplatePreview.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/whatsapp/WhatsAppTemplatePreview.tsx)     | Manager AI Conversations, TemplatePicker |
| [whatsapp-config-dialog.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/whatsapp/whatsapp-config-dialog.tsx)      | —                                        |
| [whatsapp-conversation-panel.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/whatsapp/whatsapp-conversation-panel.tsx) | —                                        |
| [whatsapp-session-controls.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/whatsapp/whatsapp-session-controls.tsx)   | —                                        |

### `components/contacts/` (3 files)

| File                     | Used In                  |
| ------------------------ | ------------------------ |
| [ContactTierBadge.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/contacts/ContactTierBadge.tsx)   | Manager AI Conversations |
| [ContactTierManager.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/contacts/ContactTierManager.tsx) | Manager AI Conversations |
| [use-contact-tier.ts](file:///d:/Projects/Web/HSA/apps/admin/components/contacts/use-contact-tier.ts)    | ContactTierManager       |

---

## 🔴 Branding Compliance Priority

| Priority  | Location                                                        | What's Hardcoded                                                                           |
| --------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 🔴 HIGH   | [manager-tickets/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-tickets/page.tsx)                                      | `statusConfig`, `convStatusConfig`, stat card gradients                                    |
| 🔴 HIGH   | [manager-team/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-team/page.tsx)                                         | `statusConfig`, `workloadLevels`, all stat card colors                                     |
| 🔴 HIGH   | [manager-ai-conversations/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/page.tsx)                             | `platformConfig`, inline platform color classes                                            |
| 🔴 HIGH   | [components/manager/ticket-detail-modal.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/manager/ticket-detail-modal.tsx)                    | `statusConfig`, requester/assignee cards, district/service badges, SLA progress bar colors |
| 🔴 HIGH   | [manager-ai-conversations/analytics/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/analytics/page.tsx)                   | `platformConfig` (5 platforms), 4 stat cards with hardcoded gradient + text colors          |
| 🔴 HIGH   | [manager-ai-conversations/templates/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-ai-conversations/templates/page.tsx)                   | `platformIcons` colors, `categoryColorMap` (6 color sets: blue/amber/sky/red/green/purple) |
| 🟠 MEDIUM | `admin/analytics/page.tsx`                                      | Stat card `bg-blue-100`, chart hex colors                                                  |
| 🟠 MEDIUM | `admin/templates/page.tsx`                                      | `industryColors` map                                                                       |
| 🟠 MEDIUM | [components/admin/user-management-dashboard.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/admin/user-management-dashboard.tsx)                | `roles[]` color strings, [getWorkloadBadge()](file:///d:/Projects/Web/HSA/apps/admin/components/admin/user-management-dashboard.tsx#126-133)                                              |
| 🟠 MEDIUM | `app/(manager)/manager-dashboard/manager-dashboard-content.tsx` | District/section progress bar colors                                                       |
| 🟡 LOW    | [manager-broadcasts/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-broadcasts/page.tsx)                                   | Realtime indicator                                                                         |
| 🟡 LOW    | [manager-whatsapp-templates/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-whatsapp-templates/page.tsx)                           | Guide section, `WA_TEMPLATE_*_COLORS` constants                                            |
| ✅ OK     | [settings/ai-settings/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28admin%29/settings/ai-settings/page.tsx)                                 | Uses semantic `COLOR_MAP`                                                                  |
| ✅ OK     | [settings/branding/page.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28admin%29/settings/branding/page.tsx)                                    | Intentional preview styling                                                                |
| ✅ OK     | [components/tenants/tenants-table.tsx](file:///d:/Projects/Web/HSA/apps/admin/components/tenants/tenants-table.tsx)                          | Semantic `COLOR_MAP`                                                                       |
| ✅ OK     | [manager-dashboard-content.tsx](file:///d:/Projects/Web/HSA/apps/admin/app/%28manager%29/manager-dashboard/manager-dashboard-content.tsx) chart                           | Uses `hsl(var(--primary))`                                                                 |
