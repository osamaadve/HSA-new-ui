"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { AlertTriangle, FolderTree, Folder } from "lucide-react"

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
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

const editCategorySchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters").max(100).optional(),
    description: z.string().optional(),
    category_type: z.enum(["root", "subcategory"]),
    parent_id: z.string().uuid("Invalid parent category").optional().nullable(),
    is_active: z.boolean().optional(),
    default_priority_id: z.string().uuid("Priority is required").optional().nullable(),
    default_team_id: z.string().uuid("Invalid team").optional().nullable(),
}).refine((data) => {
    // If it's a subcategory, parent_id is required
    if (data.category_type === 'subcategory' && !data.parent_id) {
        return false;
    }
    return true;
}, {
    message: "Parent category is required for subcategories",
    path: ["parent_id"]
}).refine((data) => {
    // If it's a subcategory, priority is required
    if (data.category_type === 'subcategory' && !data.default_priority_id) {
        return false;
    }
    return true;
}, {
    message: "Default priority is required for subcategories",
    path: ["default_priority_id"]
})

type EditCategoryFormValues = z.infer<typeof editCategorySchema>

interface TenantCategory {
    id: string
    name: string
    description: string
    parent_id: string | null
    parent_name: string | null
    is_active: boolean
    default_priority_id?: string | null
    default_team_id?: string | null
}

interface EditCategoryModalProps {
    tenant: Tenant
    category: TenantCategory | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
    categories: Array<{ id: string; name: string; parent_name?: string | null }>
}

