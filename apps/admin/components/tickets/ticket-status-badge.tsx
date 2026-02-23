import { Badge } from "@/components/ui/badge"
import { TicketStatus } from "@/lib/types/ticket"

interface TicketStatusBadgeProps {
    status: TicketStatus
}

export function TicketStatusBadge({ status }: TicketStatusBadgeProps) {
    const variants: Record<TicketStatus, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; className: string }> = {
        open: {
            label: "Open",
            variant: "default",
            className: "bg-blue-500 hover:bg-blue-600",
        },
        in_progress: {
            label: "In Progress",
            variant: "default",
            className: "bg-yellow-500 hover:bg-yellow-600",
        },
        pending: {
            label: "Pending",
            variant: "default",
            className: "bg-orange-500 hover:bg-orange-600",
        },
        resolved: {
            label: "Resolved",
            variant: "default",
            className: "bg-green-500 hover:bg-green-600",
        },
        solved: {
            label: "Solved",
            variant: "default",
            className: "bg-green-600 hover:bg-green-700",
        },
        closed: {
            label: "Closed",
            variant: "secondary",
            className: "",
        },
    }

    const config = variants[status]

    return (
        <Badge variant={config.variant} className={config.className}>
            {config.label}
        </Badge>
    )
}
