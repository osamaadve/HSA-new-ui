'use client'

import { useState, useEffect } from 'react'
import { Bell, X, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function NotificationPermissionBanner() {
  const [showBanner, setShowBanner] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission>('default')

  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      setPermission(Notification.permission)
      
      // Show banner if permission is not determined and user hasn't dismissed
      if (Notification.permission === 'default') {
        const dismissed = localStorage.getItem('notification-banner-dismissed')
        if (!dismissed) {
          // Delay showing to avoid flash
          setTimeout(() => setShowBanner(true), 2000)
        }
      }
    }
  }, [])

  const handleRequestPermission = async () => {
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      if (result !== 'default') {
        setShowBanner(false)
      }
    } catch (error) {
      console.error('Failed to request notification permission:', error)
    }
  }

  const handleDismiss = () => {
    setShowBanner(false)
    localStorage.setItem('notification-banner-dismissed', 'true')
  }

  if (!showBanner || permission !== 'default') {
    return null
  }

  return (
    <div className="fixed bottom-6 end-6 z-50 max-w-sm 
      animate-in slide-in-from-bottom-6 fade-in duration-500">
      
      {/* Glassmorphism card */}
      <div className="relative overflow-hidden rounded-2xl 
        bg-gradient-to-br from-card/95 via-card/90 to-card/95
        backdrop-blur-xl border border-border/50
        shadow-elevated shadow-black/10
        dark:shadow-black/30">
        
        {/* Gradient accent line */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-primary via-primary/50 to-primary/20" />
        
        {/* Decorative blur circles */}
        <div className="absolute -top-10 -end-10 h-32 w-32 rounded-full bg-primary/10 blur-2xl" />
        <div className="absolute -bottom-10 -start-10 h-24 w-24 rounded-full bg-primary/10 blur-2xl" />
        
        <div className="relative p-5">
          <div className="flex items-start gap-4">
            {/* Animated icon container */}
            <div className="relative flex-shrink-0">
              <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-primary to-primary/60 
                flex items-center justify-center shadow-card-soft shadow-primary/25">
                <Bell className="h-6 w-6 text-primary-foreground" />
              </div>
              <div className="absolute -top-1 -end-1 h-5 w-5 rounded-full 
                bg-gradient-to-br from-primary/80 to-primary/40
                flex items-center justify-center shadow-card-soft animate-bounce"
                style={{ animationDuration: '2s' }}>
                <Sparkles className="h-3 w-3 text-primary-foreground" />
              </div>
            </div>
            
            <div className="flex-1 min-w-0">
              <h4 className="text-base font-semibold text-foreground">
                تفعيل الإشعارات
              </h4>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                احصل على إشعارات فورية للتحديثات الهامة مثل التذاكر الجديدة والرسائل
              </p>
              
              <div className="flex gap-2 mt-4">
                <Button 
                  size="sm" 
                  onClick={handleRequestPermission}
                  className="bg-gradient-to-r from-primary to-primary/80 hover:opacity-90 
                    shadow-card-soft shadow-primary/25 gap-2"
                >
                  <Bell className="h-4 w-4" />
                  تفعيل الآن
                </Button>
                <Button 
                  size="sm" 
                  variant="ghost" 
                  onClick={handleDismiss}
                  className="text-muted-foreground hover:text-foreground"
                >
                  لاحقاً
                </Button>
              </div>
            </div>
            
            {/* Close button */}
            <button
              onClick={handleDismiss}
              className="h-8 w-8 rounded-lg flex items-center justify-center
                text-muted-foreground hover:text-foreground hover:bg-muted
                transition-colors"
              aria-label="إغلاق"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
