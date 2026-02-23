import { Badge } from "@/components/ui/badge"
import { ArrowDown, Minus, ArrowUp, AlertTriangle } from "lucide-react"
import { TicketPriorityLevel } from "@/lib/types/ticket"

interface TicketPriorityBadgeProps {
    priority: TicketPriorityLevel
}

export function TicketPriorityBadge({ priority }: TicketPriorityBadgeProps) {
    const variants: Record<
        TicketPriorityLevel,
        { label: string; icon: React.ReactNode; variant: "default" | "secondary" | "destructive" | "outline"; className: string }
    > = {
        low: {
            label: "Low",
            icon: <ArrowDown className="h-3 w-3" />,
            variant: "secondary",
            className: "",
        },
        medium: {
            label: "Medium",
            icon: <Minus className="h-3 w-3" />,
            variant: "default",
            className: "bg-blue-500 hover:bg-blue-600",
        },
        high: {
            label: "High",
            icon: <ArrowUp className="h-3 w-3" />,
            variant: "default",
            className: "bg-orange-500 hover:bg-orange-600",
        },
        urgent: {
            label: "Urgent",
            icon: <AlertTriangle className="h-3 w-3" />,
            variant: "destructive",
            className: "",
        },
    }

    const config = variants[priority]

    return (
        <Badge variant={config.variant} className={`flex items-center gap-1 ${config.className}`}>
            {config.icon}
            {config.label}
        </Badge>
    )
}
