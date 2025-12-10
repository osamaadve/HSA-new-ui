"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, Eye, EyeOff } from "lucide-react"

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

const formSchema = z.object({
    email: z.string().email("Invalid email address").optional(),
    full_name: z.string().min(2, "Name must be at least 2 characters").optional(),
    role: z.enum(["customer", "support_agent", "support_manager", "system_admin"]).optional(),
    team_id: z.string().uuid("Must be a valid UUID").optional().nullable(),
    avatar_url: z.string().url("Must be a valid URL").optional().nullable(),
    is_active: z.boolean().optional(),
    password: z.string().min(6, "Password must be at least 6 characters").optional().or(z.literal('')),
})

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

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            email: "",
            full_name: "",
            role: "customer",
            team_id: null,
            avatar_url: null,
            is_active: true,
            password: "",
        },
    })

    // Update form when user changes
    useEffect(() => {
        if (user && open) {
            form.reset({
                email: user.email || "",
                full_name: user.full_name || "",
                role: user.role,
                team_id: user.team_id || null,
                avatar_url: user.avatar_url || null,
                is_active: user.status ?? true,
                password: "",
            })
        }
    }, [user, open, form])

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        if (!user) return

        try {
            setLoading(true)

            // Only send fields that have changed
            const updates: any = {}
            if (values.email && values.email !== user.email) updates.email = values.email
            if (values.full_name && values.full_name !== user.full_name) updates.full_name = values.full_name
            if (values.role && values.role !== user.role) updates.role = values.role
            if (values.team_id !== user.team_id) updates.team_id = values.team_id
            if (values.avatar_url !== user.avatar_url) updates.avatar_url = values.avatar_url
            if (values.is_active !== undefined && values.is_active !== user.is_active) {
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
                title: "Success",
                description: "User updated successfully",
            })
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error updating user:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update user",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Edit User</DialogTitle>
                    <DialogDescription>
                        Update user details for {user?.email || "user"} in {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Email</FormLabel>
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
                                    <FormLabel>Full Name</FormLabel>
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
                                    <Select onValueChange={field.onChange} value={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select a role" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="customer">Customer</SelectItem>
                                            <SelectItem value="support_agent">Support Agent</SelectItem>
                                            <SelectItem value="support_manager">Support Manager</SelectItem>
                                            <SelectItem value="system_admin">System Admin</SelectItem>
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
                                    <FormLabel>Team ID (Optional)</FormLabel>
                                    <FormControl>
                                        <Input
                                            placeholder="UUID of team"
                                            {...field}
                                            value={field.value || ""}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        Leave empty to remove team assignment
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="avatar_url"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Avatar URL (Optional)</FormLabel>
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
                                    <FormLabel>New Password (Optional)</FormLabel>
                                    <FormControl>
                                        <div className="relative">
                                            <Input
                                                type={showPassword ? "text" : "password"}
                                                placeholder="Leave empty to keep current password"
                                                {...field}
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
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
                                        Enter a new password only if you want to change it
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="is_active"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">Active Status</FormLabel>
                                        <FormDescription>
                                            Inactive users cannot access the system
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
                                Save Changes
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}