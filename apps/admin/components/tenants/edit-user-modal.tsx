"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, Eye, EyeOff } from "lucide-react"
import { Combobox, ComboboxOption } from "@/components/ui/combobox"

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
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, TenantUser } from "@/lib/types/tenant"
import { DistrictSelect } from "./district-select"

const formSchema = z.object({
    email: z.string().email("البريد الإلكتروني غير صالح").optional(),
    full_name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").optional(),
    phone: z.string().max(20, "رقم الهاتف طويل جداً").nullable().optional(),
    role: z.enum(["customer", "support_agent", "support_manager"]).optional(),
    team_id: z.string().uuid("يجب أن يكون معرفاً صالحاً").optional().nullable(),
    avatar_url: z.string().url("يجب أن يكون رابطاً صالحاً").optional().nullable(),
    is_active: z.boolean().optional(),
    password: z.string().min(8, "يجب أن تكون كلمة المرور 8 أحرف على الأقل").optional().or(z.literal('')),
    district_id: z.string().uuid().optional().nullable(),
}).refine(
    (data) => data.role !== "support_agent" || (data.team_id && data.team_id.length > 0),
    {
        message: "يجب تعيين الوكيل إلى فريق",
        path: ["team_id"],
    }
)

interface EditUserModalProps {
    tenant: Tenant
    user: TenantUser | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EditUserModal({
    tenant,
    user,
    open,
    onOpenChange,
    onSuccess,
}: EditUserModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [showPassword, setShowPassword] = useState(false)

    // Teams search
    const [teams, setTeams] = useState<ComboboxOption[]>([])
    const [teamsLoading, setTeamsLoading] = useState(false)
    const [teamQuery, setTeamQuery] = useState("")

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            email: "",
            full_name: "",
            phone: null,
            role: "customer",
            team_id: null,
            avatar_url: null,
            is_active: true,
            password: "",
            district_id: null,
        },
    })

    // Search teams by name
    const searchTeams = async (query: string) => {
        try {
            setTeamsLoading(true)
            const params = new URLSearchParams({ limit: '20' })
            if (query) {
                params.set('search', query)
            }

            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams?${params}`
            )
            if (!response.ok) throw new Error("Failed to search teams")

            const data = await response.json()
            if (data.success && data.teams) {
                setTeams(
                    data.teams.map((team: { id: string; name: string; description?: string }) => ({
                        value: team.id,
                        label: team.name,
                        subtitle: team.description || undefined
                    }))
                )
            }
        } catch (error) {
            console.error("Error searching teams:", error)
        } finally {
            setTeamsLoading(false)
        }
    }

    // Debounce team search
    useEffect(() => {
        const timer = setTimeout(() => {
            if (teamQuery) {
                searchTeams(teamQuery)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [teamQuery])

    // Load initial teams when modal opens
    useEffect(() => {
        if (open) {
            searchTeams("")
        }
    }, [open])

    // Update form when user changes
    useEffect(() => {
        if (user && open) {
            form.reset({
                email: user.email || "",
                full_name: user.full_name || "",
                phone: user.phone || null,
                role: user.role as "customer" | "support_agent" | "support_manager",
                team_id: user.team_id || null,
                avatar_url: user.avatar_url || null,
                is_active: user.status === 'active' || user.is_active === true,
                password: "",
                district_id: user.district_id || null,
            })
        }
    }, [user, open, form])

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        if (!user) return

        try {
            setLoading(true)

            // Only send fields that have changed
            const updates: Record<string, unknown> = {}
            if (values.email && values.email !== user.email) updates.email = values.email
            if (values.full_name && values.full_name !== user.full_name) updates.full_name = values.full_name
            if ((values.phone || null) !== (user.phone || null)) updates.phone = values.phone || null
            if (values.role && values.role !== user.role) updates.role = values.role
            if (values.team_id !== user.team_id) updates.team_id = values.team_id
            if (values.avatar_url !== user.avatar_url) updates.avatar_url = values.avatar_url
            if (values.district_id !== user.district_id) updates.district_id = values.district_id

            const currentStatus = user.status === 'active' || user.is_active === true;
            if (values.is_active !== undefined && values.is_active !== currentStatus) {
                updates.is_active = values.is_active
            }
            if (values.password && values.password.trim() !== '') {
                updates.password = values.password
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/users/${user.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(updates),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to update user")
            }

            const data = await response.json()

            if (!data.success) {
                throw new Error(data.error || "Failed to update user")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تحديث المستخدم بنجاح",
            })
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error updating user:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحديث المستخدم",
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
                    <DialogTitle>تعديل المستخدم</DialogTitle>
                    <DialogDescription>
                        تحديث بيانات المستخدم {user?.email || "المستخدم"} في {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>البريد الإلكتروني</FormLabel>
                                    <FormControl>
                                        <Input placeholder="john@example.com" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="full_name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الاسم الكامل</FormLabel>
                                    <FormControl>
                                        <Input placeholder="محمد أحمد" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="phone"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>رقم الهاتف (اختياري)</FormLabel>
                                    <FormControl>
                                        <Input
                                            placeholder="+966512345678"
                                            {...field}
                                            value={field.value || ""}
                                            dir="ltr"
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="role"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>الدور</FormLabel>
                                    <Select onValueChange={(val) => {
                                        field.onChange(val)
                                        // Auto-clear team when switching to customer
                                        if (val === "customer") {
                                            form.setValue("team_id", null)
                                        }
                                    }} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر الدور" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="customer">عميل</SelectItem>
                                            <SelectItem value="support_agent">وكيل دعم</SelectItem>
                                            <SelectItem value="support_manager">مدير دعم</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {form.watch("role") !== "customer" && (
                            <FormField
                                control={form.control}
                                name="team_id"
                                render={({ field }) => {
                                    const selectedRole = form.watch("role")
                                    const isAgentRole = selectedRole === "support_agent"

                                    return (
                                        <FormItem>
                                            <FormLabel>
                                                الفريق {isAgentRole ? "*" : "(اختياري)"}
                                            </FormLabel>
                                            <FormControl>
                                                <Combobox
                                                    options={teams}
                                                    value={field.value || ""}
                                                    onValueChange={field.onChange}
                                                    onSearch={setTeamQuery}
                                                    placeholder="اختر الفريق..."
                                                    searchPlaceholder="ابحث عن الفرق..."
                                                    emptyText="لا توجد فرق"
                                                    loading={teamsLoading}
                                                />
                                            </FormControl>
                                            {isAgentRole && (
                                                <FormDescription className="text-warning">
                                                    يجب تعيين الوكيل إلى فريق
                                                </FormDescription>
                                            )}
                                            <FormMessage />
                                        </FormItem>
                                    )
                                }}
                            />
                        )}

                        <FormField
                            control={form.control}
                            name="avatar_url"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>رابط الصورة (اختياري)</FormLabel>
                                    <FormControl>
                                        <Input
                                            placeholder="https://example.com/avatar.jpg"
                                            {...field}
                                            value={field.value || ""}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>كلمة مرور جديدة (اختياري)</FormLabel>
                                    <FormControl>
                                        <div className="relative">
                                            <Input
                                                type={showPassword ? "text" : "password"}
                                                placeholder="اتركه فارغاً للاحتفاظ بكلمة المرور الحالية"
                                                {...field}
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="absolute start-0 top-0 h-full px-3 hover:bg-transparent"
                                                onClick={() => setShowPassword(!showPassword)}
                                            >
                                                {showPassword ? (
                                                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                                                ) : (
                                                    <Eye className="h-4 w-4 text-muted-foreground" />
                                                )}
                                            </Button>
                                        </div>
                                    </FormControl>
                                    <FormDescription>
                                        أدخل كلمة مرور جديدة فقط إذا أردت تغييرها
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Phase 3: District Selector */}
                        <FormField
                            control={form.control}
                            name="district_id"
                            render={({ field }) => (
                                <FormItem className="col-span-1 md:col-span-2">
                                    <FormLabel>المنطقة (اختياري)</FormLabel>
                                    <FormControl>
                                        <DistrictSelect
                                            tenantId={tenant.id}
                                            value={field.value}
                                            onValueChange={field.onChange}
                                            placeholder="اختر المنطقة"
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        المنطقة/المنطقة الجغرافية للمستخدم
                                    </FormDescription>
                                    <FormMessage />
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
                                            المستخدمون غير النشطين لا يمكنهم الوصول للنظام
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
                                {loading && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                                حفظ التغييرات
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}