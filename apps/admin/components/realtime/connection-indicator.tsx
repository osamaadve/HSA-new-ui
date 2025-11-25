'use client'

import { useState, useEffect } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useRealtimeStatus } from '@/lib/realtime'

interface ConnectionIndicatorProps {
  showLabel?: boolean
  className?: string
}

export function ConnectionIndicator({ showLabel = false, className }: ConnectionIndicatorProps) {
  const { status, isConnected, isConnecting } = useRealtimeStatus()
  const [lastConnected, setLastConnected] = useState<Date | null>(null)
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    if (isConnected) {
      setLastConnected(new Date())
      setRetryCount(0)
    }
  }, [isConnected])

  const getStatusConfig = () => {
    switch (status) {
      case 'OPEN':
        return {
          color: 'bg-green-500',
          variant: 'success' as const,
          label: 'Connected',
          icon: (
            <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          )
        }
      case 'CONNECTING':
        return {
          color: 'bg-yellow-500 animate-pulse',
          variant: 'warning' as const,
          label: 'Connecting...',
          icon: (
            <div className="h-3 w-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
          )
        }
      case 'CLOSED':
      default:
        return {
          color: 'bg-red-500',
          variant: 'destructive' as const,
          label: 'Disconnected',
          icon: (
            <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          )
        }
    }
  }

  const config = getStatusConfig()

  const handleRetry = () => {
    setRetryCount(prev => prev + 1)
    // Force reconnection by reloading the page
    window.location.reload()
  }

  if (!showLabel) {
    return (
      <div className={`flex items-center space-x-1 ${className}`}>
        <div className={`h-2 w-2 rounded-full ${config.color}`} />
        {!isConnected && (
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRetry}
            className="h-6 px-2 text-xs"
          >
            Retry
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <Badge variant={config.variant} className="flex items-center space-x-1">
        {config.icon}
        <span>{config.label}</span>
      </Badge>

      {!isConnected && (
        <div className="flex items-center space-x-2 text-xs text-muted-foreground">
          {lastConnected && (
            <span>
              Last: {lastConnected.toLocaleTimeString()}
            </span>
          )}
          {retryCount > 0 && (
            <span>
              Attempts: {retryCount}
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRetry}
            className="h-6 px-2 text-xs"
          >
            Reconnect
          </Button>
        </div>
      )}
    </div>
  )
}

export default ConnectionIndicator
