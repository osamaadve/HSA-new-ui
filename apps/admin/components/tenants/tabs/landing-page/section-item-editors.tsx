'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Plus, Trash2, Star } from 'lucide-react'

// ═══════════════════════════════════════════════════════════════════════════
// Common Icons for selection
// ═══════════════════════════════════════════════════════════════════════════
export const COMMON_ICONS = [
    '⚡', '🎯', '💬', '🔒', '💰', '🌟', '🚀', '✅', '📱', '🛡️',
    '⏱️', '🎨', '📊', '🔧', '💡', '🏆', '❤️', '👥', '📋', '🕐',
    '⭐', '🌍', '📞', '✉️', '📍', '🏠', '🚗', '✈️', '🎓', '💼'
]

// ═══════════════════════════════════════════════════════════════════════════
// Type Definitions
// ═══════════════════════════════════════════════════════════════════════════
export interface FeatureItem {
    icon?: string
    title: string
    description: string
}

export interface StatisticItem {
    icon?: string
    value: string
    label: string
}

export interface TestimonialItem {
    name: string
    role?: string
    content: string
    rating?: number
    avatar_url?: string
}

export interface FaqItem {
    question: string
    answer: string
}

export interface GalleryItem {
    image_url: string
    caption?: string
}

export interface PricingItem {
    name: string
    price: string
    period?: string
    features: string[]
    cta_text?: string
    cta_url?: string
    recommended?: boolean
}

export interface ServiceItemStatic {
    icon?: string
    title: string
    description: string
}

export interface ProductItemStatic {
    icon?: string
    title: string
    description: string
    price?: string
    badge?: string
}

// ═══════════════════════════════════════════════════════════════════════════
// Icon Picker Component
// ═══════════════════════════════════════════════════════════════════════════
interface IconPickerProps {
    value?: string
    onChange: (icon: string) => void
}

export function IconPicker({ value, onChange }: IconPickerProps) {
    return (
        <div className="space-y-2">
            <Label>الأيقونة</Label>
            <div className="flex flex-wrap gap-2 p-2 border rounded-md max-h-24 overflow-y-auto">
                {COMMON_ICONS.map((icon) => (
                    <button
                        key={icon}
                        type="button"
                        onClick={() => onChange(icon)}
                        className={`w-8 h-8 flex items-center justify-center text-lg rounded hover:bg-muted transition-colors ${
                            value === icon ? 'bg-primary/20 ring-2 ring-primary' : ''
                        }`}
                    >
                        {icon}
                    </button>
                ))}
            </div>
            <Input
                value={value || ''}
                onChange={(e) => onChange(e.target.value)}
                placeholder="أو اكتب إيموجي مخصص"
                className="text-center"
            />
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Features Items Editor
// ═══════════════════════════════════════════════════════════════════════════
interface FeaturesItemsEditorProps {
    items: FeatureItem[]
    onChange: (items: FeatureItem[]) => void
}

export function FeaturesItemsEditor({ items = [], onChange }: FeaturesItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { icon: '⭐', title: '', description: '' }])
    }

    const updateItem = (index: number, field: keyof FeatureItem, value: string) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">عناصر المميزات ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة ميزة
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد مميزات. اضغط &quot;إضافة ميزة&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">ميزة {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            <div className="grid grid-cols-[60px_1fr] gap-2">
                                <div>
                                    <Input
                                        value={item.icon || ''}
                                        onChange={(e) => updateItem(index, 'icon', e.target.value)}
                                        placeholder="🌟"
                                        className="text-center text-lg"
                                    />
                                </div>
                                <Input
                                    value={item.title}
                                    onChange={(e) => updateItem(index, 'title', e.target.value)}
                                    placeholder="عنوان الميزة"
                                />
                            </div>
                            <Textarea
                                value={item.description}
                                onChange={(e) => updateItem(index, 'description', e.target.value)}
                                placeholder="وصف الميزة"
                                rows={2}
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Statistics Items Editor
// ═══════════════════════════════════════════════════════════════════════════
interface StatisticsItemsEditorProps {
    items: StatisticItem[]
    onChange: (items: StatisticItem[]) => void
}

