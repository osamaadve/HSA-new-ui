"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, Loader2 } from "lucide-react"

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

const editPrioritySchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").max(50).optional(),
    level: z.coerce.number().int().min(1).max(10).optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "يجب أن يكون لوناً سداسي عشري صالحاً").optional(),
    response_time_hours: z.coerce.number().int().min(1).max(720).optional(),
    resolution_time_hours: z.coerce.number().int().min(1).max(720).optional(),
    is_default: z.boolean().optional(),
})

type EditPriorityFormValues = z.infer<typeof editPrioritySchema>

interface TenantPriority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    resolution_time_hours: number
    is_default: boolean
}

interface EditPriorityModalProps {
    tenant: Tenant
    priority: TenantPriority | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

interface PriorityDependencies {
    category_count: number
    categories: Array<{ id: string; name: string }>
    active_ticket_count: number
}

export function EditPriorityModal({
    tenant,
    priority,
    open,
    onOpenChange,
    onSuccess,
}: EditPriorityModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [dependencies, setDependencies] = useState<PriorityDependencies | null>(null)
    const [isLoadingDeps, setIsLoadingDeps] = useState(false)

    const form = useForm<EditPriorityFormValues>({
        resolver: zodResolver(editPrioritySchema),
        defaultValues: {
            name: "",
            level: 5,
            color: "#808080",
            response_time_hours: 4,
            resolution_time_hours: 24,
            is_default: false,
        },
    })

    useEffect(() => {
        if (priority && open) {
            form.reset({
                name: priority.name,
                level: priority.level,
                color: priority.color,
                response_time_hours: priority.response_time_hours,
                resolution_time_hours: priority.resolution_time_hours,
                is_default: priority.is_default,
            })

            // Fetch dependencies
            const fetchDeps = async () => {
                try {
                    setIsLoadingDeps(true)
                    const res = await fetch(`/api/admin/tenants/${tenant.id}/priorities/${priority.id}/dependencies`)
                    if (res.ok) {
                        const data = await res.json()
                        setDependencies(data)
                    } else {
                        console.error("Failed to fetch dependencies")
                        setDependencies(null)
                    }
                } catch (e) {
                    console.error("Error fetching dependencies", e)
                    setDependencies(null)
                } finally {
                    setIsLoadingDeps(false)
                }
            }
            fetchDeps()
        } else {
            setDependencies(null)
        }
    }, [priority, open, form, tenant.id])

    const onSubmit = async (data: EditPriorityFormValues) => {
        if (!priority) return

        try {
            setIsLoading(true)

            // Only send changed fields
            const changedFields: Partial<EditPriorityFormValues> = {}
            Object.keys(data).forEach((key) => {
                const fieldKey = key as keyof EditPriorityFormValues
                if (data[fieldKey] !== undefined && data[fieldKey] !== priority[fieldKey]) {
                    ;(changedFields as Record<string, unknown>)[fieldKey] = data[fieldKey]
                }
            })

            if (Object.keys(changedFields).length === 0) {
                toast({
                    title: "لا تغييرات",
                    description: "لم يتم تعديل أي حقل",
                })
                return
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities/${priority.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changedFields),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to update priority")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تحديث الأولوية بنجاح",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error updating priority:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحديث الأولوية",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    if (!priority) return null

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>تعديل الأولوية</DialogTitle>
                    <DialogDescription>
                        تحديث إعدادات الأولوية لـ {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Dependency Warning */}
                        {dependencies && (dependencies.category_count > 0 || dependencies.active_ticket_count > 0) && (
                            <Alert variant="destructive" className="col-span-1 md:col-span-2">
                                <AlertTriangle className="h-4 w-4" />
                                <AlertTitle>تنبيه</AlertTitle>
                                <AlertDescription>
                                    هذه الأولوية مستخدمة حالياً بواسطة:
                                    <ul className="list-disc list-inside mt-1 text-xs">
                                        {dependencies.category_count > 0 && (
                                            <li>
                                                {dependencies.category_count} فئة
                                                <span className="text-muted-foreground mr-1">
                                                    (مثل: {dependencies.categories.slice(0, 3).map(c => c.name).join("، ")})
                                                </span>
                                            </li>
                                        )}
                                        {dependencies.active_ticket_count > 0 && (
                                            <li>{dependencies.active_ticket_count} تذكرة نشطة</li>
                                        )}
                                    </ul>
                                </AlertDescription>
                            </Alert>
                        )}
                        {isLoadingDeps && !dependencies && (
                            <div className="col-span-1 md:col-span-2 flex items-center space-x-2 text-sm text-muted-foreground">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>جاري التحقق من الارتباطات...</span>
                            </div>
                        )}
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>الاسم</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="level"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>المستوى (1-10)</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={10} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اللون</FormLabel>
                                    <FormControl>
                                        <div className="flex gap-2">
                                            <Input type="color" className="w-16 h-10" {...field} />
                                            <Input type="text" className="flex-1" {...field} />
                                        </div>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="response_time_hours"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>وقت الاستجابة SLA (ساعات)</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={720} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="resolution_time_hours"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>وقت الحل SLA (ساعات)</FormLabel>
                                    <FormControl>
                                        <Input type="number" min={1} max={720} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="is_default"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2 flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                                    <FormControl>
                                        <Checkbox
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                    <div className="space-y-1 leading-none mr-2">
                                        <FormLabel>تعيين كأولوية افتراضية</FormLabel>
                                        <FormDescription>
                                            التذاكر الجديدة ستستخدم هذه الأولوية افتراضياً
                                        </FormDescription>
                                    </div>
                                </FormItem>
                            )}
                        />

                        <DialogFooter className="col-span-1 md:col-span-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                                disabled={isLoading}
                            >
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading ? "جاري الحفظ..." : "حفظ التغييرات"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
