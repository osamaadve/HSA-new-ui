export type SubscriptionTier = string
export type TenantStatus = "active" | "suspended" | "inactive"

export interface TenantSettings {
    company_size?: string
    industry?: string
    [key: string]: unknown
}

export interface TenantFeatures {
    [key: string]: boolean
}

export interface Tenant extends Record<string, unknown> {
    id: string
    name: string
    subdomain: string
    schema_name: string
    subscription_tier: SubscriptionTier
    status: TenantStatus
    created_at: string
    updated_at?: string
    settings?: TenantSettings
    features?: TenantFeatures
    user_count?: number
    storage_usage?: number // in bytes
    template_id?: string
    template_name?: string
}

export interface CreateTenantRequest {
    name: string
    subdomain: string
    owner_email: string
    owner_name: string
    plan: SubscriptionTier
    company_size?: string
    industry?: string
    template_id?: string
}

export interface UpdateTenantRequest {
    name?: string
    status?: TenantStatus
    subscription_tier?: SubscriptionTier
    settings?: TenantSettings
}

export interface TenantUser {
    id: string
    name: string
    full_name?: string  // Phase 3: Alias for name
    email: string
    role: 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
    status: 'active' | 'inactive' | 'suspended'
    is_active?: boolean  // Phase 3: Boolean version of status
    team_id?: string
    team_name?: string
    avatar_url?: string
    phone?: string
    last_login?: string
    created_at: string
    assigned_tickets_count?: number
    // Phase 3: District support
    district_id?: string | null
    district_name?: string | null
}

export interface CreateTenantUserRequest {
    email: string
    name: string
    role: TenantUser['role']
    team_id?: string
    phone?: string
    avatar_url?: string
    // Phase 3: District support
    district_id?: string | null
}

export interface UpdateTenantUserRequest {
    email?: string
    name?: string
    role?: TenantUser['role']
    team_id?: string | null
    status?: TenantUser['status']
    phone?: string
    avatar_url?: string
    // Phase 3: District support
    district_id?: string | null
}

export interface EscalationSettings {
    allow_agent_escalation?: boolean
    allowed_target_teams?: string[]
    require_manager_approval?: boolean
    auto_assign_on_receive?: boolean
    notify_on_incoming_escalation?: ('manager' | 'all_agents')[]
}

export interface TenantTeam {
    id: string
    name: string
    description?: string
    manager_id?: string
    manager_name?: string
    manager_email?: string
    has_manager?: boolean  // True if team has any managers in junction table
    settings: {
        distribution_method?: 'round_robin' | 'load_balanced' | 'manual'
        max_active_tickets_per_user?: number
        max_tickets_per_agent?: number
        auto_assign?: boolean
        sla_escalation_enabled?: boolean
        [key: string]: unknown
    }
    escalation_settings?: EscalationSettings
    is_active: boolean
    created_at: string
    updated_at: string
    member_count: number
    active_tickets_count: number
}

export interface CreateTenantTeamRequest {
    name: string
    description?: string
    manager_id: string  // Now required
    settings?: TenantTeam['settings']
    escalation_settings?: EscalationSettings
}

export interface UpdateTenantTeamRequest {
    name?: string
    description?: string
    manager_id?: string
    settings?: TenantTeam['settings']
    escalation_settings?: EscalationSettings
    is_active?: boolean
}

// Phase 3: Ticket interface with district/service support
export interface TenantTicket {
    id: string
    ticket_number: number
    subject: string
    description: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    priority_id: string
    priority_name?: string
    category_id: string | null
    category_name?: string | null
    requester_id: string
    requester_name?: string
    requester_email?: string
    assignee_id: string | null
    assignee_name?: string | null
    assignee_email?: string
    team_id: string | null
    team_name?: string | null
    source: 'web' | 'email' | 'api' | 'chat' | 'phone'
    tags?: string[]
    metadata?: Record<string, unknown>
    message_count?: number
    attachment_count?: number
    due_date?: string | null
    first_response_at?: string | null
    resolved_at?: string | null
    closed_at?: string | null
    sla_deadline?: string | null
    created_at: string
    updated_at: string
    // Phase 3: District and service support
    district_id?: string | null
    district_name?: string | null
    service_catalog_id?: string | null
    service_name?: string | null
}

// Phase 3: Category interface with SLA support
export interface TenantCategory {
    id: string
    name: string
    description?: string
    parent_id: string | null
    parent_name?: string | null
    is_active: boolean
    child_count?: number
    ticket_count?: number
    created_at: string
    default_priority_id?: string | null
    default_priority_name?: string | null
    default_team_id?: string | null
    default_team_name?: string | null
    priority_color?: string | null
    response_time_hours?: number | null
    resolution_time_hours?: number | null
    // Phase 3: Category-level SLA
    sla_response_hours?: number | null
    sla_resolution_hours?: number | null
    icon?: string | null
    section_code?: string | null
}

// Phase 3: District interface
export interface TenantDistrict {
    id: string
    code: string
    name_ar: string
    name_en?: string | null
    display_order: number
    is_active: boolean
    created_at: string
    updated_at: string
}

// Phase 3: Service Catalog interface
export interface TenantService {
    id: string
    section_code: string
    section_name_ar: string
    section_name_en?: string | null
    service_name_ar: string
    service_name_en?: string | null
    description_ar?: string | null
    description_en?: string | null
    conditions?: string[]
    required_documents?: string[]
    fees?: number | null
    fees_notes?: string | null
    duration_days?: number | null
    legal_reference?: string | null
    workflow?: string[]
    is_active: boolean
    linked_category_id?: string | null
    created_at: string
    updated_at: string
}

