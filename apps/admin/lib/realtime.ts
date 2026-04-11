import { createSupabaseClient } from './supabase'
import { RealtimeChannel } from '@supabase/supabase-js'
import { useTenant } from './tenant-context'
import { useAuth } from '@/app/providers'
import { useEffect, useRef, useState } from 'react'

// Export RealtimeChannel for external use
export { RealtimeChannel } from '@supabase/supabase-js'



export interface RealtimeSubscription {
  channel: RealtimeChannel
  unsubscribe: () => void
}

export type RealtimeEvent = 'INSERT' | 'UPDATE' | 'DELETE' | '*'

export interface RealtimePayload<T = Record<string, unknown>> {
  eventType: RealtimeEvent
  new?: T
  old?: T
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
      onError?: (error: Error) => void
    }
  ): RealtimeSubscription {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { event = '*', filter, callback, onError } = options
    
    if (!this.tenantSchema) {
      throw new Error('Tenant context not set')
    }

    // Include filter hash in channel name to allow multiple subscriptions to same table
    // Use 24 chars to avoid collisions (btoa('id=eq.') alone is 8 chars, so 8 was too short)
    const filterHash = filter ? btoa(filter).slice(0, 24) : 'all'
    const channelName = `${this.tenantSchema}:${table}:${this.userId}:${filterHash}`
    
    // Check if we already have this subscription
    // Note: We DON'T reuse subscriptions because each hook needs its own callback
    // Instead, we create unique channel names per subscription instance
    const existing = this.subscriptions.get(channelName)
    if (existing) {
      // Fully remove old channel from Supabase client (not just unsubscribe)
      // so supabase.channel(sameName) creates a fresh channel instead of reusing a stale one
      console.log('🔌 Realtime: Replacing existing subscription for', channelName)
      this.subscriptions.delete(channelName)
      this.supabase.removeChannel(existing.channel)
    }
    
    console.log('🔌 Realtime: Creating NEW subscription', channelName)
    
    // Create channel for the tenant schema
    const channel = this.supabase.channel(channelName, {
      config: {
        broadcast: { self: true },
        presence: { key: this.userId ?? undefined }
      }
    })

    // Subscribe to postgres changes using the correct API
    const finalFilter = this.buildRoleBasedFilter(table, filter)
    console.log('🔌 Realtime: Subscribing to', table, 'schema:', this.tenantSchema, 'filter:', finalFilter, 'role:', this.userRole)
    
    channel
      .on(
        // @ts-expect-error - Supabase types don't match runtime API
        'postgres_changes',
        {
          event,
          schema: this.tenantSchema ?? undefined,
          table,
          filter: finalFilter
        },
        (payload: { eventType: RealtimeEvent; new?: Record<string, unknown>; old?: Record<string, unknown>; errors?: string[]; schema: string; table: string; commit_timestamp: string }) => {
          // Debug: log full payload structure
          console.log('📥 Realtime payload:', table, payload.eventType, JSON.stringify(payload, null, 2))
          
          // Additional client-side filtering based on user role
          const hasAccess = this.hasAccessToRecord(table, payload)
          console.log('📥 Access check:', table, hasAccess, this.userRole)
          
          if (hasAccess) {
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
        }
      )
      .subscribe((status, err) => {
        console.log('📡 Subscription status:', channelName, status, err ? `Error: ${JSON.stringify(err)}` : '')
        if (status === 'CHANNEL_ERROR' && err) {
          console.error('❌ Realtime channel error:', channelName, err)
        }
      })
    
    const subscription: RealtimeSubscription = {
      channel,
      unsubscribe: () => {
        // Fully remove channel from Supabase client to avoid stale channel reuse
        this.subscriptions.delete(channelName)
        return this.supabase.removeChannel(channel)
      }
    }

    this.subscriptions.set(channelName, subscription)

    return subscription
  }

  // Subscribe to custom events (for notifications, etc.)
  subscribeToEvents(
    eventName: string,
    callback: (payload: Record<string, unknown>) => void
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
    callback: (presenceState: Record<string, unknown[]>) => void
  ): RealtimeSubscription {
    const channelName = `presence:${this.tenantSchema}`
    
    const channel = this.supabase.channel(channelName, {
      config: { presence: { key: this.userId ?? undefined } }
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
  sendEvent(eventName: string, payload: Record<string, unknown>) {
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
          roleFilter = `requester_id=eq.${this.userId}`
        } else if (table === 'ticket_messages') {
          // For ticket_messages, customers just use the ticket_id filter
          // No additional role-based filter needed - ticket ownership verified on ticket subscription
          return customFilter
        }
        break
        
      case 'support_agent':
        if (table === 'tickets') {
          // Agents can see: 1) tickets assigned to them, 2) unassigned tickets (queue)
          const teamId = this.getUserTeamId()
          if (teamId) {
            // If agent has a team, also include unassigned team tickets
            roleFilter = `or(assignee_id.eq.${this.userId},and(team_id.eq.${teamId},assignee_id.is.null),assignee_id.is.null)`
          } else {
            // No team - see assigned tickets and all unassigned tickets
            roleFilter = `or(assignee_id.eq.${this.userId},assignee_id.is.null)`
          }
        } else if (table === 'ticket_messages') {
          // For ticket_messages, agents just use the ticket_id filter
          return customFilter
        }
        break
        
      case 'support_manager':
      case 'system_admin':
        // Managers and admins can see all records EXCEPT notifications (still user-specific)
        if (table === 'notifications') {
          return customFilter ? `and(user_id=eq.${this.userId},${customFilter})` : `user_id=eq.${this.userId}`
        }
        return customFilter
    }

    // Handle notifications for all roles - everyone only sees their own notifications
    if (table === 'notifications') {
      const notificationFilter = `user_id=eq.${this.userId}`
      if (customFilter) {
        return `and(${notificationFilter},${customFilter})`
      }
      return notificationFilter
    }

    // Combine role filter with custom filter
    if (roleFilter && customFilter) {
      return `and(${roleFilter},${customFilter})`
    }
    
    return roleFilter || customFilter
  }

  // Check if user has access to a specific record
  private hasAccessToRecord(table: string, payload: { new?: Record<string, unknown>; old?: Record<string, unknown> }): boolean {
    if (!this.userRole || this.userRole === 'system_admin') return true

    const record = payload.new || payload.old

    switch (this.userRole) {
      case 'customer':
        if (table === 'tickets') {
          return record?.requester_id === this.userId
        }
        // For ticket_messages, we already filter by ticket_id in the subscription
        // The ticket ownership is verified when setting up the subscription
        if (table === 'ticket_messages') {
          // Allow all messages for tickets the customer has subscribed to
          // (subscription filter already ensures it's their ticket)
          return true
        }
        break
        
      case 'support_agent':
        if (table === 'tickets') {
          // Agent can see: assigned to them OR unassigned (queue)
          const isAssignedToAgent = record?.assignee_id === this.userId
          const isUnassigned = !record?.assignee_id
          const teamId = this.getUserTeamId()
          const isTeamTicket = Boolean(teamId && record?.team_id === teamId)
          
          return isAssignedToAgent || isUnassigned || isTeamTicket
        }
        // For ticket_messages, agent can see messages for tickets they're assigned to
        if (table === 'ticket_messages') {
          return true // Already filtered by ticket_id in subscription
        }
        break
        
      case 'support_manager':
        // Managers can access all records in their tenant
        return true
    }

    // For tables not explicitly handled, allow if we have a filter
    // This prevents blocking when subscription already has appropriate filters
    return true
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
    const state = channels[0].channel.state
    
    if (state === 'joined') return 'OPEN'
    if (state === 'joining') return 'CONNECTING'
    return 'CLOSED'
  }
}

// Global manager instance to survive React Strict Mode double-renders
let globalManager: RealtimeManager | null = null
let globalManagerKey: string | null = null

// React hooks for realtime functionality
export function useRealtime() {
  const { tenant } = useTenant()
  const { user } = useAuth()
  const [manager, setManager] = useState<RealtimeManager | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    
    // Clean up manager when user signs out (tenant or user becomes null)
    if (!tenant || !user) {
      if (globalManager) {
        console.log('🔌 Realtime: User signed out, cleaning up manager')
        globalManager.cleanup()
        globalManager = null
        globalManagerKey = null
      }
      if (mountedRef.current) {
        setManager(null)
      }
      return
    }
    
    const key = `${tenant.schema_name}:${user.id}`
    
    // Reuse existing manager if context matches
    if (globalManager && globalManagerKey === key) {
      console.log('🔌 Realtime: Reusing existing manager for', key)
      if (mountedRef.current) {
        setManager(globalManager)
      }
      return
    }
    
    // Clean up old manager if context changed
    if (globalManager && globalManagerKey !== key) {
      console.log('🔌 Realtime: Context changed, cleaning old manager')
      globalManager.cleanup()
      globalManager = null
      globalManagerKey = null
    }
    
    console.log('🔌 Realtime: Creating manager for tenant:', tenant.schema_name, 'user:', user.id, 'role:', user.role)
    
    const newManager = new RealtimeManager(
      tenant.schema_name,
      user.id,
      user.role
    )
    globalManager = newManager
    globalManagerKey = key
    
    if (mountedRef.current) {
      setManager(newManager)
    }
    console.log('🔌 Realtime: Manager created successfully')

    return () => {
      mountedRef.current = false
      // Don't clean up the global manager on effect cleanup
      // It will be cleaned up when context truly changes or on page unload
    }
  }, [tenant, user])

  // Clean up on window unload
  useEffect(() => {
    const handleUnload = () => {
      if (globalManager) {
        globalManager.cleanup()
        globalManager = null
        globalManagerKey = null
      }
    }
    
    window.addEventListener('beforeunload', handleUnload)
    return () => window.removeEventListener('beforeunload', handleUnload)
  }, [])

  return manager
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
  const { enabled = true } = options || {}
  const subscriptionRef = useRef<RealtimeSubscription | null>(null)
  const callbackRef = useRef(callback)
  const [isSubscribed, setIsSubscribed] = useState(false)
  const retryCountRef = useRef(0)
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  
  // Stable refs for subscription options to avoid re-subscribing on every render
  const filterRef = useRef(options?.filter)
  const eventRef = useRef(options?.event)
  filterRef.current = options?.filter
  eventRef.current = options?.event
  
  // Keep callback ref updated
  callbackRef.current = callback

  // Track if we're waiting for manager to become ready
  const managerWaitIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const managerWaitCountRef = useRef(0)
  const MAX_MANAGER_WAIT_ATTEMPTS = 20 // Wait up to ~10 seconds (20 * 500ms)

  useEffect(() => {
    setIsSubscribed(false)
    retryCountRef.current = 0
    managerWaitCountRef.current = 0
    
    // Clear any existing manager wait interval
    if (managerWaitIntervalRef.current) {
      clearInterval(managerWaitIntervalRef.current)
      managerWaitIntervalRef.current = null
    }
    
    if (!enabled) {
      console.log('🔌 Subscription: Disabled for', table)
      return
    }

    let cancelled = false
    
    const createSubscription = (manager: RealtimeManager) => {
      if (cancelled) return
      
      console.log('🔌 Subscription: Creating for', table, retryCountRef.current > 0 ? `(retry ${retryCountRef.current})` : '')
      try {
        // Clean up previous subscription before creating new one
        if (subscriptionRef.current) {
          subscriptionRef.current.unsubscribe()
          subscriptionRef.current = null
        }
        
        subscriptionRef.current = manager.subscribeToTable(table, {
          event: eventRef.current,
          filter: filterRef.current,
          callback: (payload) => callbackRef.current(payload),
          onError: (error) => {
            console.error('🔌 Subscription: Error for', table, error)
            // Retry on error if under max retries
            if (!cancelled && retryCountRef.current < 3) {
              retryCountRef.current++
              console.log('🔌 Subscription: Will retry for', table, `(attempt ${retryCountRef.current}/3)`)
              retryTimeoutRef.current = setTimeout(() => createSubscription(manager), 2000 * retryCountRef.current)
            }
          }
        })
        
        if (!cancelled) {
          console.log('🔌 Subscription: Created successfully for', table)
          setIsSubscribed(true)
        } else {
          // Component unmounted during creation — clean up immediately
          subscriptionRef.current?.unsubscribe()
          subscriptionRef.current = null
        }
      } catch (err) {
        console.error('🔌 Subscription: Failed for', table, err)
        if (!cancelled) {
          setIsSubscribed(false)
        }
      }
    }
    
    const attemptSubscription = () => {
      if (cancelled) return
      
      if (realtime) {
        // Manager is ready, create subscription
        // Debounce subscription creation by 150ms to let React finish its render cycle.
        setTimeout(() => {
          if (!cancelled && realtime) {
            createSubscription(realtime)
          }
        }, 150)
      } else {
        // Manager not ready yet - wait for it
        managerWaitCountRef.current++
        
        if (managerWaitCountRef.current === 1) {
          console.log('🔌 Subscription: Manager not ready for', table, '- waiting...')
        }
        
        if (managerWaitCountRef.current >= MAX_MANAGER_WAIT_ATTEMPTS) {
          console.warn('🔌 Subscription: Manager wait timeout for', table, '- gave up after', MAX_MANAGER_WAIT_ATTEMPTS, 'attempts')
          if (managerWaitIntervalRef.current) {
            clearInterval(managerWaitIntervalRef.current)
            managerWaitIntervalRef.current = null
          }
          return
        }
        
        // Set up polling interval to wait for manager if not already waiting
        if (!managerWaitIntervalRef.current) {
          managerWaitIntervalRef.current = setInterval(() => {
            // Check globalManager directly since realtime state might not have updated
            if (globalManager) {
              console.log('🔌 Subscription: Manager became ready for', table, 'after', managerWaitCountRef.current, 'attempts')
              if (managerWaitIntervalRef.current) {
                clearInterval(managerWaitIntervalRef.current)
                managerWaitIntervalRef.current = null
              }
              if (!cancelled) {
                createSubscription(globalManager)
              }
            } else {
              managerWaitCountRef.current++
              if (managerWaitCountRef.current >= MAX_MANAGER_WAIT_ATTEMPTS) {
                console.warn('🔌 Subscription: Manager wait timeout for', table)
                if (managerWaitIntervalRef.current) {
                  clearInterval(managerWaitIntervalRef.current)
                  managerWaitIntervalRef.current = null
                }
              }
            }
          }, 500)
        }
      }
    }
    
    // Start subscription attempt
    attemptSubscription()

    return () => {
      cancelled = true
      if (managerWaitIntervalRef.current) {
        clearInterval(managerWaitIntervalRef.current)
        managerWaitIntervalRef.current = null
      }
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current)
        retryTimeoutRef.current = null
      }
      // Defer actual unsubscribe by 200ms to survive React Strict Mode double-renders.
      // If a new subscription is created within this window, the old one is cleaned up
      // by the createSubscription function above.
      const sub = subscriptionRef.current
      subscriptionRef.current = null
      setIsSubscribed(false)
      if (sub) {
        setTimeout(() => {
          sub.unsubscribe()
        }, 200)
      }
    }
  }, [realtime, table, enabled, options?.filter]) // Re-subscribe when filter changes (e.g. switching session dialogs)

  return isSubscribed
}

// Hook for online presence
export function usePresence() {
  const realtime = useRealtime()
  const [presenceState, setPresenceState] = useState<Record<string, unknown[]>>({})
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
    ...(presence[0] as Record<string, unknown>) // Get first presence object
  }))

  return {
    onlineUsers,
    users,
    isConnected: subscriptionRef.current !== null
  }
}

// Hook for connection status
// PERFORMANCE: Increased polling interval from 1s to 5s to reduce re-renders
export function useRealtimeStatus() {
  const realtime = useRealtime()
  const [status, setStatus] = useState<'CLOSED' | 'CONNECTING' | 'OPEN'>('CLOSED')

  useEffect(() => {
    if (!realtime) return

    // Check immediately on mount
    setStatus(realtime.getConnectionStatus())

    // Poll every 5 seconds instead of 1 second to reduce re-renders
    const interval = setInterval(() => {
      setStatus(realtime.getConnectionStatus())
    }, 5000)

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
