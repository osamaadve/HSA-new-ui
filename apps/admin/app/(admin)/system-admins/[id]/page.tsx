"use client"

import { useEffect, useState, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { ArrowRight, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import { SystemAdmin } from "@/lib/types/system-admin"
import { AdminDetailsPanel } from "@/components/system-admins/admin-details-panel"

export default function AdminDetailsPage() {
    const params = useParams()
    const router = useRouter()
    const { toast } = useToast()
    const [admin, setAdmin] = useState<SystemAdmin | null>(null)
    const [loading, setLoading] = useState(true)

    const adminId = params.id as string

    const fetchAdmin = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/system-admins/${adminId}`)

            if (!response.ok) {
                if (response.status === 404) {
                    toast({
                        variant: "destructive",
                        title: "خطأ",
                        description: "المسؤول غير موجود",
                    })
                    router.push("/system-admins")
                    return
                }
                throw new Error("Failed to fetch admin")
            }

            const data = await response.json()
            setAdmin(data.data)
        } catch (error) {
            console.error("Error fetching admin:", error)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل بيانات المسؤول",
            })
        } finally {
            setLoading(false)
        }
    }, [adminId, router, toast])

    useEffect(() => {
        if (adminId) {
            fetchAdmin()
        }
    }, [adminId, fetchAdmin])

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (!admin) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
                <p className="text-muted-foreground">المسؤول غير موجود</p>
                <Button variant="outline" onClick={() => router.push("/system-admins")}>
                    <ArrowRight className="ms-2 h-4 w-4" />
                    العودة للقائمة
                </Button>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-4">
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => router.push("/system-admins")}
                >
                    <ArrowRight className="ms-2 h-4 w-4" />
                    العودة
                </Button>
                <h1 className="text-xl font-semibold">تفاصيل المسؤول</h1>
            </div>

            <AdminDetailsPanel admin={admin} onRefresh={fetchAdmin} />
        </div>
    )
}
