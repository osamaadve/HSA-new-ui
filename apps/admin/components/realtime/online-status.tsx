'use client'

import { useState, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { usePresence, useRealtimeStatus } from '@/lib/realtime'
import { formatRelativeTime } from '@/lib/utils'

interface OnlineUser {
  id: string
  user_id: string
  name?: string
  role?: string
  avatar_url?: string
  online_at: string
}

interface OnlineStatusProps {
  showUserList?: boolean
  maxUsers?: number
  className?: string
}

export function OnlineStatus({ showUserList = false, maxUsers = 10, className }: OnlineStatusProps) {
  const { onlineUsers, users, isConnected } = usePresence()
  const { status: connectionStatus } = useRealtimeStatus()
  
  const [expandedList, setExpandedList] = useState(false)

  if (!showUserList) {
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        <div className={`h-2 w-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
        <span className="text-sm text-muted-foreground">
          {onlineUsers} online
        </span>
      </div>
    )
  }

  const displayUsers = (users as unknown as OnlineUser[]).slice(0, expandedList ? users.length : maxUsers)
  const hiddenCount = users.length - maxUsers

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Connection Status */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className={`h-2 w-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`} />
          <span className="text-sm font-medium">
            {onlineUsers} {onlineUsers === 1 ? 'user' : 'users'} online
          </span>
        </div>
        
        <Badge 
          variant={connectionStatus === 'OPEN' ? 'success' : connectionStatus === 'CONNECTING' ? 'warning' : 'destructive'}
          size="sm"
        >
          {connectionStatus.toLowerCase()}
        </Badge>
      </div>

      {/* User List */}
      {users.length > 0 && (
        <div className="space-y-2">
          {displayUsers.map((user) => (
            <div key={user.id} className="flex items-center space-x-3 p-2 rounded-md hover:bg-gray-50 dark:hover:bg-gray-800">
              <div className="relative">
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name || 'User'}
                    className="h-8 w-8 rounded-full"
                  />
                ) : (
                  <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs font-medium">
                    {(user.name || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-green-500 border-2 border-white" />
              </div>
              
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 dark:text-white truncate">
                  {user.name || 'Unknown User'}
                </p>
                <div className="flex items-center space-x-2">
                  {user.role && (
                    <Badge variant="outline" size="sm">
                      {user.role.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                    </Badge>
                  )}
                  <span className="text-xs text-gray-500">
                    Active {formatRelativeTime(user.online_at)}
                  </span>
                </div>
              </div>
            </div>
          ))}
          
          {hiddenCount > 0 && !expandedList && (
            <button
              onClick={() => setExpandedList(true)}
              className="text-sm text-primary hover:text-primary/80 p-2 w-full text-center"
            >
              Show {hiddenCount} more users
            </button>
          )}
          
          {expandedList && users.length > maxUsers && (
            <button
              onClick={() => setExpandedList(false)}
              className="text-sm text-primary hover:text-primary/80 p-2 w-full text-center"
            >
              Show less
            </button>
          )}
        </div>
      )}
      
      {users.length === 0 && isConnected && (
        <p className="text-sm text-muted-foreground text-center py-4">
          No other users online
        </p>
      )}
    </div>
  )
}

interface UserOnlineStatusProps {
  userId: string
  showLastSeen?: boolean
  className?: string
}

export function UserOnlineStatus({ userId, showLastSeen = false, className }: UserOnlineStatusProps) {
  const { users } = usePresence()
  const [lastSeen, setLastSeen] = useState<string>()
  
  const isOnline = (users as unknown as OnlineUser[]).some((user) => user.user_id === userId)
  
  useEffect(() => {
    if (!isOnline && showLastSeen) {
      // In a real app, you'd fetch this from the API
      // For now, we'll use a placeholder
      setLastSeen('2 minutes ago')
    }
  }, [isOnline, showLastSeen])

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <div className={`h-2 w-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-gray-400'}`} />
      <span className="text-xs text-muted-foreground">
        {isOnline ? 'Online' : showLastSeen && lastSeen ? `Last seen ${lastSeen}` : 'Offline'}
      </span>
    </div>
  )
}

export default OnlineStatus
