import { createSupabaseClient } from './supabase'

// Base API configuration
const API_BASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const MAX_RETRY_ATTEMPTS = 3
const RETRY_DELAY = 1000

// API Response types
export interface PaginationMeta {
  total?: number
  page?: number
  limit?: number
  hasMore?: boolean
  totalPages?: number
}

export interface ApiResponse<T = any> {
  data?: T
  error?: string
  message?: string
  meta?: PaginationMeta
}

// Phase 3: Tenant Admin API Response format (from Next.js API routes)
export interface TenantAdminResponse<T = any> {
  success: boolean
  data?: T
  id?: string  // For POST create operations
  error?: string
  details?: string | string[]
  total?: number  // For paginated lists
}

// Helper to handle tenant admin API responses
export async function fetchTenantAdmin<T>(
  url: string,
  options?: RequestInit
): Promise<{ data: T | null; error: string | null }> {
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    })

    const result: TenantAdminResponse<T> = await response.json()

    if (!response.ok) {
      return {
        data: null,
        error: result.error || `Request failed with status ${response.status}`,
      }
    }

    if (!result.success) {
      return {
        data: null,
        error: result.error || 'Operation failed',
      }
    }

    return {
      data: result.data ?? (result.id ? ({ id: result.id } as T) : null),
      error: null,
    }
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Network error',
    }
  }
}

