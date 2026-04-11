/**
 * Business Hours SLA Utility
 * 
 * Calculates remaining SLA time based on business hours and holidays.
 * Only counts time during working hours, skipping holidays and weekends.
 */

export interface BusinessHoursConfig {
  working_hours: Record<string, { enabled: boolean; start: string; end: string }>
  holidays: Array<{ name: string; date: string }>
  timezone: string
}

interface SLATimeResult {
  remainingMinutes: number
  remainingBusinessMinutes: number
  isOutsideHours: boolean
  nextWorkStart?: Date
  delayReason?: string
}

/**
 * Calculate remaining SLA time considering business hours
 * @param deadline - SLA deadline timestamp
 * @param config - Business hours configuration
 * @returns Remaining time in business minutes with context
 */
export function calculateBusinessHoursSLA(
  deadline: string | Date,
  config: BusinessHoursConfig | null
): SLATimeResult {
  const deadlineDate = new Date(deadline)
  const now = new Date()
  
  // Fallback to simple calculation if no config
  if (!config?.working_hours) {
    const remainingMinutes = Math.floor((deadlineDate.getTime() - now.getTime()) / 60000)
    return {
      remainingMinutes,
      remainingBusinessMinutes: remainingMinutes,
      isOutsideHours: false
    }
  }

  const timezone = config.timezone || 'Asia/Riyadh'
  const dayKeys = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  
  // Get current time in business timezone
  const localNow = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
  const localDeadline = new Date(deadlineDate.toLocaleString('en-US', { timeZone: timezone }))
  
  // Check if deadline already passed
  const simpleRemaining = Math.floor((deadlineDate.getTime() - now.getTime()) / 60000)
  if (simpleRemaining <= 0) {
    return {
      remainingMinutes: simpleRemaining,
      remainingBusinessMinutes: simpleRemaining,
      isOutsideHours: false
    }
  }

  // Calculate business minutes between now and deadline
  let businessMinutes = 0
  const currentDate = new Date(localNow)
  let isOutsideHours = false
  let nextWorkStart: Date | undefined
  let delayReason: string | undefined

  // Check if currently outside business hours
  const currentDay = currentDate.getDay()
  const currentDayKey = dayKeys[currentDay]
  const todayConfig = config.working_hours[currentDayKey]
  const currentDateStr = currentDate.toISOString().split('T')[0]
  const isHolidayToday = config.holidays?.some(h => h.date === currentDateStr)
  
  if (isHolidayToday) {
    isOutsideHours = true
    delayReason = `عطلة رسمية`
  } else if (!todayConfig?.enabled) {
    isOutsideHours = true
    delayReason = `يوم عطلة`
  } else {
    const [startH, startM] = todayConfig.start.split(':').map(Number)
    const [endH, endM] = todayConfig.end.split(':').map(Number)
    const currentMinutes = currentDate.getHours() * 60 + currentDate.getMinutes()
    const startMinutes = startH * 60 + startM
    const endMinutes = endH * 60 + endM
    
    if (currentMinutes < startMinutes) {
      isOutsideHours = true
      delayReason = `قبل ساعات العمل`
      nextWorkStart = new Date(currentDate)
      nextWorkStart.setHours(startH, startM, 0, 0)
    } else if (currentMinutes >= endMinutes) {
      isOutsideHours = true
      delayReason = `بعد ساعات العمل`
    }
  }

  // Iterate through each day until deadline
  const maxIterations = 31 // Safety limit
  let iterations = 0
  
  while (currentDate < localDeadline && iterations < maxIterations) {
    iterations++
    const dayOfWeek = currentDate.getDay()
    const dayKey = dayKeys[dayOfWeek]
    const dayConfig = config.working_hours[dayKey]
    const dateStr = currentDate.toISOString().split('T')[0]
    
    // Skip holidays
    if (config.holidays?.some(h => h.date === dateStr)) {
      currentDate.setDate(currentDate.getDate() + 1)
      currentDate.setHours(0, 0, 0, 0)
      continue
    }
    
    // Skip non-working days
    if (!dayConfig?.enabled) {
      currentDate.setDate(currentDate.getDate() + 1)
      currentDate.setHours(0, 0, 0, 0)
      continue
    }
    
    // Parse working hours
    const [startH, startM] = dayConfig.start.split(':').map(Number)
    const [endH, endM] = dayConfig.end.split(':').map(Number)
    
    const workStart = new Date(currentDate)
    workStart.setHours(startH, startM, 0, 0)
    
    const workEnd = new Date(currentDate)
    workEnd.setHours(endH, endM, 0, 0)
    
    // Calculate working minutes for this day
    const effectiveStart = currentDate < workStart ? workStart : currentDate
    const effectiveEnd = localDeadline < workEnd ? localDeadline : workEnd
    
    if (effectiveStart < effectiveEnd && effectiveStart < workEnd) {
      const minutesToday = Math.max(0, Math.floor((effectiveEnd.getTime() - effectiveStart.getTime()) / 60000))
      businessMinutes += minutesToday
    }
    
    // Move to next day
    currentDate.setDate(currentDate.getDate() + 1)
    currentDate.setHours(0, 0, 0, 0)
  }

  return {
    remainingMinutes: simpleRemaining,
    remainingBusinessMinutes: businessMinutes,
    isOutsideHours,
    nextWorkStart,
    delayReason
  }
}

/**
 * Format remaining SLA time with business hours context
 */
export function formatBusinessSLATime(result: SLATimeResult): string {
  const { remainingBusinessMinutes, isOutsideHours, delayReason } = result
  
  if (remainingBusinessMinutes <= 0) {
    const absMinutes = Math.abs(remainingBusinessMinutes)
    if (absMinutes < 60) return `متأخر ${absMinutes}د`
    const hours = Math.floor(absMinutes / 60)
    const mins = absMinutes % 60
    return mins > 0 ? `متأخر ${hours}س ${mins}د` : `متأخر ${hours}س`
  }
  
  if (remainingBusinessMinutes < 60) {
    return `${remainingBusinessMinutes} دقيقة عمل${isOutsideHours ? ` (${delayReason})` : ''}`
  }
  
  const hours = Math.floor(remainingBusinessMinutes / 60)
  const mins = remainingBusinessMinutes % 60
  const timeStr = mins > 0 ? `${hours}:${mins.toString().padStart(2, '0')}` : `${hours} ساعة`
  
  return isOutsideHours ? `${timeStr} عمل (${delayReason})` : `${timeStr} عمل`
}
