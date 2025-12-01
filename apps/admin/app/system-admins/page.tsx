"use client"

import { useEffect, useState } from "react"
import { Shield } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { CreateAdminModal } from "@/components/system-admins/create-admin-modal"
import { SystemAdminsTable } from "@/components/system-admins/system-admins-table"
import { SystemAdmin } from "@/lib/types/system-admin"
import { useToast } from "@/components/ui/use-toast"
import { systemAdminNavigation } from "@/lib/navigation"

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
                title: "Error",
                description: "Failed to load system admins",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchAdmins()
    }, [])

    return (
        <AppShell
            navigation={systemAdminNavigation}
            title="System Admins"
            description="Manage system administrators and their permissions."
            breadcrumbs={[
                { label: "Dashboard", href: "/dashboard" },
                { label: "System Admins" },
            ]}
            activeHref="/system-admins"
            actions={<CreateAdminModal onSuccess={fetchAdmins} />}
        >
            <div className="space-y-6">
                {/* Stats or other info could go here */}

                <div className="rounded-md border bg-card shadow-sm">
                    <div className="p-6">
                        <div className="flex items-center gap-2 mb-4">
                            <Shield className="h-5 w-5 text-primary" />
                            <h2 className="text-lg font-semibold">Administrators List</h2>
                        </div>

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
        </AppShell>
    )
}
