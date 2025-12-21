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
    name: z.string().min(2, "Name must be at least 2 characters").max(255).optional(),
    description: z.string().optional(),
    manager_id: z.string().uuid("Valid manager ID required").optional(),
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
                    data.users.map((user: any) => ({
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
            const updates: any = {}
            
            if (values.name && values.name !== team.name) {
                updates.name = values.name
            }
            
            if (values.description !== undefined && values.description !== team.description) {
                updates.description = values.description
            }
            
            if (values.manager_id && values.manager_id !== team.manager_id) {
                updates.manager_id = values.manager_id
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
                    title: "No Changes",
                    description: "No fields were modified",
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
                title: "Success",
                description: "Team updated successfully",
            })
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error updating team:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update team",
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
                    <DialogTitle>Edit Team</DialogTitle>
                    <DialogDescription>
                        Update team settings for {team?.name || "team"} in {tenant.name}.
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Team Name</FormLabel>
                                    <FormControl>
                                        <Input placeholder="Level 1 Support" {...field} />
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
                                    <FormLabel>Description</FormLabel>
                                    <FormControl>
                                        <Textarea placeholder="Handles general inquiries..." {...field} />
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
                                    <FormLabel>Team Manager</FormLabel>
                                    <FormControl>
                                        <Combobox
                                            options={managers}
                                            value={field.value || ""}
                                            onValueChange={field.onChange}
                                            onSearch={setManagerQuery}
                                            placeholder="Select team manager..."
                                            searchPlaceholder="Search managers..."
                                            emptyText="No managers found"
                                            loading={managersLoading}
                                        />
                                    </FormControl>
                                    <FormDescription>
                                        The manager responsible for this team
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
                                        <FormLabel>Distribution Method</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select method" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="manual">Manual Assignment</SelectItem>
                                                <SelectItem value="round_robin">Round Robin</SelectItem>
                                                <SelectItem value="load_balanced">Load Balanced</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormDescription>
                                            How tickets are assigned.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="max_tickets_per_agent"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Max Tickets Per Agent</FormLabel>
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
                                            Concurrent ticket limit.
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </div>

                        <FormField
                            control={form.control}
                            name="auto_assign"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">Auto-Assign Tickets</FormLabel>
                                        <FormDescription>
                                            Automatically assign new tickets to team members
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
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                                    <div className="space-y-0.5">
                                        <FormLabel className="text-base">Active Status</FormLabel>
                                        <FormDescription>
                                            Inactive teams cannot receive new tickets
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
                            <div className="rounded-lg border p-4 bg-muted/50">
                                <h4 className="text-sm font-medium mb-2">Team Statistics</h4>
                                <div className="grid grid-cols-2 gap-4 text-sm">
                                    <div>
                                        <span className="text-muted-foreground">Members:</span>
                                        <span className="ml-2 font-medium">{team.member_count || 0}</span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Manager:</span>
                                        <span className="ml-2 font-medium">{team.manager_name || 'Not assigned'}</span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Created:</span>
                                        <span className="ml-2 font-medium">
                                            {team.created_at ? new Date(team.created_at).toLocaleDateString() : 'N/A'}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Active Tickets:</span>
                                        <span className="ml-2 font-medium">{team.active_tickets_count || 0}</span>
                                    </div>
                                </div>
                            </div>
                        )}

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
