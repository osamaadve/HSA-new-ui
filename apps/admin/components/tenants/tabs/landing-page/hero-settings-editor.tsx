'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Trash2, Image, Layout, Sparkles, Type, MousePointer } from 'lucide-react'
import type { HeroEnhancedContent, HeroCta, HeroLayout, HeroBackground, HeroDecoration } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'

interface Props {
    content: HeroEnhancedContent
    onChange: (content: HeroEnhancedContent) => void
}

const LAYOUT_VARIANTS = [
    { value: 'centered', label: 'مركزي', preview: '═══\n░░░\n═══' },
    { value: 'left-aligned', label: 'يسار', preview: '═══\n░░░░░░\n═══' },
    { value: 'right-aligned', label: 'يمين', preview: '     ═══\n░░░░░░\n     ═══' },
    { value: 'split-image-right', label: 'صورة يمين', preview: '░░░ | 🖼️' },
    { value: 'split-image-left', label: 'صورة يسار', preview: '🖼️ | ░░░' },
]

const HEIGHT_OPTIONS = [
    { value: 'auto', label: 'تلقائي' },
    { value: 'medium', label: 'متوسط' },
    { value: 'large', label: 'كبير' },
    { value: 'screen', label: 'كامل الشاشة' },
]

const CONTENT_WIDTH_OPTIONS = [
    { value: 'narrow', label: 'ضيق' },
    { value: 'default', label: 'افتراضي' },
    { value: 'wide', label: 'عريض' },
]

const HEADING_SIZES = [
    { value: 'default', label: 'عادي', size: '2.5rem' },
    { value: 'large', label: 'كبير', size: '3.5rem' },
    { value: 'xl', label: 'ضخم', size: '4.5rem' },
]

const BACKGROUND_TYPES = [
    { value: 'gradient', label: 'تدرج' },
    { value: 'color', label: 'لون' },
    { value: 'image', label: 'صورة' },
    { value: 'video', label: 'فيديو' },
]

const CTA_STYLES = [
    { value: 'primary', label: 'أساسي' },
    { value: 'secondary', label: 'ثانوي' },
    { value: 'outline', label: 'محدد' },
    { value: 'ghost', label: 'شفاف' },
]

const CTA_SIZES = [
    { value: 'sm', label: 'صغير' },
    { value: 'md', label: 'متوسط' },
    { value: 'lg', label: 'كبير' },
]

const DEFAULT_CONTENT: HeroEnhancedContent = {
    heading: '',
    subheading: '',
    layout: {
        variant: 'centered',
        height: 'large',
        contentWidth: 'default',
        verticalAlign: 'center',
    },
    background: {
        type: 'gradient',
    },
    decoration: {
        showPattern: true,
        showBlobs: true,
    },
    ctas: [],
    headingSize: 'default',
}

