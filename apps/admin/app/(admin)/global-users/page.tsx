"use client"

import UserManagementDashboard from "@/components/admin/user-management-dashboard"
import { AdminProtectedPage } from "@/components/auth/admin-protected-page"

/**
 * Global Users Page
 * 
 * PERFORMANCE: AppShell is now provided by the layout,
 * so this page only renders its content.
 */
export default function GlobalUsersPage() {
  return (
    <AdminProtectedPage permission="global_users.view">
      <UserManagementDashboard />
    </AdminProtectedPage>
  )
}
