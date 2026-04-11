"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, MessageSquare, Paperclip, X, Calendar, Edit } from "lucide-react"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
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
import { Tenant } from "@/lib/types/tenant"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { EditTicketModal } from "../edit-ticket-modal"

interface TenantTicket {
    id: string
    ticket_number: number
    subject: string
    description: string
    status: string
    priority_id: string
    priority_name: string
    category_id: string
    category_name: string
    requester_id: string
    requester_name: string
    requester_email: string
    assignee_id: string
    assignee_name: string
    assignee_email: string
    team_id: string
    team_name: string
    source: string
    tags: string[]
    metadata: Record<string, unknown>
    message_count: number
    attachment_count: number
    due_date: string
    first_response_at: string
    resolved_at: string
    closed_at: string
    sla_deadline: string
    created_at: string
    updated_at: string
    // Phase 3
    district_id?: string | null
    district_name?: string | null
    service_catalog_id?: string | null
    service_name?: string | null
}

interface TicketManagementTabProps {
    tenant: Tenant
}

export function TicketManagementTab({ tenant }: TicketManagementTabProps) {
    const router = useRouter()
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.tickets')
    const [tickets, setTickets] = useState<TenantTicket[]>([])
    const [loading, setLoading] = useState(true)
    
    // Filters and pagination
    const [search, setSearch] = useState("")
    const [statusFilter, setStatusFilter] = useState<string>("")
    const [sourceFilter, setSourceFilter] = useState<string>("")
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [limit] = useState(50)

    // Edit modal state
    const [editModalOpen, setEditModalOpen] = useState(false)
    const [selectedTicket, setSelectedTicket] = useState<TenantTicket | null>(null)
    const [priorities, setPriorities] = useState<Array<{ id: string; name: string }>>([])
    const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
    const [users, setUsers] = useState<Array<{ id: string; full_name: string; email: string }>>([])
    const [teams, setTeams] = useState<Array<{ id: string; name: string }>>([])

    const fetchTickets = async () => {
        try {
            setLoading(true)
            
            // Build query params
            const params = new URLSearchParams()
            params.set('limit', limit.toString())
            params.set('offset', ((page - 1) * limit).toString())
            if (search) params.set('search', search)
            if (statusFilter) params.set('status', statusFilter)
            if (sourceFilter) params.set('source', sourceFilter)
            
            const response = await fetch(`/api/admin/tenants/${tenant.id}/tickets?${params}`)
            if (!response.ok) throw new Error("Failed to fetch tickets")
            const data = await response.json()
            
            // New API returns { success, tickets, total }
            if (data.success && data.tickets) {
                setTickets(data.tickets || [])
                setTotal(data.total || 0)
            } else {
                throw new Error(data.error || "Failed to fetch tickets")
            }
        } catch (error) {
            console.error("Error fetching tickets:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to load tickets",
                variant: "destructive",
            })
            setTickets([]) // Clear tickets on error
        } finally {
            setLoading(false)
        }
    }

    // Fetch supporting data for edit modal
    const fetchSupportingData = async () => {
        try {
            const [prioritiesRes, categoriesRes, usersRes, teamsRes] = await Promise.all([
                fetch(`/api/admin/tenants/${tenant.id}/priorities`),
                fetch(`/api/admin/tenants/${tenant.id}/categories`),
                fetch(`/api/admin/tenants/${tenant.id}/users?limit=1000`),
                fetch(`/api/admin/tenants/${tenant.id}/teams?limit=100`),
            ])

            const [prioritiesData, categoriesData, usersData, teamsData] = await Promise.all([
                prioritiesRes.json(),
                categoriesRes.json(),
                usersRes.json(),
                teamsRes.json(),
            ])

            if (prioritiesData.success) setPriorities(prioritiesData.priorities || [])
            if (categoriesData.success) setCategories(categoriesData.categories || [])
            if (usersData.success) setUsers(usersData.users || [])
            if (teamsData.success) setTeams(teamsData.teams || [])
        } catch (error) {
            console.error("Error fetching supporting data:", error)
        }
    }

    useEffect(() => {
        fetchTickets()
        fetchSupportingData()
    }, [tenant.id, search, statusFilter, sourceFilter, page])

    const clearFilters = () => {
        setSearch("")
        setStatusFilter("")
        setSourceFilter("")
        setPage(1)
    }

    const handleDelete = async (ticketId: string) => {
        if (!confirm("Are you sure you want to close this ticket?")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/tickets/${ticketId}`, {
                method: "DELETE",
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Failed to close ticket")
            }

            toast({
                title: "Success",
                description: "Ticket closed successfully",
            })
            fetchTickets()
        } catch (error) {
            console.error("Error closing ticket:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to close ticket",
                variant: "destructive",
            })
        }
    }

    const getStatusColor = (status: string) => {
        const colors = {
            open: "bg-primary",
            in_progress: "bg-warning",
            pending: "bg-warning",
            resolved: "bg-success",
            closed: "bg-muted-foreground",
        }
        return colors[status as keyof typeof colors] || "bg-muted-foreground"
    }

    const getSourceIcon = (source: string) => {
        return source.charAt(0).toUpperCase() + source.slice(1)
    }

    const columns: ColumnDef<TenantTicket>[] = [
        {
            accessorKey: "ticket_number",
            header: "#",
            cell: ({ row }) => (
                <div className="font-mono font-medium">
                    #{row.original.ticket_number}
                </div>
            ),
        },
        {
            accessorKey: "subject",
            header: "Subject",
            cell: ({ row }) => (
                <div className="flex flex-col max-w-[300px]">
                    <span className="font-medium truncate">{row.original.subject}</span>
                    {row.original.description && (
                        <span className="text-xs text-muted-foreground truncate">
                            {row.original.description.substring(0, 60)}...
                        </span>
                    )}
                </div>
            ),
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => (
                <Badge 
                    className={`${getStatusColor(row.original.status)} text-primary-foreground capitalize`}
                >
                    {row.original.status.replace("_", " ")}
                </Badge>
            ),
        },
        {
            accessorKey: "priority_name",
            header: "Priority",
            cell: ({ row }) => row.original.priority_name || "-",
        },
        {
            accessorKey: "requester_name",
            header: "Requester",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="text-sm">{row.original.requester_name || row.original.requester_email}</span>
                    <span className="text-xs text-muted-foreground">{row.original.requester_email}</span>
                </div>
            ),
        },
        {
            accessorKey: "assignee_name",
            header: "Assignee",
            cell: ({ row }) => row.original.assignee_name || <span className="text-muted-foreground">Unassigned</span>,
        },
        {
            accessorKey: "source",
            header: "Source",
            cell: ({ row }) => (
                <Badge variant="outline" className="capitalize">
                    {getSourceIcon(row.original.source)}
                </Badge>
            ),
        },
        {
            accessorKey: "district_name",
            header: "المنطقة",
            cell: ({ row }) => row.original.district_name || (
                <span className="text-muted-foreground">-</span>
            ),
        },
        {
            accessorKey: "service_name",
            header: "الخدمة",
            cell: ({ row }) => row.original.service_name || (
                <span className="text-muted-foreground">-</span>
            ),
        },
        {
            accessorKey: "message_count",
            header: "Activity",
            cell: ({ row }) => (
                <div className="flex items-center gap-3 text-sm">
                    <div className="flex items-center gap-1">
                        <MessageSquare className="h-3 w-3 text-muted-foreground" />
                        <span>{row.original.message_count || 0}</span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Paperclip className="h-3 w-3 text-muted-foreground" />
                        <span>{row.original.attachment_count || 0}</span>
                    </div>
                </div>
            ),
        },
        {
            accessorKey: "created_at",
            header: "Created",
            cell: ({ row }) => {
                return row.original.created_at
                    ? format(new Date(row.original.created_at), "MMM d, yyyy")
                    : "-"
            },
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const ticket = row.original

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
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(ticket.id)}>
                                Copy ID
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(ticket.ticket_number.toString())}>
                                Copy Ticket #
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => {
                                router.push(`/tenants/${tenant.id}/tickets/${ticket.id}`)
                            }}>
                                View Details
                            </DropdownMenuItem>
                            {canEdit && (
                                <DropdownMenuItem onClick={() => {
                                    setSelectedTicket(ticket)
                                    setEditModalOpen(true)
                                }}>
                                    <Edit className="me-2 h-4 w-4" />
                                    Edit Ticket
                                </DropdownMenuItem>
                            )}
                            {canEdit && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                        className="text-destructive"
                                        onClick={() => handleDelete(ticket.id)}
                                    >
                                        Close Ticket
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    const totalPages = Math.ceil(total / limit)
    const hasFilters = search || statusFilter || sourceFilter

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <div>
                    <h3 className="text-lg font-medium">Tickets ({total})</h3>
                    <p className="text-sm text-muted-foreground">
                        Manage support tickets across the tenant
                    </p>
                </div>
                <Button disabled>
                    <Plus className="me-2 h-4 w-4" />
                    Create Ticket
                    <span className="ms-2 text-xs opacity-70">(Coming soon)</span>
                </Button>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
                <div className="flex-1 min-w-[200px]">
                    <Input
                        placeholder="Search by subject, description, or #..."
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
                        <SelectItem value="open">Open</SelectItem>
                        <SelectItem value="in_progress">In Progress</SelectItem>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="resolved">Resolved</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                    </SelectContent>
                </Select>
                <Select value={sourceFilter} onValueChange={(value) => {
                    setSourceFilter(value)
                    setPage(1)
                }}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter by source" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value=" ">All Sources</SelectItem>
                        <SelectItem value="web">Web</SelectItem>
                        <SelectItem value="email">Email</SelectItem>
                        <SelectItem value="api">API</SelectItem>
                        <SelectItem value="chat">Chat</SelectItem>
                        <SelectItem value="phone">Phone</SelectItem>
                        <SelectItem value="whatsapp">WhatsApp</SelectItem>
                        <SelectItem value="messenger">Messenger</SelectItem>
                        <SelectItem value="instagram">Instagram</SelectItem>
                        <SelectItem value="telegram">Telegram</SelectItem>
                        <SelectItem value="tiktok">TikTok</SelectItem>
                    </SelectContent>
                </Select>
                {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                        <X className="me-2 h-4 w-4" />
                        Clear Filters
                    </Button>
                )}
            </div>

            <DataTable
                columns={columns}
                data={tickets}
                searchKey="subject"
                loading={loading}
            />

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                        Page {page} of {totalPages} • Showing {tickets.length} of {total} tickets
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
            {/* Edit Ticket Modal */}
            <EditTicketModal
                tenant={tenant}
                ticket={selectedTicket as unknown as Parameters<typeof EditTicketModal>[0]['ticket']}
                open={editModalOpen}
                onOpenChange={setEditModalOpen}
                onSuccess={fetchTickets}
                priorities={priorities}
                categories={categories}
                users={users}
                teams={teams}
            />
        </div>
    )
}
