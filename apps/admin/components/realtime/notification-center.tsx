'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useNotifications } from '@/lib/hooks/use-notifications'
import { formatRelativeTime } from '@/lib/utils'
import { 
  X, Bell, CheckCheck, Plus, User, Edit3, MessageSquare, 
  AlertTriangle, Clock, Settings, Sparkles 
} from 'lucide-react'

interface NotificationCenterProps {
  onClose?: () => void
}

export function NotificationCenter({ onClose }: NotificationCenterProps) {
  const router = useRouter()
  const {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead
  } = useNotifications({ limit: 50 })

  // Request notification permission on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission()
      }
    }
  }, [])

  const getNotificationIcon = (type: string) => {
    const iconClasses = "h-5 w-5"
    const icons: Record<string, JSX.Element> = {
      ticket_created: <Plus className={iconClasses} />,
      ticket_assigned: <User className={iconClasses} />,
      ticket_updated: <Edit3 className={iconClasses} />,
      ticket_status_changed: <Sparkles className={iconClasses} />,
      message_received: <MessageSquare className={iconClasses} />,
      priority_changed: <AlertTriangle className={iconClasses} />,
      sla_breach: <AlertTriangle className={iconClasses} />,
      sla_warning: <Clock className={iconClasses} />,
      system: <Settings className={iconClasses} />
    }

    return icons[type] || icons.system
  }

  const getPriorityStyles = (priority: string) => {
    const styles: Record<string, { bg: string; text: string; border: string; glow: string }> = {
      low: { 
        bg: 'bg-green-500/10', 
        text: 'text-green-600 dark:text-green-400', 
        border: 'border-green-500/20',
        glow: ''
      },
      medium: { 
        bg: 'bg-yellow-500/10', 
        text: 'text-yellow-600 dark:text-yellow-400', 
        border: 'border-yellow-500/20',
        glow: ''
      },
      high: { 
        bg: 'bg-orange-500/10', 
        text: 'text-orange-600 dark:text-orange-400', 
        border: 'border-orange-500/20',
        glow: 'shadow-orange-500/20'
      },
      urgent: { 
        bg: 'bg-red-500/10', 
        text: 'text-red-600 dark:text-red-400', 
        border: 'border-red-500/20',
        glow: 'shadow-red-500/30 shadow-lg'
      }
    }

    return styles[priority] || styles.medium
  }

  const handleNotificationClick = async (notification: typeof notifications[0]) => {
    // Mark as read
    if (!notification.is_read) {
      await markAsRead(notification.id)
    }

    // Navigate to related item
    if (notification.data?.ticket_id) {
      router.push(`/tickets/${notification.data.ticket_id}`)
      onClose?.()
    }
  }

  return (
    <Card className="w-[400px] max-h-[600px] shadow-2xl border border-border/50 
      backdrop-blur-xl bg-card/95 
      animate-in slide-in-from-top-2 fade-in duration-300
      rounded-xl overflow-hidden">
      
      {/* Header with gradient accent */}
      <CardHeader className="relative pb-3 border-b bg-gradient-to-r from-primary/5 via-transparent to-primary/5">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Bell className="h-4 w-4 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold">الإشعارات</CardTitle>
              {unreadCount > 0 && (
                <p className="text-xs text-muted-foreground">
                  {unreadCount} غير مقروءة
                </p>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-1">
            {unreadCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={markAllAsRead}
                className="text-xs h-8 px-2 hover:bg-primary/10 text-primary"
              >
                <CheckCheck className="h-3.5 w-3.5 ml-1" />
                تحديد الكل كمقروء
              </Button>
            )}
            {onClose && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="h-8 w-8 hover:bg-destructive/10 hover:text-destructive"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0 max-h-[480px] overflow-y-auto scrollbar-thin">
        {loading ? (
          <div className="p-12 text-center">
            <div className="relative mx-auto w-12 h-12">
              <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
              <div className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
            <p className="mt-4 text-sm text-muted-foreground">جاري التحميل...</p>
          </div>
        ) : error ? (
          <div className="p-12 text-center">
            <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-3">
              <AlertTriangle className="h-6 w-6 text-destructive" />
            </div>
            <p className="text-sm font-medium text-destructive">فشل تحميل الإشعارات</p>
            <p className="text-xs mt-1 text-muted-foreground">{error}</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-12 text-center">
            <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
              <Bell className="h-8 w-8 text-muted-foreground/50" />
            </div>
            <p className="text-sm font-medium text-muted-foreground">لا توجد إشعارات</p>
            <p className="text-xs mt-1 text-muted-foreground/70">ستظهر الإشعارات الجديدة هنا</p>
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {notifications.map((notification, index) => {
              const priorityStyles = getPriorityStyles(notification.priority)
              
              return (
                <div
                  key={notification.id}
                  className={`group p-4 cursor-pointer transition-all duration-200 
                    hover:bg-accent/50 relative
                    ${!notification.is_read ? 'bg-primary/[0.03]' : ''}
                    animate-in slide-in-from-right-5 fade-in`}
                  style={{ animationDelay: `${Math.min(index * 30, 300)}ms` }}
                  onClick={() => handleNotificationClick(notification)}
                >
                  {/* Unread indicator line */}
                  {!notification.is_read && (
                    <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary rounded-r" />
                  )}
                  
                  <div className="flex gap-3">
                    {/* Icon with priority-colored background */}
                    <div className={`
                      h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0
                      ${priorityStyles.bg} ${priorityStyles.text} ${priorityStyles.glow}
                      transition-transform group-hover:scale-105
                    `}>
                      {getNotificationIcon(notification.type)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className={`text-sm font-medium leading-tight
                          ${!notification.is_read ? 'text-foreground' : 'text-muted-foreground'}
                        `}>
                          {notification.title}
                        </p>
                        {!notification.is_read && (
                          <span className="h-2 w-2 rounded-full bg-primary flex-shrink-0 mt-1.5 animate-pulse" />
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {notification.content}
                      </p>

                      <div className="flex items-center justify-between pt-1">
                        <Badge
                          variant={notification.priority === 'urgent' ? 'destructive' : 'secondary'}
                          className={`text-[10px] px-2 py-0 h-5 font-medium
                            ${notification.priority === 'urgent' ? 'animate-pulse' : ''}
                          `}
                        >
                          {notification.priority === 'urgent' ? 'عاجل' : 
                           notification.priority === 'high' ? 'مرتفع' :
                           notification.priority === 'medium' ? 'متوسط' : 'منخفض'}
                        </Badge>

                        <span className="text-[11px] text-muted-foreground/70">
                          {formatRelativeTime(notification.created_at)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
      
      {/* Footer gradient line */}
      <div className="h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent" />
    </Card>
  )
}