export function EditCategoryModal({
    tenant,
    category,
    open,
    onOpenChange,
    onSuccess,
    categories,
}: EditCategoryModalProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [priorities, setPriorities] = useState<any[]>([])
    const [teams, setTeams] = useState<any[]>([])
    const [showDependencyWarning, setShowDependencyWarning] = useState(false)

    const form = useForm<EditCategoryFormValues>({
        resolver: zodResolver(editCategorySchema),
        defaultValues: {
            name: "",
            description: "",
            category_type: "root",
            parent_id: null,
            is_active: true,
            default_priority_id: null,
            default_team_id: null,
        },
    })

    useEffect(() => {
        if (category && open) {
            form.reset({
                name: category.name,
                description: category.description || "",
                category_type: category.parent_id ? "subcategory" : "root",
                parent_id: category.parent_id,
                is_active: category.is_active,
                default_priority_id: category.default_priority_id || null,
                default_team_id: category.default_team_id || null,
            })
            // Reset warning
            setShowDependencyWarning(false)
        }
    }, [category, open, form])

    // Fetch Priorities and Teams when modal opens
    useEffect(() => {
        if (open) {
            const fetchData = async () => {
                try {
                    // Fetch Priorities
                    const pRes = await fetch(`/api/admin/tenants/${tenant.id}/priorities`)
                    if (pRes.ok) {
                        const pData = await pRes.json()
                        // API returns { success: true, priorities: [...] }
                        setPriorities(Array.isArray(pData) ? pData : (pData.priorities || pData.data || []))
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

    // Detect if critical fields changed to show warning
    const watchedPriority = form.watch("default_priority_id")
    const watchedTeam = form.watch("default_team_id")

    useEffect(() => {
        if (category) {
            const priorityChanged = watchedPriority !== (category.default_priority_id || null)
            const teamChanged = watchedTeam !== (category.default_team_id || null)

            // If critical fields changed, verify if we should warn
            if (priorityChanged || teamChanged) {
                // Ideally we check if there are active tickets. 
                // For now, we assume if it's an existing category, it might have tickets.
                setShowDependencyWarning(true)
            } else {
                setShowDependencyWarning(false)
            }
        }
    }, [watchedPriority, watchedTeam, category])

    const onSubmit = async (data: EditCategoryFormValues) => {
        if (!category) return

        try {
            setIsLoading(true)

            // Build payload based on category type
            const payload = {
                name: data.name,
                description: data.description,
                is_active: data.is_active,
                // If root category, clear parent and defaults
                parent_id: data.category_type === 'root' ? null : data.parent_id,
                default_priority_id: data.category_type === 'root' ? null : data.default_priority_id,
                default_team_id: data.category_type === 'root' ? null : (data.default_team_id === 'none' ? null : data.default_team_id),
            }

            // Only send changed fields
            const changedFields: Partial<typeof payload> = {}
            const payloadKeys = Object.keys(payload) as Array<keyof typeof payload>
            payloadKeys.forEach((key) => {
                const val = payload[key]
                const orig = category[key as keyof TenantCategory]

                // If both falsy (null vs undefined vs ""), skip
                if (!val && !orig) return;

                if (val !== orig) {
                    changedFields[key] = val as any
                }
            })

            if (Object.keys(changedFields).length === 0) {
                toast({
                    title: "No changes",
                    description: "No fields were modified",
                })
                return
            }

            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories/${category.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(changedFields),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Failed to update category")
            }

            toast({
                title: "Success",
                description: "Category updated successfully",
            })

            onOpenChange(false)
            onSuccess()
        } catch (error) {
            console.error("Error updating category:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update category",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    if (!category) return null

    // Filter out current category and its children from parent options
    const availableParents = categories.filter(
        (cat) => cat.id !== category.id && !cat.parent_name
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>Edit Category</DialogTitle>
                    <DialogDescription>
                        Update category settings for {tenant.name}
                    </DialogDescription>
                </DialogHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input {...field} />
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
                                        <Textarea rows={3} {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Category Type Toggle */}
                        <FormField
                            control={form.control}
                            name="category_type"
                            render={({ field }) => (
                                <FormItem className="space-y-3">
                                    <FormLabel>Category Type</FormLabel>
                                    <FormControl>
                                        <RadioGroup
                                            onValueChange={(value) => {
                                                field.onChange(value)
                                                // Reset related fields when switching to root
                                                if (value === 'root') {
                                                    form.setValue('parent_id', null)
                                                    form.setValue('default_priority_id', null)
                                                    form.setValue('default_team_id', null)
                                                }
                                            }}
                                            value={field.value}
                                            className="grid grid-cols-2 gap-4"
                                        >
                                            <div>
                                                <RadioGroupItem
                                                    value="root"
                                                    id="edit-root"
                                                    className="peer sr-only"
                                                />
                                                <Label
                                                    htmlFor="edit-root"
                                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                                >
                                                    <Folder className="mb-2 h-6 w-6" />
                                                    <span className="text-sm font-medium">Root Category</span>
                                                    <span className="text-xs text-muted-foreground text-center mt-1">
                                                        Top-level category
                                                    </span>
                                                </Label>
                                            </div>
                                            <div>
                                                <RadioGroupItem
                                                    value="subcategory"
                                                    id="edit-subcategory"
                                                    className="peer sr-only"
                                                />
                                                <Label
                                                    htmlFor="edit-subcategory"
                                                    className="flex flex-col items-center justify-between rounded-md border-2 border-muted bg-popover p-4 hover:bg-accent hover:text-accent-foreground peer-data-[state=checked]:border-primary [&:has([data-state=checked])]:border-primary cursor-pointer"
                                                >
                                                    <FolderTree className="mb-2 h-6 w-6" />
                                                    <span className="text-sm font-medium">Subcategory</span>
                                                    <span className="text-xs text-muted-foreground text-center mt-1">
                                                        With auto-priority
                                                    </span>
                                                </Label>
                                            </div>
                                        </RadioGroup>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Subcategory-specific fields */}
                        {form.watch("category_type") === "subcategory" && (
                            <>
                                <FormField
                                    control={form.control}
                                    name="parent_id"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Parent Category *</FormLabel>
                                            <Select
                                                onValueChange={field.onChange}
                                                value={field.value || undefined}
                                            >
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select parent category" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    {availableParents.map((cat) => (
                                                        <SelectItem key={cat.id} value={cat.id}>
                                                            {cat.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <FormDescription>
                                                This subcategory will appear under the selected parent
                                            </FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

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

                                {showDependencyWarning && (
                                    <Alert variant="destructive">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Change Warning</AlertTitle>
                                        <AlertDescription>
                                            Changing defaults will affect how <strong>future tickets</strong> are assigned.
                                            Existing active tickets will maintain their current priority and assignment.
                                        </AlertDescription>
                                    </Alert>
                                )}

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
                                                        <strong>Impact:</strong> New tickets will have{' '}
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
                                                        <strong>Impact:</strong> New tickets will be{' '}
                                                        <span className="text-green-600 font-medium">
                                                            automatically routed to {selectedTeam.name}
                                                        </span>
                                                        {' '}and assigned via {selectedTeam.distribution_type || 'round_robin'}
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
                                {isLoading ? "Saving..." : "Save Changes"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    )
}