export function StatisticsItemsEditor({ items = [], onChange }: StatisticsItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { icon: '📊', value: '', label: '' }])
    }

    const updateItem = (index: number, field: keyof StatisticItem, value: string) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">الإحصائيات ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة إحصائية
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد إحصائيات. اضغط &quot;إضافة إحصائية&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="grid grid-cols-2 gap-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">إحصائية {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            <Input
                                value={item.icon || ''}
                                onChange={(e) => updateItem(index, 'icon', e.target.value)}
                                placeholder="🏆"
                                className="text-center text-lg"
                            />
                            <Input
                                value={item.value}
                                onChange={(e) => updateItem(index, 'value', e.target.value)}
                                placeholder="القيمة (مثل: +500)"
                            />
                            <Input
                                value={item.label}
                                onChange={(e) => updateItem(index, 'label', e.target.value)}
                                placeholder="التسمية (مثل: عميل)"
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Testimonials Items Editor
// ═══════════════════════════════════════════════════════════════════════════
interface TestimonialsItemsEditorProps {
    items: TestimonialItem[]
    onChange: (items: TestimonialItem[]) => void
}

export function TestimonialsItemsEditor({ items = [], onChange }: TestimonialsItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { name: '', role: '', content: '', rating: 5 }])
    }

    const updateItem = (index: number, field: keyof TestimonialItem, value: string | number) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">آراء العملاء ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة رأي
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد آراء. اضغط &quot;إضافة رأي&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">رأي {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Input
                                    value={item.name}
                                    onChange={(e) => updateItem(index, 'name', e.target.value)}
                                    placeholder="اسم العميل"
                                />
                                <Input
                                    value={item.role || ''}
                                    onChange={(e) => updateItem(index, 'role', e.target.value)}
                                    placeholder="المنصب (اختياري)"
                                />
                            </div>
                            <Textarea
                                value={item.content}
                                onChange={(e) => updateItem(index, 'content', e.target.value)}
                                placeholder="نص الرأي"
                                rows={2}
                            />
                            <div className="flex items-center gap-2">
                                <Label className="text-sm">التقييم:</Label>
                                <div className="flex gap-1">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            onClick={() => updateItem(index, 'rating', star)}
                                            className="text-lg"
                                        >
                                            <Star
                                                className={`h-5 w-5 ${
                                                    star <= (item.rating || 0)
                                                        ? 'fill-warning text-warning'
                                                        : 'text-muted-foreground/70'
                                                }`}
                                            />
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <Input
                                value={item.avatar_url || ''}
                                onChange={(e) => updateItem(index, 'avatar_url', e.target.value)}
                                placeholder="رابط صورة العميل (اختياري)"
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// FAQ Items Editor
// ═══════════════════════════════════════════════════════════════════════════
interface FaqItemsEditorProps {
    items: FaqItem[]
    onChange: (items: FaqItem[]) => void
}

export function FaqItemsEditor({ items = [], onChange }: FaqItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { question: '', answer: '' }])
    }

    const updateItem = (index: number, field: keyof FaqItem, value: string) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">الأسئلة والأجوبة ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة سؤال
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد أسئلة. اضغط &quot;إضافة سؤال&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">سؤال {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            <Input
                                value={item.question}
                                onChange={(e) => updateItem(index, 'question', e.target.value)}
                                placeholder="السؤال"
                            />
                            <Textarea
                                value={item.answer}
                                onChange={(e) => updateItem(index, 'answer', e.target.value)}
                                placeholder="الجواب"
                                rows={3}
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Gallery Items Editor
// ═══════════════════════════════════════════════════════════════════════════
interface GalleryItemsEditorProps {
    items: GalleryItem[]
    onChange: (items: GalleryItem[]) => void
}

