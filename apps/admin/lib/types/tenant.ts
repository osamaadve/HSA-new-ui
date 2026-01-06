export type SubscriptionTier = "starter" | "professional" | "enterprise"
export type TenantStatus = "active" | "suspended" | "inactive"

export interface TenantSettings {
    company_size?: string
    industry?: string
    [key: string]: any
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
    email: string
    role: 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
    status: 'active' | 'inactive' | 'suspended'
    team_id?: string
    team_name?: string
    avatar_url?: string
    phone?: string
    last_login?: string
    created_at: string
    assigned_tickets_count?: number
}

export interface CreateTenantUserRequest {
    email: string
    name: string
    role: TenantUser['role']
    team_id?: string
    phone?: string
    avatar_url?: string
}

export interface UpdateTenantUserRequest {
    email?: string
    name?: string
    role?: TenantUser['role']
    team_id?: string | null
    status?: TenantUser['status']
    phone?: string
    avatar_url?: string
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
    settings: {
        distribution_method?: 'round_robin' | 'load_balanced' | 'manual'
        max_active_tickets_per_user?: number
        max_tickets_per_agent?: number
        auto_assign?: boolean
        sla_escalation_enabled?: boolean
        [key: string]: any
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

