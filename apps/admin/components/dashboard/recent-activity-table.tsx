import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { UserPlus, Ticket as TicketIcon, Building2, LogIn } from "lucide-react"
import { formatDistanceToNow } from "date-fns"

interface ActivityEvent {
    id: string
    type: "user_created" | "ticket_created" | "tenant_activated" | "user_login"
    description: string
    timestamp: string
    user?: string
    tenant?: string
}

interface RecentActivityTableProps {
    events: ActivityEvent[]
    loading?: boolean
}

const activityIcons = {
    user_created: { icon: UserPlus, color: "text-blue-500" },
    ticket_created: { icon: TicketIcon, color: "text-orange-500" },
    tenant_activated: { icon: Building2, color: "text-green-500" },
    user_login: { icon: LogIn, color: "text-purple-500" },
}

export function RecentActivityTable({ events, loading = false }: RecentActivityTableProps) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>Recent Activity</CardTitle>
                <CardDescription>Latest system events</CardDescription>
            </CardHeader>
            <CardContent>
                {loading ? (
                    <div className="flex h-[200px] items-center justify-center">
                        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                    </div>
                ) : events.length === 0 ? (
                    <div className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
                        No recent activity
                    </div>
                ) : (
                    <div className="space-y-4">
                        {events.map((event) => {
                            const { icon: Icon, color } = activityIcons[event.type]
                            return (
                                <div key={event.id} className="flex items-start gap-4 pb-4 border-b last:border-0 last:pb-0">
                                    <div className={`mt-1 ${color}`}>
                                        <Icon className="h-4 w-4" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium">{event.description}</p>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            {formatDistanceToNow(new Date(event.timestamp), { addSuffix: true })}
                                            {event.tenant && ` • ${event.tenant}`}
                                            {event.user && ` • ${event.user}`}
                                        </p>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}
