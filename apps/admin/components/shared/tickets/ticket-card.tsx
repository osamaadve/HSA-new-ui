'use client'

import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Clock, MessageSquare, User, Paperclip } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'

export interface TicketCardProps {
  ticket: {
    id: string
    ticket_number: string
    subject: string
    description?: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    priority: {
      name: string
      level: number
      color: string
    }
    category?: {
      name: string
    }
    customer?: {
      name: string
      email?: string
    }
    assignee?: {
      name: string
    }
    created_at: string
    updated_at?: string
    message_count?: number
    attachment_count?: number
  }
  variant?: 'default' | 'compact' | 'detailed'
  showCustomer?: boolean
  showAssignee?: boolean
  showDescription?: boolean
  onClick?: () => void
  actions?: React.ReactNode
}

export function TicketCard({
  ticket,
  variant = 'default',
  showCustomer = true,
  showAssignee = false,
  showDescription = false,
  onClick,
  actions,
}: TicketCardProps) {
  const isCompact = variant === 'compact'

  return (
    <Card 
      className={cn(
        "transition-all hover:shadow-card-soft",
        onClick && "cursor-pointer hover:border-primary/50"
      )}
      onClick={onClick}
    >
      <CardContent className={cn("p-4", isCompact && "p-3")}>
        {/* Header Row */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            {/* Priority + Ticket Number + Category */}
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <Badge 
                variant="outline"
                style={{ 
                  backgroundColor: ticket.priority.color + '15',
                  borderColor: ticket.priority.color,
                  color: ticket.priority.color 
                }}
              >
                {ticket.priority.name}
              </Badge>
              <span className="text-sm text-muted-foreground font-mono">
                #{ticket.ticket_number}
              </span>
              {ticket.category && (
                <Badge variant="outline" className="text-xs">
                  {ticket.category.name}
                </Badge>
              )}
              <TicketStatusBadge status={ticket.status} />
            </div>

            {/* Subject */}
            <h3 className={cn(
              "font-medium line-clamp-1",
              isCompact ? "text-sm" : "text-base"
            )}>
              {ticket.subject}
            </h3>

            {/* Description (optional) */}
            {showDescription && ticket.description && (
              <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                {ticket.description}
              </p>
            )}
          </div>
        </div>

        {/* Meta Row */}
        <div className={cn(
          "flex items-center justify-between mt-3",
          isCompact && "mt-2"
        )}>
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            {/* Customer */}
            {showCustomer && ticket.customer && (
              <div className="flex items-center gap-1">
                <User className="h-3.5 w-3.5" />
                <span className="truncate max-w-[120px]">
                  {ticket.customer.name}
                </span>
              </div>
            )}

            {/* Assignee */}
            {showAssignee && ticket.assignee && (
              <div className="flex items-center gap-1">
                <User className="h-3.5 w-3.5 text-primary" />
                <span className="truncate max-w-[100px]">
                  {ticket.assignee.name}
                </span>
              </div>
            )}

            {/* Time */}
            <div className="flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              <span>
                {formatDistanceToNow(new Date(ticket.created_at), { 
                  addSuffix: true,
                  locale: ar 
                })}
              </span>
            </div>

            {/* Message count */}
            {ticket.message_count !== undefined && ticket.message_count > 0 && (
              <div className="flex items-center gap-1">
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{ticket.message_count}</span>
              </div>
            )}

            {/* Attachments */}
            {ticket.attachment_count !== undefined && ticket.attachment_count > 0 && (
              <div className="flex items-center gap-1">
                <Paperclip className="h-3.5 w-3.5" />
                <span>{ticket.attachment_count}</span>
              </div>
            )}
          </div>

          {/* Actions */}
          {actions && (
            <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
              {actions}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

// Inline status badge for the card
function TicketStatusBadge({ status }: { status: string }) {
  const config: Record<string, { label: string; className: string }> = {
    open: { label: 'مفتوحة', className: 'bg-primary/10 text-primary' },
    in_progress: { label: 'قيد المعالجة', className: 'bg-warning/10 text-warning dark:text-warning' },
    pending: { label: 'معلقة', className: 'bg-warning/10 text-warning dark:text-warning' },
    resolved: { label: 'تم الحل', className: 'bg-secondary/20 text-secondary-foreground' },
    closed: { label: 'مغلقة', className: 'bg-muted text-muted-foreground' },
  }
  const { label, className } = config[status] || config.open

  return (
    <Badge variant="secondary" className={cn("text-xs", className)}>
      {label}
    </Badge>
  )
}
