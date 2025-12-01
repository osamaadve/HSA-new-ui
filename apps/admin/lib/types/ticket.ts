export type TicketStatus = "open" | "in_progress" | "pending" | "resolved" | "closed"
export type TicketPriority = "low" | "medium" | "high" | "urgent"

export interface Ticket {
    id: string
    ticket_number: string // e.g., "TKT-001234"
    subject: string
    description: string
    status: TicketStatus
    priority: TicketPriority
    category_id?: string
    category_name?: string

    // Relationships
    tenant_id: string
    tenant_name: string
    customer_id: string
    customer_name: string
    customer_email: string
    assigned_to_id?: string
    assigned_to_name?: string
    team_id?: string
    team_name?: string

    // Timestamps
    created_at: string
    updated_at: string
    resolved_at?: string
    closed_at?: string
    first_response_at?: string

    // Counters
    message_count: number
    attachment_count: number

    // SLA
    sla_due_at?: string
    sla_breached: boolean
}

export interface TicketMessage {
    id: string
    ticket_id: string
    content: string
    is_internal: boolean
    created_by_id: string
    created_by_name: string
    created_by_role: string
    created_at: string
    attachments?: TicketAttachment[]
}

export interface TicketAttachment {
    id: string
    file_name: string
    file_size: number
    file_type: string
    url: string
    uploaded_by: string
    uploaded_at: string
}

export interface CreateTicketRequest {
    subject: string
    description: string
    priority: TicketPriority
    category_id?: string
    customer_id: string
    tenant_id: string
    assigned_to_id?: string
    team_id?: string
}

export interface UpdateTicketRequest {
    subject?: string
    status?: TicketStatus
    priority?: TicketPriority
    category_id?: string
    assigned_to_id?: string
    team_id?: string
}

export interface TicketActivityEvent {
    id: string
    ticket_id: string
    event_type: "created" | "status_changed" | "assigned" | "priority_changed" | "comment_added" | "resolved" | "closed"
    description: string
    created_by: string
    created_at: string
    metadata?: Record<string, any>
}
