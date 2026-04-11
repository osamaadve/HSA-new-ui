"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, UserPlus, UserCheck } from "lucide-react"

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Combobox, ComboboxOption } from "@/components/ui/combobox"
import { DistrictSelect } from "./district-select"


// Schema for assigning existing user
const assignUserSchema = z.object({
    auth_user_id: z.string().uuid("يجب أن يكون معرفاً صالحاً"),
    email: z.string().email("البريد الإلكتروني غير صالح"),
    full_name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").optional(),
    phone: z.string().max(20, "رقم الهاتف طويل جداً").optional().nullable(),
    role: z.enum(["customer", "support_agent", "support_manager"]),
    team_id: z.string().uuid("يجب أن يكون معرفاً صالحاً").optional().nullable(),
    avatar_url: z.string().url("يجب أن يكون رابطاً صالحاً").optional().nullable(),
    is_active: z.boolean().optional(),
    // Phase 3: District support
    district_id: z.string().uuid().optional().nullable(),
}).refine(
    (data) => data.role !== "support_agent" || (data.team_id && data.team_id.length > 0),
    {
        message: "يجب تعيين الوكيل إلى فريق",
        path: ["team_id"],
    }
)

// Schema for creating new user
const createNewUserSchema = z.object({
    email: z.string().email("البريد الإلكتروني غير صالح"),
    full_name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل"),
    phone: z.string().max(20, "رقم الهاتف طويل جداً").optional().nullable(),
    role: z.enum(["customer", "support_agent", "support_manager"]),
    team_id: z.string().uuid("يجب أن يكون معرفاً صالحاً").optional().nullable(),
    password: z.string().min(8, "يجب أن تكون كلمة المرور 8 أحرف على الأقل").optional().or(z.literal("")),
    send_invite: z.boolean(),
    // Phase 3: District support
    district_id: z.string().uuid().optional().nullable(),
}).refine(
    (data) => data.role !== "support_agent" || (data.team_id && data.team_id.length > 0),
    {
        message: "يجب تعيين الوكيل إلى فريق",
        path: ["team_id"],
    }
)


type CreateNewUserFormValues = z.infer<typeof createNewUserSchema>
type AssignUserFormValues = z.infer<typeof assignUserSchema>

