# Phase 2: Notification Triggers Implementation Guide

**Version:** 1.0  
**Date:** December 9, 2025  
**Status:** Ready for Implementation

---

## Overview

This document provides detailed instructions for implementing notification triggers throughout the ticket lifecycle. Each section shows exactly where to add notification code and what to call.

---

## Helper Library

All notification helpers are in: `apps/admin/lib/notifications.ts`

**Key Functions:**
- `createNotification(params)` - Create single notification
- `createBatchNotifications(params)` - Create for multiple users
- `getTeamMemberIds(teamId)` - Get all team members
- `NotificationTemplates.*` - Pre-built message templates

---

## Trigger 1: Ticket Creation

### Location
File: `apps/admin/app/api/tickets/route.ts` (or manager equivalent)

### When to Trigger
After successful ticket creation in database, before returning response

### Implementation

```typescript
// Add import at top
import { createBatchNotifications, getTeamMemberIds, NotificationTemplates } from '@/lib/notifications'

// Inside POST handler, after ticket is created:
export async function POST(request: NextRequest) {
  // ... existing ticket creation code ...
  
  // After successful creation
  if (createdTicket && createdTicket.team_id) {
    // Get all team members
    const teamMemberIds = await getTeamMemberIds(createdTicket.team_id)
    
    // Notify team members about new ticket
    await createBatchNotifications({
      userIds: teamMemberIds,
      ...NotificationTemplates.ticketCreated(
        createdTicket.ticket_number,
        createdTicket.subject || 'Untitled'
      ),
      data: {
        ticket_id: createdTicket.id,
        ticket_number: createdTicket.ticket_number
      }
    })
  }
  
  return NextResponse.json(...)
}
```

### Expected Behavior
- All support agents and managers in the team receive a notification
- Notification shows ticket number and title
- Badge count increases for each recipient
- Real-time delivery (no page refresh needed)

---

## Trigger 2: Ticket Assignment

### Location
**Option A:** `apps/admin/app/api/tickets/[id]/assign/route.ts`  
**Option B:** `apps/admin/app/api/manager/tickets/[id]/reassign/route.ts`

### When to Trigger
After successfully assigning ticket to an agent

### Implementation

```typescript
// Add import at top
import { createNotification, NotificationTemplates } from '@/lib/notifications'

// Inside assignment handler:
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  // ... existing assignment code ...
  
  const { assignee_id } = await request.json()
  
  // After successful assignment
  if (assignee_id && updatedTicket) {
    await createNotification({
      userId: assignee_id,
      ...NotificationTemplates.ticketAssigned(
        updatedTicket.ticket_number,
        updatedTicket.subject || 'Untitled'
      ),
      data: {
        ticket_id: updatedTicket.id,
        ticket_number: updatedTicket.ticket_number
      }
    })
  }
  
  return NextResponse.json(...)
}
```

### Expected Behavior
- Assigned agent receives notification immediately
- High priority notification (orange badge)
- Clicking navigates to ticket details
- Previous assignee does NOT receive notification (optional: can add)

---

## Trigger 3: Status Change

### Location
File: `apps/admin/app/api/tickets/[id]/status/route.ts` (or similar)

### When to Trigger
After status update, before responding

### Implementation

```typescript
import { createNotification, NotificationTemplates } from '@/lib/notifications'

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  // ... get current ticket first ...
  const oldStatus = currentTicket.status
  
  // ... update status ...
  const { status: newStatus } = await request.json()
  
  // After successful update
  if (updatedTicket && oldStatus !== newStatus) {
    // Notify assignee about status change
    if (updatedTicket.assignee_id) {
      await createNotification({
        userId: updatedTicket.assignee_id,
        ...NotificationTemplates.ticketStatusChanged(
          updatedTicket.ticket_number,
          oldStatus,
          newStatus
        ),
        data: {
          ticket_id: updatedTicket.id,
          old_status: oldStatus,
          new_status: newStatus
        }
      })
    }
    
    // Also notify customer if resolved/closed
    if ((newStatus === 'resolved' || newStatus === 'closed') && updatedTicket.requester_id) {
      await createNotification({
        userId: updatedTicket.requester_id,
        type: 'ticket_updated',
        title: `Ticket ${updatedTicket.ticket_number} ${newStatus}`,
        content: `Your ticket has been ${newStatus}`,
        priority: 'medium',
        data: { ticket_id: updatedTicket.id }
      })
    }
  }
  
  return NextResponse.json(...)
}
```

### Expected Behavior
- Assignee notified of status changes
- Customer notified when ticket resolved/closed
- No notification for minor status changes (optional: can customize)

---

## Trigger 4: Priority Change

### Location
File: `apps/admin/app/api/manager/tickets/[id]/change-priority/route.ts`

### When to Trigger
After priority update (from backend requirements doc)

### Implementation

```typescript
import { createNotification, NotificationTemplates } from '@/lib/notifications'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  // ... existing priority change code ...
  
  const { priority_id } = await request.json()
  
  // Get priority details
  const { data: priority } = await supabase
    .schema('template')
    .from('ticket_priorities')
    .select('name')
    .eq('id', priority_id)
    .single()
  
  // After successful update
  if (updatedTicket && updatedTicket.assignee_id && priority) {
    await createNotification({
      userId: updatedTicket.assignee_id,
      ...NotificationTemplates.priorityChanged(
        updatedTicket.ticket_number,
        priority.name
      ),
      data: {
        ticket_id: updatedTicket.id,
        new_priority: priority.name
      }
    })
  }
  
  return NextResponse.json(...)
}
```

