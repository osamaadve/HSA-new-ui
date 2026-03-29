'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Calendar, ChevronDown } from 'lucide-react'

interface DateRangePickerProps {
    value: { start: Date; end: Date }
    onChange: (range: { start: Date; end: Date }) => void
    presets?: boolean
    className?: string
}

const PRESETS = [
    { label: 'Last 7 days', days: 7 },
    { label: 'Last 30 days', days: 30 },
    { label: 'Last 90 days', days: 90 },
    { label: 'This month', days: 'month' as const },
    { label: 'This year', days: 'year' as const }
]

export function DateRangePicker({
    value,
    onChange,
    presets = true,
    className = ''
}: DateRangePickerProps) {
    const [isOpen, setIsOpen] = useState(false)

    const handlePresetClick = (preset: typeof PRESETS[0]) => {
        const end = new Date()
        let start: Date

        if (preset.days === 'month') {
            start = new Date(end.getFullYear(), end.getMonth(), 1)
        } else if (preset.days === 'year') {
            start = new Date(end.getFullYear(), 0, 1)
        } else {
            start = new Date(Date.now() - preset.days * 24 * 60 * 60 * 1000)
        }

        onChange({ start, end })
        setIsOpen(false)
    }

    const formatDate = (date: Date) => {
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        })
    }

    const getDaysDiff = () => {
        const diff = Math.ceil((value.end.getTime() - value.start.getTime()) / (1000 * 60 * 60 * 24))
        return diff
    }

    return (
        <div className={`relative ${className}`}>
            <Button
                variant="outline"
                onClick={() => setIsOpen(!isOpen)}
                className="min-w-[200px] justify-between"
            >
                <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    <span className="text-sm">
                        {formatDate(value.start)} - {formatDate(value.end)}
                    </span>
                </div>
                <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </Button>

            {isOpen && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 z-40"
                        onClick={() => setIsOpen(false)}
                    />

                    {/* Dropdown */}
                    <div className="absolute right-0 mt-2 z-50 bg-background border rounded-lg shadow-card-soft p-4 min-w-[280px]">
                        {presets && (
                            <div className="mb-4">
                                <p className="text-xs font-medium text-muted-foreground mb-2">Quick Select</p>
                                <div className="grid grid-cols-2 gap-2">
                                    {PRESETS.map((preset) => (
                                        <Button
                                            key={preset.label}
                                            variant="ghost"
                                            size="sm"
                                            className="justify-start text-sm"
                                            onClick={() => handlePresetClick(preset)}
                                        >
                                            {preset.label}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="border-t pt-4">
                            <p className="text-xs font-medium text-muted-foreground mb-2">Custom Range</p>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="text-xs text-muted-foreground">Start Date</label>
                                    <input
                                        type="date"
                                        value={value.start.toISOString().split('T')[0]}
                                        onChange={(e) => {
                                            const newStart = new Date(e.target.value)
                                            if (newStart <= value.end) {
                                                onChange({ start: newStart, end: value.end })
                                            }
                                        }}
                                        className="mt-1 w-full px-2 py-1 text-sm border rounded-md bg-background"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs text-muted-foreground">End Date</label>
                                    <input
                                        type="date"
                                        value={value.end.toISOString().split('T')[0]}
                                        onChange={(e) => {
                                            const newEnd = new Date(e.target.value)
                                            if (newEnd >= value.start) {
                                                onChange({ start: value.start, end: newEnd })
                                            }
                                        }}
                                        className="mt-1 w-full px-2 py-1 text-sm border rounded-md bg-background"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 pt-4 border-t flex justify-between items-center">
                            <span className="text-xs text-muted-foreground">
                                {getDaysDiff()} days selected
                            </span>
                            <Button size="sm" onClick={() => setIsOpen(false)}>
                                Apply
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </div>
    )
}

export default DateRangePicker
