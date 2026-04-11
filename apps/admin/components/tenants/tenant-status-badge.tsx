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
            case "archived":
                return "destructive"
            default:
                return "outline"
        }
    }

    const getLabel = (status: string) => {
        switch (status.toLowerCase()) {
            case "active":
                return "نشط"
            case "suspended":
                return "معلق"
            case "inactive":
                return "غير نشط"
            case "archived":
                return "مؤرشف"
            default:
                return status
        }
    }

    return (
        <Badge variant={getVariant(status)} className={className}>
            {getLabel(status)}
        </Badge>
    )
}