export function GalleryItemsEditor({ items = [], onChange }: GalleryItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { image_url: '', caption: '' }])
    }

    const updateItem = (index: number, field: keyof GalleryItem, value: string) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">صور المعرض ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة صورة
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد صور. اضغط &quot;إضافة صورة&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="grid grid-cols-2 gap-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">صورة {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            {item.image_url && (
                                <div className="aspect-square rounded overflow-hidden bg-muted">
                                    <img
                                        src={item.image_url}
                                        alt={item.caption || ''}
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                            (e.target as HTMLImageElement).style.display = 'none'
                                        }}
                                    />
                                </div>
                            )}
                            <Input
                                value={item.image_url}
                                onChange={(e) => updateItem(index, 'image_url', e.target.value)}
                                placeholder="رابط الصورة"
                            />
                            <Input
                                value={item.caption || ''}
                                onChange={(e) => updateItem(index, 'caption', e.target.value)}
                                placeholder="وصف الصورة (اختياري)"
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Pricing Items Editor
// ═══════════════════════════════════════════════════════════════════════════
interface PricingItemsEditorProps {
    items: PricingItem[]
    onChange: (items: PricingItem[]) => void
}

export function PricingItemsEditor({ items = [], onChange }: PricingItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { 
            name: '', 
            price: '', 
            period: 'شهرياً',
            features: [],
            cta_text: 'اشترك الآن',
            recommended: false
        }])
    }

    const updateItem = (index: number, field: keyof PricingItem, value: string | boolean | string[]) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    const addFeature = (index: number) => {
        const newItems = [...items]
        newItems[index].features = [...(newItems[index].features || []), '']
        onChange(newItems)
    }

    const updateFeature = (itemIndex: number, featureIndex: number, value: string) => {
        const newItems = [...items]
        newItems[itemIndex].features[featureIndex] = value
        onChange(newItems)
    }

    const removeFeature = (itemIndex: number, featureIndex: number) => {
        const newItems = [...items]
        newItems[itemIndex].features = newItems[itemIndex].features.filter((_, i) => i !== featureIndex)
        onChange(newItems)
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">خطط الأسعار ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة خطة
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد خطط أسعار. اضغط &quot;إضافة خطة&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="space-y-4 max-h-[400px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div 
                            key={index} 
                            className={`border rounded-lg p-4 space-y-3 ${
                                item.recommended ? 'border-primary bg-primary/5' : 'bg-muted/30'
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">خطة {index + 1}</span>
                                <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-1">
                                        <Switch
                                            checked={item.recommended || false}
                                            onCheckedChange={(checked) => updateItem(index, 'recommended', checked)}
                                        />
                                        <span className="text-xs">مميزة</span>
                                    </div>
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="h-6 w-6 text-destructive"
                                        onClick={() => removeItem(index)}
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </Button>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-2">
                                <Input
                                    value={item.name}
                                    onChange={(e) => updateItem(index, 'name', e.target.value)}
                                    placeholder="اسم الخطة"
                                />
                                <Input
                                    value={item.price}
                                    onChange={(e) => updateItem(index, 'price', e.target.value)}
                                    placeholder="السعر (مثل: 99 ر.س)"
                                />
                            </div>
                            
                            <div className="grid grid-cols-2 gap-2">
                                <Input
                                    value={item.period || ''}
                                    onChange={(e) => updateItem(index, 'period', e.target.value)}
                                    placeholder="الفترة (مثل: شهرياً)"
                                />
                                <Input
                                    value={item.cta_text || ''}
                                    onChange={(e) => updateItem(index, 'cta_text', e.target.value)}
                                    placeholder="نص الزر"
                                />
                            </div>
                            
                            <Input
                                value={item.cta_url || ''}
                                onChange={(e) => updateItem(index, 'cta_url', e.target.value)}
                                placeholder="رابط الزر (اختياري)"
                            />
                            
                            {/* Features list */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <Label className="text-sm">المميزات</Label>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        className="h-6 text-xs"
                                        onClick={() => addFeature(index)}
                                    >
                                        <Plus className="h-3 w-3 ms-1" />
                                        إضافة
                                    </Button>
                                </div>
                                {(item.features || []).map((feature, fIndex) => (
                                    <div key={fIndex} className="flex gap-2">
                                        <Input
                                            value={feature}
                                            onChange={(e) => updateFeature(index, fIndex, e.target.value)}
                                            placeholder="ميزة"
                                            className="text-sm"
                                        />
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            className="h-8 w-8 text-destructive flex-shrink-0"
                                            onClick={() => removeFeature(index, fIndex)}
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Services Items Editor (Static Mode)
// ═══════════════════════════════════════════════════════════════════════════
interface ServicesItemsEditorProps {
    items: ServiceItemStatic[]
    onChange: (items: ServiceItemStatic[]) => void
}

export function ServicesItemsEditor({ items = [], onChange }: ServicesItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { icon: '📋', title: '', description: '' }])
    }

    const updateItem = (index: number, field: keyof ServiceItemStatic, value: string) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">عناصر الخدمات ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة خدمة
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد خدمات. اضغط &quot;إضافة خدمة&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">خدمة {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            <div className="grid grid-cols-[60px_1fr] gap-2">
                                <div>
                                    <Input
                                        value={item.icon || ''}
                                        onChange={(e) => updateItem(index, 'icon', e.target.value)}
                                        placeholder="📋"
                                        className="text-center text-lg"
                                    />
                                </div>
                                <Input
                                    value={item.title}
                                    onChange={(e) => updateItem(index, 'title', e.target.value)}
                                    placeholder="اسم الخدمة"
                                />
                            </div>
                            <Textarea
                                value={item.description}
                                onChange={(e) => updateItem(index, 'description', e.target.value)}
                                placeholder="وصف الخدمة"
                                rows={2}
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}

// ═══════════════════════════════════════════════════════════════════════════
// Products Items Editor (Static Mode)
// ═══════════════════════════════════════════════════════════════════════════
interface ProductsItemsEditorProps {
    items: ProductItemStatic[]
    onChange: (items: ProductItemStatic[]) => void
}

export function ProductsItemsEditor({ items = [], onChange }: ProductsItemsEditorProps) {
    const addItem = () => {
        onChange([...items, { icon: '📦', title: '', description: '', price: '', badge: '' }])
    }

    const updateItem = (index: number, field: keyof ProductItemStatic, value: string) => {
        const newItems = [...items]
        newItems[index] = { ...newItems[index], [field]: value }
        onChange(newItems)
    }

    const removeItem = (index: number) => {
        onChange(items.filter((_, i) => i !== index))
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="font-semibold">عناصر المنتجات ({items.length})</Label>
                <Button type="button" size="sm" variant="outline" onClick={addItem}>
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة منتج
                </Button>
            </div>
            
            {items.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4 border rounded-md">
                    لا توجد منتجات. اضغط &quot;إضافة منتج&quot; لإضافة عنصر جديد.
                </p>
            ) : (
                <div className="space-y-3 max-h-[300px] overflow-y-auto">
                    {items.map((item, index) => (
                        <div key={index} className="border rounded-lg p-3 space-y-2 bg-muted/30">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-medium">منتج {index + 1}</span>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="h-6 w-6 text-destructive"
                                    onClick={() => removeItem(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                            <div className="grid grid-cols-[60px_1fr] gap-2">
                                <div>
                                    <Input
                                        value={item.icon || ''}
                                        onChange={(e) => updateItem(index, 'icon', e.target.value)}
                                        placeholder="📦"
                                        className="text-center text-lg"
                                    />
                                </div>
                                <Input
                                    value={item.title}
                                    onChange={(e) => updateItem(index, 'title', e.target.value)}
                                    placeholder="اسم المنتج"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                <Input
                                    value={item.price || ''}
                                    onChange={(e) => updateItem(index, 'price', e.target.value)}
                                    placeholder="السعر (مثل: 99 ر.س)"
                                />
                                <Input
                                    value={item.badge || ''}
                                    onChange={(e) => updateItem(index, 'badge', e.target.value)}
                                    placeholder="شارة (مثل: جديد)"
                                />
                            </div>
                            <Textarea
                                value={item.description}
                                onChange={(e) => updateItem(index, 'description', e.target.value)}
                                placeholder="وصف المنتج"
                                rows={2}
                            />
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
