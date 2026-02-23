"use client"

import { useEffect, useState } from "react"
import { Shield } from "lucide-react"

import { CreateAdminModal } from "@/components/system-admins/create-admin-modal"
import { SystemAdminsTable } from "@/components/system-admins/system-admins-table"
import { SystemAdmin } from "@/lib/types/system-admin"
import { useToast } from "@/components/ui/use-toast"

/**
 * System Admins Page
 * 
 * PERFORMANCE: AppShell is now provided by the layout,
 * so this page only renders its content.
 */
export default function SystemAdminsPage() {
  const [admins, setAdmins] = useState<SystemAdmin[]>([])
  const [loading, setLoading] = useState(true)
  const { toast } = useToast()

  const fetchAdmins = async () => {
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
  }

  useEffect(() => {
    fetchAdmins()
  }, [])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">قائمة المسؤولين</h2>
        </div>
        <CreateAdminModal onSuccess={fetchAdmins} />
      </div>

      <div className="rounded-md border bg-card shadow-sm">
        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : (
            <SystemAdminsTable data={admins} onRefresh={fetchAdmins} />
          )}
        </div>
      </div>
    </div>
  )
}
