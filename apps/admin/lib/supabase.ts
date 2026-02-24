import { createClientComponentClient, createServerComponentClient, createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { createClient } from '@supabase/supabase-js'

// Singleton client instance - shared across all modules to prevent duplicate token refresh
let clientInstance: ReturnType<typeof createClientComponentClient> | null = null

// Client-side Supabase client (singleton pattern)
export const createSupabaseClient = () => {
  if (typeof window === 'undefined') {
    // Server-side: always create new instance (no singleton needed)
    return createClientComponentClient()
  }
  
  // Client-side: use cached singleton to prevent multiple token refresh calls
  if (!clientInstance) {
    clientInstance = createClientComponentClient()
  }
  return clientInstance
}

// Get the singleton client (alias for clarity)
export const getSupabaseClient = createSupabaseClient

// Server-side Supabase client
export const createSupabaseServerClient = async () => {
  // Dynamic import to avoid importing next/headers at module level
  const { cookies } = await import('next/headers')
  const cookieStore = cookies()
  // @ts-expect-error - cookies() type mismatch between Next.js 14 and @supabase/auth-helpers-nextjs
  return createServerComponentClient({ cookies: () => cookieStore })
}

// Admin client for privileged operations
export const createSupabaseAdminClient = () => {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
  
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })
}

// Route handler client wrapper - handles Next.js 14 async cookies() compatibility
// Must be called from API routes only (server-side)
export const createSupabaseRouteHandlerClient = () => {
  // Dynamic require to avoid bundling next/headers in client components
  // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
  const { cookies } = require('next/headers')
  return createRouteHandlerClient({ cookies })
}

