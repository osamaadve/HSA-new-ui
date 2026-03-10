"use client"

import * as React from "react"
import { Check, ChevronsUpDown, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from "@/components/ui/command"
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export interface SectionOption {
    value: string  // section_code
    label: string  // section_name_ar
}

interface SectionSelectorProps {
    sections: SectionOption[]
    value: string
    sectionName: string
    onValueChange: (code: string, name: string) => void
    placeholder?: string
    disabled?: boolean
}

export function SectionSelector({
    sections,
    value,
    sectionName,
    onValueChange,
    placeholder = "اختر أو أضف قسم...",
    disabled = false,
}: SectionSelectorProps) {
    const [open, setOpen] = React.useState(false)
    const [isAddingNew, setIsAddingNew] = React.useState(false)
    const [newCode, setNewCode] = React.useState("")
    const [newName, setNewName] = React.useState("")

    const selectedSection = sections.find((s) => s.value === value)

    const handleSelect = (sectionCode: string) => {
        const section = sections.find((s) => s.value === sectionCode)
        if (section) {
            onValueChange(section.value, section.label)
        }
        setOpen(false)
    }

    const handleAddNew = () => {
        if (newCode.trim() && newName.trim()) {
            onValueChange(newCode.trim(), newName.trim())
            setNewCode("")
            setNewName("")
            setIsAddingNew(false)
            setOpen(false)
        }
    }

    const handleCancelNew = () => {
        setNewCode("")
        setNewName("")
        setIsAddingNew(false)
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    aria-expanded={open}
                    className="w-full justify-between font-normal"
                    disabled={disabled}
                >
                    {value ? (
                        <span className="truncate">
                            {selectedSection?.label || sectionName || value}
                        </span>
                    ) : (
                        <span className="text-muted-foreground">{placeholder}</span>
                    )}
                    <ChevronsUpDown className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[300px] p-0" align="start">
                {isAddingNew ? (
                    <div className="p-3 space-y-3">
                        <div className="font-medium text-sm">إضافة قسم جديد</div>
                        <div className="space-y-2">
                            <div>
                                <Label htmlFor="new-section-code" className="text-xs">
                                    رمز القسم
                                </Label>
                                <Input
                                    id="new-section-code"
                                    placeholder="مثال: TRAFFIC"
                                    value={newCode}
                                    onChange={(e) => setNewCode(e.target.value)}
                                    className="h-8"
                                />
                            </div>
                            <div>
                                <Label htmlFor="new-section-name" className="text-xs">
                                    اسم القسم
                                </Label>
                                <Input
                                    id="new-section-name"
                                    placeholder="مثال: المرور"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    className="h-8"
                                />
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleAddNew}
                                disabled={!newCode.trim() || !newName.trim()}
                                className="flex-1"
                            >
                                إضافة
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleCancelNew}
                                className="flex-1"
                            >
                                إلغاء
                            </Button>
                        </div>
                    </div>
                ) : (
                    <Command>
                        <CommandInput placeholder="بحث عن قسم..." />
                        <CommandList>
                            <CommandEmpty>لا توجد أقسام مطابقة</CommandEmpty>
                            <CommandGroup>
                                {sections.map((section) => (
                                    <CommandItem
                                        key={section.value}
                                        value={section.value}
                                        onSelect={() => handleSelect(section.value)}
                                    >
                                        <Check
                                            className={cn(
                                                "ml-2 h-4 w-4",
                                                value === section.value ? "opacity-100" : "opacity-0"
                                            )}
                                        />
                                        <div className="flex flex-col">
                                            <span>{section.label}</span>
                                            <span className="text-xs text-muted-foreground">
                                                {section.value}
                                            </span>
                                        </div>
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                            <CommandSeparator />
                            <CommandGroup>
                                <CommandItem
                                    onSelect={() => setIsAddingNew(true)}
                                    className="text-primary"
                                >
                                    <Plus className="ml-2 h-4 w-4" />
                                    إضافة قسم جديد
                                </CommandItem>
                            </CommandGroup>
                        </CommandList>
                    </Command>
                )}
            </PopoverContent>
        </Popover>
    )
}
