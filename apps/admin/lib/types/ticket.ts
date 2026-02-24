export type TicketStatus = "open" | "in_progress" | "pending" | "resolved" | "solved" | "closed"

export type TicketPriorityLevel = "low" | "medium" | "high" | "urgent"

export interface TicketPriority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours?: number
    resolution_time_hours?: number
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
    metadata?: Record<string, unknown>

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

    // District fields (Civil Services)
    district_id?: string
    district_name?: string
    district?: {
        id: string
        name_ar: string
        code: string
    }

    // Service Catalog fields (Civil Services)
    service_catalog_id?: string
    service_name?: string
    service?: {
        id: string
        service_name_ar: string
    }

    // Timestamps
    created_at: string
    updated_at: string
    resolved_at?: string
    closed_at?: string
    first_response_at?: string

    // SLA Fields (dual deadline tracking)
    sla_deadline?: string           // Primary deadline (backward compat, usually = resolution_due_at)
    response_due_at?: string        // First response deadline
    resolution_due_at?: string      // Full resolution deadline

    // Counters
    message_count?: number
    attachment_count?: number

    // Additional fields
    customer_name?: string
    sla_breached?: boolean
    tenant_name?: string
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
    district_id?: string           // Civil Services district
    service_catalog_id?: string    // Civil Services service
    source?: string
    tags?: string[]
    metadata?: Record<string, unknown>
}

export interface UpdateTicketRequest {
    subject?: string
    description?: string
    status?: TicketStatus
    priority_id?: string
    category_id?: string
    assignee_id?: string
    team_id?: string
    district_id?: string           // Civil Services district
    service_catalog_id?: string    // Civil Services service
    tags?: string[]
    metadata?: Record<string, unknown>
}

export interface TicketActivityEvent {
    id: string
    ticket_id: string
    event_type: "created" | "status_changed" | "assigned" | "priority_changed" | "comment_added" | "resolved" | "closed" | "extension_requested" | "extension_approved" | "extension_rejected"
    description: string
    created_by: string
    created_at: string
    metadata?: Record<string, unknown>
}

// =====================================================
// SLA Types
// =====================================================

export type ResponseSLAStatus = 'pending' | 'met' | 'missed' | 'warning'
export type ResolutionSLAStatus = 'on_track' | 'warning' | 'critical' | 'breached' | 'met'

export interface ResponseSLA {
    deadline: string | null
    status: ResponseSLAStatus
    time_remaining_minutes: number | null
    first_response_at: string | null
}

export interface ResolutionSLA {
    deadline: string | null
    status: ResolutionSLAStatus
    time_remaining_minutes: number | null
}

export interface DualSLAStatus {
    response: ResponseSLA
    resolution: ResolutionSLA
}

export interface SLAExtensionRequest {
    id: string
    ticket_id: string
    requested_by: string
    extension_type: 'response' | 'resolution'
    original_deadline: string
    requested_deadline: string
    extension_hours: number
    reason: string
    status: 'pending' | 'approved' | 'rejected' | 'cancelled'
    reviewed_by?: string
    review_notes?: string
    reviewed_at?: string
    request_number: number
    created_at: string
    updated_at: string

    // Expanded relations
    requester?: {
        id: string
        full_name: string
        email: string
    }
    reviewer?: {
        id: string
        full_name: string
        email: string
    }
}

export interface EscalationThresholds {
    warning_percent: number      // Default: 50
    critical_percent: number     // Default: 80
    auto_escalate_percent: number // Default: 100
}

export interface TicketDetails extends Ticket {
    sla_status?: 'on_track' | 'at_risk' | 'breached'
}

