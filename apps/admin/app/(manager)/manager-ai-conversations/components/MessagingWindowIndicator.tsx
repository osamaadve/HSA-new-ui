'use client'

import { useState, useEffect, useCallback } from 'react'
import { AlertTriangle, CheckCircle, Infinity } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToast } from '@/components/ui/use-toast'

interface MessagingWindowIndicatorProps {
  channel: string
  windowOpen: boolean
  remainingMinutes: number
  windowHours: number
  className?: string
  compact?: boolean
}

const channelLabels: Record<string, string> = {
  whatsapp: 'واتساب', messenger: 'ماسنجر', instagram: 'انستغرام',
  telegram: 'تليجرام', tiktok: 'تيك توك',
}

export default function MessagingWindowIndicator({
  channel, windowOpen, remainingMinutes, windowHours, className, compact = false,
}: MessagingWindowIndicatorProps) {
  const { toast } = useToast()
  const [liveMinutes, setLiveMinutes] = useState(remainingMinutes)
  const [hasWarned, setHasWarned] = useState(false)

  // Sync with prop changes (e.g., when conversation is re-fetched)
  useEffect(() => {
    setLiveMinutes(remainingMinutes)
    if (remainingMinutes > 30) setHasWarned(false)
  }, [remainingMinutes])

  // Real-time countdown: decrement every 60 seconds when window is open
  useEffect(() => {
    if (!windowOpen || liveMinutes <= 0 || channel === 'telegram') return

    const interval = setInterval(() => {
      setLiveMinutes(prev => {
        const next = Math.max(0, prev - 1)
        return next
      })
    }, 60_000) // every 60 seconds

    return () => clearInterval(interval)
  }, [windowOpen, liveMinutes > 0, channel]) // eslint-disable-line react-hooks/exhaustive-deps

  // Expiry warning toast when < 30 minutes remain
  const showExpiryWarning = useCallback(() => {
    if (!hasWarned && windowOpen && liveMinutes > 0 && liveMinutes <= 30 && channel !== 'telegram') {
      setHasWarned(true)
      toast({
        title: '⏰ نافذة الرسائل ستنتهي قريباً',
        description: channel === 'whatsapp'
          ? `${liveMinutes} دقيقة متبقية — جهّز قالب واتساب للرسائل اللاحقة`
          : `${liveMinutes} دقيقة متبقية — لن تتمكن من الإرسال بعد انتهاء النافذة`,
        duration: 10000,
      })
    }
  }, [hasWarned, windowOpen, liveMinutes, channel, toast])

  useEffect(() => {
    showExpiryWarning()
  }, [showExpiryWarning])

  // Telegram has unlimited window
  if (channel === 'telegram') {
    if (compact) {
      return (
        <span className={cn('inline-flex items-center gap-1 text-[10px] text-success', className)} title="تليجرام — بدون قيود">
          <Infinity className="h-3 w-3" />
        </span>
      )
    }
    return (
      <div className={cn('flex items-center gap-2 text-xs text-success bg-success/10 dark:bg-success/30 px-2.5 py-1.5 rounded-md', className)}>
        <Infinity className="h-3.5 w-3.5" />
        <span>تليجرام — بدون قيود على الرسائل</span>
      </div>
    )
  }

  const hours = Math.floor(liveMinutes / 60)
  const mins = liveMinutes % 60
  const timeStr = liveMinutes > 60
    ? `${hours} س ${mins > 0 ? `${mins} د` : ''}`
    : `${liveMinutes} د`

  // Progress: 0-100
  const totalMinutes = windowHours * 60
  const elapsed = totalMinutes - liveMinutes
  const progress = totalMinutes > 0 ? Math.min(100, Math.max(0, (elapsed / totalMinutes) * 100)) : 100

  // Status color
  // When liveMinutes is 0 but windowOpen is true, it means the caller doesn't have
  // accurate remaining minutes (e.g., conversation list). Trust windowOpen in that case.
  const isExpiring = windowOpen && liveMinutes > 0 && liveMinutes < 120 // < 2 hours
  const statusColor = !windowOpen
    ? 'text-destructive bg-destructive/10 dark:bg-destructive/30 border-destructive/30'
    : isExpiring
      ? 'text-warning bg-warning/10 dark:bg-warning/30 border-warning/30'
      : 'text-success bg-success/10 dark:bg-success/30 border-success/30'

  const barColor = !windowOpen ? 'bg-destructive' : isExpiring ? 'bg-warning' : 'bg-success'

  // Compact mode: just a dot
  if (compact) {
    return (
      <span
        className={cn('inline-block h-2 w-2 rounded-full', !windowOpen ? 'bg-destructive' : isExpiring ? 'bg-warning' : 'bg-success', className)}
        title={windowOpen ? `نافذة مفتوحة — ${timeStr} متبقي` : 'نافذة منتهية — يتطلب قالب مدفوع'}
      />
    )
  }

  return (
    <div className={cn('rounded-md border px-3 py-2', statusColor, className)}>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium flex items-center gap-1.5">
          {windowOpen ? (
            <CheckCircle className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          {channelLabels[channel] || channel} — {windowOpen ? 'نافذة الرسائل المجانية' : 'انتهت نافذة الرسائل'}
        </span>
        <span className="text-[10px] font-mono">
          {windowOpen ? timeStr + ' متبقي' : 'منتهية'}
        </span>
      </div>
      {/* Progress bar */}
      <div className="h-1.5 rounded-full bg-muted/60 dark:bg-foreground/70 overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-500', barColor)}
          style={{ width: `${100 - progress}%` }}
        />
      </div>
      {!windowOpen && (
        <div className="mt-1.5 space-y-0.5">
          <p className="text-[10px] opacity-80">
            {channel === 'whatsapp' ? '⚠️ يتطلب قالب رسالة مدفوع للإرسال — اختر من «قوالب الردود» أدناه' :
             channel === 'messenger' || channel === 'instagram' ? '💡 يمكن استخدام وسم human_agent للنافذة الممتدة (7 أيام)' :
             '⚠️ لا يمكن الإرسال خارج نافذة الرسائل'}
          </p>
          {channel === 'whatsapp' && (
            <p className="text-[9px] opacity-60">
              💰 تكلفة القوالب تعتمد على نوع القالب والمنطقة الجغرافية
            </p>
          )}
        </div>
      )}
    </div>
  )
}
