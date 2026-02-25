'use client'

import { useState, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useRealtimeSubscription } from '@/lib/realtime'
import { formatRelativeTime } from '@/lib/utils'

interface ActivityItem {
  id: string
  action: string
  table_name: string
  record_id?: string
  user_id?: string
  user_name?: string
  user_role?: string
  changes?: Record<string, unknown>
  created_at: string
}

interface ActivityFeedProps {
  maxItems?: number
  filter?: string
  showUserInfo?: boolean
  className?: string
}

export function ActivityFeed({ 
  maxItems = 20, 
  filter, 
  showUserInfo = true,
  className 
}: ActivityFeedProps) {
  const [activities, setActivities] = useState<ActivityItem[]>([])
  const [loading, setLoading] = useState(true)

  // Load initial activities
  useEffect(() => {
    const loadActivities = async () => {
      try {
        // In a real app, you'd fetch from your audit_logs API
        // For now, we'll start with an empty array
        setActivities([])
      } catch (error) {
        console.error('Failed to load activities:', error)
      } finally {
        setLoading(false)
      }
    }

    loadActivities()
  }, [])

  // Subscribe to new audit log entries
  useRealtimeSubscription(
    'audit_logs',
    (payload) => {
      if (payload.eventType === 'INSERT' && payload.new) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rec = payload.new as Record<string, any>
        const newActivity: ActivityItem = {
          id: rec.id,
          action: rec.action,
          table_name: rec.table_name,
          record_id: rec.record_id,
          changes: rec.changes,
          created_at: rec.created_at,
          // These would come from a JOIN in a real implementation
          user_name: rec.changes?.user_name || 'System',
          user_role: rec.changes?.user_role || 'system'
        }

        setActivities(prev => [newActivity, ...prev.slice(0, maxItems - 1)])
      }
    },
    {
      filter,
      enabled: true
    }
  )

  const getActionIcon = (action: string, tableName: string) => {
    const key = `${action}_${tableName}`.toLowerCase()
    
    const icons: Record<string, React.ReactNode> = {
      'insert_tickets': (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
        </svg>
      ),
      'update_tickets': (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      ),
      'delete_tickets': (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      ),
      'insert_users': (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
      'update_users': (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
        </svg>
      ),
      'insert_ticket_messages': (
        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      )
    }

    return icons[key] || (
      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    )
  }

  const getActionColor = (action: string) => {
    const colors = {
      INSERT: 'text-green-600',
      UPDATE: 'text-blue-600',
      DELETE: 'text-red-600',
      SYSTEM: 'text-purple-600'
    }

    return colors[action as keyof typeof colors] || 'text-gray-600'
  }

  const getActivityDescription = (activity: ActivityItem) => {
    const { action, table_name, changes, user_name } = activity
    
    switch (`${action}_${table_name}`) {
      case 'INSERT_tickets':
        return `${user_name} created a new ticket`
      case 'UPDATE_tickets':
        const status = changes?.status
        if (status) {
          return `${user_name} changed ticket status to ${status}`
        }
        return `${user_name} updated a ticket`
      case 'DELETE_tickets':
        return `${user_name} deleted a ticket`
      case 'INSERT_users':
        return `${user_name} created a new user account`
      case 'UPDATE_users':
        return `${user_name} updated user profile`
      case 'INSERT_ticket_messages':
        return `${user_name} added a message to ticket`
      case 'SYSTEM_notifications':
        return 'System sent notifications'
      default:
        return `${user_name} performed ${action.toLowerCase()} on ${table_name.replace('_', ' ')}`
    }
  }

  if (loading) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle className="text-base">Recent Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4 text-sm text-muted-foreground">
            Loading activities...
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="text-base">Recent Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <div className="text-center py-4 text-sm text-muted-foreground">
            No recent activity
          </div>
        ) : (
          <div className="space-y-3">
            {activities.map((activity) => (
              <div key={activity.id} className="flex items-start space-x-3 p-2 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800">
                <div className={`mt-0.5 ${getActionColor(activity.action)}`}>
                  {getActionIcon(activity.action, activity.table_name)}
                </div>
                
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 dark:text-white">
                    {getActivityDescription(activity)}
                  </p>
                  
                  <div className="flex items-center space-x-2 mt-1">
                    <Badge variant="outline" size="sm">
                      {activity.action}
                    </Badge>
                    
                    {showUserInfo && activity.user_role && (
                      <Badge variant="secondary" size="sm">
                        {activity.user_role.replace('_', ' ')}
                      </Badge>
                    )}
                    
                    <span className="text-xs text-gray-500">
                      {formatRelativeTime(activity.created_at)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default ActivityFeed
