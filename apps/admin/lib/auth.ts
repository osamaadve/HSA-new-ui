import { createSupabaseServerClient, createSupabaseHelper } from './supabase'

export interface AuthUser {
  id: string
  email: string
  name?: string
  role: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
  avatar_url?: string
  settings?: Record<string, any>
  team_id?: string
  status: 'active' | 'inactive' | 'suspended'
  last_login?: string
  created_at: string
  updated_at: string
}

export interface SessionData {
  user: AuthUser | null
  tenant: {
    id: string
    name: string
    schema_name: string
    mode: 'single' | 'multi'
    subscription_tier: string
  } | null
}

// Server-side authentication helpers
export class AuthService {
  private supabase = createSupabaseServerClient()
  private helper = createSupabaseHelper(this.supabase)

  // Get current session with user data
  async getSession(): Promise<SessionData> {
    try {
      const { data: { session } } = await this.supabase.auth.getSession()
      
      if (!session?.user) {
        return { user: null, tenant: null }
      }

      // Get detailed user information from tenant schema
      const userData = await this.helper.getCurrentUser()
      
      if (!userData) {
        return { user: null, tenant: null }
      }

      return {
        user: {
          id: userData.id,
          email: userData.email,
          name: userData.name,
          role: userData.role as AuthUser['role'],
          avatar_url: userData.avatar_url,
          settings: userData.settings,
          team_id: userData.team_id,
          status: userData.status as AuthUser['status'],
          last_login: userData.last_login,
          created_at: userData.created_at,
          updated_at: userData.updated_at
        },
        tenant: null // Will be set by tenant context
      }
    } catch (error) {
      console.error('Error getting session:', error)
      return { user: null, tenant: null }
    }
  }

  // Validate user permissions
  async checkPermission(action: string, resource?: string): Promise<boolean> {
    const { user } = await this.getSession()
    
    if (!user) return false
    
    return this.helper.checkPermission(user.id, action, resource)
  }

  // Check if user has required role
  async hasRole(requiredRoles: string[]): Promise<boolean> {
    const { user } = await this.getSession()
    
    if (!user) return false
    
    return requiredRoles.includes(user.role)
  }

  // Check if user can access feature
  async canAccessFeature(feature: string): Promise<boolean> {
    const { user } = await this.getSession()
    
    if (!user) return false

    // System admins can access everything
    if (user.role === 'system_admin') return true

    // Feature-based access control
    const featureAccess = {
      tickets: ['system_admin', 'support_manager', 'support_agent', 'customer'],
      users: ['system_admin', 'support_manager'],
      teams: ['system_admin', 'support_manager'],
      analytics: ['system_admin', 'support_manager'],
      settings: ['system_admin', 'support_manager'],
      admin: ['system_admin']
    }

    const allowedRoles = featureAccess[feature as keyof typeof featureAccess] || []
    return allowedRoles.includes(user.role)
  }

