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
            className: "bg-primary hover:bg-primary/90",
        },
        in_progress: {
            label: "In Progress",
            variant: "default",
            className: "bg-warning hover:bg-warning",
        },
        pending: {
            label: "Pending",
            variant: "default",
            className: "bg-warning hover:bg-warning",
        },
        resolved: {
            label: "Resolved",
            variant: "default",
            className: "bg-success hover:bg-success/90",
        },
        solved: {
            label: "Solved",
            variant: "default",
            className: "bg-success hover:bg-success/90",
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
