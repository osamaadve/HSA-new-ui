/**
 * Advanced Filters Component for Manager Tickets
 * 
 * Features:
 * - Multi-select for Status
 * - Multi-select for Priority
 * - Single-select for Assigned To (agents)
 * - Collapsible/expandable
 * - Compact, optimized design
 */

'use client'

import { useState } from 'react'
import { Filter, X, ChevronDown, User } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover'
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from '@/components/ui/command'
import { Separator } from '@/components/ui/separator'
import { cn } from '@/lib/utils'

interface Agent {
    id: string
    name: string
    email?: string
}

interface AdvancedFiltersProps {
    // Status
    selectedStatuses: string[]
    onStatusChange: (statuses: string[]) => void
    statusOptions: { value: string; label: string; color: string }[]

    // Priority
    selectedPriorities: string[]
    onPriorityChange: (priorities: string[]) => void
    priorityOptions: { value: string; label: string; color: string }[]

    // Assigned To
    selectedAgent: string
    onAgentChange: (agentId: string) => void
    agents: Agent[]

    // Clear all
    onClearAll: () => void

    // Optional flags
    enableAssigneeFilter?: boolean
}

export function AdvancedFilters({
    selectedStatuses,
    onStatusChange,
    statusOptions,
    selectedPriorities,
    onPriorityChange,
    priorityOptions,
    selectedAgent,
    onAgentChange,
    agents,
    onClearAll,
    enableAssigneeFilter = true,
}: AdvancedFiltersProps) {
    const [isOpen, setIsOpen] = useState(false)

    const hasAssignee = enableAssigneeFilter && selectedAgent !== ''

    const hasActiveFilters =
        selectedStatuses.length > 0 ||
        selectedPriorities.length > 0 ||
        hasAssignee

    const activeFilterCount =
        selectedStatuses.length +
        selectedPriorities.length +
        (hasAssignee ? 1 : 0)

    // Toggle status selection
    const toggleStatus = (status: string) => {
        if (selectedStatuses.includes(status)) {
            onStatusChange(selectedStatuses.filter(s => s !== status))
        } else {
            onStatusChange([...selectedStatuses, status])
        }
    }

    // Toggle priority selection
    const togglePriority = (priority: string) => {
        if (selectedPriorities.includes(priority)) {
            onPriorityChange(selectedPriorities.filter(p => p !== priority))
        } else {
            onPriorityChange([...selectedPriorities, priority])
        }
    }

    // Get selected agent name
    const selectedAgentName = agents.find(a => a.id === selectedAgent)?.name || ''

    return (
        <div className="space-y-3">
            {/* Filter Toggle Button */}
            <div className="flex items-center gap-3">
                <Button
                    variant={isOpen ? 'default' : 'outline'}
                    onClick={() => setIsOpen(!isOpen)}
                    className="gap-2"
                >
                    <Filter className="h-4 w-4" />
                    فلاتر متقدمة
                    {activeFilterCount > 0 && (
                        <Badge variant="secondary" className="me-1 px-1.5 py-0 h-5 min-w-[20px]">
                            {activeFilterCount}
                        </Badge>
                    )}
                    <ChevronDown className={cn('h-4 w-4 transition-transform', isOpen && 'rotate-180')} />
                </Button>

                {hasActiveFilters && (
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClearAll}
                        className="text-muted-foreground hover:text-foreground"
                    >
                        <X className="h-4 w-4 ms-1" />
                        مسح الكل
                    </Button>
                )}
            </div>

            {/* Active Filters Summary */}
            {hasActiveFilters && (
                <div className="flex flex-wrap items-center gap-2">
                    {selectedStatuses.map(status => {
                        const option = statusOptions.find(s => s.value === status)
                        return option ? (
                            <Badge
                                key={status}
                                variant="secondary"
                                className="gap-1 pe-1"
                            >
                                <span className={cn('h-2 w-2 rounded-full', option.color)} />
                                {option.label}
                                <X
                                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                                    onClick={() => toggleStatus(status)}
                                />
                            </Badge>
                        ) : null
                    })}

                    {selectedPriorities.map(priority => {
                        const option = priorityOptions.find(p => p.value === priority)
                        return option ? (
                            <Badge
                                key={priority}
                                variant="secondary"
                                className="gap-1 pe-1"
                            >
                                <span className={cn('h-2 w-2 rounded-full', option.color)} />
                                {option.label}
                                <X
                                    className="h-3 w-3 cursor-pointer hover:text-destructive"
                                    onClick={() => togglePriority(priority)}
                                />
                            </Badge>
                        ) : null
                    })}

                    {hasAssignee && (
                        <Badge variant="secondary" className="gap-1 pe-1">
                            <User className="h-3 w-3" />
                            {selectedAgentName}
                            <X
                                className="h-3 w-3 cursor-pointer hover:text-destructive"
                                onClick={() => onAgentChange('')}
                            />
                        </Badge>
                    )}
                </div>
            )}

            {/* Expanded Filters */}
            {isOpen && (
                <div className="rounded-lg border bg-card p-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Status Multi-Select */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">الحالة</label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className="w-full justify-between"
                                    >
                                        <span className="truncate">
                                            {selectedStatuses.length === 0
                                                ? 'اختر حالة...'
                                                : `${selectedStatuses.length} محددة`}
                                        </span>
                                        <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[280px] p-0" align="start">
                                    <Command>
                                        <CommandInput placeholder="بحث..." />
                                        <CommandList>
                                            <CommandEmpty>لا توجد نتائج</CommandEmpty>
                                            <CommandGroup>
                                                {statusOptions.map((option) => (
                                                    <CommandItem
                                                        key={option.value}
                                                        onSelect={() => toggleStatus(option.value)}
                                                        className="cursor-pointer"
                                                    >
                                                        <div
                                                            className={cn(
                                                                'ms-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                                                                selectedStatuses.includes(option.value)
                                                                    ? 'bg-primary text-primary-foreground'
                                                                    : 'opacity-50 [&_svg]:invisible'
                                                            )}
                                                        >
                                                            <svg
                                                                className="h-3 w-3"
                                                                fill="none"
                                                                viewBox="0 0 24 24"
                                                                stroke="currentColor"
                                                                strokeWidth={3}
                                                            >
                                                                <path d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        </div>
                                                        <span className={cn('h-2 w-2 rounded-full ms-2', option.color)} />
                                                        <span>{option.label}</span>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                            {selectedStatuses.length > 0 && (
                                                <>
                                                    <CommandSeparator />
                                                    <CommandGroup>
                                                        <CommandItem
                                                            onSelect={() => onStatusChange([])}
                                                            className="justify-center text-center cursor-pointer text-muted-foreground"
                                                        >
                                                            مسح التحديد
                                                        </CommandItem>
                                                    </CommandGroup>
                                                </>
                                            )}
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>

                        {/* Priority Multi-Select */}
                        <div className="space-y-2">
                            <label className="text-sm font-medium">الأولوية</label>
                            <Popover>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        className="w-full justify-between"
                                    >
                                        <span className="truncate">
                                            {selectedPriorities.length === 0
                                                ? 'اختر أولوية...'
                                                : `${selectedPriorities.length} محددة`}
                                        </span>
                                        <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[280px] p-0" align="start">
                                    <Command>
                                        <CommandInput placeholder="بحث..." />
                                        <CommandList>
                                            <CommandEmpty>لا توجد نتائج</CommandEmpty>
                                            <CommandGroup>
                                                {priorityOptions.map((option) => (
                                                    <CommandItem
                                                        key={option.value}
                                                        onSelect={() => togglePriority(option.value)}
                                                        className="cursor-pointer"
                                                    >
                                                        <div
                                                            className={cn(
                                                                'ms-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary',
                                                                selectedPriorities.includes(option.value)
                                                                    ? 'bg-primary text-primary-foreground'
                                                                    : 'opacity-50 [&_svg]:invisible'
                                                            )}
                                                        >
                                                            <svg
                                                                className="h-3 w-3"
                                                                fill="none"
                                                                viewBox="0 0 24 24"
                                                                stroke="currentColor"
                                                                strokeWidth={3}
                                                            >
                                                                <path d="M5 13l4 4L19 7" />
                                                            </svg>
                                                        </div>
                                                        <span className={cn('h-2 w-2 rounded-full ms-2', option.color)} />
                                                        <span>{option.label}</span>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                            {selectedPriorities.length > 0 && (
                                                <>
                                                    <CommandSeparator />
                                                    <CommandGroup>
                                                        <CommandItem
                                                            onSelect={() => onPriorityChange([])}
                                                            className="justify-center text-center cursor-pointer text-muted-foreground"
                                                        >
                                                            مسح التحديد
                                                        </CommandItem>
                                                    </CommandGroup>
                                                </>
                                            )}
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>

                        {/* Assigned To Single-Select */}
                        {enableAssigneeFilter && (
                            <div className="space-y-2">
                                <label className="text-sm font-medium">مسند إلى</label>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant="outline"
                                            className="w-full justify-between"
                                        >
                                            <span className="truncate">
                                                {selectedAgent
                                                    ? selectedAgentName
                                                    : 'اختر موظف...'}
                                            </span>
                                            <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[280px] p-0" align="start">
                                        <Command>
                                            <CommandInput placeholder="بحث عن موظف..." />
                                            <CommandList>
                                                <CommandEmpty>لا توجد نتائج</CommandEmpty>
                                                <CommandGroup>
                                                    <CommandItem
                                                        onSelect={() => onAgentChange('')}
                                                        className="cursor-pointer"
                                                    >
                                                        <div
                                                            className={cn(
                                                                'ms-2 flex h-4 w-4 items-center justify-center rounded-full border',
                                                                !selectedAgent
                                                                    ? 'bg-primary border-primary'
                                                                    : 'border-input'
                                                            )}
                                                        >
                                                            {!selectedAgent && (
                                                                <div className="h-2 w-2 rounded-full bg-card text-card-foreground" />
                                                            )}
                                                        </div>
                                                        <span className="text-muted-foreground">كل الموظفين</span>
                                                    </CommandItem>
                                                    {agents.map((agent) => (
                                                        <CommandItem
                                                            key={agent.id}
                                                            onSelect={() => onAgentChange(agent.id)}
                                                            className="cursor-pointer"
                                                        >
                                                            <div
                                                                className={cn(
                                                                    'ms-2 flex h-4 w-4 items-center justify-center rounded-full border',
                                                                    selectedAgent === agent.id
                                                                        ? 'bg-primary border-primary'
                                                                        : 'border-input'
                                                                )}
                                                            >
                                                                {selectedAgent === agent.id && (
                                                                    <div className="h-2 w-2 rounded-full bg-card text-card-foreground" />
                                                                )}
                                                            </div>
                                                            <User className="h-4 w-4 ms-2 text-muted-foreground" />
                                                            <div className="flex flex-col">
                                                                <span>{agent.name}</span>
                                                                {agent.email && (
                                                                    <span className="text-xs text-muted-foreground">{agent.email}</span>
                                                                )}
                                                            </div>
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </PopoverContent>
                                </Popover>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}
