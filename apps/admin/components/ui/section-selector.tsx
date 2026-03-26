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

    // Validation: min 2 chars for code, min 2 chars for name (matching schema)
    const isValidCode = newCode.trim().length >= 2 && newCode.trim().length <= 20
    const isValidName = newName.trim().length >= 2 && newName.trim().length <= 100
    const canAdd = isValidCode && isValidName

    const handleAddNew = () => {
        if (canAdd) {
            onValueChange(newCode.trim().toUpperCase(), newName.trim())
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
                                    اسم القسم بالانجليزي (2-20 حرف)
                                </Label>
                                <Input
                                    id="new-section-code"
                                    placeholder="اسم القسم بالانجليزي"
                                    value={newCode}
                                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                                    className={cn("h-8", newCode && !isValidCode && "border-destructive")}
                                    maxLength={20}
                                />
                                {newCode && !isValidCode && (
                                    <p className="text-xs text-destructive mt-1">
                                        يجب أن يكون على الأقل 2 أحرف
                                    </p>
                                )}
                            </div>
                            <div>
                                <Label htmlFor="new-section-name" className="text-xs">
                                    اسم القسم بالعربي (2-100 حرف)
                                </Label>
                                <Input
                                    id="new-section-name"
                                    placeholder="اسم القسم بالعربي"
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    className={cn("h-8", newName && !isValidName && "border-destructive")}
                                    maxLength={100}
                                />
                                {newName && !isValidName && (
                                    <p className="text-xs text-destructive mt-1">
                                        يجب أن يكون على الأقل 2 أحرف
                                    </p>
                                )}
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleAddNew}
                                disabled={!canAdd}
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
                        {sections.length > 0 && (
                            <CommandInput placeholder="بحث عن قسم..." />
                        )}
                        <CommandList>
                            {sections.length === 0 ? (
                                <div className="p-3 text-center text-sm text-muted-foreground">
                                    يجب إضافة قسم
                                </div>
                            ) : (
                                <CommandEmpty>لا توجد أقسام مطابقة</CommandEmpty>
                            )}
                            <CommandGroup>
                                <CommandItem
                                    onSelect={() => setIsAddingNew(true)}
                                    className="text-primary"
                                >
                                    <Plus className="ml-2 h-4 w-4" />
                                    إضافة قسم جديد
                                </CommandItem>
                            </CommandGroup>
                            {sections.length > 0 && (
                                <>
                                    <CommandSeparator />
                                    <CommandGroup heading="الأقسام الموجودة">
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
                                </>
                            )}
                        </CommandList>
                    </Command>
                )}
            </PopoverContent>
        </Popover>
    )
}
