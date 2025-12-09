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


// Schema for assigning existing user
const assignUserSchema = z.object({
    auth_user_id: z.string().uuid("يجب أن يكون معرفاً صالحاً"),
    email: z.string().email("البريد الإلكتروني غير صالح"),
    full_name: z.string().min(2, "يجب أن يكون الاسم حرفين على الأقل").optional(),
    role: z.enum(["customer", "support_agent", "support_manager"]),
    team_id: z.string().uuid("يجب أن يكون معرفاً صالحاً").optional().nullable(),
    avatar_url: z.string().url("يجب أن يكون رابطاً صالحاً").optional().nullable(),
    is_active: z.boolean().optional(),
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
    role: z.enum(["customer", "support_agent", "support_manager"]),
    team_id: z.string().uuid("يجب أن يكون معرفاً صالحاً").optional().nullable(),
    password: z.string().min(8, "يجب أن تكون كلمة المرور 8 أحرف على الأقل").optional().or(z.literal("")),
    send_invite: z.boolean(),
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
            role: "customer",
            team_id: null,
            password: "",
            send_invite: true,
        },
    })

    // Form for assigning existing user
    const assignForm = useForm<AssignUserFormValues>({
        resolver: zodResolver(assignUserSchema),
        defaultValues: {
            auth_user_id: "",
            email: "",
            full_name: "",
            role: "customer",
            team_id: null,
            avatar_url: null,
            is_active: true,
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
                data.users?.map((user: any) => ({
                    value: user.id,
                    label: user.email,
                    subtitle: user.name || undefined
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
                    data.teams.map((team: any) => ({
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
                    role: values.role,
                    team_id: values.team_id,
                    password: values.password || undefined,
                    send_invite: values.send_invite,
                }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to create user")
            }

            const data = await response.json()

            toast({
                title: "Success",
                description: data.created_new_auth_user
                    ? `User created successfully${values.send_invite && !values.password ? '. A password reset email has been sent.' : ''}`
                    : "User created successfully",
            })
            createForm.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error creating user:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to create user",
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
                title: "Success",
                description: "User assigned to tenant successfully",
            })
            assignForm.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error assigning user:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to assign user",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Add User to {tenant.name}</DialogTitle>
                    <DialogDescription>
                        Create a new user or assign an existing user to this tenant.
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={mode} onValueChange={(v) => setMode(v as "create" | "assign")}>
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="create" className="flex items-center gap-2">
                            <UserPlus className="h-4 w-4" />
                            Create New
                        </TabsTrigger>
                        <TabsTrigger value="assign" className="flex items-center gap-2">
                            <UserCheck className="h-4 w-4" />
                            Assign Existing
                        </TabsTrigger>
                    </TabsList>

                    {/* Create New User Tab */}
                    <TabsContent value="create" className="mt-4">
                        <Form {...createForm}>
                            <form onSubmit={createForm.handleSubmit(onCreateSubmit)} className="space-y-4">
                                <FormField
                                    control={createForm.control}
                                    name="email"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Email *</FormLabel>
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
                                            <FormLabel>Full Name *</FormLabel>
                                            <FormControl>
                                                <Input placeholder="John Doe" {...field} />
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
                                            <FormLabel>Role *</FormLabel>
                                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select a role" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="customer">Customer</SelectItem>
                                                    <SelectItem value="support_agent">Support Agent</SelectItem>
                                                    <SelectItem value="support_manager">Support Manager</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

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
                                                    <FormDescription className="text-amber-600">
                                                        يجب تعيين الوكيل إلى فريق
                                                    </FormDescription>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )
                                    }}
                                />

                                <FormField
                                    control={createForm.control}
                                    name="password"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Password (Optional)</FormLabel>
                                            <FormControl>
                                                <Input type="password" placeholder="Leave empty to auto-generate" {...field} />
                                            </FormControl>
                                            <FormDescription>
                                                If left empty, a password reset email will be sent
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={createForm.control}
                                    name="send_invite"
                                    render={({ field }) => (
                                        <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                            <div className="space-y-0.5">
                                                <FormLabel>Send Invite Email</FormLabel>
                                                <FormDescription>
                                                    Send password reset email to the user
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

                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => onOpenChange(false)}
                                        disabled={loading}
                                    >
                                        Cancel
                                    </Button>
                                    <Button type="submit" disabled={loading}>
                                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Create User
                                    </Button>
                                </DialogFooter>
                            </form>
                        </Form>
                    </TabsContent>

                    {/* Assign Existing User Tab */}
                    <TabsContent value="assign" className="mt-4">
                        <Form {...assignForm}>
                            <form onSubmit={assignForm.handleSubmit(onAssignSubmit)} className="space-y-4">
                                <FormField
                                    control={assignForm.control}
                                    name="auth_user_id"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Search Existing User *</FormLabel>
                                            <FormControl>
                                                <Combobox
                                                    options={authUsers}
                                                    value={field.value}
                                                    onValueChange={field.onChange}
                                                    onSearch={setAuthUserQuery}
                                                    placeholder="Search by email..."
                                                    searchPlaceholder="Type email to search..."
                                                    emptyText="Type at least 2 characters to search"
                                                    loading={authUsersLoading}
                                                />
                                            </FormControl>
                                            <FormDescription>
                                                Search for users in the system by their email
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
                                            <FormLabel>Email</FormLabel>
                                            <FormControl>
                                                <Input placeholder="Auto-filled from selection" {...field} disabled />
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
                                            <FormLabel>Full Name (Optional)</FormLabel>
                                            <FormControl>
                                                <Input placeholder="John Doe" {...field} value={field.value || ""} />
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
                                            <FormLabel>Role *</FormLabel>
                                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select a role" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="customer">Customer</SelectItem>
                                                    <SelectItem value="support_agent">Support Agent</SelectItem>
                                                    <SelectItem value="support_manager">Support Manager</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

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
                                                    <FormDescription className="text-amber-600">
                                                        يجب تعيين الوكيل إلى فريق
                                                    </FormDescription>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )
                                    }}
                                />

                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => onOpenChange(false)}
                                        disabled={loading}
                                    >
                                        Cancel
                                    </Button>
                                    <Button type="submit" disabled={loading}>
                                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Assign User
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
