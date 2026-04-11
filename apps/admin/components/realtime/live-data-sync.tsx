'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRealtimeSubscription } from '@/lib/realtime'
import { RealtimePayload } from '@/lib/realtime'

interface LiveDataSyncProps<T> {
  table: string
  initialData: T[]
  children: (data: T[], isLoading: boolean, error?: string) => React.ReactNode
  filter?: string
  transformPayload?: (payload: RealtimePayload) => Partial<T> | null
  onDataChange?: (data: T[]) => void
  enabled?: boolean
}

export function LiveDataSync<T extends { id: string; created_at?: string; updated_at?: string }>({
  table,
  initialData,
  children,
  filter,
  transformPayload,
  onDataChange,
  enabled = true
}: LiveDataSyncProps<T>) {
  const [data, setData] = useState<T[]>(initialData)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string>()

  // Handle real-time updates
  const handleRealtimeUpdate = useCallback((payload: RealtimePayload) => {
    setError(undefined)

    try {
      let record: Partial<T> | null = null

      if (transformPayload) {
        record = transformPayload(payload)
        if (!record) return // Skip if transform returns null
      } else {
        record = (payload.new || payload.old) as T
      }

      if (!record?.id) return

      setData(prevData => {
        switch (payload.eventType) {
          case 'INSERT':
            // Add new record if it doesn't exist
            const exists = prevData.some(item => item.id === record!.id)
            if (!exists && payload.new) {
              const newRecord = { ...record, ...payload.new } as T
              return [newRecord, ...prevData].sort((a, b) => {
                // Sort by created_at if available
                if (a.created_at && b.created_at) {
                  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                }
                return 0
              })
            }
            return prevData

          case 'UPDATE':
            // Update existing record
            return prevData.map(item =>
              item.id === record!.id
                ? { ...item, ...payload.new } as T
                : item
            )

          case 'DELETE':
            // Remove deleted record
            return prevData.filter(item => item.id !== record!.id)

          default:
            return prevData
        }
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process real-time update')
      console.error('LiveDataSync error:', err)
    }
  }, [transformPayload])

  // Subscribe to real-time updates
  useRealtimeSubscription(
    table,
    handleRealtimeUpdate,
    {
      filter,
      enabled
    }
  )

  // Update data when initialData changes
  useEffect(() => {
    setData(initialData)
  }, [initialData])

  // Notify parent of data changes
  useEffect(() => {
    onDataChange?.(data)
  }, [data, onDataChange])

  return <>{children(data, isLoading, error)}</>
}

// Specialized components for common use cases

interface LiveTicketListProps {
  initialTickets: { id: string; [key: string]: unknown }[]
  children: (tickets: { id: string; [key: string]: unknown }[], isLoading: boolean, error?: string) => React.ReactNode
  filter?: string
  onTicketChange?: (tickets: { id: string; [key: string]: unknown }[]) => void
}

export function LiveTicketList({ 
  initialTickets, 
  children, 
  filter, 
  onTicketChange 
}: LiveTicketListProps) {
  return (
    <LiveDataSync
      table="tickets"
      initialData={initialTickets}
      filter={filter}
      onDataChange={onTicketChange}
      transformPayload={(payload) => {
        // Add any ticket-specific transformations here
        return payload.new || payload.old || null
      }}
    >
      {children}
    </LiveDataSync>
  )
}

interface LiveUserListProps {
  initialUsers: { id: string; [key: string]: unknown }[]
  children: (users: { id: string; [key: string]: unknown }[], isLoading: boolean, error?: string) => React.ReactNode
  filter?: string
  onUserChange?: (users: { id: string; [key: string]: unknown }[]) => void
}

export function LiveUserList({ 
  initialUsers, 
  children, 
  filter, 
  onUserChange 
}: LiveUserListProps) {
  return (
    <LiveDataSync
      table="users"
      initialData={initialUsers}
      filter={filter}
      onDataChange={onUserChange}
      transformPayload={(payload) => {
        const record = payload.new || payload.old
        // Filter out sensitive data for non-admin users
        if (record && payload.eventType !== 'DELETE') {
          const { settings, login_attempts, ...safeRecord } = record
          return safeRecord
        }
        return record || null
      }}
    >
      {children}
    </LiveDataSync>
  )
}

interface LiveMessageListProps {
  ticketId: string
  initialMessages: { id: string; [key: string]: unknown }[]
  children: (messages: { id: string; [key: string]: unknown }[], isLoading: boolean, error?: string) => React.ReactNode
  onNewMessage?: (message: { id: string; [key: string]: unknown }) => void
}

export function LiveMessageList({ 
  ticketId, 
  initialMessages, 
  children, 
  onNewMessage 
}: LiveMessageListProps) {
  return (
    <LiveDataSync
      table="ticket_messages"
      initialData={initialMessages}
      filter={`ticket_id=eq.${ticketId}`}
      onDataChange={(messages) => {
        // Notify about new messages
        if (messages.length > initialMessages.length) {
          const newMessage = messages[0]
          if (new Date(newMessage.created_at as string).getTime() > new Date().getTime() - 5000) {
            onNewMessage?.(newMessage)
          }
        }
      }}
      transformPayload={(payload) => {
        return payload.new || payload.old || null
      }}
    >
      {children}
    </LiveDataSync>
  )
}

// Hook for managing live data with manual refresh capability
export function useLiveData<T extends { id: string }>(
  table: string,
  initialData: T[],
  filter?: string
) {
  const [data, setData] = useState<T[]>(initialData)
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())
  const [updateCount, setUpdateCount] = useState(0)

  const handleUpdate = useCallback((payload: RealtimePayload) => {
    const record = payload.new || payload.old
    if (!record?.id) return

    setData(prevData => {
      let newData = prevData

      switch (payload.eventType) {
        case 'INSERT':
          if (payload.new && !prevData.some(item => item.id === record.id)) {
            newData = [payload.new as T, ...prevData]
          }
          break

        case 'UPDATE':
          if (payload.new) {
            newData = prevData.map(item =>
              item.id === record.id ? { ...item, ...payload.new } as T : item
            )
          }
          break

        case 'DELETE':
          newData = prevData.filter(item => item.id !== record.id)
          break
      }

      return newData
    })

    setLastUpdated(new Date())
    setUpdateCount(prev => prev + 1)
  }, [])

  useRealtimeSubscription(table, handleUpdate, { filter })

  const refresh = useCallback(() => {
    setLastUpdated(new Date())
  }, [])

  return {
    data,
    lastUpdated,
    updateCount,
    refresh
  }
}

export default LiveDataSync
