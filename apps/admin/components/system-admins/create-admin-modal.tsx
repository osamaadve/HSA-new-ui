"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
    ModalTrigger,
} from "@/components/ui/modal"
import { AdminPermissionButton } from "@/components/auth/admin-permission-button"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { AdminLevel } from "@/lib/types/system-admin"

const formSchema = z.object({
    full_name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل"),
    email: z.string().email("البريد الإلكتروني غير صالح"),
    password: z.string().min(8, "يجب أن تكون كلمة المرور 8 أحرف على الأقل").optional(),
    admin_level: z.enum(["super_admin", "admin", "support"] as [string, ...string[]]),
})

type FormValues = z.infer<typeof formSchema>

interface CreateAdminModalProps {
    onSuccess?: () => void
}

export function CreateAdminModal({ onSuccess }: CreateAdminModalProps) {
    const [open, setOpen] = useState(false)
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            full_name: "",
            email: "",
            password: "",
            admin_level: "admin",
        },
    })

    const onSubmit = async (values: FormValues) => {
        try {
            setLoading(true)

            const response = await fetch("/api/admin/system-admins", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to create admin")
            }

            toast({
                title: "تم بنجاح",
                description: "تم إنشاء مسؤول النظام بنجاح",
            })

            setOpen(false)
            form.reset()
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
        <Modal open={open} onOpenChange={setOpen}>
            <ModalTrigger asChild>
                <AdminPermissionButton
                    permission="system_admins.create"
                    hideWhenDenied
                >
                    <Plus className="ms-2 h-4 w-4" />
                    إضافة مسؤول نظام
                </AdminPermissionButton>
            </ModalTrigger>
            <ModalContent className="sm:max-w-2xl">
                <ModalHeader>
                    <ModalTitle>إضافة مسؤول نظام</ModalTitle>
                    <ModalDescription>
                        إنشاء حساب مسؤول نظام جديد.
                    </ModalDescription>
                </ModalHeader>

                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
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
                            <label htmlFor="email" className="text-sm font-medium">
                                البريد الإلكتروني
                            </label>
                            <Input
                                id="email"
                                type="email"
                                placeholder="john@example.com"
                                {...form.register("email")}
                            />
                            {form.formState.errors.email && (
                                <p className="text-sm text-destructive">
                                    {form.formState.errors.email.message}
                                </p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <label htmlFor="password" className="text-sm font-medium">
                                كلمة المرور (اختياري)
                            </label>
                            <Input
                                id="password"
                                type="password"
                                placeholder="اتركه فارغاً للإنشاء التلقائي"
                                {...form.register("password")}
                            />
                            <p className="text-xs text-muted-foreground">
                                إذا ترك فارغاً، سيتم إنشاء كلمة مرور عشوائية.
                            </p>
                            {form.formState.errors.password && (
                                <p className="text-sm text-destructive">
                                    {form.formState.errors.password.message}
                                </p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <label htmlFor="admin_level" className="text-sm font-medium">
                                الدور
                            </label>
                            <Select
                                onValueChange={(value) => form.setValue("admin_level", value as AdminLevel)}
                                defaultValue={form.getValues("admin_level")}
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
                    </div>

                    <ModalFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setOpen(false)}
                            disabled={loading}
                        >
                            إلغاء
                        </Button>
                        <Button type="submit" disabled={loading}>
                            {loading && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                            إنشاء المسؤول
                        </Button>
                    </ModalFooter>
                </form>
            </ModalContent>
        </Modal>
    )
}
