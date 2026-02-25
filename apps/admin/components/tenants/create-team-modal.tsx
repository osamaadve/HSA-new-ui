"use client"

import { useState, useEffect } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, AlertTriangle, UserPlus } from "lucide-react"

import { Button } from "@/components/ui/button"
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
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Combobox, ComboboxOption } from "@/components/ui/combobox"

const formSchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل"),
    description: z.string().optional(),
    manager_id: z.string().uuid("يجب اختيار مدير الفريق"),
    distribution_method: z.enum(["round_robin", "load_balanced", "manual"]).default("manual"),
    max_active_tickets_per_user: z.string().optional(),
})

interface CreateTeamModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    onCreateManager?: () => void
}

export function CreateTeamModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
    onCreateManager,
}: CreateTeamModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [managers, setManagers] = useState<ComboboxOption[]>([])
    const [managersLoading, setManagersLoading] = useState(false)
    const [managerQuery, setManagerQuery] = useState("")

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema) as Resolver<z.infer<typeof formSchema>>,
        defaultValues: {
            name: "",
            description: "",
            manager_id: "",
            distribution_method: "manual",
            max_active_tickets_per_user: "",
        },
    })

    // Fetch managers (support_manager role)
    const fetchManagers = async (query: string = "") => {
        try {
            setManagersLoading(true)
            const params = new URLSearchParams({ limit: '20', role: 'support_manager' })
            if (query) {
                params.set('search', query)
            }

            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/users?${params}`
            )
            if (!response.ok) throw new Error("Failed to fetch managers")

            const data = await response.json()
            if (data.success && data.users) {
                setManagers(
                    data.users.map((user: { id: string; full_name?: string; email: string }) => ({
                        value: user.id,
                        label: user.full_name || user.email,
                        subtitle: user.email
                    }))
                )
            }
        } catch (error) {
            console.error("Error fetching managers:", error)
        } finally {
            setManagersLoading(false)
        }
    }

    // Load managers when modal opens
    useEffect(() => {
        if (open) {
            fetchManagers("")
        }
    }, [open])

    // Debounce manager search
    useEffect(() => {
        const timer = setTimeout(() => {
            if (managerQuery) {
                fetchManagers(managerQuery)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [managerQuery])

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        try {
            setLoading(true)

            const payload = {
                name: values.name,
                description: values.description,
                manager_id: values.manager_id,
                settings: {
                    distribution_method: values.distribution_method,
                    max_active_tickets_per_user: values.max_active_tickets_per_user
                        ? parseInt(values.max_active_tickets_per_user)
                        : undefined,
                },
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل إنشاء الفريق")
            }

            toast({
                title: "نجاح",
                description: "تم إنشاء الفريق بنجاح",
            })
            form.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error creating team:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل إنشاء الفريق",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>إنشاء فريق</DialogTitle>
                    <DialogDescription>
                        إضافة فريق جديد إلى {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                {/* Warning if no managers exist */}
                {!managersLoading && managers.length === 0 && (
                    <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950">
                        <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div className="flex-1">
                            <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                                لا يوجد مديري فرق متاحين
                            </p>
                            <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                                يجب إنشاء مدير فريق قبل إنشاء الفريق.
                            </p>
                            {onCreateManager && (
                                <Button
                                    type="button"
                                    size="sm"
                                    className="mt-3"
                                    onClick={() => {
                                        onOpenChange(false)
                                        onCreateManager()
                                    }}
                                >
                                    <UserPlus className="mr-2 h-4 w-4" />
                                    إنشاء مدير فريق
                                </Button>
                            )}
                        </div>
                    </div>
                )}

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اسم الفريق *</FormLabel>
                                    <FormControl>
                                        <Input placeholder="فريق الدعم المستوى الأول" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الوصف</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="يتعامل مع الاستفسارات العامة..." {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="manager_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>مدير الفريق *</FormLabel>
                                    <FormControl>
                                        <Combobox
                                            options={managers}
                                            value={field.value}
                                            onValueChange={field.onChange}
                                            onSearch={setManagerQuery}
                                            placeholder="اختر مدير الفريق..."
                                            searchPlaceholder="ابحث عن المديرين..."
                                            emptyText="لا يوجد مديرين"
                                            loading={managersLoading}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        المسؤول عن إدارة هذا الفريق
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <div className="grid grid-cols-2 gap-4">
                            <FormField
                                control={form.control}
                                name="distribution_method"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>طريقة التوزيع</FormLabel>
                                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر الطريقة" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="manual">التعيين اليدوي</SelectItem>
                                                <SelectItem value="round_robin">التوزيع الدوري</SelectItem>
                                                <SelectItem value="load_balanced">التوزيع المتوازن</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormDescription>
                                            كيفية تعيين التذاكر.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="max_active_tickets_per_user"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الحد الأقصى للتذاكر</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="اختياري" {...field} />
                                        </FormControl>
                                        <FormDescription>
                                            الحد الأقصى لكل وكيل.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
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
                            <Button
                                type="submit"
                                disabled={loading || managers.length === 0}
                            >
                                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                إنشاء الفريق
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
