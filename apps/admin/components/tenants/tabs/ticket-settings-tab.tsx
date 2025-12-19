"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Save } from "lucide-react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"

import { Tenant } from "@/lib/types/tenant"
import { CreatePriorityModal } from "../create-priority-modal"
import { EditPriorityModal } from "../edit-priority-modal"
import { CreateCategoryModal } from "../create-category-modal"
import { EditCategoryModal } from "../edit-category-modal"
import { HierarchicalCategoriesView } from "../hierarchical-categories-view"

interface TenantPriority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    is_default: boolean
    created_at: string
}

interface TenantCategory {
    id: string
    name: string
    description: string
    parent_id: string | null
    parent_name: string | null
    is_active: boolean
    child_count: number
    ticket_count: number
    created_at: string
    default_priority_id?: string | null
    default_priority_name?: string | null
    default_team_id?: string | null
    default_team_name?: string | null
    priority_color?: string | null
    response_time_hours?: number | null
    resolution_time_hours?: number | null
}

interface TicketSettingsTabProps {
    tenant: Tenant
}

// ... within TicketSettingsTab function ...
// ... in categoryColumns definition ...
const categoryColumns: ColumnDef<TenantCategory>[] = [
    {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
            <div className="flex flex-col">
                <span className="font-medium">{row.original.name}</span>
                {row.original.parent_name && (
                    <span className="text-xs text-muted-foreground">
                        Parent: {row.original.parent_name}
                    </span>
                )}
            </div>
        ),
    },
    {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
            <span className="text-sm truncate max-w-[200px]" title={row.original.description || ""}>
                {row.original.description || "-"}
            </span>
        ),
    },
    {
        header: "Default Priority",
        accessorKey: "default_priority_name",
        cell: ({ row }) => (row.original.default_priority_name ? (
            <Badge variant="outline">{row.original.default_priority_name}</Badge>
        ) : "-"),
    },
    {
        header: "Default Team",
        accessorKey: "default_team_name",
        cell: ({ row }) => (row.original.default_team_name ? (
            <Badge variant="outline">{row.original.default_team_name}</Badge>
        ) : "-"),
    },
    {
        accessorKey: "child_count",
        header: "Subcategories",
        cell: ({ row }) => row.original.child_count || 0,
    },
    {
        accessorKey: "ticket_count",
        header: "Tickets",
        cell: ({ row }) => row.original.ticket_count || 0,
    },
    {
        accessorKey: "is_active",
        header: "Status",
        cell: ({ row }) => (
            <Badge variant={row.original.is_active ? "default" : "secondary"}>
                {row.original.is_active ? "Active" : "Inactive"}
            </Badge>
        ),
    },
]

const globalSettingsSchema = z.object({
    priority_mode: z.enum(['auto', 'semi_auto', 'manual']),
    require_category_selection: z.boolean(),
    show_sla_preview: z.boolean(),
    allow_customer_priority_selection: z.boolean(),
    auto_assign_on_create: z.boolean(),
})

type GlobalSettingsFormValues = z.infer<typeof globalSettingsSchema>

