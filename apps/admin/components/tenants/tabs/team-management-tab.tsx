"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Users, Ticket, Settings } from "lucide-react"
import { format } from "date-fns"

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
import { Tenant, TenantTeam } from "@/lib/types/tenant"
import { CreateTeamModal } from "../create-team-modal"

interface TeamManagementTabProps {
    tenant: Tenant
}

export function TeamManagementTab({ tenant }: TeamManagementTabProps) {
    const { toast } = useToast()
    const [teams, setTeams] = useState<TenantTeam[]>([])
    const [loading, setLoading] = useState(true)
    const [createModalOpen, setCreateModalOpen] = useState(false)

    const fetchTeams = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams`)
            if (!response.ok) throw new Error("Failed to fetch teams")
            const data = await response.json()
            setTeams(data.teams)
        } catch (error) {
            console.error("Error fetching teams:", error)
            toast({
                title: "Error",
                description: "Failed to load teams",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchTeams()
    }, [tenant.id])

    const handleDelete = async (teamId: string) => {
        if (!confirm("Are you sure you want to delete this team?")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams/${teamId}`, {
                method: "DELETE",
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to delete team")
            }

            toast({
                title: "Success",
                description: "Team deleted successfully",
            })
            fetchTeams()
        } catch (error) {
            console.error("Error deleting team:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete team",
                variant: "destructive",
            })
        }
    }

    const columns: ColumnDef<TenantTeam>[] = [
        {
            accessorKey: "name",
            header: "Team Name",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.name}</span>
                    <span className="text-xs text-muted-foreground truncate max-w-[200px]">
                        {row.original.description}
                    </span>
                </div>
            ),
        },
        {
            accessorKey: "member_count",
            header: "Members",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span>{row.original.member_count}</span>
                </div>
            ),
        },
        {
            accessorKey: "active_tickets_count",
            header: "Active Tickets",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-muted-foreground" />
                    <span>{row.original.active_tickets_count}</span>
                </div>
            ),
        },
        {
            accessorKey: "distribution",
            header: "Distribution",
            cell: ({ row }) => {
                const method = row.original.settings.distribution_method || "manual"
                return (
                    <Badge variant="outline" className="capitalize">
                        {method.replace("_", " ")}
                    </Badge>
                )
            },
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
                const team = row.original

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
                            <DropdownMenuItem>Edit Settings</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => handleDelete(team.id)}
                            >
                                Delete Team
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    return (
        <div className="space-y-4">
            <div className="flex justify-between">
                <h3 className="text-lg font-medium">Teams</h3>
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Team
                </Button>
            </div>

            <DataTable
                columns={columns}
                data={teams}
                searchKey="name"
                loading={loading}
            />

            <CreateTeamModal
                tenant={tenant}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={fetchTeams}
            />
        </div>
    )
}
