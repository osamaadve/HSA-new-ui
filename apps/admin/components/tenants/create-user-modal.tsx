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
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Combobox, ComboboxOption } from "@/components/ui/combobox"

const formSchema = z.object({
    auth_user_id: z.string().uuid("Must be a valid UUID"),
    email: z.string().email("Invalid email address"),
    full_name: z.string().min(2, "Name must be at least 2 characters").optional(),
    role: z.enum(["customer", "support_agent", "support_manager"]),
    team_id: z.string().uuid("Must be a valid UUID").optional().nullable(),
    avatar_url: z.string().url("Must be a valid URL").optional().nullable(),
    is_active: z.boolean().optional(),
})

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
    
    // Auth users search
    const [authUsers, setAuthUsers] = useState<ComboboxOption[]>([])
    const [authUsersLoading, setAuthUsersLoading] = useState(false)
    const [authUserQuery, setAuthUserQuery] = useState("")
    
    // Teams search
    const [teams, setTeams] = useState<ComboboxOption[]>([])
    const [teamsLoading, setTeamsLoading] = useState(false)
    const [teamQuery, setTeamQuery] = useState("")

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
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
    
    // Auto-fill email when auth user is selected
    useEffect(() => {
        const authUserId = form.watch("auth_user_id")
        if (authUserId) {
            const selectedUser = authUsers.find(u => u.value === authUserId)
            if (selectedUser) {
                form.setValue("email", selectedUser.label)
                if (selectedUser.subtitle) {
                    form.setValue("full_name", selectedUser.subtitle)
                }
            }
        }
    }, [form.watch("auth_user_id"), authUsers])
    
    // Load initial teams when modal opens
    useEffect(() => {
        if (open) {
            searchTeams("")
        }
    }, [open])

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to create user")
            }

            toast({
                title: "Success",
                description: "User created successfully",
            })
            form.reset()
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

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create User</DialogTitle>
                    <DialogDescription>
                        Add a new user to {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="auth_user_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Search Auth User</FormLabel>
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
                                        Search for existing auth users by email
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Email</FormLabel>
                                    <FormControl>
                                        <Input placeholder="john@example.com" {...field} disabled />
                                    </FormControl>
                                    <FormDescription>
                                        Auto-filled from selected user
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="full_name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Full Name (Optional)</FormLabel>
                                    <FormControl>
                                        <Input placeholder="John Doe" {...field} />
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
                                    <FormLabel>Role</FormLabel>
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
                            control={form.control}
                            name="team_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Team (Optional)</FormLabel>
                                    <FormControl>
                                        <Combobox
                                            options={teams}
                                            value={field.value || ""}
                                            onValueChange={field.onChange}
                                            onSearch={setTeamQuery}
                                            placeholder="Search by team name..."
                                            searchPlaceholder="Type team name to search..."
                                            emptyText="No teams found"
                                            loading={teamsLoading}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        Search and assign user to a team
                                    </FormDescription>
                                    <FormMessage />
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
            </DialogContent>
        </Dialog>
    )
}