export function TicketSettingsTab({ tenant }: TicketSettingsTabProps) {
    const { toast } = useToast()
    const [priorities, setPriorities] = useState<TenantPriority[]>([])
    const [categories, setCategories] = useState<TenantCategory[]>([])
    const [loadingPriorities, setLoadingPriorities] = useState(true)
    const [loadingCategories, setLoadingCategories] = useState(true)

    // Modal states
    const [createPriorityOpen, setCreatePriorityOpen] = useState(false)
    const [editPriorityOpen, setEditPriorityOpen] = useState(false)
    const [selectedPriority, setSelectedPriority] = useState<TenantPriority | null>(null)
    const [createCategoryOpen, setCreateCategoryOpen] = useState(false)
    const [editCategoryOpen, setEditCategoryOpen] = useState(false)
    const [selectedCategory, setSelectedCategory] = useState<TenantCategory | null>(null)

    const [globalSettingsLoading, setGlobalSettingsLoading] = useState(false)

    const form = useForm<GlobalSettingsFormValues>({
        resolver: zodResolver(globalSettingsSchema),
        defaultValues: {
            priority_mode: 'auto',
            require_category_selection: true,
            show_sla_preview: true,
            allow_customer_priority_selection: false,
            auto_assign_on_create: true,
        }
    })

    const fetchPriorities = async () => {
        try {
            setLoadingPriorities(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities`)
            if (!response.ok) throw new Error("Failed to fetch priorities")
            const data = await response.json()

            if (data.success && data.priorities) {
                setPriorities(data.priorities)
            } else {
                throw new Error(data.error || "Failed to fetch priorities")
            }
        } catch (error) {
            console.error("Error fetching priorities:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to load priorities",
                variant: "destructive",
            })
            setPriorities([])
        } finally {
            setLoadingPriorities(false)
        }
    }

    const fetchCategories = async () => {
        try {
            setLoadingCategories(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories`)
            if (!response.ok) throw new Error("Failed to fetch categories")
            const data = await response.json()

            if (data.success && data.categories) {
                setCategories(data.categories)
            } else {
                throw new Error(data.error || "Failed to fetch categories")
            }
        } catch (error) {
            console.error("Error fetching categories:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to load categories",
                variant: "destructive",
            })
            setCategories([])
        } finally {
            setLoadingCategories(false)
        }
    }

    // Fetch Global Settings
    useEffect(() => {
        const fetchGlobalSettings = async () => {
            try {
                const res = await fetch(`/api/admin/tenants/${tenant.id}/ticket-settings`)
                if (res.ok) {
                    const data = await res.json()
                    if (!data.error) {
                        form.reset({
                            priority_mode: data.priority_mode || 'auto',
                            require_category_selection: data.require_category_selection !== undefined ? data.require_category_selection : true,
                            show_sla_preview: data.show_sla_preview !== undefined ? data.show_sla_preview : true,
                            allow_customer_priority_selection: data.allow_customer_priority_selection !== undefined ? data.allow_customer_priority_selection : false,
                            auto_assign_on_create: data.auto_assign_on_create !== undefined ? data.auto_assign_on_create : true,
                        })
                    }
                }
            } catch (e) {
                console.error("Failed to fetch ticket settings", e)
            }
        }
        fetchGlobalSettings()
        fetchPriorities()
        fetchCategories()
    }, [tenant.id, form])

    const onGlobalSubmit = async (data: GlobalSettingsFormValues) => {
        try {
            setGlobalSettingsLoading(true)
            const res = await fetch(`/api/admin/tenants/${tenant.id}/ticket-settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            })

            const result = await res.json()

            if (!res.ok || result.error) {
                throw new Error(result.error || "Failed to update settings")
            }

            toast({ title: "Success", description: "Global settings updated successfully" })
        } catch (e) {
            console.error("Error updating global settings:", e)
            toast({ title: "Error", description: "Failed to update settings", variant: "destructive" })
        } finally {
            setGlobalSettingsLoading(false)
        }
    }

    const handleDeletePriority = async (priorityId: string) => {
        if (!confirm("Are you sure you want to delete this priority?")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/priorities/${priorityId}`, {
                method: "DELETE",
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Failed to delete priority")
            }

            toast({
                title: "Success",
                description: "Priority deleted successfully",
            })
            fetchPriorities()
        } catch (error) {
            console.error("Error deleting priority:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete priority",
                variant: "destructive",
            })
        }
    }

    const handleDeleteCategory = async (categoryId: string) => {
        if (!confirm("Are you sure you want to delete this category?")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/categories/${categoryId}`, {
                method: "DELETE",
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Failed to delete category")
            }

            toast({
                title: "Success",
                description: "Category deleted successfully",
            })
            fetchCategories()
        } catch (error) {
            console.error("Error deleting category:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete category",
                variant: "destructive",
            })
        }
    }

    const priorityColumns: ColumnDef<TenantPriority>[] = [
        {
            accessorKey: "level",
            header: "Level",
            cell: ({ row }) => (
                <div className="font-medium">Level {row.original.level}</div>
            ),
        },
        {
            accessorKey: "name",
            header: "Name",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: row.original.color }}
                    />
                    <span className="font-medium">{row.original.name}</span>
                    {row.original.is_default && (
                        <Badge variant="secondary" className="text-xs">Default</Badge>
                    )}
                </div>
            ),
        },
        {
            accessorKey: "response_time_hours",
            header: "SLA Response Time",
            cell: ({ row }) => (
                <span>{row.original.response_time_hours} hours</span>
            ),
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const priority = row.original

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(priority.id)}>
                                Copy ID
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => {
                                setSelectedPriority(priority)
                                setEditPriorityOpen(true)
                            }}>
                                Edit Priority
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => handleDeletePriority(priority.id)}
                            >
                                Delete Priority
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    const categoryColumns: ColumnDef<TenantCategory>[] = [
        {
            accessorKey: "name",
            header: "Name",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.name}</span>
                    {row.original.parent_name && (
                        <span className="text-xs text-muted-foreground">
                            Parent: {row.original.parent_name}
                        </span>
                    )}
                </div>
            ),
        },
        {
            accessorKey: "description",
            header: "Description",
            cell: ({ row }) => (
                <span className="text-sm">{row.original.description || "-"}</span>
            ),
        },
        {
            accessorKey: "child_count",
            header: "Subcategories",
            cell: ({ row }) => row.original.child_count || 0,
        },
        {
            accessorKey: "ticket_count",
            header: "Tickets",
            cell: ({ row }) => row.original.ticket_count || 0,
        },
        {
            accessorKey: "is_active",
            header: "Status",
            cell: ({ row }) => (
                <Badge variant={row.original.is_active ? "default" : "secondary"}>
                    {row.original.is_active ? "Active" : "Inactive"}
                </Badge>
            ),
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const category = row.original

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(category.id)}>
                                Copy ID
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => {
                                setSelectedCategory(category)
                                setEditCategoryOpen(true)
                            }}>
                                Edit Category
                            </DropdownMenuItem>
                            <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => handleDeleteCategory(category.id)}
                            >
                                Delete Category
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    return (
        <div className="space-y-4">
            <Tabs defaultValue="priorities" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="priorities">Priorities & SLA</TabsTrigger>
                    <TabsTrigger value="categories">Categories</TabsTrigger>
                    <TabsTrigger value="general">General Configuration</TabsTrigger>
                </TabsList>

                <TabsContent value="priorities">
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-center">
                                <div>
                                    <CardTitle>Ticket Priorities ({priorities.length})</CardTitle>
                                    <CardDescription>
                                        Define priority levels and their SLA response times.
                                    </CardDescription>
                                </div>
                                <Button onClick={() => setCreatePriorityOpen(true)}>
                                    <Plus className="mr-2 h-4 w-4" />
                                    Create Priority
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <DataTable
                                columns={priorityColumns}
                                data={priorities}
                                searchKey="name"
                                loading={loadingPriorities}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="categories">
                    <Card>
                        <CardHeader>
                            <div className="flex justify-between items-center">
                                <div>
                                    <CardTitle>Ticket Categories ({categories.length})</CardTitle>
                                    <CardDescription>
                                        Organize tickets into hierarchical categories.
                                    </CardDescription>
                                </div>
                                <Button onClick={() => setCreateCategoryOpen(true)}>
                                    <Plus className="mr-2 h-4 w-4" />
                                    Create Category
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <HierarchicalCategoriesView
                                categories={categories}
                                onEdit={(category) => {
                                    setSelectedCategory(category)
                                    setEditCategoryOpen(true)
                                }}
                                onDelete={handleDeleteCategory}
                                loading={loadingCategories}
                            />
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="general">
                    <Card>
                        <CardHeader>
                            <CardTitle>Global Ticket Configuration</CardTitle>
                            <CardDescription>Configure how tickets are created and assigned globally.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Form {...form}>
                                <form onSubmit={form.handleSubmit(onGlobalSubmit)} className="space-y-6">

                                    <FormField
                                        control={form.control}
                                        name="priority_mode"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Priority Assignment Mode</FormLabel>
                                                <Select onValueChange={field.onChange} defaultValue={field.value} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select mode" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="auto">Automatic (Based on Subcategory)</SelectItem>
                                                        <SelectItem value="semi_auto">Semi-Automatic (Suggest with Override)</SelectItem>
                                                        <SelectItem value="manual">Manual Selection Required</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                {/* Declarative Impact Preview */}
                                                <div className="mt-2 p-3 rounded-md bg-muted text-sm">
                                                    <strong className="text-foreground">What will happen:</strong>
                                                    {field.value === 'auto' && (
                                                        <ul className="list-disc list-inside mt-1 text-muted-foreground space-y-1">
                                                            <li>Priority is <strong className="text-foreground">hidden</strong> from the customer form</li>
                                                            <li>Priority is <strong className="text-foreground">automatically set</strong> based on the selected subcategory</li>
                                                            <li>SLA deadline is calculated immediately upon ticket creation</li>
                                                            <li>Customers see only the expected response time (if preview enabled)</li>
                                                        </ul>
                                                    )}
                                                    {field.value === 'semi_auto' && (
                                                        <ul className="list-disc list-inside mt-1 text-muted-foreground space-y-1">
                                                            <li>Priority is <strong className="text-foreground">suggested</strong> based on subcategory</li>
                                                            <li>Agents can <strong className="text-foreground">override</strong> the suggested priority</li>
                                                            <li>Customers see the suggested priority (read-only unless override allowed)</li>
                                                            <li>Ideal for guided prioritization with expert override</li>
                                                        </ul>
                                                    )}
                                                    {field.value === 'manual' && (
                                                        <ul className="list-disc list-inside mt-1 text-muted-foreground space-y-1">
                                                            <li>Priority <strong className="text-foreground">must be selected</strong> by the user/agent</li>
                                                            <li>No automatic priority assignment from subcategory</li>
                                                            <li>Full control but requires manual triaging</li>
                                                            <li>Higher risk of inconsistent prioritization</li>
                                                        </ul>
                                                    )}
                                                </div>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="require_category_selection"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>Require Category Selection</FormLabel>
                                                    <FormDescription>Force users/agents to select a category when creating a ticket.</FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="allow_customer_priority_selection"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>Allow Customer Priority Selection</FormLabel>
                                                    <FormDescription>If enabled, customers can choose priority (e.g., High, Low) when submitting tickets.</FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />

                                    <FormField
                                        control={form.control}
                                        name="auto_assign_on_create"
                                        render={({ field }) => (
                                            <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                                <div className="space-y-0.5">
                                                    <FormLabel>Auto-Assign on Create</FormLabel>
                                                    <FormDescription>Automatically run assignment rules when a ticket is created.</FormDescription>
                                                </div>
                                                <FormControl>
                                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                                </FormControl>
                                            </FormItem>
                                        )}
                                    />

                                    <div className="flex justify-end">
                                        <Button type="submit" disabled={globalSettingsLoading}>
                                            {globalSettingsLoading ? "Saving..." : <><Save className="mr-2 h-4 w-4" /> Save Configuration</>}
                                        </Button>
                                    </div>
                                </form>
                            </Form>
                        </CardContent>
                    </Card>
                </TabsContent>

            </Tabs>

            {/* Modals */}
            <CreatePriorityModal
                tenant={tenant}
                open={createPriorityOpen}
                onOpenChange={setCreatePriorityOpen}
                onSuccess={fetchPriorities}
            />
            <EditPriorityModal
                tenant={tenant}
                priority={selectedPriority}
                open={editPriorityOpen}
                onOpenChange={setEditPriorityOpen}
                onSuccess={fetchPriorities}
            />
            <CreateCategoryModal
                tenant={tenant}
                open={createCategoryOpen}
                onOpenChange={setCreateCategoryOpen}
                onSuccess={fetchCategories}
                categories={categories}
            />
            <EditCategoryModal
                tenant={tenant}
                category={selectedCategory}
                open={editCategoryOpen}
                onOpenChange={setEditCategoryOpen}
                onSuccess={fetchCategories}
                categories={categories}
            />
        </div>
    )
}