// Phase 3: Tenant Admin API endpoints
export const tenantAdminApi = {
  // Districts
  districts: {
    list: (tenantId: string, params?: { active_only?: boolean }) => {
      const searchParams = new URLSearchParams()
      if (params?.active_only) searchParams.set('active_only', 'true')
      return fetchTenantAdmin<any[]>(
        `/api/admin/tenants/${tenantId}/districts?${searchParams}`
      )
    },
    get: (tenantId: string, districtId: string) =>
      fetchTenantAdmin<any>(`/api/admin/tenants/${tenantId}/districts/${districtId}`),
    create: (tenantId: string, data: any) =>
      fetchTenantAdmin<{ id: string }>(`/api/admin/tenants/${tenantId}/districts`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (tenantId: string, districtId: string, data: any) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/districts/${districtId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (tenantId: string, districtId: string) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/districts/${districtId}`, {
        method: 'DELETE',
      }),
  },

  // Services
  services: {
    list: (tenantId: string, params?: { active_only?: boolean; section_code?: string }) => {
      const searchParams = new URLSearchParams()
      if (params?.active_only) searchParams.set('active_only', 'true')
      if (params?.section_code) searchParams.set('section_code', params.section_code)
      return fetchTenantAdmin<any[]>(
        `/api/admin/tenants/${tenantId}/services?${searchParams}`
      )
    },
    get: (tenantId: string, serviceId: string) =>
      fetchTenantAdmin<any>(`/api/admin/tenants/${tenantId}/services/${serviceId}`),
    create: (tenantId: string, data: any) =>
      fetchTenantAdmin<{ id: string }>(`/api/admin/tenants/${tenantId}/services`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (tenantId: string, serviceId: string, data: any) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/services/${serviceId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (tenantId: string, serviceId: string) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/services/${serviceId}`, {
        method: 'DELETE',
      }),
    generateArticle: (tenantId: string, serviceId: string) =>
      fetchTenantAdmin<{ article_id: string }>(`/api/admin/tenants/${tenantId}/services/${serviceId}/generate-article`, {
        method: 'POST',
      }),
  },

  // Categories (with SLA fields)
  categories: {
    list: (tenantId: string) =>
      fetchTenantAdmin<any[]>(`/api/admin/tenants/${tenantId}/categories`),
    get: (tenantId: string, categoryId: string) =>
      fetchTenantAdmin<any>(`/api/admin/tenants/${tenantId}/categories/${categoryId}`),
    create: (tenantId: string, data: any) =>
      fetchTenantAdmin<{ id: string }>(`/api/admin/tenants/${tenantId}/categories`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (tenantId: string, categoryId: string, data: any) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/categories/${categoryId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    delete: (tenantId: string, categoryId: string) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/categories/${categoryId}`, {
        method: 'DELETE',
      }),
  },

  // Users (with district support)
  users: {
    list: (tenantId: string, params?: { search?: string; role?: string; status?: string; limit?: number; offset?: number }) => {
      const searchParams = new URLSearchParams()
      if (params?.search) searchParams.set('search', params.search)
      if (params?.role) searchParams.set('role', params.role)
      if (params?.status) searchParams.set('status', params.status)
      if (params?.limit) searchParams.set('limit', params.limit.toString())
      if (params?.offset) searchParams.set('offset', params.offset.toString())
      return fetchTenantAdmin<any[]>(`/api/admin/tenants/${tenantId}/users?${searchParams}`)
    },
    get: (tenantId: string, userId: string) =>
      fetchTenantAdmin<any>(`/api/admin/tenants/${tenantId}/users/${userId}`),
    create: (tenantId: string, data: any) =>
      fetchTenantAdmin<{ id: string }>(`/api/admin/tenants/${tenantId}/users`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (tenantId: string, userId: string, data: any) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },

  // Tickets (with district/service support)
  tickets: {
    list: (tenantId: string, params?: { search?: string; status?: string; source?: string; limit?: number; offset?: number }) => {
      const searchParams = new URLSearchParams()
      if (params?.search) searchParams.set('search', params.search)
      if (params?.status) searchParams.set('status', params.status)
      if (params?.source) searchParams.set('source', params.source)
      if (params?.limit) searchParams.set('limit', params.limit.toString())
      if (params?.offset) searchParams.set('offset', params.offset.toString())
      return fetchTenantAdmin<any[]>(`/api/admin/tenants/${tenantId}/tickets?${searchParams}`)
    },
    get: (tenantId: string, ticketId: string) =>
      fetchTenantAdmin<any>(`/api/admin/tenants/${tenantId}/tickets/${ticketId}`),
    create: (tenantId: string, data: any) =>
      fetchTenantAdmin<{ id: string }>(`/api/admin/tenants/${tenantId}/tickets`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (tenantId: string, ticketId: string, data: any) =>
      fetchTenantAdmin<void>(`/api/admin/tenants/${tenantId}/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
  },
}

export interface GenericStringError {
  message: string
}

export interface PaginationParams {
  page?: number
  limit?: number
  offset?: number
}

export interface FilterParams {
  search?: string
  status?: string | string[]
  priority?: string | string[]
  category?: string | string[]
  assignee?: string | string[]
  team?: string | string[]
  dateFrom?: string
  dateTo?: string
  tags?: string[]
  [key: string]: any
}

export interface SortParams {
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export type QueryParams = PaginationParams & FilterParams & SortParams

// Singleton Supabase client for ApiClient
let apiClientSupabase: ReturnType<typeof createSupabaseClient> | null = null

function getApiClientSupabase() {
  if (!apiClientSupabase) {
    apiClientSupabase = createSupabaseClient()
  }
  return apiClientSupabase
}

// Base API Client Class
export class ApiClient {
  private supabase = getApiClientSupabase() // Use singleton Supabase client

  /**
   * Handle API request with retry logic
   * @param operation - The async operation to execute
   * @param retryCount - Current retry count (passed as parameter to avoid concurrent request interference)
   */
  private async handleRequest<T>(
    operation: () => Promise<{ data: T | null; error: any }>,
    retryCount = 0
  ): Promise<ApiResponse<T>> {
    try {
      const result = await operation()

      if (result.error) {
        // Retry logic with count passed as parameter (fixes concurrent request bug)
        if (retryCount < MAX_RETRY_ATTEMPTS && this.shouldRetry(result.error)) {
          await this.delay(RETRY_DELAY * (retryCount + 1))
          return this.handleRequest(operation, retryCount + 1)
        }

        return {
          error: result.error.message || 'An error occurred',
          data: undefined
        }
      }

      return {
        data: result.data ?? undefined,
        message: 'Success'
      }
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : 'Unknown error occurred'
      }
    }
  }

  private shouldRetry(error: any): boolean {
    // Retry on network errors, timeouts, or server errors
    return error?.code === 'PGRST301' || // Connection error
      error?.code === 'PGRST116' || // Timeout
      (error?.status >= 500 && error?.status < 600) // Server errors
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  // Generic CRUD operations
  async create<T>(table: string, data: Partial<T>): Promise<ApiResponse<T>> {
    return this.handleRequest(async () => {
      return await this.supabase
        .from(table)
        .insert(data)
        .select()
        .single()
    })
  }

  async getById<T>(table: string, id: string, select?: string): Promise<ApiResponse<T>> {
    return this.handleRequest(async () => {
      return await this.supabase
        .from(table)
        .select(select || '*')
        .eq('id', id)
        .single()
    })
  }

  async update<T>(table: string, id: string, data: Partial<T>): Promise<ApiResponse<T>> {
    return this.handleRequest(async () => {
      return await this.supabase
        .from(table)
        .update(data)
        .eq('id', id)
        .select()
        .single()
    })
  }

  async delete(table: string, id: string): Promise<ApiResponse<void>> {
    const result = await this.handleRequest(async () => {
      return await this.supabase
        .from(table)
        .delete()
        .eq('id', id)
    })
    return {
      ...result,
      data: undefined
    }
  }

  async list<T>(
    table: string,
    params: QueryParams = {},
    select?: string
  ): Promise<ApiResponse<T[]>> {
    const {
      page = 1,
      limit = 50,
      search,
      sortBy = 'created_at',
      sortOrder = 'desc',
      ...filters
    } = params

    const offset = (page - 1) * limit

    return this.handleRequest<T[]>(async () => {
      let query = this.supabase
        .from(table)
        .select(select || '*', { count: 'exact' })

      // Apply filters
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          if (Array.isArray(value)) {
            query = query.in(key, value)
          } else {
            query = query.eq(key, value)
          }
        }
      })

      // Apply search
      if (search) {
        // This would need to be customized per table
        // For now, searching in common text fields
        query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%,name.ilike.%${search}%`)
      }

      // Apply sorting
      query = query.order(sortBy, { ascending: sortOrder === 'asc' })

      // Apply pagination
      query = query.range(offset, offset + limit - 1)

      const result = await query

      return {
        data: result.data as T[] | null,
        error: result.error
      }
    })
  }

  // Bulk operations
  async bulkCreate<T>(table: string, data: Partial<T>[]): Promise<ApiResponse<T[]>> {
    return this.handleRequest(async () => {
      return await this.supabase
        .from(table)
        .insert(data)
        .select()
    })
  }

  async bulkUpdate<T>(table: string, updates: { id: string; data: Partial<T> }[]): Promise<ApiResponse<T[]>> {
    const results = await Promise.all(
      updates.map(({ id, data }) => this.update(table, id, data))
    )

    const successful = results.filter(r => !r.error).map(r => r.data)
    const errors = results.filter(r => r.error).map(r => r.error)

    return {
      data: successful as T[],
      error: errors.length > 0 ? errors.join(', ') : undefined,
      message: `Updated ${successful.length}/${updates.length} records`
    }
  }

  async bulkDelete(table: string, ids: string[]): Promise<ApiResponse<void>> {
    const result = await this.handleRequest(async () => {
      return await this.supabase
        .from(table)
        .delete()
        .in('id', ids)
    })
    return {
      ...result,
      data: undefined
    }
  }

  // File upload operations
  async uploadFile(
    bucket: string,
    path: string,
    file: File,
    options?: {
      upsert?: boolean
      metadata?: Record<string, string>
      onProgress?: (progress: number) => void
    }
  ): Promise<ApiResponse<{ path: string; url: string }>> {
    return this.handleRequest(async () => {
      const { data, error } = await this.supabase.storage
        .from(bucket)
        .upload(path, file, {
          upsert: options?.upsert || false,
          metadata: options?.metadata
        })

      if (error) return { data: null, error }

      // Get public URL
      const { data: urlData } = this.supabase.storage
        .from(bucket)
        .getPublicUrl(data.path)

      return {
        data: {
          path: data.path,
          url: urlData.publicUrl
        },
        error: null
      }
    })
  }

  async deleteFile(bucket: string, path: string): Promise<ApiResponse<void>> {
    const result = await this.handleRequest(async () => {
      return await this.supabase.storage
        .from(bucket)
        .remove([path])
    })
    return {
      ...result,
      data: undefined
    }
  }

  async listFiles(
    bucket: string,
    path?: string,
    options?: {
      limit?: number
      offset?: number
      sortBy?: 'name' | 'updated_at' | 'created_at'
    }
  ): Promise<ApiResponse<any[]>> {
    return this.handleRequest(async () => {
      return await this.supabase.storage
        .from(bucket)
        .list(path, {
          limit: options?.limit || 100,
          offset: options?.offset || 0,
          sortBy: { column: options?.sortBy || 'created_at', order: 'desc' }
        })
    })
  }

  // Advanced query operations
  async executeRpc<T>(
    functionName: string,
    params?: Record<string, any>
  ): Promise<ApiResponse<T>> {
    return this.handleRequest(async () => {
      return await this.supabase.rpc(functionName, params)
    })
  }

  async search<T>(
    table: string,
    searchTerm: string,
    searchFields: string[],
    params: QueryParams = {}
  ): Promise<ApiResponse<T[]>> {
    const { page = 1, limit = 50, sortBy = 'created_at', sortOrder = 'desc' } = params
    const offset = (page - 1) * limit

    return this.handleRequest(async () => {
      let query = this.supabase
        .from(table)
        .select('*', { count: 'exact' })

      // Build search conditions
      const searchConditions = searchFields
        .map(field => `${field}.ilike.%${searchTerm}%`)
        .join(',')

      query = query.or(searchConditions)

      // Apply sorting and pagination
      query = query
        .order(sortBy, { ascending: sortOrder === 'asc' })
        .range(offset, offset + limit - 1)

      return await query
    })
  }

  // Subscription for real-time updates
  subscribeToChanges(
    table: string,
    callback: (payload: any) => void,
    filter?: string
  ) {
    let channel = this.supabase
      .channel(`${table}-changes`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public', // This would be dynamic based on tenant
        table: table,
        filter: filter
      }, callback)

    return channel.subscribe()
  }

  // Utility methods
  async checkConnection(): Promise<boolean> {
    try {
      const { error } = await this.supabase.from('tenants').select('id').limit(1)
      return !error
    } catch {
      return false
    }
  }

  async getStats(table: string): Promise<ApiResponse<{ count: number }>> {
    return this.handleRequest(async () => {
      const { count, error } = await this.supabase
        .from(table)
        .select('*', { count: 'exact', head: true })

      return { data: { count: count || 0 }, error }
    })
  }
}

// Singleton instance
let apiClientInstance: ApiClient | null = null

export function getApiClient(): ApiClient {
  if (!apiClientInstance) {
    apiClientInstance = new ApiClient()
  }
  return apiClientInstance
}

// Convenience functions for common operations
export const api = {
  // Tickets API
  tickets: {
    list: (params?: QueryParams) => getApiClient().list('tickets', params, `
      id, ticket_number, title, description, status, source, tags, 
      created_at, updated_at, assigned_at, sla_deadline,
      priority:ticket_priorities(id, name, level, color, sla_hours),
      category:ticket_categories(id, name, color),
      assignee:users!tickets_assignee_id_fkey(id, name, email, avatar_url),
      customer:users!tickets_customer_id_fkey(id, name, email, avatar_url),
      team:teams(id, name)
    `),

    getById: (id: string) => getApiClient().getById('tickets', id, `
      *, 
      priority:ticket_priorities(*),
      category:ticket_categories(*),
      assignee:users!tickets_assignee_id_fkey(*),
      customer:users!tickets_customer_id_fkey(*),
      team:teams(*)
    `),

    create: (data: any) => getApiClient().create('tickets', data),
    update: (id: string, data: any) => getApiClient().update('tickets', id, data),
    delete: (id: string) => getApiClient().delete('tickets', id),

    assign: (ticketId: string, assigneeId: string) =>
      getApiClient().executeRpc('auto_assign_ticket', {
        ticket_id: ticketId,
        assignee_id: assigneeId
      }),

    getMessages: (ticketId: string, params?: QueryParams) =>
      getApiClient().list('ticket_messages', {
        ...params,
        ticket_id: ticketId
      }, `
        *, 
        user:users(id, name, email, avatar_url, role)
      `),

    addMessage: (data: any) => getApiClient().create('ticket_messages', data),

    search: (searchTerm: string, params?: QueryParams) =>
      getApiClient().search('tickets', searchTerm, ['title', 'description', 'ticket_number'], params)
  },

  // Users API
  users: {
    list: (params?: QueryParams) => getApiClient().list('users', params, `
      id, name, email, role, status, avatar_url, phone, last_login, created_at,
      team:teams(id, name)
    `),

    getById: (id: string) => getApiClient().getById('users', id, `
      *, 
      team:teams(*)
    `),

    create: (data: any) => getApiClient().create('users', data),
    update: (id: string, data: any) => getApiClient().update('users', id, data),
    delete: (id: string) => getApiClient().delete('users', id),

    search: (searchTerm: string, params?: QueryParams) =>
      getApiClient().search('users', searchTerm, ['name', 'email'], params)
  },

  // Teams API
  teams: {
    list: (params?: QueryParams) => getApiClient().list('teams', params, `
      id, name, description, settings, is_active, created_at,
      members:users(count)
    `),

    getById: (id: string) => getApiClient().getById('teams', id, `
      *,
      members:users(id, name, email, role, status)
    `),

    create: (data: any) => getApiClient().create('teams', data),
    update: (id: string, data: any) => getApiClient().update('teams', id, data),
    delete: (id: string) => getApiClient().delete('teams', id)
  },

  // Files API
  files: {
    upload: (bucket: string, path: string, file: File, options?: any) =>
      getApiClient().uploadFile(bucket, path, file, options),

    delete: (bucket: string, path: string) =>
      getApiClient().deleteFile(bucket, path),

    list: (bucket: string, path?: string, options?: any) =>
      getApiClient().listFiles(bucket, path, options)
  },

  // Analytics API
  analytics: {
    // Legacy RPC calls (kept for backward compatibility)
    getTicketStats: () => getApiClient().executeRpc('get_ticket_statistics'),
    getUserStats: () => getApiClient().executeRpc('get_user_statistics'),
    getSLAStats: () => getApiClient().executeRpc('get_sla_statistics'),
    getPerformanceMetrics: (timeframe?: string) =>
      getApiClient().executeRpc('get_performance_metrics', { timeframe }),

    // New API endpoints
    getTicketAnalytics: async (params?: { start_date?: string; end_date?: string; tenant_id?: string }) => {
      const searchParams = new URLSearchParams()
      if (params?.start_date) searchParams.set('start_date', params.start_date)
      if (params?.end_date) searchParams.set('end_date', params.end_date)
      if (params?.tenant_id) searchParams.set('tenant_id', params.tenant_id)

      const response = await fetch(`/api/analytics/tickets?${searchParams.toString()}`)
      return response.json()
    },

    getTimeSeries: async (params: {
      metric: string;
      interval?: string;
      start_date?: string;
      end_date?: string;
      tenant_id?: string
    }) => {
      const searchParams = new URLSearchParams()
      searchParams.set('metric', params.metric)
      if (params.interval) searchParams.set('interval', params.interval)
      if (params.start_date) searchParams.set('start_date', params.start_date)
      if (params.end_date) searchParams.set('end_date', params.end_date)
      if (params.tenant_id) searchParams.set('tenant_id', params.tenant_id)

      const response = await fetch(`/api/analytics/time-series?${searchParams.toString()}`)
      return response.json()
    },

    getAgentPerformance: async (params?: { start_date?: string; end_date?: string; tenant_id?: string }) => {
      const searchParams = new URLSearchParams()
      if (params?.start_date) searchParams.set('start_date', params.start_date)
      if (params?.end_date) searchParams.set('end_date', params.end_date)
      if (params?.tenant_id) searchParams.set('tenant_id', params.tenant_id)

      const response = await fetch(`/api/analytics/agents?${searchParams.toString()}`)
      return response.json()
    },

    exportReport: async (params: {
      report_type: 'tickets' | 'agents' | 'sla' | 'satisfaction' | 'category_matrix';
      format?: 'csv' | 'json';
      start_date?: string;
      end_date?: string;
      tenant_id?: string;
    }) => {
      const response = await fetch('/api/analytics/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params)
      })

      // If CSV, return blob for download
      if (params.format === 'csv') {
        const blob = await response.blob()
        return { success: true, data: blob }
      }

      return response.json()
    },

    // Dashboard stats (using new RPC functions)
    getManagerDashboard: (tenantId: string) =>
      getApiClient().executeRpc('get_manager_dashboard_stats', { p_tenant_id: tenantId }),

    getAgentDashboard: (tenantId: string, agentId: string) =>
      getApiClient().executeRpc('get_agent_dashboard_stats', { p_tenant_id: tenantId, p_agent_id: agentId }),

    getTeamPerformance: (tenantId: string, daysBack?: number) =>
      getApiClient().executeRpc('get_team_performance', { p_tenant_id: tenantId, p_days_back: daysBack || 7 }),

    getCategoryMatrix: (tenantId: string, daysBack?: number) =>
      getApiClient().executeRpc('get_category_priority_matrix', { p_tenant_id: tenantId, p_days_back: daysBack || 30 }),

    getSLACompliance: async (params?: { start_date?: string; end_date?: string; tenant_id?: string }) => {
      const tenantId = params?.tenant_id
      if (!tenantId) return { error: 'Tenant ID required' }
      return getApiClient().executeRpc('get_sla_compliance_report', {
        p_tenant_id: tenantId,
        p_start_date: params?.start_date,
        p_end_date: params?.end_date
      })
    }
  },

  // System API
  system: {
    getHealth: () => getApiClient().executeRpc('get_system_health'),
    validateDeployment: () => getApiClient().executeRpc('validate_deployment'),
    getTenantStats: (tenantId?: string) =>
      getApiClient().executeRpc('get_tenant_health', { tenant_id_input: tenantId })
  }
}

export default api