interface CreateUserModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function CreateUserModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
}: CreateUserModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [mode, setMode] = useState<"create" | "assign">("create")

    // Auth users search (for assign mode)
    const [authUsers, setAuthUsers] = useState<ComboboxOption[]>([])
    const [authUsersLoading, setAuthUsersLoading] = useState(false)
    const [authUserQuery, setAuthUserQuery] = useState("")

    // Teams search
    const [teams, setTeams] = useState<ComboboxOption[]>([])
    const [teamsLoading, setTeamsLoading] = useState(false)
    const [teamQuery, setTeamQuery] = useState("")

    // Form for creating new user
    const createForm = useForm<CreateNewUserFormValues>({
        resolver: zodResolver(createNewUserSchema),
        defaultValues: {
            email: "",
            full_name: "",
            phone: null,
            role: "customer",
            team_id: null,
            password: "",
            send_invite: true,
            district_id: null,
        },
    })

    // Form for assigning existing user
    const assignForm = useForm<AssignUserFormValues>({
        resolver: zodResolver(assignUserSchema),
        defaultValues: {
            auth_user_id: "",
            email: "",
            full_name: "",
            phone: null,
            role: "customer",
            team_id: null,
            avatar_url: null,
            is_active: true,
            district_id: null,
        },
    })

    // Search auth users by email
    const searchAuthUsers = async (query: string) => {
        if (query.length < 2) {
            setAuthUsers([])
            return
        }

        try {
            setAuthUsersLoading(true)
            const response = await fetch(`/api/admin/auth-users/search?q=${encodeURIComponent(query)}`)
            if (!response.ok) throw new Error("Failed to search users")

            const data = await response.json()
            setAuthUsers(
                data.users?.map((user: { id: string; full_name?: string; email: string }) => ({
                    value: user.id,
                    label: user.email,
                    subtitle: user.full_name || undefined
                })) || []
            )
        } catch (error) {
            console.error("Error searching auth users:", error)
        } finally {
            setAuthUsersLoading(false)
        }
    }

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

    // Debounce search functions
    useEffect(() => {
        const timer = setTimeout(() => {
            if (authUserQuery) {
                searchAuthUsers(authUserQuery)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [authUserQuery])

    useEffect(() => {
        const timer = setTimeout(() => {
            if (teamQuery) {
                searchTeams(teamQuery)
            }
        }, 300)
        return () => clearTimeout(timer)
    }, [teamQuery])

    // Auto-fill email when auth user is selected (assign mode)
    useEffect(() => {
        const authUserId = assignForm.watch("auth_user_id")
        if (authUserId) {
            const selectedUser = authUsers.find(u => u.value === authUserId)
            if (selectedUser) {
                assignForm.setValue("email", selectedUser.label)
                if (selectedUser.subtitle) {
                    assignForm.setValue("full_name", selectedUser.subtitle)
                }
            }
        }
    }, [assignForm.watch("auth_user_id"), authUsers])

    // Load initial teams when modal opens
    useEffect(() => {
        if (open) {
            searchTeams("")
        }
    }, [open])

    // Reset forms when modal closes
    useEffect(() => {
        if (!open) {
            createForm.reset()
            assignForm.reset()
            setMode("create")
        }
    }, [open])

    const onCreateSubmit = async (values: CreateNewUserFormValues) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: values.email,
                    full_name: values.full_name,
                    phone: values.phone || null,
                    role: values.role,
                    team_id: values.team_id,
                    password: values.password || undefined,
                    send_invite: values.send_invite,
                    district_id: values.district_id || null,
                }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to create user")
            }

            const data = await response.json()

            toast({
                title: "تم بنجاح",
                description: data.created_new_auth_user
                    ? `تم إنشاء المستخدم بنجاح${values.send_invite && !values.password ? '. تم إرسال بريد إعادة تعيين كلمة المرور' : ''}`
                    : "تم إنشاء المستخدم بنجاح",
            })
            createForm.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error creating user:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في إنشاء المستخدم",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const onAssignSubmit = async (values: AssignUserFormValues) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to assign user")
            }

            toast({
                title: "تم بنجاح",
                description: "تم تعيين المستخدم للمستأجر بنجاح",
            })
            assignForm.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error assigning user:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تعيين المستخدم",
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
                    <DialogTitle>إضافة مستخدم إلى {tenant.name}</DialogTitle>
                    <DialogDescription>
                        إنشاء مستخدم جديد أو تعيين مستخدم موجود لهذا المستأجر.
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={mode} onValueChange={(v) => setMode(v as "create" | "assign")}>
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="create" className="flex items-center gap-2">
                            <UserPlus className="h-4 w-4" />
                            إنشاء جديد
                        </TabsTrigger>
                        {/* <TabsTrigger value="assign" className="flex items-center gap-2">
                            <UserCheck className="h-4 w-4" />
                            تعيين موجود
                        </TabsTrigger> */}
                    </TabsList>

                    {/* Create New User Tab */}
                    <TabsContent value="create" className="mt-4">
                        <Form {...createForm}>
                            <form onSubmit={createForm.handleSubmit(onCreateSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={createForm.control}
                                    name="email"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>البريد الإلكتروني *</FormLabel>
                                            <FormControl>
                                                <Input placeholder="john@example.com" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={createForm.control}
                                    name="full_name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>الاسم الكامل *</FormLabel>
                                            <FormControl>
                                                <Input placeholder="محمد أحمد" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={createForm.control}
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
                                    control={createForm.control}
                                    name="role"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>الدور *</FormLabel>
                                            <Select onValueChange={field.onChange} defaultValue={field.value}>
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

                                {/* Hide team field for customers - teams are for managers/agents only */}
                                {createForm.watch("role") !== "customer" && (
                                    <FormField
                                        control={createForm.control}
                                        name="team_id"
                                        render={({ field }) => {
                                            const selectedRole = createForm.watch("role")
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

                                {/* Phase 3: District Selector */}
                                <FormField
                                    control={createForm.control}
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
                                    control={createForm.control}
                                    name="password"
                                    render={({ field }) => (
                                        <FormItem className="col-span-1 md:col-span-2">
                                            <FormLabel>كلمة المرور (اختياري)</FormLabel>
                                            <FormControl>
                                                <Input type="password" placeholder="اتركه فارغاً للإنشاء التلقائي" {...field} />
                                            </FormControl>
                                            <FormDescription>
                                                إذا ترك فارغاً، سيتم إرسال بريد إعادة تعيين كلمة المرور
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={createForm.control}
                                    name="send_invite"
                                    render={({ field }) => (
                                        <FormItem className="col-span-1 md:col-span-2 flex flex-row items-center justify-between rounded-lg border p-3">
                                            <div className="space-y-0.5">
                                                <FormLabel>إرسال دعوة بالبريد</FormLabel>
                                                <FormDescription>
                                                    إرسال بريد إعادة تعيين كلمة المرور للمستخدم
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
                                        إنشاء المستخدم
                                    </Button>
                                </DialogFooter>
                            </form>
                        </Form>
                    </TabsContent>

                    {/* Assign Existing User Tab */}
                    <TabsContent value="assign" className="mt-4">
                        <Form {...assignForm}>
                            <form onSubmit={assignForm.handleSubmit(onAssignSubmit)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <FormField
                                    control={assignForm.control}
                                    name="auth_user_id"
                                    render={({ field }) => (
                                        <FormItem className="col-span-1 md:col-span-2">
                                            <FormLabel>البحث عن مستخدم موجود *</FormLabel>
                                            <FormControl>
                                                <Combobox
                                                    options={authUsers}
                                                    value={field.value}
                                                    onValueChange={field.onChange}
                                                    onSearch={setAuthUserQuery}
                                                    placeholder="ابحث بالبريد..."
                                                    searchPlaceholder="اكتب البريد للبحث..."
                                                    emptyText="اكتب حرفين على الأقل للبحث"
                                                    loading={authUsersLoading}
                                                />
                                            </FormControl>
                                            <FormDescription>
                                                البحث عن المستخدمين في النظام بالبريد الإلكتروني
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={assignForm.control}
                                    name="email"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>البريد الإلكتروني</FormLabel>
                                            <FormControl>
                                                <Input placeholder="يملأ تلقائياً من الاختيار" {...field} disabled />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={assignForm.control}
                                    name="full_name"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>الاسم الكامل (اختياري)</FormLabel>
                                            <FormControl>
                                                <Input placeholder="محمد أحمد" {...field} value={field.value || ""} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={assignForm.control}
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
                                    control={assignForm.control}
                                    name="role"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>الدور *</FormLabel>
                                            <Select onValueChange={field.onChange} defaultValue={field.value}>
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

                                {/* Hide team field for customers - teams are for managers/agents only */}
                                {assignForm.watch("role") !== "customer" && (
                                    <FormField
                                        control={assignForm.control}
                                        name="team_id"
                                        render={({ field }) => {
                                            const selectedRole = assignForm.watch("role")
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

                                {/* Phase 3: District Selector */}
                                <FormField
                                    control={assignForm.control}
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
                                        تعيين المستخدم
                                    </Button>
                                </DialogFooter>
                            </form>
                        </Form>
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    )
}
