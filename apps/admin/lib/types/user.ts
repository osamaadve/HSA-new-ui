export type UserRole = 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
export type UserStatus = 'active' | 'inactive' | 'suspended'

export interface GlobalUser {
    id: string
    name: string
    email: string
    role: UserRole
    status: UserStatus
    tenant_id?: string | null
    tenant_name?: string
    avatar_url?: string
    phone?: string
    last_login?: string
    created_at: string
    updated_at?: string
}

export interface CreateUserRequest {
    name: string
    email: string
    role: UserRole
    tenant_id?: string
    phone?: string
    avatar_url?: string
}

export interface UpdateUserRequest {
    name?: string
    email?: string
    role?: UserRole
    status?: UserStatus
    tenant_id?: string
    phone?: string
    avatar_url?: string
}
