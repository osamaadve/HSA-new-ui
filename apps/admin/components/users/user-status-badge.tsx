import { Badge } from "@/components/ui/badge"
import { UserStatus } from "@/lib/types/user"

interface UserStatusBadgeProps {
    status: UserStatus
}

export function UserStatusBadge({ status }: UserStatusBadgeProps) {
    const config = {
        active: {
            label: "Active",
            variant: "success" as const,
        },
        inactive: {
            label: "Inactive",
            variant: "secondary" as const,
        },
        suspended: {
            label: "Suspended",
            variant: "destructive" as const,
        },
    }

    const { label, variant } = config[status]

    return <Badge variant={variant}>{label}</Badge>
}
