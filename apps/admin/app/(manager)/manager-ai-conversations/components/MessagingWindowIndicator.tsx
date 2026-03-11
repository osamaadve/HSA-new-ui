'use client'

import { AlertTriangle, CheckCircle, Infinity } from 'lucide-react'
import { cn } from '@/lib/utils'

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
  // Telegram has unlimited window
  if (channel === 'telegram') {
    if (compact) {
      return (
        <span className={cn('inline-flex items-center gap-1 text-[10px] text-emerald-600', className)} title="تليجرام — بدون قيود">
          <Infinity className="h-3 w-3" />
        </span>
      )
    }
    return (
      <div className={cn('flex items-center gap-2 text-xs text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1.5 rounded-md', className)}>
        <Infinity className="h-3.5 w-3.5" />
        <span>تليجرام — بدون قيود على الرسائل</span>
      </div>
    )
  }

  const hours = Math.floor(remainingMinutes / 60)
  const mins = remainingMinutes % 60
  const timeStr = remainingMinutes > 60
    ? `${hours} س ${mins > 0 ? `${mins} د` : ''}`
    : `${remainingMinutes} د`

  // Progress: 0-100
  const totalMinutes = windowHours * 60
  const elapsed = totalMinutes - remainingMinutes
  const progress = totalMinutes > 0 ? Math.min(100, Math.max(0, (elapsed / totalMinutes) * 100)) : 100

  // Status color
  // When remainingMinutes is 0 but windowOpen is true, it means the caller doesn't have
  // accurate remaining minutes (e.g., conversation list). Trust windowOpen in that case.
  const isExpiring = windowOpen && remainingMinutes > 0 && remainingMinutes < 120 // < 2 hours
  const statusColor = !windowOpen
    ? 'text-red-600 bg-red-50 dark:bg-red-950/30 border-red-200'
    : isExpiring
      ? 'text-amber-600 bg-amber-50 dark:bg-amber-950/30 border-amber-200'
      : 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200'

  const barColor = !windowOpen ? 'bg-red-500' : isExpiring ? 'bg-amber-500' : 'bg-emerald-500'

  // Compact mode: just a dot
  if (compact) {
    return (
      <span
        className={cn('inline-block h-2 w-2 rounded-full', !windowOpen ? 'bg-red-500' : isExpiring ? 'bg-amber-500' : 'bg-emerald-500', className)}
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
      <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all duration-500', barColor)}
          style={{ width: `${100 - progress}%` }}
        />
      </div>
      {!windowOpen && (
        <p className="text-[10px] mt-1.5 opacity-80">
          {channel === 'whatsapp' ? '⚠️ يتطلب قالب رسالة مدفوع للإرسال' :
           channel === 'messenger' || channel === 'instagram' ? '💡 يمكن استخدام وسم human_agent للنافذة الممتدة (7 أيام)' :
           '⚠️ لا يمكن الإرسال خارج نافذة الرسائل'}
        </p>
      )}
    </div>
  )
}
