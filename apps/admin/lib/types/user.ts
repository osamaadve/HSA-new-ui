export type UserRole = 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
export type UserStatus = 'active' | 'inactive' | 'suspended'

export interface GlobalUser {
    id: string
    auth_user_id?: string
    name: string
    email: string
    role: UserRole
    status: UserStatus
    tenant_id?: string | null
    tenant_name?: string | null
    avatar_url?: string | null
    phone?: string | null
    last_login?: string | null
    created_at: string
    updated_at?: string
    // Team fields
    team_id?: string | null
    team_name?: string | null
    // District fields (Civil Services)
    district_id?: string | null
    district_name?: string | null
    assigned_tickets_count?: number
    // Metadata fields
    app_metadata?: Record<string, unknown>
    user_metadata?: Record<string, unknown>
}

export interface CreateUserRequest {
    name: string
    email: string
    role: UserRole
    tenant_id?: string
    phone?: string
    avatar_url?: string
    team_id?: string
    district_id?: string  // Civil Services district
}

export interface UpdateUserRequest {
    name?: string
    email?: string
    role?: UserRole
    status?: UserStatus
    tenant_id?: string
    phone?: string
    avatar_url?: string
    team_id?: string
    district_id?: string  // Civil Services district
}

