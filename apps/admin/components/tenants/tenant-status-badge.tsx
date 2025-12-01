import { Badge } from "@/components/ui/badge"
import { TenantStatus } from "@/lib/types/tenant"

interface TenantStatusBadgeProps {
    status: TenantStatus | string
    className?: string
}

export function TenantStatusBadge({ status, className }: TenantStatusBadgeProps) {
    const getVariant = (status: string) => {
        switch (status.toLowerCase()) {
            case "active":
                return "success"
            case "suspended":
                return "warning"
            case "inactive":
                return "secondary"
            default:
                return "outline"
        }
    }

    return (
        <Badge variant={getVariant(status)} className={className}>
            {status.charAt(0).toUpperCase() + status.slice(1)}
        </Badge>
    )
}
