"use client"

import { useState, useEffect } from "react"
import { MapPin, Check, ChevronsUpDown, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
} from "@/components/ui/command"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { cn } from "@/lib/utils"

interface District {
    id: string
    name: string
}

interface DistrictFilterProps {
    value: string | null | string[]  // Support single or multiple
    onChange: (districtIds: string[] | null, districtNames: string[] | null) => void
    className?: string
    multiSelect?: boolean  // NEW: enable multi-select mode
}

export function DistrictFilter({ value, onChange, className, multiSelect = false }: DistrictFilterProps) {
    const [open, setOpen] = useState(false)
    const [districts, setDistricts] = useState<District[]>([])
    const [loading, setLoading] = useState(true)

    // Normalize value to array for easier handling
    const selectedIds = Array.isArray(value) ? value : value ? [value] : []

    useEffect(() => {
        const loadDistricts = async () => {
            try {
                setLoading(true)
                const response = await fetch('/api/support/districts')
                if (response.ok) {
                    const result = await response.json()
                    const districtsList = (result.data || []).map((d: { id: string; name: string; name_ar?: string }) => ({
                        id: d.id,
                        name: d.name_ar || d.name
                    }))
                    setDistricts(districtsList)
                }
            } catch (error) {
                console.error('Error loading districts:', error)
            } finally {
                setLoading(false)
            }
        }
        loadDistricts()
    }, [])

    const selectedDistricts = districts.filter(d => selectedIds.includes(d.id))
    
    const handleSelect = (districtId: string) => {
        if (multiSelect) {
            // Multi-select mode
            const newSelection = selectedIds.includes(districtId)
                ? selectedIds.filter(id => id !== districtId)  // Remove if already selected
                : [...selectedIds, districtId]  // Add if not selected
            
            if (newSelection.length === 0) {
                onChange(null, null)  // Clear all
            } else {
                const selectedNames = districts
                    .filter(d => newSelection.includes(d.id))
                    .map(d => d.name)
                onChange(newSelection, selectedNames)
            }
        } else {
            // Single-select mode (original behavior)
            const district = districts.find(d => d.id === districtId)
            onChange(districtId ? [districtId] : null, district ? [district.name] : null)
            setOpen(false)
        }
    }

    const handleClearAll = () => {
        onChange(null, null)
        if (!multiSelect) {
            setOpen(false)
        }
    }

    const displayValue = multiSelect
        ? selectedDistricts.length > 0 
            ? `${selectedDistricts.length} مديرية محددة`
            : "اختر المديريات"
        : selectedDistricts[0]?.name || "جميع المديريات"

    return (
        <div className={cn("flex items-center gap-2", className)}>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={open}
                        className="w-[200px] justify-between"
                        disabled={loading}
                    >
                        <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 opacity-50" />
                            <span className="truncate">{displayValue}</span>
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[200px] p-0" align="end">
                    <Command>
                        <CommandInput placeholder="بحث في المديريات..." />
                        <CommandEmpty>لم يتم العثور على مديريات</CommandEmpty>
                        <CommandGroup>
                            {!multiSelect && (
                                <CommandItem
                                    value="all"
                                    onSelect={handleClearAll}
                                >
                                    <Check
                                        className={cn(
                                            "mr-2 h-4 w-4",
                                            selectedIds.length === 0 ? "opacity-100" : "opacity-0"
                                        )}
                                    />
                                    جميع المديريات
                                </CommandItem>
                            )}
                            {districts.map((district) => (
                                <CommandItem
                                    key={district.id}
                                    value={district.name}
                                    onSelect={() => handleSelect(district.id)}
                                >
                                    <Check
                                        className={cn(
                                            "mr-2 h-4 w-4",
                                            selectedIds.includes(district.id) ? "opacity-100" : "opacity-0"
                                        )}
                                    />
                                    {district.name}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                        {multiSelect && selectedIds.length > 0 && (
                            <div className="border-t p-2">
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    className="w-full justify-center text-xs"
                                    onClick={handleClearAll}
                                >
                                    مسح الكل
                                </Button>
                            </div>
                        )}
                    </Command>
                </PopoverContent>
            </Popover>

            {/* Show selected districts as tags in multi-select mode */}
            {multiSelect && selectedDistricts.length > 0 && (
                <div className="flex flex-wrap gap-1">
                    {selectedDistricts.map((district) => (
                        <Badge
                            key={district.id}
                            variant="secondary"
                            className="gap-1"
                        >
                            {district.name}
                            <button
                                onClick={() => handleSelect(district.id)}
                                className="ml-1 hover:text-destructive"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </Badge>
                    ))}
                </div>
            )}
        </div>
    )
}
