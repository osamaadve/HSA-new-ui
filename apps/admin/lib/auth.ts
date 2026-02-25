import { createSupabaseServerClient, createSupabaseHelper } from './supabase'
import { getTenantClaims, validateTenantContext, type TenantClaims } from './auth/jwt-claims'
import { sessionManager, type PersistentSessionData } from './auth/session-manager'

export interface AuthUser {
  id: string
  email: string
  name?: string
  role: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
  avatar_url?: string
  settings?: Record<string, unknown>
  team_id?: string
  status: 'active' | 'inactive' | 'suspended'
  last_login?: string
  created_at: string
  updated_at: string
}

export interface TenantContext {
  id: string
  name: string
  schema_name: string
  mode: 'single' | 'multi'
  subscription_tier: string
  status: string
  verified: boolean
}

export interface SessionData {
  user: AuthUser | null
  tenant: TenantContext | null
  claims: TenantClaims | null
  persistentSession: PersistentSessionData | null
  sessionValid: boolean
}

// Server-side authentication helpers
export class AuthService {
  private supabasePromise: ReturnType<typeof createSupabaseServerClient> | null = null
  private helperPromise: Promise<ReturnType<typeof createSupabaseHelper>> | null = null

  // Lazy initialization of supabase client
  private async getSupabase() {
    if (!this.supabasePromise) {
      this.supabasePromise = createSupabaseServerClient()
    }
    return this.supabasePromise
  }

  // Lazy initialization of helper
  private async getHelper() {
    if (!this.helperPromise) {
      this.helperPromise = this.getSupabase().then(client => createSupabaseHelper(client))
    }
    return this.helperPromise
  }

  // Get current session with user data and tenant context
  async getSession(): Promise<SessionData> {
    try {
      const supabase = await this.getSupabase()
      const helper = await this.getHelper()
      
      // Get enhanced session data from session manager
      const enhancedSession = await sessionManager.getEnhancedSessionData()
      
      const { data: { session } } = await supabase.auth.getSession()
      
      if (!session?.user) {
        return { user: null, tenant: null, claims: null, persistentSession: null, sessionValid: false }
      }

      // Get JWT claims with tenant context
      const claims = await getTenantClaims()
      
      // Validate tenant context if claims exist
      if (claims && claims.tenant_id) {
        const isValidContext = await validateTenantContext()
        if (!isValidContext) {
          console.warn('Invalid tenant context for user:', session.user.id)
          return { user: null, tenant: null, claims: null, persistentSession: null, sessionValid: false }
        }

        // Set tenant context in database if we have valid claims
        if (claims.schema_name) {
          try {
            await helper.setTenantContext(claims.schema_name)
          } catch (contextError) {
            console.error('Failed to set tenant context:', contextError)
            return { user: null, tenant: null, claims: null, persistentSession: null, sessionValid: false }
          }
        }
      }

      // Get detailed user information from tenant schema (if context is set)
      const userData = await helper.getCurrentUser()
      
      if (!userData) {
        return { user: null, tenant: null, claims, persistentSession: enhancedSession.sessionData, sessionValid: false }
      }

      // Build tenant context from claims
      const tenant: TenantContext | null = claims?.tenant_id ? {
        id: claims.tenant_id,
        name: claims.tenant_name || '',
        schema_name: claims.schema_name || '',
        mode: (claims.tenant_mode as 'single' | 'multi') || 'single',
        subscription_tier: claims.subscription_tier || 'basic',
        status: claims.tenant_status || 'active',
        verified: claims.tenant_verified || false
      } : null

      // Validate session consistency
      const sessionValid = enhancedSession.isValid && (
        !enhancedSession.sessionData || 
        enhancedSession.sessionData.authUserId === session.user.id
      )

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
        tenant,
        claims,
        persistentSession: enhancedSession.sessionData,
        sessionValid
      }
    } catch (error) {
      console.error('Error getting session:', error)
      return { user: null, tenant: null, claims: null, persistentSession: null, sessionValid: false }
    }
  }

  // Validate user permissions
  async checkPermission(action: string, resource?: string): Promise<boolean> {
    const { user } = await this.getSession()
    
    if (!user) return false
    
    const helper = await this.getHelper()
    return helper.checkPermission(user.id, action, resource)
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
      const supabase = await this.getSupabase()
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password
      })

      if (error) {
        return { success: false, error: error.message }
      }

      // Update last login timestamp
      try {
        await supabase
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
      const supabase = await this.getSupabase()
      const { error } = await supabase.auth.signOut()
      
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

      const supabase = await this.getSupabase()
      
      // Create auth user
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email: userData.email,
        password: userData.password || Math.random().toString(36).slice(-12),
        email_confirm: true
      })

      if (authError || !authData.user) {
        return { success: false, error: authError?.message || 'Failed to create auth user' }
      }

      // Create user record in tenant schema
      const { data: userRecord, error: userError } = await supabase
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
        await supabase.auth.admin.deleteUser(authData.user.id)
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

      const supabase = await this.getSupabase()
      const { error } = await supabase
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
      const supabase = await this.getSupabase()
      const { error } = await supabase.auth.admin.generateLink({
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
