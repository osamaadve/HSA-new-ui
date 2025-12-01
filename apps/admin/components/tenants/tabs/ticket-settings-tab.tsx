"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Trash2, Edit } from "lucide-react"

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
import { Tenant } from "@/lib/types/tenant"
import { CreatePriorityModal } from "../create-priority-modal"
import { EditPriorityModal } from "../edit-priority-modal"
import { CreateCategoryModal } from "../create-category-modal"
import { EditCategoryModal } from "../edit-category-modal"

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
}

interface TicketSettingsTabProps {
    tenant: Tenant
}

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

    useEffect(() => {
        fetchPriorities()
        fetchCategories()
    }, [tenant.id])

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
                            <DataTable
                                columns={categoryColumns}
                                data={categories}
                                searchKey="name"
                                loading={loadingCategories}
                            />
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
