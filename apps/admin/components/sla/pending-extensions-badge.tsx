'use client'

import { useState, useEffect, useRef } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Clock } from 'lucide-react'
import { createSupabaseClient } from '@/lib/supabase'
import { cn } from '@/lib/utils'

interface PendingExtensionsBadgeProps {
    className?: string
    onClick?: () => void
    showLabel?: boolean
}

export function PendingExtensionsBadge({
    className,
    onClick,
    showLabel = false
}: PendingExtensionsBadgeProps) {
    const [count, setCount] = useState(0)
    const [loading, setLoading] = useState(true)
    const supabase = createSupabaseClient()
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

    const loadCount = async () => {
        try {
            const { data, error } = await supabase.rpc('get_pending_extension_count')
            
            if (error) throw error
            
            if (data?.success) {
                setCount(data.count || 0)
            }
        } catch (error) {
            console.error('Failed to load pending extension count:', error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadCount()
        
        // Guard against duplicate intervals (React Strict Mode)
        if (intervalRef.current) {
            clearInterval(intervalRef.current)
        }

        // Refresh every 60 seconds (reduced from 30s to lower API load)
        intervalRef.current = setInterval(loadCount, 60000)
        return () => {
            if (intervalRef.current) {
                clearInterval(intervalRef.current)
                intervalRef.current = null
            }
        }
    }, [])

    // Subscribe to realtime changes
    useEffect(() => {
        // Note: This would need the tenant schema to be known
        // For now, just poll. Real-time can be added later.
    }, [])

    if (loading || count === 0) {
        return null
    }

    if (showLabel) {
        return (
            <Button
                variant="ghost"
                size="sm"
                className={cn("gap-2", className)}
                onClick={onClick}
            >
                <Clock className="h-4 w-4" />
                <span>طلبات التمديد</span>
                <Badge variant="destructive" className="h-5 min-w-5 px-1.5">
                    {count}
                </Badge>
            </Button>
        )
    }

    return (
        <div 
            className={cn("relative cursor-pointer", className)}
            onClick={onClick}
        >
            <Clock className="h-5 w-5" />
            <Badge 
                variant="destructive" 
                className="absolute -top-2 -right-2 h-4 min-w-4 px-1 text-[10px]"
            >
                {count > 9 ? '9+' : count}
            </Badge>
        </div>
    )
}
