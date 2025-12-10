'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useNotificationPreferences, NotificationPreferences } from '@/lib/hooks/use-notification-preferences'
import { useToast } from '@/app/providers'
import { 
  Bell, Mail, Smartphone, MessageSquare, Check, 
  Ticket, User, Edit, AlertTriangle, Clock, RefreshCw
} from 'lucide-react'

const EVENT_CONFIG: Record<string, { label: string; icon: JSX.Element; description: string }> = {
  ticket_created: { 
    label: 'إنشاء تذكرة جديدة', 
    icon: <Ticket className="h-4 w-4" />,
    description: 'عند إنشاء تذكرة جديدة'
  },
  ticket_assigned: { 
    label: 'إسناد تذكرة', 
    icon: <User className="h-4 w-4" />,
    description: 'عند إسناد تذكرة إليك'
  },
  ticket_updated: { 
    label: 'تحديث تذكرة', 
    icon: <Edit className="h-4 w-4" />,
    description: 'عند تحديث تذكرة'
  },
  message_received: { 
    label: 'استلام رسالة', 
    icon: <MessageSquare className="h-4 w-4" />,
    description: 'عند استلام رسالة جديدة'
  },
  sla_breach: { 
    label: 'تجاوز SLA', 
    icon: <AlertTriangle className="h-4 w-4" />,
    description: 'عند تجاوز وقت الاستجابة'
  },
  sla_warning: { 
    label: 'تحذير SLA', 
    icon: <Clock className="h-4 w-4" />,
    description: 'قبل انتهاء وقت الاستجابة'
  },
}

const CHANNEL_CONFIG: Record<string, { label: string; icon: JSX.Element; color: string }> = {
  email: { label: 'البريد', icon: <Mail className="h-4 w-4" />, color: 'text-blue-500' },
  in_app: { label: 'داخل التطبيق', icon: <Bell className="h-4 w-4" />, color: 'text-purple-500' },
  push: { label: 'إشعارات فورية', icon: <Smartphone className="h-4 w-4" />, color: 'text-green-500' },
  sms: { label: 'SMS', icon: <MessageSquare className="h-4 w-4" />, color: 'text-orange-500' },
}

const CHANNELS = ['email', 'in_app', 'push', 'sms'] as const
type Channel = typeof CHANNELS[number]

