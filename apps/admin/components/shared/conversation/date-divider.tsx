"use client"

import { cn } from "@/lib/utils"
import { format, isToday, isYesterday, isSameDay } from "date-fns"
import { ar } from "date-fns/locale"

interface DateDividerProps {
    date: Date | string
    className?: string
}

export function DateDivider({ date, className }: DateDividerProps) {
    const messageDate = typeof date === "string" ? new Date(date) : date

    const getDateLabel = () => {
        if (isToday(messageDate)) {
            return "اليوم"
        }
        if (isYesterday(messageDate)) {
            return "أمس"
        }
        return format(messageDate, "EEEE، d MMMM yyyy", { locale: ar })
    }

    return (
        <div className={cn("flex items-center justify-center my-4", className)}>
            <div className="flex-1 h-px bg-border" />
            <span className="px-3 text-xs text-muted-foreground bg-background">
                {getDateLabel()}
            </span>
            <div className="flex-1 h-px bg-border" />
        </div>
    )
}

// Helper function to check if date divider should be shown
export function shouldShowDateDivider(
    currentDate: Date | string,
    previousDate?: Date | string
): boolean {
    if (!previousDate) return true

    const current = typeof currentDate === "string" ? new Date(currentDate) : currentDate
    const previous = typeof previousDate === "string" ? new Date(previousDate) : previousDate

    return !isSameDay(current, previous)
}
