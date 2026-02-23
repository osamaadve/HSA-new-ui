"use client"

import UserManagementDashboard from "@/components/admin/user-management-dashboard"

/**
 * Global Users Page
 * 
 * PERFORMANCE: AppShell is now provided by the layout,
 * so this page only renders its content.
 */
export default function GlobalUsersPage() {
  return <UserManagementDashboard />
}
