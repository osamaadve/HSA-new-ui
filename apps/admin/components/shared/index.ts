// =====================================================
// HSA SHARED COMPONENTS
// =====================================================
// Reusable components for all role-based UIs
// =====================================================

// Tickets
export { TicketCard, type TicketCardProps } from './tickets/ticket-card'
export { TicketStatusBadge, getStatusLabel, type TicketStatus } from './tickets/ticket-status-badge'
export { TicketPriorityBadge } from './tickets/ticket-priority-badge'

// Messages
export { MessageBubble, type MessageBubbleProps } from './messages/message-bubble'
export { MessageInput } from './messages/message-input'

// SLA
export { SLATimer } from './sla/sla-timer'
export { SLABadge } from './sla/sla-badge'

// Stats
export { StatCard } from './stats/stat-card'

// Users
export { UserAvatar } from './users/user-avatar'

// Compatibility aliases (for team code)
export { TicketPriorityBadge as PriorityBadge } from './tickets/ticket-priority-badge'
export { SLATimer as SLACountdown } from './sla/sla-timer'
