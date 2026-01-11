-- ============================================================================
-- HOTFIX: Add pending notification types to notifications constraint
-- ============================================================================
-- Purpose: Add 'pending_rejected' and 'ticket_reassigned' to allowed notification types
-- These are used by the review_pending_status function
-- ============================================================================

-- Update for tenant_nojomarwa (main tenant)
ALTER TABLE tenant_nojomarwa.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE tenant_nojomarwa.notifications ADD CONSTRAINT notifications_type_check CHECK (
    type::text = ANY (ARRAY[
        -- Ticket events
        'ticket_created', 'ticket_assigned', 'ticket_updated', 'ticket_status_changed',
        'message_received', 
        -- SLA events
        'sla_breach', 'sla_warning',
        'response_sla_breach', 'response_sla_warning',
        'resolution_sla_breach', 'resolution_sla_warning', 'resolution_sla_critical',
        -- Extension events
        'extension_requested', 'extension_approved', 'extension_rejected',
        -- Team events
        'team_assignment', 'priority_changed',
        -- Escalation events
        'ticket_escalated', 'escalation_received', 'manager_review_requested', 'escalation_cancelled',
        'mention', 'escalation', 'system',
        'escalation_approval_required', 'escalation_approved', 'escalation_rejected', 'ticket_auto_assigned',
        -- Transfer events
        'transfer_request_received', 'transfer_approved', 'transfer_rejected',
        -- NEW: Pending status events (for manager approval/rejection of pending requests)
        'pending_rejected', 'ticket_reassigned'
    ]::text[])
);

-- ============================================================================
-- VERIFICATION
-- ============================================================================

SELECT 
    'notifications_type_check' as constraint_name,
    CASE 
        WHEN conname IS NOT NULL THEN '✅ Constraint updated successfully'
        ELSE '❌ Constraint not found'
    END as status,
    pg_get_constraintdef(c.oid) LIKE '%pending_rejected%' as has_pending_rejected,
    pg_get_constraintdef(c.oid) LIKE '%ticket_reassigned%' as has_ticket_reassigned
FROM pg_constraint c
JOIN pg_namespace n ON c.connamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND c.conname = 'notifications_type_check';
