"use client"

import { useEffect, useState, useCallback } from "react"
import { Shield } from "lucide-react"

import { CreateAdminModal } from "@/components/system-admins/create-admin-modal"
import { SystemAdminsTable } from "@/components/system-admins/system-admins-table"
import { AdminActivityLog } from "@/components/system-admins/admin-activity-log"
import { AdminStatsCards } from "@/components/system-admins/admin-stats-cards"
import { PermissionPresetsManager } from "@/components/system-admins/permission-presets-manager"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SystemAdmin } from "@/lib/types/system-admin"
import { useToast } from "@/components/ui/use-toast"
import { AdminProtectedPage } from "@/components/auth/admin-protected-page"

/**
 * System Admins Page
 * 
 * PERFORMANCE: AppShell is now provided by the layout,
 * so this page only renders its content.
 */
export default function SystemAdminsPage() {
  const [admins, setAdmins] = useState<SystemAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const { toast } = useToast()

  const fetchAdmins = useCallback(async () => {
    try {
      setLoading(true)
      const response = await fetch("/api/admin/system-admins?include_inactive=true")

      if (!response.ok) {
        throw new Error("Failed to fetch system admins")
      }

      const data = await response.json()
      setAdmins(data.data || [])
    } catch (error) {
      console.error("Error fetching system admins:", error)
      toast({
        variant: "destructive",
        title: "خطأ",
        description: "فشل في تحميل مسؤولي النظام",
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  const handleRefresh = () => {
    fetchAdmins()
    setRefreshTrigger(prev => prev + 1)
  }

  useEffect(() => {
    fetchAdmins()
  }, [fetchAdmins])

  return (
    <AdminProtectedPage permission="system_admins.view">
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold">إدارة مسؤولي النظام</h2>
          </div>
          <CreateAdminModal onSuccess={handleRefresh} />
        </div>

        <AdminStatsCards refreshTrigger={refreshTrigger} />

        <Tabs defaultValue="admins" className="w-full">
          <TabsList>
            <TabsTrigger value="admins">قائمة المسؤولين</TabsTrigger>
            <TabsTrigger value="activity">سجل النشاط</TabsTrigger>
            <TabsTrigger value="presets">قوالب الصلاحيات</TabsTrigger>
          </TabsList>

          <TabsContent value="admins" className="mt-4">
            <div className="rounded-md border bg-card shadow-sm">
              <div className="p-6">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  </div>
                ) : (
                  <SystemAdminsTable data={admins} onRefresh={handleRefresh} />
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="activity" className="mt-4">
            <AdminActivityLog
              showFilters={true}
              showExport={true}
              limit={20}
              title="سجل نشاط المسؤولين"
              description="عرض جميع الأنشطة والإجراءات التي قام بها مسؤولو النظام"
            />
          </TabsContent>

          <TabsContent value="presets" className="mt-4">
            <PermissionPresetsManager />
          </TabsContent>
        </Tabs>
      </div>
    </AdminProtectedPage>
  )
}