  // Sign in with email and password
  async signIn(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase.auth.signInWithPassword({
        email,
        password
      })

      if (error) {
        return { success: false, error: error.message }
      }

      // Update last login timestamp
      try {
        await this.supabase
          .from('users')
          .update({ last_login: new Date().toISOString() })
          .eq('email', email)
      } catch (updateError) {
        console.error('Failed to update last login:', updateError)
        // Don't fail the login for this
      }

      return { success: true }
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred' }
    }
  }

  // Sign out
  async signOut(): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase.auth.signOut()
      
      if (error) {
        return { success: false, error: error.message }
      }

      return { success: true }
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred' }
    }
  }

  // Create new user (admin only)
  async createUser(userData: {
    email: string
    name: string
    role: AuthUser['role']
    team_id?: string
    password?: string
  }): Promise<{ success: boolean; user?: AuthUser; error?: string }> {
    try {
      // Check if current user has permission
      const canManageUsers = await this.hasRole(['system_admin', 'support_manager'])
      if (!canManageUsers) {
        return { success: false, error: 'Insufficient permissions' }
      }

      // Create auth user
      const { data: authData, error: authError } = await this.supabase.auth.admin.createUser({
        email: userData.email,
        password: userData.password || Math.random().toString(36).slice(-12),
        email_confirm: true
      })

      if (authError || !authData.user) {
        return { success: false, error: authError?.message || 'Failed to create auth user' }
      }

      // Create user record in tenant schema
      const { data: userRecord, error: userError } = await this.supabase
        .from('users')
        .insert({
          id: authData.user.id,
          email: userData.email,
          name: userData.name,
          role: userData.role,
          team_id: userData.team_id,
          status: 'active',
          settings: {}
        })
        .select()
        .single()

      if (userError || !userRecord) {
        // Clean up auth user if database insert fails
        await this.supabase.auth.admin.deleteUser(authData.user.id)
        return { success: false, error: userError?.message || 'Failed to create user record' }
      }

      return {
        success: true,
        user: {
          id: userRecord.id,
          email: userRecord.email,
          name: userRecord.name,
          role: userRecord.role as AuthUser['role'],
          avatar_url: userRecord.avatar_url,
          settings: userRecord.settings,
          team_id: userRecord.team_id,
          status: userRecord.status as AuthUser['status'],
          last_login: userRecord.last_login,
          created_at: userRecord.created_at,
          updated_at: userRecord.updated_at
        }
      }
    } catch (error) {
      console.error('Error creating user:', error)
      return { success: false, error: 'An unexpected error occurred' }
    }
  }

  // Update user
  async updateUser(
    userId: string, 
    updates: Partial<Pick<AuthUser, 'name' | 'role' | 'team_id' | 'status' | 'settings'>>
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Check permissions
      const { user: currentUser } = await this.getSession()
      if (!currentUser) {
        return { success: false, error: 'Not authenticated' }
      }

      // Users can update themselves, admins can update anyone
      const canUpdate = currentUser.id === userId || 
                       await this.hasRole(['system_admin', 'support_manager'])
      
      if (!canUpdate) {
        return { success: false, error: 'Insufficient permissions' }
      }

      const { error } = await this.supabase
        .from('users')
        .update(updates)
        .eq('id', userId)

      if (error) {
        return { success: false, error: error.message }
      }

      return { success: true }
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred' }
    }
  }

  // Reset password (admin only)
  async resetPassword(email: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase.auth.admin.generateLink({
        type: 'recovery',
        email
      })

      if (error) {
        return { success: false, error: error.message }
      }

      return { success: true }
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred' }
    }
  }
}

// Singleton instance
let authServiceInstance: AuthService | null = null

export function getAuthService(): AuthService {
  if (!authServiceInstance) {
    authServiceInstance = new AuthService()
  }
  return authServiceInstance
}

// Role hierarchy and permissions
export const ROLE_HIERARCHY = {
  system_admin: 4,
  support_manager: 3,
  support_agent: 2,
  customer: 1
}

export const PERMISSIONS = {
  // Ticket permissions
  'tickets.create': ['system_admin', 'support_manager', 'support_agent', 'customer'],
  'tickets.read': ['system_admin', 'support_manager', 'support_agent', 'customer'],
  'tickets.update': ['system_admin', 'support_manager', 'support_agent'],
  'tickets.delete': ['system_admin', 'support_manager'],
  'tickets.assign': ['system_admin', 'support_manager'],

  // User permissions
  'users.create': ['system_admin', 'support_manager'],
  'users.read': ['system_admin', 'support_manager'],
  'users.update': ['system_admin', 'support_manager'],
  'users.delete': ['system_admin'],

  // Team permissions
  'teams.create': ['system_admin', 'support_manager'],
  'teams.read': ['system_admin', 'support_manager'],
  'teams.update': ['system_admin', 'support_manager'],
  'teams.delete': ['system_admin'],

  // Analytics permissions
  'analytics.read': ['system_admin', 'support_manager'],
  'analytics.export': ['system_admin', 'support_manager'],

  // Settings permissions
  'settings.read': ['system_admin', 'support_manager'],
  'settings.update': ['system_admin'],

  // Admin permissions
  'admin.access': ['system_admin'],
  'admin.users': ['system_admin'],
  'admin.system': ['system_admin']
}

export function hasPermission(userRole: string, permission: string): boolean {
  const allowedRoles = PERMISSIONS[permission as keyof typeof PERMISSIONS] || []
  return allowedRoles.includes(userRole)
}

export function getRoleWeight(role: string): number {
  return ROLE_HIERARCHY[role as keyof typeof ROLE_HIERARCHY] || 0
}

export function canUserManageUser(managerRole: string, targetRole: string): boolean {
  const managerWeight = getRoleWeight(managerRole)
  const targetWeight = getRoleWeight(targetRole)
  
  // Can only manage users with lower role weight
  return managerWeight > targetWeight
}
