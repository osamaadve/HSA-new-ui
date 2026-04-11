import { Badge } from "@/components/ui/badge"
import { UserStatus } from "@/lib/types/user"

interface UserStatusBadgeProps {
    status: UserStatus
}

export function UserStatusBadge({ status }: UserStatusBadgeProps) {
    const config = {
        active: {
            label: "نشط",
            variant: "success" as const,
        },
        inactive: {
            label: "غير نشط",
            variant: "secondary" as const,
        },
        suspended: {
            label: "معلق",
            variant: "destructive" as const,
        },
    }

    const { label, variant } = config[status]

    return <Badge variant={variant}>{label}</Badge>
}
