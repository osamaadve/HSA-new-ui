"use client"

import UserManagementDashboard from "@/components/admin/user-management-dashboard"
import { AppShell } from "@/components/layout/app-shell"
import { systemAdminNavigation } from "@/lib/navigation"

export default function GlobalUsersPage() {
    return (
        <AppShell
            navigation={systemAdminNavigation}
            title="إدارة المستخدمين"
            description="لوحة تحكم شاملة لإدارة المستخدمين عبر جميع المستأجرين"
            breadcrumbs={[
                { label: "لوحة التحكم", href: "/dashboard" },
                { label: "المستخدمين" },
            ]}
            activeHref="/global-users"
        >
            <UserManagementDashboard />
        </AppShell>
    )
}
