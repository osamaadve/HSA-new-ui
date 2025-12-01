import { Badge } from "@/components/ui/badge"
import { UserRole } from "@/lib/types/user"
import { Shield, Users, Headphones, User } from "lucide-react"

interface UserRoleBadgeProps {
    role: UserRole
}

export function UserRoleBadge({ role }: UserRoleBadgeProps) {
    const config = {
        system_admin: {
            label: "System Admin",
            variant: "destructive" as const,
            icon: Shield,
        },
        support_manager: {
            label: "Support Manager",
            variant: "default" as const,
            icon: Users,
        },
        support_agent: {
            label: "Support Agent",
            variant: "secondary" as const,
            icon: Headphones,
        },
        customer: {
            label: "Customer",
            variant: "outline" as const,
            icon: User,
        },
    }

    const { label, variant, icon: Icon } = config[role]

    return (
        <Badge variant={variant} className="gap-1">
            <Icon className="h-3 w-3" />
            {label}
        </Badge>
    )
}
