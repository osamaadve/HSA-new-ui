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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

const createCategorySchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters").max(100),
    description: z.string().optional(),
    parent_id: z.string().uuid("Invalid parent category").optional().nullable(),
    is_active: z.boolean().default(true),
    default_priority_id: z.string().uuid("Priority is required").optional().nullable(),
    default_team_id: z.string().uuid("Invalid team").optional().nullable(),
}).refine((data) => {
    // If it's a subcategory (has parent_id), priority is required
    if (data.parent_id && data.parent_id !== 'none' && !data.default_priority_id) {
        return false;
    }
    return true;
}, {
    message: "Default priority is required for subcategories",
    path: ["default_priority_id"]
})

type CreateCategoryFormValues = z.infer<typeof createCategorySchema>

interface CreateCategoryModalProps {
    tenant: Tenant
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    categories: Array<{ id: string; name: string; parent_name?: string | null }>
}

export function CreateCategoryModal({
    tenant,
    open,
    onOpenChange,
    onSuccess,
    categories,
}: CreateCategoryModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [priorities, setPriorities] = useState<any[]>([])
    const [teams, setTeams] = useState<any[]>([])

    const form = useForm<CreateCategoryFormValues>({
        resolver: zodResolver(createCategorySchema),
        defaultValues: {
            name: "",
            description: "",
            parent_id: null,
            is_active: true,
            default_priority_id: null,
            default_team_id: null,
        },
    })

    // Fetch Priorities and Teams when modal opens
    useEffect(() => {
        if (open) {
            const fetchData = async () => {
                try {
                    // Fetch Priorities
                    const pRes = await fetch(`/api/admin/tenants/${tenant.id}/priorities`)
                    if (pRes.ok) {
                        const pData = await pRes.json()
                        // Handle different response structures (list vs object wrapper)
                        setPriorities(Array.isArray(pData) ? pData : (pData.data || []))
                    }

                    // Fetch Teams
                    const tRes = await fetch(`/api/admin/tenants/${tenant.id}/teams?limit=100`)
                    if (tRes.ok) {
                        const tData = await tRes.json()
                        setTeams(tData.teams || tData.data || [])
                    }
                } catch (e) {
                    console.error("Failed to fetch dependencies", e)
                }
            }
            fetchData()
        }
    }, [open, tenant.id])

    const onSubmit = async (data: CreateCategoryFormValues) => {
        try {
            setIsLoading(true)

            // Clean up 'none' values to null
            const payload = {
                ...data,
                parent_id: data.parent_id === 'none' ? null : data.parent_id,
                default_team_id: data.default_team_id === 'none' ? null : data.default_team_id,
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to create category")
            }

            toast({
                title: "Success",
                description: "Category created successfully",
            })

            form.reset()
            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error creating category:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to create category",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    // Only show root categories or categories without parents as potential parents
    const availableParents = categories.filter((cat) => !cat.parent_name)

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create New Category</DialogTitle>
                    <DialogDescription>
                        Add a new ticket category to {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name *</FormLabel>
                                    <FormControl>
                                        <Input placeholder="e.g., Technical Issue, Billing" {...field} />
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
                                        <Textarea
                                            placeholder="Brief description of this category"
                                            rows={3}
                                            {...field}
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="parent_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Parent Category</FormLabel>
                                    <Select
                                        onValueChange={field.onChange}
                                        defaultValue={field.value || undefined}
                                    >
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="None (Root category)" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            <SelectItem value="none">None (Root category)</SelectItem>
                                            {availableParents.map((category) => (
                                                <SelectItem key={category.id} value={category.id}>
                                                    {category.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <FormDescription>
                                        Create a subcategory under an existing category
                                    </FormDescription>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Show Priority/Team only if it's a subcategory (parent selected) */}
                        {form.watch("parent_id") && form.watch("parent_id") !== "none" && (
                            <>
                                {/* Declarative Impact Preview */}
                                <Alert className="bg-blue-50 border-blue-200 dark:bg-blue-950 dark:border-blue-800">
                                    <AlertTriangle className="h-4 w-4 text-blue-600" />
                                    <AlertTitle className="text-blue-800 dark:text-blue-200">Automation Rules</AlertTitle>
                                    <AlertDescription className="text-blue-700 dark:text-blue-300 text-sm">
                                        When a customer selects this subcategory:
                                        <ul className="list-disc list-inside mt-1 space-y-1">
                                            <li>Priority will be <strong>automatically assigned</strong> based on your selection below</li>
                                            <li>SLA deadline will be <strong>calculated</strong> based on the priority&apos;s response time</li>
                                            {form.watch("default_team_id") && form.watch("default_team_id") !== "none" && (
                                                <li>Ticket will be <strong>auto-routed</strong> to the selected team</li>
                                            )}
                                        </ul>
                                    </AlertDescription>
                                </Alert>

                                <FormField
                                    control={form.control}
                                    name="default_priority_id"
                                    render={({ field }) => {
                                        const selectedPriority = priorities.find(p => p.id === field.value)
                                        return (
                                            <FormItem>
                                                <FormLabel>Default Priority *</FormLabel>
                                                <Select
                                                    onValueChange={field.onChange}
                                                    defaultValue={field.value || undefined}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select default priority" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        {priorities.map((priority) => (
                                                            <SelectItem key={priority.id} value={priority.id}>
                                                                <div className="flex items-center gap-2">
                                                                    <div
                                                                        className="h-3 w-3 rounded-full"
                                                                        style={{ backgroundColor: priority.color || '#ccc' }}
                                                                    />
                                                                    <span>{priority.name}</span>
                                                                    {priority.response_time_hours ? (
                                                                        <span className="text-xs text-muted-foreground">
                                                                            ({priority.response_time_hours}h SLA)
                                                                        </span>
                                                                    ) : (
                                                                        <span className="flex items-center gap-1 text-xs text-amber-600">
                                                                            <AlertTriangle className="h-3 w-3" />
                                                                            <span>No SLA defined</span>
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                {/* Impact Preview for selected priority */}
                                                {selectedPriority && (
                                                    <div className="mt-2 p-2 rounded-md bg-muted text-xs">
                                                        <strong>Impact:</strong> Tickets will have{' '}
                                                        {selectedPriority.response_time_hours ? (
                                                            <span className="text-green-600 font-medium">
                                                                {selectedPriority.response_time_hours}h response SLA
                                                            </span>
                                                        ) : (
                                                            <span className="text-amber-600 font-medium">
                                                                no SLA deadline (configure in Priority Settings)
                                                            </span>
                                                        )}
                                                        {selectedPriority.resolution_time_hours && (
                                                            <span> and {selectedPriority.resolution_time_hours}h resolution target</span>
                                                        )}
                                                    </div>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )
                                    }}
                                />

                                <FormField
                                    control={form.control}
                                    name="default_team_id"
                                    render={({ field }) => {
                                        const selectedTeam = teams.find(t => t.id === field.value)
                                        return (
                                            <FormItem>
                                                <FormLabel>Default Team</FormLabel>
                                                <Select
                                                    onValueChange={field.onChange}
                                                    defaultValue={field.value || undefined}
                                                >
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select default team (Optional)" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="none">No default team</SelectItem>
                                                        {teams.map((team) => (
                                                            <SelectItem key={team.id} value={team.id}>
                                                                {team.name}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                {/* Impact Preview for selected team */}
                                                {selectedTeam && (
                                                    <div className="mt-2 p-2 rounded-md bg-muted text-xs">
                                                        <strong>Impact:</strong> Tickets will be{' '}
                                                        <span className="text-green-600 font-medium">
                                                            automatically routed to {selectedTeam.name}
                                                        </span>
                                                        {' '}and assigned via {selectedTeam.distribution_type || 'round_robin'}
                                                    </div>
                                                )}
                                                {!selectedTeam && field.value !== 'none' && !field.value && (
                                                    <div className="mt-2 p-2 rounded-md bg-muted text-xs text-muted-foreground">
                                                        <strong>Note:</strong> Without a default team, tickets will require manual assignment
                                                    </div>
                                                )}
                                                <FormMessage />
                                            </FormItem>
                                        )
                                    }}
                                />
                            </>
                        )}

                        <FormField
                            control={form.control}
                            name="is_active"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-md border p-4">
                                    <FormControl>
                                        <Checkbox
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                    <div className="space-y-1 leading-none">
                                        <FormLabel>Active</FormLabel>
                                        <FormDescription>
                                            Category is available for ticket assignment
                                        </FormDescription>
                                    </div>
                                </FormItem>
                            )}
                        />

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => onOpenChange(false)}
                                disabled={isLoading}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" disabled={isLoading}>
                                {isLoading ? "Creating..." : "Create Category"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
