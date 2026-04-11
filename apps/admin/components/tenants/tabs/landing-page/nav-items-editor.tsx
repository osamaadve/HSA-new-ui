'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Trash2, GripVertical, Link, Hash, ExternalLink } from 'lucide-react'
import type { NavItem } from '@/lib/types/landing-page'

interface Props {
    items: NavItem[]
    onChange: (items: NavItem[]) => void
    maxItems?: number
}

const LINK_TYPES = [
    { value: 'section', label: 'قسم في الصفحة', icon: Hash, placeholder: '#features' },
    { value: 'link', label: 'رابط داخلي', icon: Link, placeholder: '/about' },
    { value: 'external', label: 'رابط خارجي', icon: ExternalLink, placeholder: 'https://example.com' },
] as const

const SECTION_PRESETS = [
    { value: '#hero_main', label: 'الرئيسية' },
    { value: '#features_main', label: 'المميزات' },
    { value: '#services_main', label: 'الخدمات' },
    { value: '#products_main', label: 'المنتجات' },
    { value: '#about_main', label: 'من نحن' },
    { value: '#stats_main', label: 'الإحصائيات' },
    { value: '#testimonials_main', label: 'آراء العملاء' },
    { value: '#faq_main', label: 'الأسئلة الشائعة' },
    { value: '#contact_main', label: 'تواصل معنا' },
    { value: '#pricing_main', label: 'الأسعار' },
]

export function NavItemsEditor({ items, onChange, maxItems = 10 }: Props) {
    const addItem = () => {
        if (items.length >= maxItems) return
        onChange([...items, { label: '', href: '#', type: 'section' }])
    }

    const updateItem = (index: number, field: keyof NavItem, value: string) => {
        const updated = [...items]
        updated[index] = { ...updated[index], [field]: value }
        onChange(updated)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    const moveItem = (index: number, direction: 'up' | 'down') => {
        if (direction === 'up' && index === 0) return
        if (direction === 'down' && index === items.length - 1) return
        
        const updated = [...items]
        const newIndex = direction === 'up' ? index - 1 : index + 1
        ;[updated[index], updated[newIndex]] = [updated[newIndex], updated[index]]
        onChange(updated)
    }

    const getLinkTypeInfo = (type: string) => {
        return LINK_TYPES.find(t => t.value === type) || LINK_TYPES[0]
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">عناصر القائمة</Label>
                <span className="text-xs text-muted-foreground">{items.length}/{maxItems}</span>
            </div>

            {items.length === 0 ? (
                <div className="text-center py-6 border-2 border-dashed rounded-lg">
                    <p className="text-sm text-muted-foreground mb-2">لا توجد عناصر في القائمة</p>
                    <Button type="button" variant="outline" size="sm" onClick={addItem}>
                        <Plus className="h-4 w-4 ms-1" />
                        إضافة عنصر
                    </Button>
                </div>
            ) : (
                <div className="space-y-3">
                    {items.map((item, index) => {
                        const typeInfo = getLinkTypeInfo(item.type)
                        return (
                            <div 
                                key={index} 
                                className="flex items-start gap-2 p-3 border rounded-lg bg-muted/30"
                            >
                                <div className="flex flex-col gap-1 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => moveItem(index, 'up')}
                                        disabled={index === 0}
                                        className="p-1 hover:bg-muted rounded disabled:opacity-30"
                                    >
                                        <GripVertical className="h-3 w-3" />
                                    </button>
                                </div>

                                <div className="flex-1 space-y-2">
                                    <div className="grid grid-cols-2 gap-2">
                                        <Input
                                            value={item.label}
                                            onChange={(e) => updateItem(index, 'label', e.target.value)}
                                            placeholder="نص الرابط"
                                        />
                                        <Select
                                            value={item.type}
                                            onValueChange={(value) => updateItem(index, 'type', value)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {LINK_TYPES.map((type) => (
                                                    <SelectItem key={type.value} value={type.value}>
                                                        <span className="flex items-center gap-2">
                                                            <type.icon className="h-3 w-3" />
                                                            <span>{type.label}</span>
                                                        </span>
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {item.type === 'section' ? (
                                        <Select
                                            value={item.href}
                                            onValueChange={(value) => updateItem(index, 'href', value)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر القسم" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {SECTION_PRESETS.map((section) => (
                                                    <SelectItem key={section.value} value={section.value}>
                                                        {section.label}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    ) : (
                                        <Input
                                            value={item.href}
                                            onChange={(e) => updateItem(index, 'href', e.target.value)}
                                            placeholder={typeInfo.placeholder}
                                            dir="ltr"
                                        />
                                    )}
                                </div>

                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => removeItem(index)}
                                    className="text-destructive hover:text-destructive"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        )
                    })}
                </div>
            )}

            {items.length > 0 && items.length < maxItems && (
                <Button type="button" variant="outline" size="sm" onClick={addItem} className="w-full">
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة عنصر آخر
                </Button>
            )}
        </div>
    )
}