export function NotificationPreferencesForm() {
  const { preferences, loading, error, saving, updatePreferences, refresh } = useNotificationPreferences()
  const { showToast } = useToast()

  const [localPrefs, setLocalPrefs] = useState<NotificationPreferences | null>(null)
  const [hasChanges, setHasChanges] = useState(false)

  useEffect(() => {
    if (preferences) {
      setLocalPrefs(preferences)
    }
  }, [preferences])

  const handleGlobalToggle = (channel: Channel) => {
    if (!localPrefs) return

    setLocalPrefs({
      ...localPrefs,
      [channel]: !localPrefs[channel]
    })
    setHasChanges(true)
  }

  const handleEventToggle = (event: string, channel: Channel) => {
    if (!localPrefs?.events) return

    const eventKey = event as keyof typeof localPrefs.events
    const eventPrefs = localPrefs.events[eventKey]
    if (!eventPrefs) return

    setLocalPrefs({
      ...localPrefs,
      events: {
        ...localPrefs.events,
        [event]: {
          ...eventPrefs,
          [channel]: !eventPrefs[channel]
        }
      }
    })
    setHasChanges(true)
  }

  const handleSave = async () => {
    if (!localPrefs) return

    const success = await updatePreferences(localPrefs)
    
    if (success) {
      showToast('تم حفظ تفضيلات الإشعارات بنجاح', 'success')
      setHasChanges(false)
    } else {
      showToast('فشل حفظ التفضيلات. يرجى المحاولة مرة أخرى.', 'error')
    }
  }

  const handleReset = () => {
    setLocalPrefs(preferences)
    setHasChanges(false)
  }

  if (loading) {
    return (
      <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="py-12">
          <div className="flex flex-col items-center justify-center">
            <div className="relative w-12 h-12">
              <div className="absolute inset-0 rounded-full border-2 border-primary/20" />
              <div className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent animate-spin" />
            </div>
            <p className="mt-4 text-sm text-muted-foreground">جاري تحميل التفضيلات...</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card className="border-destructive/50 bg-destructive/5">
        <CardContent className="py-12 text-center">
          <div className="h-12 w-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-3">
            <AlertTriangle className="h-6 w-6 text-destructive" />
          </div>
          <p className="font-medium text-destructive">فشل تحميل التفضيلات</p>
          <Button variant="outline" onClick={refresh} className="mt-4 gap-2">
            <RefreshCw className="h-4 w-4" />
            إعادة المحاولة
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (!localPrefs) return null

  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur-sm overflow-hidden">
      {/* Header with gradient accent */}
      <div className="h-1 bg-gradient-to-r from-primary via-purple-500 to-pink-500" />
      
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Bell className="h-5 w-5 text-primary" />
          </div>
          <div>
            <CardTitle>تفضيلات الإشعارات</CardTitle>
            <CardDescription>تحكم في كيفية ومتى تتلقى الإشعارات</CardDescription>
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-8">
        {/* Global Channel Toggles */}
        <div>
          <h4 className="text-sm font-semibold mb-4 flex items-center gap-2">
            <div className="h-1.5 w-1.5 rounded-full bg-primary" />
            القنوات العامة
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {CHANNELS.map((channel) => {
              const config = CHANNEL_CONFIG[channel]
              const isEnabled = localPrefs[channel] ?? true
              
              return (
                <button
                  key={channel}
                  onClick={() => handleGlobalToggle(channel)}
                  className={`
                    group relative p-4 rounded-xl border-2 transition-all duration-200
                    ${isEnabled 
                      ? 'border-primary bg-primary/5 shadow-sm' 
                      : 'border-border hover:border-muted-foreground/30 bg-muted/30'
                    }
                  `}
                >
                  <div className="flex flex-col items-center gap-2">
                    <div className={`
                      h-10 w-10 rounded-lg flex items-center justify-center transition-colors
                      ${isEnabled ? `${config.color} bg-current/10` : 'text-muted-foreground bg-muted'}
                    `}>
                      {config.icon}
                    </div>
                    <span className={`text-sm font-medium ${isEnabled ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {config.label}
                    </span>
                  </div>
                  
                  {/* Checkmark indicator */}
                  {isEnabled && (
                    <div className="absolute top-2 right-2 h-5 w-5 rounded-full bg-primary flex items-center justify-center">
                      <Check className="h-3 w-3 text-primary-foreground" />
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Per-Event Settings */}
        {localPrefs.events && (
          <div>
            <h4 className="text-sm font-semibold mb-4 flex items-center gap-2">
              <div className="h-1.5 w-1.5 rounded-full bg-primary" />
              إعدادات كل نوع حدث
            </h4>
            <div className="space-y-3">
              {Object.entries(EVENT_CONFIG).map(([event, config]) => {
                const eventKey = event as keyof typeof localPrefs.events
                const eventPrefs = localPrefs.events?.[eventKey]
                if (!eventPrefs) return null
                
                return (
                  <div 
                    key={event} 
                    className="p-4 rounded-xl border border-border/50 bg-muted/20 hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
                          {config.icon}
                        </div>
                        <div>
                          <p className="text-sm font-medium">{config.label}</p>
                          <p className="text-xs text-muted-foreground">{config.description}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {CHANNELS.map((channel) => {
                          const channelConfig = CHANNEL_CONFIG[channel]
                          const isChannelEnabled = localPrefs[channel]
                          const isEventEnabled = eventPrefs[channel] ?? false
                          
                          return (
                            <button
                              key={channel}
                              onClick={() => handleEventToggle(event, channel)}
                              disabled={!isChannelEnabled}
                              className={`
                                h-8 w-8 rounded-lg flex items-center justify-center transition-all
                                ${!isChannelEnabled 
                                  ? 'opacity-30 cursor-not-allowed bg-muted' 
                                  : isEventEnabled
                                    ? `${channelConfig.color} bg-current/10 ring-2 ring-current/30`
                                    : 'text-muted-foreground bg-muted hover:bg-muted/80'
                                }
                              `}
                              title={channelConfig.label}
                            >
                              {channelConfig.icon}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Action Buttons */}
        {hasChanges && (
          <div className="flex justify-end gap-3 pt-4 border-t border-border/50 animate-in slide-in-from-bottom-2 fade-in">
            <Button variant="outline" onClick={handleReset}>
              إلغاء التغييرات
            </Button>
            <Button onClick={handleSave} disabled={saving} className="gap-2 min-w-[120px]">
              {saving ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  جاري الحفظ...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  حفظ التفضيلات
                </>
              )}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
