/**
 * Customer Ticket Card Component - DARK MODE COMPATIBLE
 * 
 * Displays a ticket in card format on the tickets list page.
 * Includes priority indicator, status badge, subject, category, and last message preview.
 */

'use client'

import { useRouter } from 'next/navigation'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Clock, MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getStatusColor, getPriorityConfig } from '@/lib/design-tokens/customer'

interface TicketCardProps {
    ticket: {
        id: string
        ticket_number: string
        subject: string
        status: 'open' | 'in_progress' | 'pending' | 'solved' | 'resolved' | 'closed'
        priority: {
            name: string
            level: number
            color?: string
        }
        category: {
            name: string
        }
        last_message?: {
            content: string
            sender_name: string
            is_from_customer: boolean
            created_at: string
        }
        created_at: string
        updated_at: string
        unread_count?: number
    }
}

const statusLabels = {
    open: 'مفتوحة',
    in_progress: 'قيد المعالجة',
    pending: 'معلقة',
    solved: 'محلولة',
    resolved: 'تم الحل',
    closed: 'مغلقة',
}

export function TicketCard({ ticket }: TicketCardProps) {
    const router = useRouter()
    const priorityConfig = ticket.priority ? getPriorityConfig(ticket.priority.level) : null

    const statusColor = getStatusColor(ticket.status)

    const handleClick = () => {
        router.push(`/my-tickets/${ticket.id}`)
    }

    const formatRelativeTime = (date: string) => {
        const now = new Date()
        const past = new Date(date)
        const diffInMinutes = Math.floor((now.getTime() - past.getTime()) / (1000 * 60))

        if (diffInMinutes < 60) return `${diffInMinutes} دقيقة`
        if (diffInMinutes < 1440) return `${Math.floor(diffInMinutes / 60)} ساعة`
        return `${Math.floor(diffInMinutes / 1440)} يوم`
    }

    const hasCriticalPriority = ticket.priority && ticket.priority.level >= 4

    return (
        <Card
            onClick={handleClick}
            className={cn(
                'cursor-pointer transition-all duration-200 hover:shadow-card-soft',
                'border-r-4',
                ticket.unread_count && ticket.unread_count > 0
                    ? 'border-r-blue-500 bg-primary/5 dark:bg-primary/10'
                    : 'border-r-transparent hover:border-r-border'
            )}
            style={{
                borderRightColor: hasCriticalPriority && priorityConfig ? priorityConfig.color : undefined,
            }}
        >
            <CardContent className="p-4 space-y-3">
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        {/* Priority Indicator */}
                        {hasCriticalPriority && (
                            <div
                                className="h-2 w-2 rounded-full animate-pulse"
                                style={{ backgroundColor: priorityConfig?.color }}
                                title="أولوية عالية"
                            />
                        )}

                        {/* Ticket Number */}
                        <span className="text-sm font-mono text-muted-foreground shrink-0">
                            #{ticket.ticket_number}
                        </span>
                    </div>

                    {/* Status Badge */}
                    <Badge
                        variant="secondary"
                        className="shrink-0"
                        style={{
                            backgroundColor: `${statusColor}15`,
                            color: statusColor,
                            borderColor: statusColor,
                        }}
                    >
                        {statusLabels[ticket.status]}
                    </Badge>
                </div>

                {/* Subject */}
                <h3 className="font-semibold text-lg line-clamp-2 text-foreground">
                    {ticket.subject}
                </h3>

                {/* Category */}
                {ticket.category && (
                    <div className="flex items-center gap-1 text-sm text-muted-foreground">
                        <span>التصنيف:</span>
                        <span className="font-medium text-foreground">{ticket.category.name}</span>
                    </div>
                )}

                {/* Last Message Preview */}
                {ticket.last_message && (
                    <div className="border-t border-border pt-3 space-y-1">
                        <p className="text-sm text-foreground/80 line-clamp-2">
                            {ticket.last_message.content}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <MessageCircle className="h-3 w-3" />
                            <span>
                                {ticket.last_message.is_from_customer ? 'أنت' : ticket.last_message.sender_name}
                            </span>
                            <span>•</span>
                            <span>{formatRelativeTime(ticket.last_message.created_at)}</span>
                        </div>
                    </div>
                )}

                {/* Footer */}
                <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border">
                    <div className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        <span>تم الإنشاء: {new Date(ticket.created_at).toLocaleDateString('ar-SA')}</span>
                    </div>

                    {ticket.unread_count && ticket.unread_count > 0 && (
                        <Badge variant="default" className="h-5 min-w-5 px-1.5 text-xs">
                            {ticket.unread_count}
                        </Badge>
                    )}
                </div>
            </CardContent>
        </Card>
    )
}
