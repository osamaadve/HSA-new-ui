"use client"

import { useRouter } from "next/navigation"
import { format, formatDistanceToNow } from "date-fns"
import { ColumnDef } from "@tanstack/react-table"
import { DataTable } from "@/components/ui/data-table"
import { Ticket, TicketPriorityLevel } from "@/lib/types/ticket"
import { TicketStatusBadge } from "./ticket-status-badge"
import { TicketPriorityBadge } from "./ticket-priority-badge"
import { TicketActions } from "./ticket-actions"
import { AlertCircle } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"

interface TicketsTableProps {
    tickets: Ticket[]
    onUpdate: () => void
}

export function TicketsTable({ tickets, onUpdate }: TicketsTableProps) {
    const router = useRouter()

    const columns: ColumnDef<Ticket>[] = [
        {
            accessorKey: "ticket_number",
            header: "Ticket #",
            cell: ({ row }) => {
                const ticket = row.original
                return (
                    <button
                        onClick={() => router.push(`/tickets/${ticket.id}`)}
                        className="font-mono text-sm font-medium text-primary hover:underline"
                    >
                        {ticket.ticket_number}
                    </button>
                )
            },
        },
        {
            accessorKey: "subject",
            header: "Subject",
            cell: ({ row }) => {
                const subject = row.original.subject
                return (
                    <div className="max-w-[300px]">
                        <div className="truncate font-medium">{subject}</div>
                        <div className="text-xs text-muted-foreground">
                            {row.original.customer_name}
                        </div>
                    </div>
                )
            },
        },
        {
            accessorKey: "tenant_name",
            header: "Tenant",
            cell: ({ row }) => (
                <span className="text-sm">{row.original.tenant_name}</span>
            ),
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => <TicketStatusBadge status={row.original.status} />,
        },
        {
            accessorKey: "priority",
            header: "Priority",
            cell: ({ row }) => {
                const ticket = row.original
                return (
                    <div className="flex items-center gap-2">
                        <TicketPriorityBadge priority={(ticket.priority_name ?? 'medium') as TicketPriorityLevel} />
                        {ticket.sla_breached && (
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger>
                                        <AlertCircle className="h-4 w-4 text-destructive" />
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>SLA Breached</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                    </div>
                )
            },
        },
        {
            accessorKey: "assignee_name",
            header: "Assigned To",
            cell: ({ row }) => {
                const assignee = row.original.assignee_name
                return assignee ? (
                    <span className="text-sm">{assignee}</span>
                ) : (
                    <span className="text-sm text-muted-foreground">Unassigned</span>
                )
            },
        },
        {
            accessorKey: "district_name",
            header: "District",
            cell: ({ row }) => {
                const districtName = row.original.district_name
                return districtName ? (
                    <span className="text-sm">{districtName}</span>
                ) : (
                    <span className="text-sm text-muted-foreground">-</span>
                )
            },
        },
        {
            accessorKey: "created_at",
            header: "Created",
            cell: ({ row }) => {
                const createdAt = row.original.created_at
                return (
                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger>
                                <span className="text-sm">
                                    {formatDistanceToNow(new Date(createdAt), { addSuffix: true })}
                                </span>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>{format(new Date(createdAt), "PPpp")}</p>
                            </TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                )
            },
        },
        {
            id: "actions",
            cell: ({ row }) => (
                <TicketActions ticket={row.original} onUpdate={onUpdate} />
            ),
        },
    ]

    return (
        <DataTable
            columns={columns}
            data={tickets}
            searchKey="subject"
        />
    )
}
