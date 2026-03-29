"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, Pencil } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/components/ui/use-toast"
import { SystemAdmin, AdminLevel, AdminPermissions } from "@/lib/types/system-admin"
import { AdminPermissionsEditor } from "./admin-permissions-editor"

const formSchema = z.object({
    full_name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل"),
    admin_level: z.enum(["super_admin", "admin", "support"] as [string, ...string[]]),
    status: z.enum(["active", "suspended", "inactive", "pending"] as [string, ...string[]]),
})

type FormValues = z.infer<typeof formSchema>

interface EditAdminModalProps {
    admin: SystemAdmin
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess?: () => void
}

export function EditAdminModal({ admin, open, onOpenChange, onSuccess }: EditAdminModalProps) {
    const [loading, setLoading] = useState(false)
    const [activeTab, setActiveTab] = useState("details")
    const [permissions, setPermissions] = useState<AdminPermissions>(admin.permissions)
    const { toast } = useToast()

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            full_name: admin.full_name,
            admin_level: admin.admin_level,
            status: admin.status,
        },
    })

    useEffect(() => {
        if (open) {
            form.reset({
                full_name: admin.full_name,
                admin_level: admin.admin_level,
                status: admin.status,
            })
            setPermissions(admin.permissions)
            setActiveTab("details")
        }
    }, [open, admin, form])

    const onSubmitDetails = async (values: FormValues) => {
        try {
            setLoading(true)

            const response = await fetch(`/api/admin/system-admins/${admin.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    full_name: values.full_name,
                    admin_level: values.admin_level,
                    status: values.status,
                    is_active: values.status === "active",
                }),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to update admin")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تحديث بيانات المسؤول بنجاح",
            })

            onOpenChange(false)
            onSuccess?.()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setLoading(false)
        }
    }

    const onSavePermissions = async () => {
        try {
            setLoading(true)

            const response = await fetch(`/api/admin/system-admins/${admin.id}/permissions`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ permissions }),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to update permissions")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تحديث الصلاحيات بنجاح",
            })

            onOpenChange(false)
            onSuccess?.()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Modal open={open} onOpenChange={onOpenChange}>
            <ModalContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                <ModalHeader>
                    <ModalTitle className="flex items-center gap-2">
                        <Pencil className="h-5 w-5" />
                        تعديل مسؤول النظام
                    </ModalTitle>
                    <ModalDescription>
                        تعديل بيانات وصلاحيات {admin.full_name}
                    </ModalDescription>
                </ModalHeader>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="details">البيانات الأساسية</TabsTrigger>
                        <TabsTrigger value="permissions">الصلاحيات</TabsTrigger>
                    </TabsList>

                    <TabsContent value="details" className="mt-4">
                        <form onSubmit={form.handleSubmit(onSubmitDetails)} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label htmlFor="full_name" className="text-sm font-medium">
                                        الاسم الكامل
                                    </label>
                                    <Input
                                        id="full_name"
                                        placeholder="محمد أحمد"
                                        {...form.register("full_name")}
                                    />
                                    {form.formState.errors.full_name && (
                                        <p className="text-sm text-destructive">
                                            {form.formState.errors.full_name.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-medium">
                                        البريد الإلكتروني
                                    </label>
                                    <Input
                                        value={admin.email}
                                        disabled
                                        className="bg-muted"
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        لا يمكن تغيير البريد الإلكتروني
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <label htmlFor="admin_level" className="text-sm font-medium">
                                        الدور
                                    </label>
                                    <Select
                                        value={form.watch("admin_level")}
                                        onValueChange={(value) => form.setValue("admin_level", value as AdminLevel)}
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="اختر الدور" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="super_admin">مسؤول أعلى</SelectItem>
                                            <SelectItem value="admin">مسؤول</SelectItem>
                                            <SelectItem value="support">دعم</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {form.formState.errors.admin_level && (
                                        <p className="text-sm text-destructive">
                                            {form.formState.errors.admin_level.message}
                                        </p>
                                    )}
                                </div>

                                <div className="space-y-2">
                                    <label htmlFor="status" className="text-sm font-medium">
                                        الحالة
                                    </label>
                                    <Select
                                        value={form.watch("status")}
                                        onValueChange={(value) => form.setValue("status", value as "active" | "suspended" | "inactive" | "pending")}
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="اختر الحالة" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="active">نشط</SelectItem>
                                            <SelectItem value="suspended">معلق</SelectItem>
                                            <SelectItem value="inactive">غير نشط</SelectItem>
                                            <SelectItem value="pending">قيد الانتظار</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    {form.formState.errors.status && (
                                        <p className="text-sm text-destructive">
                                            {form.formState.errors.status.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <ModalFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => onOpenChange(false)}
                                    disabled={loading}
                                >
                                    إلغاء
                                </Button>
                                <Button type="submit" disabled={loading}>
                                    {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                    حفظ التغييرات
                                </Button>
                            </ModalFooter>
                        </form>
                    </TabsContent>

                    <TabsContent value="permissions" className="mt-4">
                        <div className="space-y-4">
                            <AdminPermissionsEditor
                                permissions={permissions}
                                onChange={setPermissions}
                                adminLevel={admin.admin_level}
                            />

                            <ModalFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => onOpenChange(false)}
                                    disabled={loading}
                                >
                                    إلغاء
                                </Button>
                                <Button onClick={onSavePermissions} disabled={loading}>
                                    {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                    حفظ الصلاحيات
                                </Button>
                            </ModalFooter>
                        </div>
                    </TabsContent>
                </Tabs>
            </ModalContent>
        </Modal>
    )
}
