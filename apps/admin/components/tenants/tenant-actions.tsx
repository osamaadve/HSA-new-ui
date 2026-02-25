"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { MoreHorizontal, Pencil, Ban, CheckCircle, Trash, Eye } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tenant } from "@/lib/types/tenant"
import { useToast } from "@/components/ui/use-toast"

interface TenantActionsProps {
    tenant: Tenant
    onUpdate?: () => void
}

export function TenantActions({ tenant, onUpdate }: TenantActionsProps) {
    const router = useRouter()
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)

    const handleStatusChange = async (isActive: boolean) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    status: isActive ? "active" : "suspended",
                }),
            })

            if (!response.ok) throw new Error("Failed to update status")

            toast({
                title: "نجاح",
                description: `تم ${isActive ? "تفعيل" : "تعليق"} المستأجر بنجاح`,
                variant: "success",
            })
            onUpdate?.()
        } catch (error) {
            toast({
                title: "خطأ",
                description: "فشل تحديث حالة المستأجر",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleDelete = async () => {
        if (!confirm(`هل أنت متأكد أنك تريد حذف "${tenant.name}"؟ لا يمكن التراجع عن هذا الإجراء.`)) return

        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}?force=true`, {
                method: "DELETE",
            })

            if (!response.ok) {
                const data = await response.json()
                throw new Error(data.error || "Failed to delete tenant")
            }

            toast({
                title: "نجاح",
                description: "تم حذف المستأجر بنجاح",
                variant: "success",
            })
            onUpdate?.()
        } catch (error: unknown) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل حذف المستأجر",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0">
                    <span className="sr-only">Open menu</span>
                    <MoreHorizontal className="h-4 w-4" />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>إجراءات</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => router.push(`/tenants/${tenant.id}`)}>
                    <Eye className="ml-2 h-4 w-4" />
                    عرض التفاصيل
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push(`/tenants/${tenant.id}?edit=true`)}>
                    <Pencil className="ml-2 h-4 w-4" />
                    تعديل الإعدادات
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {tenant.status === "active" ? (
                    <DropdownMenuItem onClick={() => handleStatusChange(false)} disabled={loading}>
                        <Ban className="ml-2 h-4 w-4" />
                        تعليق
                    </DropdownMenuItem>
                ) : (
                    <DropdownMenuItem onClick={() => handleStatusChange(true)} disabled={loading}>
                        <CheckCircle className="ml-2 h-4 w-4" />
                        تفعيل
                    </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-red-600" onClick={handleDelete} disabled={loading}>
                    <Trash className="ml-2 h-4 w-4" />
                    حذف
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    )
}
