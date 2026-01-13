import { Badge } from '@/components/ui/badge'
import { Users } from 'lucide-react'
import { cn } from '@/lib/utils'

interface SLAIndicatorBadgeProps {
    useTeamSLA: boolean
    className?: string
    variant?: 'default' | 'compact'
}

/**
 * Badge component to indicate whether a ticket uses Team SLA or Tenant SLA settings
 * Only shows when useTeamSLA is true for cleaner UI
 */
export function SLAIndicatorBadge({ 
    useTeamSLA, 
    className,
    variant = 'default' 
}: SLAIndicatorBadgeProps) {
    // Only show badge when using team SLA (simpler UI)
    if (!useTeamSLA) return null

    if (variant === 'compact') {
        return (
            <Badge 
                variant="secondary" 
                className={cn(
                    "gap-1 text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
                    className
                )}
            >
                <Users className="h-3 w-3" />
                SLA فريق
            </Badge>
        )
    }

    return (
        <Badge 
            variant="secondary" 
            className={cn(
                "gap-1.5 bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
                className
            )}
        >
            <Users className="h-3.5 w-3.5" />
            إعدادات SLA خاصة بالفريق
        </Badge>
    )
}
