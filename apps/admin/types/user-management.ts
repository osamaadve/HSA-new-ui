// =====================================================
// USER MANAGEMENT TYPES
// =====================================================
// TypeScript types for enhanced user management
// =====================================================

/**
 * Channel-specific notification preferences
 */
export interface ChannelPreferences {
    sms: boolean
    push: boolean
    email: boolean
    in_app: boolean
}

/**
 * Event-specific notification settings
 */
export interface NotificationEvents {
    sla_breach?: ChannelPreferences
    sla_warning?: ChannelPreferences
    ticket_created?: ChannelPreferences
    ticket_updated?: ChannelPreferences
    ticket_assigned?: ChannelPreferences
    message_received?: ChannelPreferences
}

/**
 * Complete notification preferences structure
 */
export interface NotificationPreferences {
    sms: boolean
    push: boolean
    email: boolean
    in_app: boolean
    events?: NotificationEvents
}

/**
 * User basic information
 */
export interface UserBasicInfo {
    id: string
    auth_user_id: string
    email: string
    full_name: string | null
    role: 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
    avatar_url: string | null
    is_active: boolean
    created_at: string
    updated_at: string
    last_login_at: string | null
}

/**
 * Team information
 */
export interface TeamInfo {
    team_id: string | null
    team_name: string | null
    team_description: string | null
    team_is_active: boolean | null
    manager_id: string | null
    manager_name: string | null
}

/**
 * User activity metrics
 */
export interface UserActivityMetrics {
    total_tickets_created: number
    total_tickets_assigned: number
    active_tickets_count: number
    resolved_tickets_count: number
    avg_resolution_time_hours: number
}

/**
 * Enhanced user details combining all information
 */
export interface UserWithDetails extends UserBasicInfo, TeamInfo, UserActivityMetrics {
    notification_preferences: NotificationPreferences
}

/**
 * Response from GET /api/admin/users/details
 */
export interface UsersDetailsResponse {
    data: UserWithDetails[]
    metadata: {
        totalCount: number
        activeCount: number
        inactiveCount: number
        roleDistribution: Record<string, number>
    }
}

/**
 * Response from GET /api/admin/users/[id]/details
 */
export interface UserDetailsResponse {
    data: UserWithDetails
}

/**
 * Response from notification preferences endpoints
 */
export interface NotificationPreferencesResponse {
    userId: string
    preferences: NotificationPreferences
}

/**
 * Update notification preferences request body
 */
export interface UpdateNotificationPreferencesRequest {
    sms: boolean
    push: boolean
    email: boolean
    in_app: boolean
    events?: NotificationEvents
}

/**
 * Update notification preferences response
 */
export interface UpdateNotificationPreferencesResponse {
    success: boolean
    message: string
    preferences: NotificationPreferences
}

/**
 * User performance metrics (calculated)
 */
export interface UserPerformanceMetrics {
    totalAssigned: number
    totalResolved: number
    avgResolutionHours: number
    activeTickets: number
    resolutionRate: number // percentage (resolved / assigned * 100)
    workload: 'low' | 'normal' | 'high' | 'overloaded' // based on active tickets
}

/**
 * Filter options for user management table
 */
export interface UserManagementFilters {
    search?: string
    role?: string
    team?: string
    manager?: string
    status?: 'active' | 'inactive'
    accountCreatedFrom?: string
    accountCreatedTo?: string
    teamStatus?: 'active' | 'inactive'
    hasActiveTickets?: boolean
}

/**
 * Sort options for user management table
 */
export interface UserManagementSort {
    field: 'full_name' | 'email' | 'role' | 'created_at' | 'updated_at' | 'last_login_at' | 'total_tickets_created' | 'active_tickets_count'
    order: 'asc' | 'desc'
}
