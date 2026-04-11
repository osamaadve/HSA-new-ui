// Real-time components export barrel file
export { default as LiveDataSync, LiveTicketList, LiveUserList, LiveMessageList, useLiveData } from './live-data-sync'
export { NotificationCenter } from './notification-center'
export { OnlineStatus, UserOnlineStatus } from './online-status'
export { ActivityFeed } from './activity-feed'
export { ConnectionIndicator } from './connection-indicator'

// Re-export realtime hooks and utilities
export { 
  useRealtime, 
  useRealtimeSubscription, 
  usePresence, 
  useRealtimeStatus,
  createRealtimeManager,
  type RealtimeChannel,
  type RealtimeSubscription,
  type RealtimeEvent,
  type RealtimePayload
} from '@/lib/realtime'