// Database types
export interface Database {
  public: {
    Tables: {
      tenants: {
        Row: {
          id: string
          name: string
          subdomain: string
          schema_name: string
          mode: 'single' | 'multi'
          status: 'active' | 'suspended' | 'archived'
          limits: Record<string, unknown>
          subscription_tier: 'basic' | 'professional' | 'enterprise'
          settings: Record<string, unknown>
          features: Record<string, unknown>
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          subdomain: string
          schema_name: string
          mode?: 'single' | 'multi'
          status?: 'active' | 'suspended' | 'archived'
          limits?: Record<string, unknown>
          subscription_tier?: 'basic' | 'professional' | 'enterprise'
          settings?: Record<string, unknown>
          features?: Record<string, unknown>
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          subdomain?: string
          schema_name?: string
          mode?: 'single' | 'multi'
          status?: 'active' | 'suspended' | 'archived'
          limits?: Record<string, unknown>
          subscription_tier?: 'basic' | 'professional' | 'enterprise'
          settings?: Record<string, unknown>
          features?: Record<string, unknown>
          created_at?: string
          updated_at?: string
        }
      }
      audit_logs: {
        Row: {
          id: string
          tenant_id: string
          schema_name: string
          action: string
          table_name: string
          record_id: string | null
          changes: Record<string, unknown>
          user_id: string | null
          ip_address: string | null
          user_agent: string | null
          created_at: string
        }
        Insert: {
          id?: string
          tenant_id: string
          schema_name: string
          action: string
          table_name: string
          record_id?: string | null
          changes?: Record<string, unknown>
          user_id?: string | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          tenant_id?: string
          schema_name?: string
          action?: string
          table_name?: string
          record_id?: string | null
          changes?: Record<string, unknown>
          user_id?: string | null
          ip_address?: string | null
          user_agent?: string | null
          created_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_tenant: {
        Args: {
          tenant_name: string
          subdomain_input: string
          tenant_mode?: string
          subscription_tier_input?: string
        }
        Returns: {
          tenant_id: string
          schema_name: string
          success: boolean
          message: string
        }[]
      }
      set_tenant_context: {
        Args: {
          tenant_schema_name: string
        }
        Returns: void
      }
      get_tenant_by_subdomain: {
        Args: {
          subdomain_input: string
        }
        Returns: {
          tenant_id: string
          tenant_name: string
          schema_name: string
          status: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
  }
}

// Tenant schema types (will be dynamically set based on tenant context)
export interface TenantTables {
  users: {
    Row: {
      id: string
      email: string
      name: string | null
      role: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
      status: 'active' | 'inactive' | 'suspended'
      team_id: string | null
      password_hash: string | null
      avatar_url: string | null
      phone: string | null
      settings: Record<string, unknown>
      last_login: string | null
      login_attempts: number
      locked_until: string | null
      created_at: string
      updated_at: string
    }
    Insert: {
      id?: string
      email: string
      name?: string | null
      role?: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
      status?: 'active' | 'inactive' | 'suspended'
      team_id?: string | null
      password_hash?: string | null
      avatar_url?: string | null
      phone?: string | null
      settings?: Record<string, unknown>
      last_login?: string | null
      login_attempts?: number
      locked_until?: string | null
      created_at?: string
      updated_at?: string
    }
    Update: {
      id?: string
      email?: string
      name?: string | null
      role?: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
      status?: 'active' | 'inactive' | 'suspended'
      team_id?: string | null
      password_hash?: string | null
      avatar_url?: string | null
      phone?: string | null
      settings?: Record<string, unknown>
      last_login?: string | null
      login_attempts?: number
      locked_until?: string | null
      created_at?: string
      updated_at?: string
    }
  }
  tickets: {
    Row: {
      id: string
      ticket_number: string | null
      title: string
      description: string | null
      status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
      priority_id: string
      category_id: string
      assignee_id: string | null
      team_id: string | null
      customer_id: string
      source: 'web' | 'email' | 'api' | 'chat' | 'phone'
      metadata: Record<string, unknown>
      tags: string[]
      created_at: string
      updated_at: string
      assigned_at: string | null
      first_response_at: string | null
      resolved_at: string | null
      closed_at: string | null
      sla_deadline: string | null
    }
  }
  teams: {
    Row: {
      id: string
      name: string
      description: string | null
      settings: Record<string, unknown>
      is_active: boolean
      created_at: string
      updated_at: string
    }
  }
  ticket_priorities: {
    Row: {
      id: string
      name: string
      level: number
      color: string | null
      sla_hours: number | null
      is_default: boolean
      created_at: string
    }
  }
  ticket_categories: {
    Row: {
      id: string
      name: string
      description: string | null
      color: string | null
      parent_id: string | null
      is_active: boolean
      created_at: string
    }
  }
}

// Helper functions for common database operations
export class SupabaseHelper {
  constructor(private client: ReturnType<typeof createSupabaseClient>) {}

  // Set tenant context for the session
  async setTenantContext(schemaName: string) {
    const { error } = await this.client.rpc('set_tenant_context', {
      tenant_schema_name: schemaName
    })
    
    if (error) {
      console.error('Failed to set tenant context:', error)
      throw new Error(`Failed to set tenant context: ${error.message}`)
    }
  }

  // Get tenant by subdomain
  async getTenantBySubdomain(subdomain: string) {
    const { data, error } = await this.client.rpc('get_tenant_by_subdomain', {
      subdomain_input: subdomain
    })

    if (error) {
      console.error('Failed to get tenant:', error)
      return null
    }

    return data?.[0] || null
  }

  // Create audit log entry
  async createAuditLog(entry: {
    tenant_id: string
    schema_name: string
    action: string
    table_name: string
    record_id?: string
    changes?: Record<string, unknown>
    user_id?: string
    ip_address?: string
    user_agent?: string
  }) {
    const { error } = await this.client
      .from('audit_logs')
      .insert(entry)

    if (error) {
      console.error('Failed to create audit log:', error)
    }
  }

  // Get current user with role information
  async getCurrentUser() {
    const { data: { user } } = await this.client.auth.getUser()
    
    if (!user) return null

    const { data: userData, error } = await this.client
      .from('users')
      .select('*')
      .eq('id', user.id)
      .single()

    if (error) {
      console.error('Failed to get user data:', error)
      return null
    }

    return userData
  }

  // Check if user has permission for action
  async checkPermission(userId: string, action: string, resource?: string) {
    const userData = await this.getCurrentUser()
    
    if (!userData) return false

    // System admins can do everything
    if (userData.role === 'system_admin') return true

    // Role-based permissions
    const permissions = {
      support_manager: [
        'tickets.read',
        'tickets.write', 
        'tickets.delete',
        'users.read',
        'users.write',
        'teams.read',
        'teams.write',
        'analytics.read'
      ],
      support_agent: [
        'tickets.read',
        'tickets.write',
        'users.read'
      ],
      customer: [
        'tickets.read', // Only own tickets
        'tickets.write' // Only own tickets
      ]
    }

    const userPermissions = permissions[userData.role as keyof typeof permissions] || []
    const fullAction = resource ? `${resource}.${action}` : action

    return userPermissions.includes(fullAction)
  }
}

// Export configured helper
export const createSupabaseHelper = (client?: ReturnType<typeof createSupabaseClient>) => {
  const supabaseClient = client || createSupabaseClient()
  return new SupabaseHelper(supabaseClient)
}
