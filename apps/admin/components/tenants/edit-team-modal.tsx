"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2 } from "lucide-react"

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
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, TenantTeam } from "@/lib/types/tenant"
import { Combobox, ComboboxOption } from "@/components/ui/combobox"

const formSchema = z.object({
    name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").max(255).optional(),
    description: z.string().optional(),
    manager_id: z.string().uuid("معرف المدير يجب أن يكون صالحاً").optional().nullable().or(z.literal("")),
    distribution_method: z.enum(["round_robin", "load_balanced", "manual"]).optional(),
    max_tickets_per_agent: z.coerce.number().int().min(1).max(100).optional(),
    auto_assign: z.boolean().optional(),
    is_active: z.boolean().optional(),
})

interface EditTeamModalProps {
    tenant: Tenant
    team: TenantTeam | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditTeamModal({
    tenant,
    team,
    open,
    onOpenChange,
    onSuccess,
}: EditTeamModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [managers, setManagers] = useState<ComboboxOption[]>([])
    const [managersLoading, setManagersLoading] = useState(false)
    const [managerQuery, setManagerQuery] = useState("")

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: "",
            description: "",
            manager_id: "",
            distribution_method: "round_robin",
            max_tickets_per_agent: 20,
            auto_assign: true,
            is_active: true,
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

    // Update form when team changes
    useEffect(() => {
        if (team && open) {
            form.reset({
                name: team.name || "",
                description: team.description || "",
                manager_id: team.manager_id || "",
                distribution_method: team.settings?.distribution_method || "round_robin",
                max_tickets_per_agent: team.settings?.max_tickets_per_agent || 20,
                auto_assign: team.settings?.auto_assign ?? true,
                is_active: team.is_active ?? true,
            })
        }
    }, [team, open, form])

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        if (!team) return

        try {
            setLoading(true)

            // Build updates object - only send changed fields
            const updates: Record<string, unknown> = {}

            if (values.name && values.name !== team.name) {
                updates.name = values.name
            }

            if (values.description !== undefined && values.description !== team.description) {
                updates.description = values.description
            }

            if (values.manager_id !== team.manager_id) {
                // Allow setting to null or changing to new manager
                updates.manager_id = values.manager_id || null
            }

            if (values.is_active !== undefined && values.is_active !== team.is_active) {
                updates.is_active = values.is_active
            }

            // Build settings if any changed
            const settingsChanged =
                values.distribution_method !== team.settings?.distribution_method ||
                values.max_tickets_per_agent !== team.settings?.max_tickets_per_agent ||
                values.auto_assign !== team.settings?.auto_assign

            if (settingsChanged) {
                updates.settings = {
                    distribution_method: values.distribution_method || team.settings?.distribution_method || "round_robin",
                    max_tickets_per_agent: values.max_tickets_per_agent ?? team.settings?.max_tickets_per_agent ?? 20,
                    auto_assign: values.auto_assign ?? team.settings?.auto_assign ?? true,
                }
            }

            if (Object.keys(updates).length === 0) {
                toast({
                    title: "لا تغييرات",
                    description: "لم يتم تعديل أي حقل",
                })
                return
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams/${team.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(updates),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Failed to update team")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تحديث الفريق بنجاح",
            })
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error updating team:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحديث الفريق",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>تعديل الفريق</DialogTitle>
                    <DialogDescription>
                        تحديث إعدادات الفريق {team?.name || "الفريق"} في {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اسم الفريق</FormLabel>
                                    <FormControl>
                                        <Input placeholder="دعم المستوى 1" {...field} />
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
                                    <FormLabel>مدير الفريق</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl className="flex-1">
                                            <Combobox
                                                options={managers}
                                                value={field.value || ""}
                                                onValueChange={field.onChange}
                                                onSearch={setManagerQuery}
                                                placeholder="اختر مدير الفريق..."
                                                searchPlaceholder="ابحث عن المدراء..."
                                                emptyText="لا يوجد مدراء"
                                                loading={managersLoading}
                                            />
                                        </FormControl>
                                        {field.value && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="icon"
                                                className="shrink-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                                onClick={() => field.onChange("")}
                                                title="إزالة المدير"
                                            >
                                                ✕
                                            </Button>
                                        )}
                                    </div>
                                    <FormDescription>
                                        {field.value ? 'المدير المسؤول عن هذا الفريق' : 'هذا الفريق بدون مدير'}
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="description"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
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
                            name="distribution_method"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>طريقة التوزيع</FormLabel>
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر الطريقة" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="manual">تعيين يدوي</SelectItem>
                                            <SelectItem value="round_robin">توزيع دوري</SelectItem>
                                            <SelectItem value="load_balanced">توزيع متوازن</SelectItem>
                                        </SelectContent>
                                        <FormDescription>
                                            كيف يتم تعيين التذاكر.
                                        </FormDescription>
                                        <FormMessage />
                                    </Select>
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="max_tickets_per_agent"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>أقصى عدد تذاكر لكل وكيل</FormLabel>
                                    <FormControl>
                                        <Input
                                            type="number"
                                            min="1"
                                            max="100"
                                            placeholder="20"
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        حد التذاكر المتزامنة.
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="auto_assign"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2 flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">التعيين التلقائي للتذاكر</FormLabel>
                                        <FormDescription>
                                            تعيين التذاكر الجديدة تلقائياً لأعضاء الفريق
                                        </FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="is_active"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2 flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">حالة التفعيل</FormLabel>
                                        <FormDescription>
                                            الفرق غير النشطة لا يمكنها استلام تذاكر جديدة
                                        </FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />

                        {team && (
                            <div className="col-span-1 md:col-span-2 rounded-lg border p-4 bg-muted/50">
                                <h4 className="text-sm font-medium mb-2">إحصائيات الفريق</h4>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                                    <div>
                                        <span className="text-muted-foreground">الأعضاء:</span>
                                        <span className="mr-2 font-medium">{team.member_count || 0}</span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">المدير:</span>
                                        <span className="mr-2 font-medium">{team.manager_name || 'غير معين'}</span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">تاريخ الإنشاء:</span>
                                        <span className="mr-2 font-medium">
                                            {team.created_at ? new Date(team.created_at).toLocaleDateString('ar') : 'غير متوفر'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">التذاكر النشطة:</span>
                                        <span className="mr-2 font-medium">{team.active_tickets_count || 0}</span>
                                    </div>
                                </div>
                            </div>
                        )}

                        <DialogFooter className="col-span-1 md:col-span-2">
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
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
