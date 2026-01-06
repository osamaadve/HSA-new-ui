import { Badge } from "@/components/ui/badge"
import { UserRole } from "@/lib/types/user"
import { Shield, Users, Headphones, User } from "lucide-react"

interface UserRoleBadgeProps {
    role: UserRole
}

export function UserRoleBadge({ role }: UserRoleBadgeProps) {
    const config = {
        system_admin: {
            label: "مسؤول النظام",
            variant: "destructive" as const,
            icon: Shield,
        },
        support_manager: {
            label: "مدير الدعم",
            variant: "default" as const,
            icon: Users,
        },
        support_agent: {
            label: "وكيل الدعم",
            variant: "secondary" as const,
            icon: Headphones,
        },
        customer: {
            label: "عميل",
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
