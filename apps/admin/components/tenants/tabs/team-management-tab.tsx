"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Users, Ticket, Settings, X } from "lucide-react"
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
import { EditTeamModal } from "../edit-team-modal"
import { TeamMembersPanel } from "../team-members-panel"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

interface TeamManagementTabProps {
    tenant: Tenant
}

export function TeamManagementTab({ tenant }: TeamManagementTabProps) {
    const { toast } = useToast()
    const [teams, setTeams] = useState<TenantTeam[]>([])
    const [loading, setLoading] = useState(true)
    const [createModalOpen, setCreateModalOpen] = useState(false)
    const [editModalOpen, setEditModalOpen] = useState(false)
    const [membersPanelOpen, setMembersPanelOpen] = useState(false)
    const [selectedTeam, setSelectedTeam] = useState<TenantTeam | null>(null)
    const [teamForMembers, setTeamForMembers] = useState<TenantTeam | null>(null)

    // Filters and pagination
    const [search, setSearch] = useState("")
    const [statusFilter, setStatusFilter] = useState<string>("")
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [limit] = useState(50)

    const fetchTeams = async () => {
        try {
            setLoading(true)

            // Build query params
            const params = new URLSearchParams()
            params.set('limit', limit.toString())
            params.set('offset', ((page - 1) * limit).toString())
            if (search) params.set('search', search)
            if (statusFilter) params.set('status', statusFilter)

            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams?${params}`)
            if (!response.ok) throw new Error("Failed to fetch teams")
            const data = await response.json()

            // New API returns { success, teams, total }
            if (data.success && data.teams) {
                setTeams(data.teams || [])
                setTotal(data.total || 0)
            } else {
                throw new Error(data.error || "Failed to fetch teams")
            }
        } catch (error) {
            console.error("Error fetching teams:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to load teams",
                variant: "destructive",
            })
            setTeams([]) // Clear teams on error
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchTeams()
    }, [tenant.id, page, search, statusFilter])

    const handleEdit = (team: TenantTeam) => {
        setSelectedTeam(team)
        setEditModalOpen(true)
    }

    const handleManageMembers = (team: TenantTeam) => {
        setTeamForMembers(team)
        setMembersPanelOpen(true)
    }

    const clearFilters = () => {
        setSearch("")
        setStatusFilter("")
        setPage(1)
    }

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
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(team.id)}>
                                Copy ID
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleManageMembers(team)}>
                                Manage Members
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleEdit(team)}>Edit Settings</DropdownMenuItem>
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

    const totalPages = Math.ceil(total / limit)
    const hasFilters = search || statusFilter

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium">Teams ({total})</h3>
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Create Team
                </Button>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
                <div className="flex-1 min-w-[200px]">
                    <Input
                        placeholder="Search by name or description..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value)
                            setPage(1)
                        }}
                    />
                </div>
                <Select value={statusFilter} onValueChange={(value) => {
                    setStatusFilter(value)
                    setPage(1)
                }}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value=" ">All Status</SelectItem>
                        <SelectItem value="true">Active</SelectItem>
                        <SelectItem value="false">Inactive</SelectItem>
                    </SelectContent>
                </Select>
                {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                        <X className="mr-2 h-4 w-4" />
                        Clear Filters
                    </Button>
                )}
            </div>

            <DataTable
                columns={columns}
                data={teams}
                searchKey="name"
                loading={loading}
            />

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                        Page {page} of {totalPages} • Showing {teams.length} of {total} teams
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page === 1 || loading}
                        >
                            Previous
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page >= totalPages || loading}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            )}

            <CreateTeamModal
                tenant={tenant}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={fetchTeams}
            />

            <EditTeamModal
                tenant={tenant}
                team={selectedTeam}
                open={editModalOpen}
                onOpenChange={setEditModalOpen}
                onSuccess={fetchTeams}
            />

            {teamForMembers && (
                <TeamMembersPanel
                    tenant={tenant}
                    team={teamForMembers}
                    open={membersPanelOpen}
                    onClose={() => {
                        setMembersPanelOpen(false)
                        setTeamForMembers(null)
                    }}
                    onUpdate={fetchTeams}
                />
            )}
        </div>
    )
}
