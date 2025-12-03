export type TicketStatus = "open" | "in_progress" | "pending" | "resolved" | "closed"

export interface TicketPriority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours?: number
}

export interface TicketCategory {
    id: string
    name: string
    description?: string
}

export interface Ticket {
    id: string
    ticket_number: string // e.g., "TKT-001234"
    subject: string
    description: string
    status: TicketStatus
    source?: string
    tags?: string[]
    metadata?: Record<string, any>

    // Relationships (using schema-consistent names)
    priority_id?: string
    priority?: TicketPriority
    priority_name?: string
    priority_level?: number
    priority_color?: string

    category_id?: string
    category?: TicketCategory
    category_name?: string

    requester_id: string
    requester_name?: string
    requester_email?: string
    requester?: {
        id: string
        full_name: string
        email: string
        avatar_url?: string
    }

    assignee_id?: string
    assignee_name?: string
    assignee_email?: string
    assignee?: {
        id: string
        full_name: string
        email: string
        avatar_url?: string
    }

    team_id?: string
    team_name?: string
    team?: {
        id: string
        name: string
    }

    // Timestamps
    created_at: string
    updated_at: string
    resolved_at?: string
    closed_at?: string
    first_response_at?: string
    sla_deadline?: string

    // Counters
    message_count?: number
    attachment_count?: number
}

export interface TicketMessage {
    id: string
    ticket_id: string
    sender_id: string
    content: string
    is_internal: boolean
    created_at: string
    sender?: {
        id: string
        full_name: string
        email: string
        avatar_url?: string
        role?: string
    }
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
    priority_id?: string
    category_id?: string
    requester_id?: string  // Optional - defaults to current user
    assignee_id?: string
    team_id?: string
    source?: string
    tags?: string[]
    metadata?: Record<string, any>
}

export interface UpdateTicketRequest {
    subject?: string
    description?: string
    status?: TicketStatus
    priority_id?: string
    category_id?: string
    assignee_id?: string
    team_id?: string
    tags?: string[]
    metadata?: Record<string, any>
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
