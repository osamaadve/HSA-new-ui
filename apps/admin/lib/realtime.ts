import { createSupabaseClient } from './supabase'
import { useTenant } from './tenant-context'
import { useAuth } from '@/app/providers'
import { useEffect, useRef, useState } from 'react'

export interface RealtimeChannel {
  id: string
  name: string
  subscribe: () => Promise<'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED'>
  unsubscribe: () => Promise<'UNSUBSCRIBED'>
  on: (event: string, callback: (payload: any) => void) => RealtimeChannel
  send: (event: string, payload: any) => void
}

export interface RealtimeSubscription {
  channel: RealtimeChannel
  unsubscribe: () => void
}

export type RealtimeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*'

export interface RealtimePayload {
  eventType: RealtimeEvent
  new?: Record<string, any>
  old?: Record<string, any>
  errors?: string[]
  schema: string
  table: string
  commit_timestamp: string
}

export class RealtimeManager {
  private supabase = createSupabaseClient()
  private subscriptions = new Map<string, RealtimeSubscription>()
  private tenantSchema: string | null = null
  private userId: string | null = null
  private userRole: string | null = null

  constructor(tenantSchema?: string, userId?: string, userRole?: string) {
    this.tenantSchema = tenantSchema || null
    this.userId = userId || null
    this.userRole = userRole || null
  }

  // Set tenant context for all subscriptions
  setContext(tenantSchema: string, userId: string, userRole: string) {
    this.tenantSchema = tenantSchema
    this.userId = userId
    this.userRole = userRole
  }

  // Subscribe to table changes with role-based filtering
  subscribeToTable(
    table: string,
    options: {
      event?: RealtimeEvent
      filter?: string
      callback: (payload: RealtimePayload) => void
      onError?: (error: any) => void
    }
  ): RealtimeSubscription {
    const { event = '*', filter, callback, onError } = options
    
    if (!this.tenantSchema) {
      throw new Error('Tenant context not set')
    }

    const channelName = `${this.tenantSchema}:${table}:${this.userId}`
    
    // Create channel for the tenant schema
    const channel = this.supabase.channel(channelName, {
      config: {
        broadcast: { self: true },
        presence: { key: this.userId }
      }
    })

    // Subscribe to postgres changes
    channel.on('postgres_changes', {
      event,
      schema: this.tenantSchema,
      table,
      filter: this.buildRoleBasedFilter(table, filter)
    }, (payload: any) => {
      // Additional client-side filtering based on user role
      if (this.hasAccessToRecord(table, payload)) {
        callback({
          eventType: payload.eventType,
          new: payload.new,
          old: payload.old,
          errors: payload.errors,
          schema: payload.schema,
          table: payload.table,
          commit_timestamp: payload.commit_timestamp
        })
      }
    })

    // Handle channel errors
    channel.on('system', { event: 'error' }, (error) => {
      console.error(`Realtime error on ${channelName}:`, error)
      onError?.(error)
    })

    // Subscribe to the channel
    const subscriptionPromise = channel.subscribe()
    
    const subscription: RealtimeSubscription = {
      channel,
      unsubscribe: () => {
        this.subscriptions.delete(channelName)
        return channel.unsubscribe()
      }
    }

    this.subscriptions.set(channelName, subscription)

    return subscription
  }

  // Subscribe to custom events (for notifications, etc.)
  subscribeToEvents(
    eventName: string,
    callback: (payload: any) => void
  ): RealtimeSubscription {
    const channelName = `events:${this.tenantSchema}:${this.userId}`
    
    const channel = this.supabase.channel(channelName)
    
    channel.on('broadcast', { event: eventName }, (payload) => {
      callback(payload)
    })

    const subscription: RealtimeSubscription = {
      channel,
      unsubscribe: () => {
        this.subscriptions.delete(channelName)
        return channel.unsubscribe()
      }
    }

    this.subscriptions.set(channelName, subscription)
    channel.subscribe()

    return subscription
  }

