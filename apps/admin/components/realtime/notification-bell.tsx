'use client'

import { useState } from 'react'
import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NotificationCenter } from './notification-center'
import { useNotifications } from '@/lib/hooks/use-notifications'

export function NotificationBell() {
    const [isOpen, setIsOpen] = useState(false)
    const { unreadCount } = useNotifications({ limit: 50 })

    return (
        <div className="relative">
            <Button
                variant="ghost"
                size="icon"
                className={`relative h-10 w-10 rounded-xl transition-all duration-200
                    hover:bg-primary/10 hover:text-primary
                    ${isOpen ? 'bg-primary/10 text-primary' : ''}
                    ${unreadCount > 0 ? 'text-primary' : ''}
                `}
                onClick={() => setIsOpen(!isOpen)}
                aria-label={`الإشعارات${unreadCount > 0 ? ` (${unreadCount} غير مقروءة)` : ''}`}
            >
                <Bell className={`h-5 w-5 transition-transform duration-200
                    ${unreadCount > 0 ? 'animate-[wiggle_1s_ease-in-out_infinite]' : ''}
                    ${isOpen ? 'scale-110' : 'group-hover:scale-110'}
                `} />

                {/* Notification badge with modern styling */}
                {unreadCount > 0 && (
                    <span className={`absolute -top-0.5 -right-0.5 flex items-center justify-center
                        min-w-[18px] h-[18px] px-1 rounded-full
                        bg-gradient-to-br from-red-500 to-red-600
                        text-[10px] font-bold text-white
                        shadow-lg shadow-red-500/30
                        border-2 border-background
                        animate-in zoom-in duration-200
                    `}>
                        {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                )}
                
                {/* Subtle ring animation for unread notifications */}
                {unreadCount > 0 && (
                    <span className="absolute inset-0 rounded-xl animate-ping opacity-20 bg-primary" 
                          style={{ animationDuration: '2s' }} />
                )}
            </Button>

            {isOpen && (
                <>
                    {/* Backdrop with blur */}
                    <div
                        className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm animate-in fade-in duration-200"
                        onClick={() => setIsOpen(false)}
                        aria-hidden="true"
                    />

                    {/* Notification Center - positioned with RTL support */}
                    <div className="absolute left-0 top-14 z-50 
                        animate-in slide-in-from-top-2 fade-in duration-200">
                        <NotificationCenter onClose={() => setIsOpen(false)} />
                    </div>
                </>
            )}
        </div>
    )
}
