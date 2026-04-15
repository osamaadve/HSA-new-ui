/**
 * Enhanced TypeScript interfaces for the redesigned Agent Ticket Page.
 * Extends the base TicketDetail with additional computed properties and context.
 */

export type TicketStatus = 'open' | 'in_progress' | 'pending' | 'resolved' | 'solved' | 'closed'

/** Channel through which the ticket was created */
export type TicketSource =
    | 'web'
    | 'email'
    | 'whatsapp'
    | 'telegram'
    | 'messenger'
    | 'instagram'
    | 'tiktok'
    | 'chat'
    | string // allow future channels

export interface TicketPriority {
    id: string
    name: string
    color: string
    level: number
    resolution_time_hours?: number
    response_time_hours?: number
}

export interface TicketCategory {
    id: string
    name: string
    description?: string
}

export interface TicketTeam {
    id: string
    name: string
}

export interface TicketRequester {
    id: string | null
    full_name: string | null
    email: string | null
    avatar_url?: string | null
}

export interface TicketAssignee {
    id: string
    full_name: string
    email?: string
    avatar_url?: string | null
}

export interface TicketDistrict {
    id: string
    name_ar: string
    code?: string
}

export interface TicketService {
    id: string
    service_name_ar: string
}

/** Metadata stored on the ticket (AI failure info, contact IDs, etc.) */
export interface TicketMetadata {
    ai_failure?: boolean
    original_message?: string
    whatsapp_contact_id?: string
    [key: string]: unknown
}

export interface TicketDetail {
    id: string
    ticket_number: string
    subject: string
    description: string
    status: TicketStatus
    source?: TicketSource | null

    priority: TicketPriority | null
    category: TicketCategory | null
    requester: TicketRequester | null
    assignee?: TicketAssignee | null
    team?: TicketTeam | null
    team_id?: string

    // Tagging
    tags?: string[]

    // SLA
    sla_deadline: string | null
    response_due_at?: string | null
    resolution_due_at?: string | null
    first_response_at?: string | null
    resolved_at?: string | null
    closed_at?: string | null
    is_breached: boolean

    // Timestamps
    created_at: string
    updated_at: string
    escalated_at?: string | null

    // Escalation
    is_escalated?: boolean
    escalation_count?: number
    escalation_reason?: string | null
    escalation_type?: string | null

    // Manager review
    needs_manager_review?: boolean
    manager_review_reason?: string | null

    // Location / service
    district?: TicketDistrict | null
    service?: TicketService | null

    // External channel contact IDs
    whatsapp_contact_id?: string | null
    telegram_contact_id?: string | null
    messenger_contact_id?: string | null
    instagram_contact_id?: string | null
    tiktok_contact_id?: string | null
    chat_session_id?: string | null

    // Arbitrary metadata (AI failure, etc.)
    metadata?: TicketMetadata | null
}

export type UrgencyLevel = 'low' | 'medium' | 'high' | 'critical'

export interface ComputedTicketProps {
    time_to_breach: number // ms remaining; negative if breached
    urgency_level: UrgencyLevel
    can_be_solved: boolean
    is_read_only: boolean
    sla_percentage_remaining: number // 0–100
}

export interface EnhancedTicketDetail extends TicketDetail {
    computed?: ComputedTicketProps
}

// ──────────────────────────────────────────────────────────
// State management
// ──────────────────────────────────────────────────────────

export interface TicketPageUIState {
    loading: boolean
    sidebarCollapsed: boolean
    modals: {
        escalation: boolean
        transfer: boolean
        solved: boolean
        close: boolean
        extension: boolean
        assign: boolean
        pending: boolean
    }
}

export interface TeamPermissions {
    allow_agent_pending: boolean
    allow_agent_close: boolean
}

// ──────────────────────────────────────────────────────────
// Status transitions
// ──────────────────────────────────────────────────────────

export interface StatusOption {
    value: TicketStatus
    label: string
}

export const STATUS_TRANSITIONS: Record<TicketStatus, StatusOption[]> = {
    open: [{ value: 'in_progress', label: 'قيد المعالجة' }],
    in_progress: [
        { value: 'pending', label: 'معلقة' },
        { value: 'closed', label: 'مغلقة' },
    ],
    pending: [
        { value: 'in_progress', label: 'قيد المعالجة' },
        { value: 'closed', label: 'مغلقة' },
    ],
    resolved: [],
    solved: [],
    closed: [],
}

export function getStatusLabel(status: TicketStatus): string {
    const labels: Record<TicketStatus, string> = {
        open: 'مفتوحة',
        in_progress: 'قيد المعالجة',
        pending: 'معلقة',
        resolved: 'محلولة',
        solved: 'محلولة',
        closed: 'مغلقة',
    }
    return labels[status] ?? status
}

// ──────────────────────────────────────────────────────────
// Source (channel) helpers
// ──────────────────────────────────────────────────────────

export function getSourceLabel(source: TicketSource | null | undefined): string {
    const labels: Record<string, string> = {
        web: 'الموقع',
        email: 'البريد',
        whatsapp: 'واتساب',
        telegram: 'تيليغرام',
        messenger: 'ماسنجر',
        instagram: 'إنستغرام',
        tiktok: 'تيك توك',
        chat: 'الدردشة',
    }
    return source ? (labels[source] ?? source) : 'غير محدد'
}

// ──────────────────────────────────────────────────────────
// SLA urgency helpers
// ──────────────────────────────────────────────────────────

export function computeUrgencyLevel(
    deadline: string | null | undefined,
    createdAt: string
): UrgencyLevel {
    if (!deadline) return 'low'
    const now = Date.now()
    const end = new Date(deadline).getTime()
    const start = new Date(createdAt).getTime()
    const total = end - start
    const remaining = end - now
    if (remaining <= 0) return 'critical'
    const pct = remaining / total
    if (pct < 0.05) return 'critical'
    if (pct < 0.1) return 'high'
    if (pct < 0.25) return 'medium'
    return 'low'
}

export function urgencyToColor(level: UrgencyLevel): string {
    switch (level) {
        case 'critical': return 'text-destructive'
        case 'high': return 'text-warning'
        case 'medium': return 'text-warning'
        case 'low': return 'text-success'
    }
}

export function urgencyToBg(level: UrgencyLevel): string {
    switch (level) {
        case 'critical': return 'bg-destructive/10 border-destructive/20'
        case 'high': return 'bg-warning/10 border-warning/20'
        case 'medium': return 'bg-warning/10 border-warning/20'
        case 'low': return 'bg-success/10 border-success/20'
    }
}