  // Subscribe to presence (online users)
  subscribeToPresence(
    callback: (presenceState: Record<string, any>) => void
  ): RealtimeSubscription {
    const channelName = `presence:${this.tenantSchema}`
    
    const channel = this.supabase.channel(channelName, {
      config: { presence: { key: this.userId } }
    })

    // Track user presence
    channel.on('presence', { event: 'sync' }, () => {
      const presenceState = channel.presenceState()
      callback(presenceState)
    })

    channel.on('presence', { event: 'join' }, ({ key, newPresences }) => {
      console.log('User joined:', key, newPresences)
    })

    channel.on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
      console.log('User left:', key, leftPresences)
    })

    // Join the presence
    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({
          user_id: this.userId,
          online_at: new Date().toISOString(),
          user_role: this.userRole
        })
      }
    })

    const subscription: RealtimeSubscription = {
      channel,
      unsubscribe: () => {
        this.subscriptions.delete(channelName)
        return channel.unsubscribe()
      }
    }

    this.subscriptions.set(channelName, subscription)

    return subscription
  }

  // Send real-time event
  sendEvent(eventName: string, payload: any) {
    const channelName = `events:${this.tenantSchema}:broadcast`
    
    const channel = this.supabase.channel(channelName)
    channel.subscribe()
    
    channel.send({
      type: 'broadcast',
      event: eventName,
      payload
    })
  }

  // Build role-based filter for postgres changes
  private buildRoleBasedFilter(table: string, customFilter?: string): string | undefined {
    if (!this.userId || !this.userRole) return customFilter

    let roleFilter = ''

    switch (this.userRole) {
      case 'customer':
        if (table === 'tickets') {
          roleFilter = `customer_id=eq.${this.userId}`
        } else if (table === 'ticket_messages') {
          // Would need to join with tickets, simplified here
          roleFilter = customFilter || ''
        }
        break
        
      case 'support_agent':
        if (table === 'tickets') {
          roleFilter = `or(assignee_id.eq.${this.userId},and(team_id.eq.${this.getUserTeamId()},assignee_id.is.null))`
        }
        break
        
      case 'support_manager':
      case 'system_admin':
        // Managers and admins can see all records
        roleFilter = customFilter || ''
        break
    }

    // Combine role filter with custom filter
    if (roleFilter && customFilter) {
      return `and(${roleFilter},${customFilter})`
    }
    
    return roleFilter || customFilter
  }

  // Check if user has access to a specific record
  private hasAccessToRecord(table: string, payload: any): boolean {
    if (!this.userRole || this.userRole === 'system_admin') return true

    const record = payload.new || payload.old

    switch (this.userRole) {
      case 'customer':
        if (table === 'tickets') {
          return record?.customer_id === this.userId
        }
        break
        
      case 'support_agent':
        if (table === 'tickets') {
          return record?.assignee_id === this.userId || 
                 (record?.team_id === this.getUserTeamId() && !record?.assignee_id)
        }
        break
        
      case 'support_manager':
        // Managers can access all records in their tenant
        return true
    }

    return false
  }

  private getUserTeamId(): string | null {
    // This would be set from the auth context
    // For now, return null - would need to be passed in constructor
    return null
  }

  // Cleanup all subscriptions
  cleanup() {
    const unsubscribePromises = Array.from(this.subscriptions.values()).map(
      subscription => subscription.unsubscribe()
    )
    
    this.subscriptions.clear()
    return Promise.all(unsubscribePromises)
  }

  // Get connection status
  getConnectionStatus(): 'CLOSED' | 'CONNECTING' | 'OPEN' {
    const channels = Array.from(this.subscriptions.values())
    if (channels.length === 0) return 'CLOSED'
    
    // Check first channel status as representative
    return channels[0].channel.state
  }
}

// React hooks for realtime functionality
export function useRealtime() {
  const { tenant } = useTenant()
  const { user } = useAuth()
  const managerRef = useRef<RealtimeManager | null>(null)

  useEffect(() => {
    if (tenant && user) {
      if (!managerRef.current) {
        managerRef.current = new RealtimeManager(
          tenant.schema_name,
          user.id,
          user.role
        )
      } else {
        managerRef.current.setContext(tenant.schema_name, user.id, user.role)
      }
    }

    return () => {
      if (managerRef.current) {
        managerRef.current.cleanup()
        managerRef.current = null
      }
    }
  }, [tenant, user])

  return managerRef.current
}

// Hook for subscribing to table changes
export function useRealtimeSubscription(
  table: string,
  callback: (payload: RealtimePayload) => void,
  options?: {
    event?: RealtimeEvent
    filter?: string
    enabled?: boolean
  }
) {
  const realtime = useRealtime()
  const { enabled = true, ...subscriptionOptions } = options || {}
  const subscriptionRef = useRef<RealtimeSubscription | null>(null)

  useEffect(() => {
    if (!realtime || !enabled) return

    subscriptionRef.current = realtime.subscribeToTable(table, {
      ...subscriptionOptions,
      callback
    })

    return () => {
      subscriptionRef.current?.unsubscribe()
      subscriptionRef.current = null
    }
  }, [realtime, table, enabled, callback])

  return subscriptionRef.current
}

// Hook for online presence
export function usePresence() {
  const realtime = useRealtime()
  const [presenceState, setPresenceState] = useState<Record<string, any>>({})
  const subscriptionRef = useRef<RealtimeSubscription | null>(null)

  useEffect(() => {
    if (!realtime) return

    subscriptionRef.current = realtime.subscribeToPresence(setPresenceState)

    return () => {
      subscriptionRef.current?.unsubscribe()
      subscriptionRef.current = null
    }
  }, [realtime])

  const onlineUsers = Object.keys(presenceState).length
  const users = Object.entries(presenceState).map(([key, presence]) => ({
    id: key,
    ...presence[0] // Get first presence object
  }))

  return {
    onlineUsers,
    users,
    isConnected: subscriptionRef.current !== null
  }
}

// Hook for connection status
export function useRealtimeStatus() {
  const realtime = useRealtime()
  const [status, setStatus] = useState<'CLOSED' | 'CONNECTING' | 'OPEN'>('CLOSED')

  useEffect(() => {
    if (!realtime) return

    const interval = setInterval(() => {
      setStatus(realtime.getConnectionStatus())
    }, 1000)

    return () => clearInterval(interval)
  }, [realtime])

  return {
    status,
    isConnected: status === 'OPEN',
    isConnecting: status === 'CONNECTING'
  }
}

// Utility function to create realtime manager instance
export function createRealtimeManager(
  tenantSchema: string,
  userId: string,
  userRole: string
): RealtimeManager {
  return new RealtimeManager(tenantSchema, userId, userRole)
}

export default RealtimeManager
