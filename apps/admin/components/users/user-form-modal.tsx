"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { GlobalUser, UserRole } from "@/lib/types/user"

const userFormSchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل"),
    email: z.string().email("بريد إلكتروني غير صالح"),
    role: z.enum(["customer", "support_agent", "support_manager", "system_admin"]),
    tenant_id: z.string().optional(),
    phone: z.string().optional(),
    avatar_url: z.string().url("رابط صورة غير صالح").optional().or(z.literal("")),
})

type UserFormData = z.infer<typeof userFormSchema>

interface UserFormModalProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    user?: GlobalUser | null
    tenants: Array<{ id: string; name: string }>
    onSuccess: () => void
}

export function UserFormModal({ open, onOpenChange, user, tenants, onSuccess }: UserFormModalProps) {
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()

    const {
        register,
        handleSubmit,
        formState: { errors },
        reset,
        setValue,
        watch,
    } = useForm<UserFormData>({
        resolver: zodResolver(userFormSchema),
        defaultValues: {
            name: "",
            email: "",
            role: "customer",
            tenant_id: "",
            phone: "",
            avatar_url: "",
        },
    })

    const selectedRole = watch("role")

    useEffect(() => {
        if (user) {
            setValue("name", user.name)
            setValue("email", user.email)
            setValue("role", user.role)
            setValue("tenant_id", user.tenant_id || "")
            setValue("phone", user.phone || "")
            setValue("avatar_url", user.avatar_url || "")
        } else {
            reset()
        }
    }, [user, setValue, reset])

    const onSubmit = async (data: UserFormData) => {
        try {
            setLoading(true)

            const payload = {
                ...data,
                tenant_id: selectedRole === "system_admin" ? null : data.tenant_id,
            }

            const url = user ? `/api/admin/users/${user.id}` : "/api/admin/users"
            const method = user ? "PATCH" : "POST"

            const response = await fetch(url, {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to save user")
            }

            toast({
                title: "تم بنجاح",
                description: user ? "تم تحديث المستخدم بنجاح" : "تم إنشاء المستخدم بنجاح",
                variant: "success",
            })

            reset()
            onOpenChange(false)
            onSuccess()
        } catch (error: unknown) {
            console.error("Error saving user:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حفظ المستخدم",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{user ? "تعديل المستخدم" : "إنشاء مستخدم جديد"}</DialogTitle>
                    <DialogDescription>
                        {user ? "تحديث معلومات المستخدم أدناه." : "إضافة مستخدم جديد للنظام."}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="name">الاسم *</Label>
                        <Input
                            id="name"
                            {...register("name")}
                            placeholder="الاسم الكامل"
                            disabled={loading}
                        />
                        {errors.name && (
                            <p className="text-sm text-destructive">{errors.name.message}</p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="email">البريد الإلكتروني *</Label>
                        <Input
                            id="email"
                            type="email"
                            {...register("email")}
                            placeholder="example@domain.com"
                            disabled={loading || !!user}
                        />
                        {errors.email && (
                            <p className="text-sm text-destructive">{errors.email.message}</p>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="role">الدور *</Label>
                        <Select
                            value={watch("role")}
                            onValueChange={(value: UserRole) => setValue("role", value)}
                            disabled={loading}
                        >
                            <SelectTrigger>
                                <SelectValue placeholder="اختر الدور" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="customer">عميل</SelectItem>
                                <SelectItem value="support_agent">وكيل دعم</SelectItem>
                                <SelectItem value="support_manager">مدير دعم</SelectItem>
                                <SelectItem value="system_admin">مسؤول نظام</SelectItem>
                            </SelectContent>
                        </Select>
                        {errors.role && (
                            <p className="text-sm text-destructive">{errors.role.message}</p>
                        )}
                    </div>

                    {selectedRole !== "system_admin" && (
                        <div className="space-y-2">
                            <Label htmlFor="tenant_id">المستأجر *</Label>
                            <Select
                                value={watch("tenant_id")}
                                onValueChange={(value) => setValue("tenant_id", value)}
                                disabled={loading}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="اختر المستأجر" />
                                </SelectTrigger>
                                <SelectContent>
                                    {tenants.map((tenant) => (
                                        <SelectItem key={tenant.id} value={tenant.id}>
                                            {tenant.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {errors.tenant_id && (
                                <p className="text-sm text-destructive">{errors.tenant_id.message}</p>
                            )}
                        </div>
                    )}

                    <div className="space-y-2">
                        <Label htmlFor="phone">رقم الهاتف</Label>
                        <Input
                            id="phone"
                            {...register("phone")}
                            placeholder="+1234567890"
                            disabled={loading}
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="avatar_url">رابط الصورة الرمزية</Label>
                        <Input
                            id="avatar_url"
                            {...register("avatar_url")}
                            placeholder="https://example.com/avatar.png"
                            disabled={loading}
                        />
                        {errors.avatar_url && (
                            <p className="text-sm text-destructive">{errors.avatar_url.message}</p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            disabled={loading}
                        >
                            إلغاء
                        </Button>
                        <Button type="submit" loading={loading}>
                            {user ? "تحديث المستخدم" : "إنشاء مستخدم"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
