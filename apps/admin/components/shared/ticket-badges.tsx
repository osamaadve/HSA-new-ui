/**
 * Ticket Badges - Compatibility Re-exports
 * 
 * This file provides backward-compatible exports for team code.
 * Re-exports components with the names expected by role-based UIs.
 */

// Re-export with expected names
export { TicketStatusBadge } from './tickets/ticket-status-badge'
export { TicketPriorityBadge as PriorityBadge } from './tickets/ticket-priority-badge'
export { SLATimer as SLACountdown } from './sla/sla-timer'
export { SLABadge } from './sla/sla-badge'

// Also export original names for flexibility
export { TicketPriorityBadge } from './tickets/ticket-priority-badge'
export { SLATimer } from './sla/sla-timer'