### Expected Behavior
- Assignee notified when priority changes
- Notification priority matches new ticket priority (urgent → urgent notification)
- System message added to conversation (handled by backend)

---

## Trigger 5: New Message

### Location
File: `apps/admin/app/api/tickets/[id]/messages/route.ts` (or equivalent)

### When to Trigger
After message is saved to database

### Implementation

```typescript
import { createNotification, NotificationTemplates } from '@/lib/notifications'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  // ... create message ...
  
  const { content, sender_id, is_internal } = await request.json()
  
  // Get ticket details
  const { data: ticket } = await supabase
    .schema('template')
    .from('tickets')
    .select('ticket_number, assignee_id, requester_id')
    .eq('id', params.id)
    .single()
  
  // Get sender name
  const { data: sender } = await supabase
    .schema('template')
    .from('users')
    .select('full_name')
    .eq('id', sender_id)
    .single()
  
  // After message created
  if (ticket && sender) {
    const recipientIds: string[] = []
    
    // Don't notify sender
    if (ticket.assignee_id && ticket.assignee_id !== sender_id) {
      recipientIds.push(ticket.assignee_id)
    }
    
    // Don't send internal messages to customers
    if (!is_internal && ticket.requester_id && ticket.requester_id !== sender_id) {
      recipientIds.push(ticket.requester_id)
    }
    
    // Send notifications
    for (const userId of recipientIds) {
      await createNotification({
        userId,
        ...NotificationTemplates.messageReceived(
          ticket.ticket_number,
          sender.full_name || 'Someone'
        ),
        data: {
          ticket_id: params.id,
          message_id: createdMessage.id
        }
      })
    }
  }
  
  return NextResponse.json(...)
}
```

### Expected Behavior
- Both assignee and customer notified of new messages
- Sender does NOT receive notification
- Internal notes only notify internal users
- Click navigates to ticket and scrolls to message

---

## Trigger 6: SLA Warning (Optional - Background Job)

### Location
This requires a scheduled job/cron. Typically in:
- Supabase Edge Function (recommended)
- Separate Node.js cron job
- Vercel Cron (if using Vercel)

### Implementation (Edge Function Example)

```typescript
// supabase/functions/sla-checker/index.ts
import { createNotification } from './notifications-helper'

Deno.serve(async (req) => {
  // Find tickets approaching SLA deadline
  const { data: tickets } = await supabase
    .schema('template')
    .from('tickets')
    .select('id, ticket_number, assignee_id, sla_deadline')
    .not('status', 'in', '("resolved", "closed")')
    .lt('sla_deadline', new Date(Date.now() + 30 * 60 * 1000)) // 30 min warning
    .gt('sla_deadline', new Date())
  
  // Send warnings
  for (const ticket of tickets || []) {
    if (ticket.assignee_id) {
      const minutesRemaining = Math.floor(
        (new Date(ticket.sla_deadline).getTime() - Date.now()) / 60000
      )
      
      await createNotification({
        userId: ticket.assignee_id,
        type: 'sla_warning',
        title: `SLA Warning: ${ticket.ticket_number}`,
        content: `Ticket SLA deadline in ${minutesRemaining} minutes`,
        priority: 'high',
        data: { ticket_id: ticket.id }
      })
    }
  }
  
  return new Response(JSON.stringify({ checked: tickets?.length || 0 }))
})
```

### Schedule
Run every 15 minutes via Supabase Cron or Vercel Cron

---

## Implementation Priority

Implement in this order:

1. **Ticket Creation** - Most visible, easiest to test
2. **Ticket Assignment** - Critical for workflow
3. **New Message** - High user value
4. **Status Change** - Important for transparency
5. **Priority Change** - Nice to have
6. **SLA Warning** - Background job, implement last

---

## Testing Checklist

For each trigger:

- [ ] Notification created in database
- [ ] Correct user(s) receive notification
- [ ] Real-time delivery works (no refresh needed)
- [ ] Badge count updates
- [ ] Clicking notification navigates correctly
- [ ] No duplicate notifications
- [ ] Console shows no errors
- [ ] Performance acceptable (< 100ms notification creation)

---

## Common Issues

### Issue: Notifications not appearing
**Check:**
- User ID is correct (from template schema, not auth.users)
- Real-time subscription is active
- WebSocket connection established

### Issue: Duplicate notifications
**Check:**
- Function not called multiple times
- No duplicate event listeners
- Real-time subscription filter correct

### Issue: Wrong users receiving notifications
**Check:**
- Team member query filters by `is_active = true`
- Sender excluded from message notifications
- Internal notes don't go to customers

---

## Next Steps

1. Implement triggers in order listed above
2. Test each trigger individually
3. Test combinations (create → assign → message)
4. Run performance tests with multiple concurrent users
5. Monitor error logs for first week
6. Gather user feedback on notification relevance

---

## Additional Enhancements (Future)

- [ ] Notification preferences (per-event type)
- [ ] Email notifications (via webhook)
- [ ] Slack/Discord integration
- [ ] Notification grouping (e.g., "3 new tickets")
- [ ] Scheduled digest emails
- [ ] Mobile push notifications