export function HeroSettingsEditor({ content, onChange }: Props) {
    const hero: HeroEnhancedContent = {
        ...DEFAULT_CONTENT,
        ...content,
        layout: { ...DEFAULT_CONTENT.layout, ...(content?.layout || {}) } as HeroLayout,
        background: { ...DEFAULT_CONTENT.background, ...(content?.background || {}) } as HeroBackground,
        decoration: { ...DEFAULT_CONTENT.decoration, ...(content?.decoration || {}) },
    }

    const update = (field: keyof HeroEnhancedContent, value: HeroEnhancedContent[keyof HeroEnhancedContent]) => {
        onChange({ ...hero, [field]: value })
    }

    const updateLayout = (field: keyof HeroLayout, value: HeroLayout[keyof HeroLayout]) => {
        onChange({ ...hero, layout: { ...hero.layout!, [field]: value } })
    }

    const updateBackground = (field: string, value: string | number | boolean) => {
        const keys = field.split('.')
        const bg = { ...hero.background! }
        let ref: Record<string, unknown> = bg
        for (let i = 0; i < keys.length - 1; i++) {
            ref[keys[i]] = { ...(ref[keys[i]] as Record<string, unknown>) }
            ref = ref[keys[i]] as Record<string, unknown>
        }
        ref[keys[keys.length - 1]] = value
        onChange({ ...hero, background: bg })
    }

    const updateDecoration = (field: keyof HeroDecoration, value: HeroDecoration[keyof HeroDecoration]) => {
        onChange({ ...hero, decoration: { ...hero.decoration, [field]: value } })
    }

    const addCta = () => {
        const ctas = hero.ctas || []
        if (ctas.length >= 3) return
        onChange({
            ...hero,
            ctas: [...ctas, { text: '', url: '#', style: 'primary', size: 'md' }]
        })
    }

    const updateCta = (index: number, field: keyof HeroCta, value: HeroCta[keyof HeroCta]) => {
        const ctas = [...(hero.ctas || [])]
        ctas[index] = { ...ctas[index], [field]: value }
        onChange({ ...hero, ctas })
    }

    const removeCta = (index: number) => {
        onChange({ ...hero, ctas: (hero.ctas || []).filter((_, i) => i !== index) })
    }

    return (
        <Tabs defaultValue="content" className="w-full">
            <TabsList className="grid w-full grid-cols-4 mb-4">
                <TabsTrigger value="content" className="text-xs">
                    <Type className="h-3 w-3 ml-1" />
                    المحتوى
                </TabsTrigger>
                <TabsTrigger value="layout" className="text-xs">
                    <Layout className="h-3 w-3 ml-1" />
                    التخطيط
                </TabsTrigger>
                <TabsTrigger value="background" className="text-xs">
                    <Image className="h-3 w-3 ml-1" />
                    الخلفية
                </TabsTrigger>
                <TabsTrigger value="ctas" className="text-xs">
                    <MousePointer className="h-3 w-3 ml-1" />
                    الأزرار
                </TabsTrigger>
            </TabsList>

            {/* Content Tab */}
            <TabsContent value="content" className="space-y-4">
                <div className="space-y-2">
                    <Label>الشارة (اختياري)</Label>
                    <div className="flex gap-2">
                        <Input
                            value={hero.badge || ''}
                            onChange={(e) => update('badge', e.target.value)}
                            placeholder="مثال: جديد، عرض خاص"
                            className="flex-1"
                        />
                        <Input
                            type="color"
                            value={hero.badgeColor || '#3B82F6'}
                            onChange={(e) => update('badgeColor', e.target.value)}
                            className="w-16"
                        />
                    </div>
                </div>

                <div className="space-y-2">
                    <Label>العنوان الرئيسي</Label>
                    <Input
                        value={hero.heading}
                        onChange={(e) => update('heading', e.target.value)}
                        placeholder="عنوان جذاب للزوار"
                    />
                </div>

                <div className="space-y-2">
                    <Label>حجم العنوان</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {HEADING_SIZES.map((size) => {
                            const isSelected = hero.headingSize === size.value
                            return (
                                <button
                                    key={size.value}
                                    type="button"
                                    onClick={() => update('headingSize', size.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center",
                                        isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    <div className="text-sm font-medium">{size.label}</div>
                                    <div className="text-xs text-muted-foreground">{size.size}</div>
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-2">
                    <Label>النص الفرعي</Label>
                    <Textarea
                        value={hero.subheading || ''}
                        onChange={(e) => update('subheading', e.target.value)}
                        placeholder="وصف مختصر لعرض القيمة"
                        rows={2}
                    />
                </div>

                <div className="space-y-2">
                    <Label>لون النص (اختياري)</Label>
                    <div className="flex gap-2">
                        <Input
                            type="color"
                            value={hero.textColor || '#FFFFFF'}
                            onChange={(e) => update('textColor', e.target.value)}
                            className="w-16"
                        />
                        <Input
                            value={hero.textColor || ''}
                            onChange={(e) => update('textColor', e.target.value)}
                            placeholder="تلقائي حسب الخلفية"
                        />
                    </div>
                </div>
            </TabsContent>

            {/* Layout Tab */}
            <TabsContent value="layout" className="space-y-4">
                <div className="space-y-3">
                    <Label>تخطيط القسم</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {LAYOUT_VARIANTS.slice(0, 3).map((layout) => {
                            const isSelected = hero.layout?.variant === layout.value
                            return (
                                <button
                                    key={layout.value}
                                    type="button"
                                    onClick={() => updateLayout('variant', layout.value)}
                                    className={cn(
                                        "p-3 rounded-lg border-2 transition-all text-center",
                                        isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    <div className="text-sm font-medium">{layout.label}</div>
                                </button>
                            )
                        })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        {LAYOUT_VARIANTS.slice(3).map((layout) => {
                            const isSelected = hero.layout?.variant === layout.value
                            return (
                                <button
                                    key={layout.value}
                                    type="button"
                                    onClick={() => updateLayout('variant', layout.value)}
                                    className={cn(
                                        "p-3 rounded-lg border-2 transition-all text-center",
                                        isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    <div className="text-sm font-medium">{layout.label}</div>
                                    <div className="text-xs text-muted-foreground font-mono">{layout.preview}</div>
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-3">
                    <Label>ارتفاع القسم</Label>
                    <div className="grid grid-cols-4 gap-2">
                        {HEIGHT_OPTIONS.map((opt) => {
                            const isSelected = hero.layout?.height === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateLayout('height', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-3">
                    <Label>عرض المحتوى</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {CONTENT_WIDTH_OPTIONS.map((opt) => {
                            const isSelected = hero.layout?.contentWidth === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateLayout('contentWidth', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                {/* Split layout image */}
                {(hero.layout?.variant === 'split-image-right' || hero.layout?.variant === 'split-image-left') && (
                    <div className="space-y-2 border rounded-lg p-4 bg-muted/30">
                        <Label>صورة القسم المنقسم</Label>
                        <Input
                            value={hero.media?.url || ''}
                            onChange={(e) => update('media', { ...hero.media, type: 'image', url: e.target.value, position: 'side' })}
                            placeholder="https://example.com/image.jpg"
                            dir="ltr"
                        />
                    </div>
                )}

                {/* Decorations */}
                <div className="space-y-3 border rounded-lg p-4">
                    <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4" />
                        <Label className="font-semibold">الزخارف</Label>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label className="text-sm">نمط الخلفية</Label>
                            <Switch
                                checked={hero.decoration?.showPattern !== false}
                                onCheckedChange={(checked) => updateDecoration('showPattern', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label className="text-sm">فقاعات متحركة</Label>
                            <Switch
                                checked={hero.decoration?.showBlobs !== false}
                                onCheckedChange={(checked) => updateDecoration('showBlobs', checked)}
                            />
                        </div>
                    </div>
                </div>
            </TabsContent>

            {/* Background Tab */}
            <TabsContent value="background" className="space-y-4">
                <div className="space-y-3">
                    <Label>نوع الخلفية</Label>
                    <div className="grid grid-cols-4 gap-2">
                        {BACKGROUND_TYPES.map((type) => {
                            const isSelected = hero.background?.type === type.value
                            return (
                                <button
                                    key={type.value}
                                    type="button"
                                    onClick={() => updateBackground('type', type.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    {type.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                {hero.background?.type === 'color' && (
                    <div className="space-y-2">
                        <Label>لون الخلفية</Label>
                        <div className="flex gap-2">
                            <Input
                                type="color"
                                value={hero.background?.color || '#1E40AF'}
                                onChange={(e) => updateBackground('color', e.target.value)}
                                className="w-16"
                            />
                            <Input
                                value={hero.background?.color || '#1E40AF'}
                                onChange={(e) => updateBackground('color', e.target.value)}
                            />
                        </div>
                    </div>
                )}

                {hero.background?.type === 'gradient' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>اللون الأول</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={hero.background?.gradient?.from || '#3B82F6'}
                                        onChange={(e) => updateBackground('gradient.from', e.target.value)}
                                        className="w-16"
                                    />
                                    <Input
                                        value={hero.background?.gradient?.from || '#3B82F6'}
                                        onChange={(e) => updateBackground('gradient.from', e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>اللون الثاني</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={hero.background?.gradient?.to || '#1E40AF'}
                                        onChange={(e) => updateBackground('gradient.to', e.target.value)}
                                        className="w-16"
                                    />
                                    <Input
                                        value={hero.background?.gradient?.to || '#1E40AF'}
                                        onChange={(e) => updateBackground('gradient.to', e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                        {/* Gradient preview */}
                        <div 
                            className="h-16 rounded-lg"
                            style={{
                                background: `linear-gradient(135deg, ${hero.background?.gradient?.from || '#3B82F6'}, ${hero.background?.gradient?.to || '#1E40AF'})`
                            }}
                        />
                    </div>
                )}

                {hero.background?.type === 'image' && (
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>رابط الصورة</Label>
                            <Input
                                value={hero.background?.image?.url || ''}
                                onChange={(e) => updateBackground('image.url', e.target.value)}
                                placeholder="https://example.com/hero-bg.jpg"
                                dir="ltr"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>لون التغطية</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={hero.background?.image?.overlay || '#000000'}
                                        onChange={(e) => updateBackground('image.overlay', e.target.value)}
                                        className="w-16"
                                    />
                                    <Input
                                        value={hero.background?.image?.overlay || ''}
                                        onChange={(e) => updateBackground('image.overlay', e.target.value)}
                                        placeholder="بدون"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>الشفافية ({hero.background?.image?.overlayOpacity || 50}%)</Label>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={hero.background?.image?.overlayOpacity || 50}
                                    onChange={(e) => updateBackground('image.overlayOpacity', parseInt(e.target.value))}
                                    className="w-full mt-2"
                                />
                            </div>
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>تأثير Parallax</Label>
                            <Switch
                                checked={hero.background?.image?.parallax || false}
                                onCheckedChange={(checked) => updateBackground('image.parallax', checked)}
                            />
                        </div>
                    </div>
                )}

                {hero.background?.type === 'video' && (
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>رابط الفيديو (MP4)</Label>
                            <Input
                                value={hero.background?.video?.url || ''}
                                onChange={(e) => updateBackground('video.url', e.target.value)}
                                placeholder="https://example.com/hero-video.mp4"
                                dir="ltr"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>صورة البوستر (اختياري)</Label>
                            <Input
                                value={hero.background?.video?.poster || ''}
                                onChange={(e) => updateBackground('video.poster', e.target.value)}
                                placeholder="https://example.com/poster.jpg"
                                dir="ltr"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>لون التغطية</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={hero.background?.video?.overlay || '#000000'}
                                        onChange={(e) => updateBackground('video.overlay', e.target.value)}
                                        className="w-16"
                                    />
                                    <Input
                                        value={hero.background?.video?.overlay || ''}
                                        onChange={(e) => updateBackground('video.overlay', e.target.value)}
                                        placeholder="بدون"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>الشفافية ({hero.background?.video?.overlayOpacity || 50}%)</Label>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={hero.background?.video?.overlayOpacity || 50}
                                    onChange={(e) => updateBackground('video.overlayOpacity', parseInt(e.target.value))}
                                    className="w-full mt-2"
                                />
                            </div>
                        </div>
                    </div>
                )}
            </TabsContent>

            {/* CTAs Tab */}
            <TabsContent value="ctas" className="space-y-4">
                <div className="flex items-center justify-between">
                    <Label className="text-base font-semibold">أزرار الـ CTA</Label>
                    <span className="text-xs text-muted-foreground">{(hero.ctas || []).length}/3</span>
                </div>

                {(hero.ctas || []).length === 0 ? (
                    <div className="text-center py-6 border-2 border-dashed rounded-lg">
                        <p className="text-sm text-muted-foreground mb-2">لا توجد أزرار</p>
                        <Button type="button" variant="outline" size="sm" onClick={addCta}>
                            <Plus className="h-4 w-4 ml-1" />
                            إضافة زر
                        </Button>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {(hero.ctas || []).map((cta, index) => (
                            <div key={index} className="border rounded-lg p-4 space-y-3 bg-muted/30">
                                <div className="flex items-center justify-between">
                                    <Label className="font-medium">زر {index + 1}</Label>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => removeCta(index)}
                                        className="text-destructive"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs">النص</Label>
                                        <Input
                                            value={cta.text}
                                            onChange={(e) => updateCta(index, 'text', e.target.value)}
                                            placeholder="ابدأ الآن"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">الرابط</Label>
                                        <Input
                                            value={cta.url}
                                            onChange={(e) => updateCta(index, 'url', e.target.value)}
                                            placeholder="#contact"
                                            dir="ltr"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs">النمط</Label>
                                        <div className="grid grid-cols-4 gap-1">
                                            {CTA_STYLES.map((style) => (
                                                <button
                                                    key={style.value}
                                                    type="button"
                                                    onClick={() => updateCta(index, 'style', style.value)}
                                                    className={cn(
                                                        "p-1 rounded text-xs transition-all",
                                                        cta.style === style.value 
                                                            ? "bg-primary text-white" 
                                                            : "bg-muted hover:bg-muted/80"
                                                    )}
                                                >
                                                    {style.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">الحجم</Label>
                                        <div className="grid grid-cols-3 gap-1">
                                            {CTA_SIZES.map((size) => (
                                                <button
                                                    key={size.value}
                                                    type="button"
                                                    onClick={() => updateCta(index, 'size', size.value)}
                                                    className={cn(
                                                        "p-1 rounded text-xs transition-all",
                                                        cta.size === size.value 
                                                            ? "bg-primary text-white" 
                                                            : "bg-muted hover:bg-muted/80"
                                                    )}
                                                >
                                                    {size.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {(hero.ctas || []).length > 0 && (hero.ctas || []).length < 3 && (
                    <Button type="button" variant="outline" size="sm" onClick={addCta} className="w-full">
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة زر آخر
                    </Button>
                )}
            </TabsContent>
        </Tabs>
    )
}
