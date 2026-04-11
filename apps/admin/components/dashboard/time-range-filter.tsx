"use client"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { CalendarIcon, ChevronDown } from "lucide-react"
import { useState } from "react"
import { format } from "date-fns"
import { ar } from "date-fns/locale"

interface TimeRangeFilterProps {
    value: number
    onChange: (days: number) => void
    className?: string
}

const presets = [
    { label: '7 أيام', value: 7 },
    { label: '14 يوم', value: 14 },
    { label: '30 يوم', value: 30 },
    { label: '90 يوم', value: 90 },
]

export function TimeRangeFilter({ value, onChange, className }: TimeRangeFilterProps) {
    const [isOpen, setIsOpen] = useState(false)

    const currentLabel = presets.find(p => p.value === value)?.label || `${value} يوم`

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    className={cn("gap-2 min-w-[120px] justify-between", className)}
                >
                    <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                    <span>{currentLabel}</span>
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-2" align="end">
                <div className="flex flex-col gap-1">
                    {presets.map((preset) => (
                        <Button
                            key={preset.value}
                            variant={value === preset.value ? "secondary" : "ghost"}
                            size="sm"
                            className="justify-start"
                            onClick={() => {
                                onChange(preset.value)
                                setIsOpen(false)
                            }}
                        >
                            {preset.label}
                        </Button>
                    ))}
                </div>
            </PopoverContent>
        </Popover>
    )
}
