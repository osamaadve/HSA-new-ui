'use client'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Paintbrush, Layout, Sparkles, Eye, Monitor, Tablet, Smartphone, Settings2 } from 'lucide-react'
import type { SectionStyleOverrides, SectionBackground, SectionPadding, SectionLayout, SectionAnimation, SectionVisibility } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'
import { MediaPickerInline } from '@/components/media/media-picker-inline'
import { getMediaFileUrl, urlToMediaStub } from '@/lib/media/media-url-helpers'

interface Props {
    styleOverrides: SectionStyleOverrides
    onChange: (overrides: SectionStyleOverrides) => void
    tenantId?: string
}

const BACKGROUND_TYPES = [
    { value: 'color', label: 'لون' },
    { value: 'gradient', label: 'تدرج' },
    { value: 'image', label: 'صورة' },
]

const GRADIENT_DIRECTIONS = [
    { value: 'to-b', label: '↓', title: 'أعلى لأسفل' },
    { value: 'to-t', label: '↑', title: 'أسفل لأعلى' },
    { value: 'to-r', label: '←', title: 'يمين ليسار' },
    { value: 'to-l', label: '→', title: 'يسار ليمين' },
    { value: 'to-br', label: '↙', title: 'قطري' },
    { value: 'to-bl', label: '↘', title: 'قطري معكوس' },
]

const PADDING_OPTIONS = [
    { value: 'none', label: 'بدون', py: '0' },
    { value: 'sm', label: 'صغير', py: '2rem' },
    { value: 'md', label: 'متوسط', py: '4rem' },
    { value: 'lg', label: 'كبير', py: '6rem' },
    { value: 'xl', label: 'كبير جداً', py: '8rem' },
]

const ALIGNMENT_OPTIONS = [
    { value: 'right', label: 'يمين' },
    { value: 'center', label: 'وسط' },
    { value: 'left', label: 'يسار' },
]

const MAX_WIDTH_OPTIONS = [
    { value: 'narrow', label: 'ضيق' },
    { value: 'default', label: 'افتراضي' },
    { value: 'wide', label: 'عريض' },
    { value: 'full', label: 'كامل' },
]

const COLUMN_OPTIONS = [
    { value: 2, label: '2 أعمدة' },
    { value: 3, label: '3 أعمدة' },
    { value: 4, label: '4 أعمدة' },
]

const ANIMATION_TYPES = [
    { value: 'none', label: 'بدون' },
    { value: 'fade', label: 'تلاشي' },
    { value: 'slide-up', label: 'انزلاق للأعلى' },
    { value: 'slide-right', label: 'انزلاق للجانب' },
    { value: 'scale', label: 'تكبير' },
]

const DEFAULT_STYLE: SectionStyleOverrides = {
    background: { type: 'color' },
    padding: { top: 'lg', bottom: 'lg' },
    layout: { alignment: 'center', maxWidth: 'default' },
    animation: { type: 'fade', delay: 0 },
    visibility: { desktop: true, tablet: true, mobile: true },
}

export function SectionStyleEditor({ styleOverrides, onChange, tenantId }: Props) {
    const mediaApiBasePath = tenantId ? `/api/admin/tenants/${tenantId}/media` : undefined
    const style: SectionStyleOverrides = {
        ...DEFAULT_STYLE,
        ...styleOverrides,
        background: { ...DEFAULT_STYLE.background, ...(styleOverrides?.background || {}) } as SectionBackground,
        padding: { ...DEFAULT_STYLE.padding, ...(styleOverrides?.padding || {}) } as SectionPadding,
        layout: { ...DEFAULT_STYLE.layout, ...(styleOverrides?.layout || {}) } as SectionLayout,
        animation: { ...DEFAULT_STYLE.animation, ...(styleOverrides?.animation || {}) } as SectionAnimation,
        visibility: { ...DEFAULT_STYLE.visibility, ...(styleOverrides?.visibility || {}) } as SectionVisibility,
    }

    const updateStyle = (path: string, value: string | number | boolean) => {
        const keys = path.split('.')
        const newStyle = { ...style }
        let ref: Record<string, unknown> = newStyle

        for (let i = 0; i < keys.length - 1; i++) {
            ref[keys[i]] = { ...(ref[keys[i]] as Record<string, unknown>) }
            ref = ref[keys[i]] as Record<string, unknown>
        }
        ref[keys[keys.length - 1]] = value

        onChange(newStyle)
    }

    return (
        <Tabs defaultValue="background" className="w-full">
            <TabsList className="grid w-full grid-cols-5">
                <TabsTrigger value="background" className="text-xs">
                    <Paintbrush className="h-3 w-3 ms-1" />
                    الخلفية
                </TabsTrigger>
                <TabsTrigger value="spacing" className="text-xs">
                    <Layout className="h-3 w-3 ms-1" />
                    التباعد
                </TabsTrigger>
                <TabsTrigger value="animation" className="text-xs">
                    <Sparkles className="h-3 w-3 ms-1" />
                    الحركة
                </TabsTrigger>
                <TabsTrigger value="visibility" className="text-xs">
                    <Eye className="h-3 w-3 ms-1" />
                    الظهور
                </TabsTrigger>
                <TabsTrigger value="advanced" className="text-xs">
                    <Settings2 className="h-3 w-3 ms-1" />
                    متقدم
                </TabsTrigger>
            </TabsList>

            {/* Background Tab */}
            <TabsContent value="background" className="space-y-4 mt-4">
                <div className="space-y-3">
                    <Label>نوع الخلفية</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {BACKGROUND_TYPES.map((type) => {
                            const isSelected = style.background?.type === type.value
                            return (
                                <button
                                    key={type.value}
                                    type="button"
                                    onClick={() => updateStyle('background.type', type.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {type.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                {style.background?.type === 'color' && (
                    <div className="space-y-2">
                        <Label>لون الخلفية</Label>
                        <div className="flex gap-2">
                            <Input
                                type="color"
                                value={style.background?.color || '#FFFFFF'}
                                onChange={(e) => updateStyle('background.color', e.target.value)}
                                className="h-10 w-16"
                            />
                            <Input
                                value={style.background?.color || ''}
                                onChange={(e) => updateStyle('background.color', e.target.value)}
                                placeholder="شفاف (افتراضي)"
                            />
                        </div>
                    </div>
                )}

                {style.background?.type === 'gradient' && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>اللون الأول</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={style.background?.gradient?.from || '#3B82F6'}
                                        onChange={(e) => updateStyle('background.gradient.from', e.target.value)}
                                        className="h-10 w-16"
                                    />
                                    <Input
                                        value={style.background?.gradient?.from || '#3B82F6'}
                                        onChange={(e) => updateStyle('background.gradient.from', e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>اللون الثاني</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={style.background?.gradient?.to || '#1E40AF'}
                                        onChange={(e) => updateStyle('background.gradient.to', e.target.value)}
                                        className="h-10 w-16"
                                    />
                                    <Input
                                        value={style.background?.gradient?.to || '#1E40AF'}
                                        onChange={(e) => updateStyle('background.gradient.to', e.target.value)}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>اتجاه التدرج</Label>
                            <div className="grid grid-cols-6 gap-2">
                                {GRADIENT_DIRECTIONS.map((dir) => {
                                    const isSelected = style.background?.gradient?.direction === dir.value
                                    return (
                                        <button
                                            key={dir.value}
                                            type="button"
                                            onClick={() => updateStyle('background.gradient.direction', dir.value)}
                                            title={dir.title}
                                            className={cn(
                                                "p-2 rounded-lg border-2 transition-all text-center text-lg",
                                                isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                            )}
                                        >
                                            {dir.label}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                        {/* Gradient Preview */}
                        <div 
                            className="h-12 rounded-lg"
                            style={{
                                background: `linear-gradient(${
                                    style.background?.gradient?.direction?.replace('to-', 'to ').replace('-', ' ') || 'to bottom'
                                }, ${style.background?.gradient?.from || '#3B82F6'}, ${style.background?.gradient?.to || '#1E40AF'})`
                            }}
                        />
                    </div>
                )}

                {style.background?.type === 'image' && (
                    <div className="space-y-4">
                        <div className="space-y-2">
                            <Label>صورة الخلفية</Label>
                            <MediaPickerInline
                                value={urlToMediaStub(style.background?.image?.url)}
                                onChange={(file) => updateStyle('background.image.url', getMediaFileUrl(file))}
                                fileTypeFilter="image"
                                placeholder="اختر صورة الخلفية"
                                apiBasePath={mediaApiBasePath}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>لون التغطية</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={style.background?.image?.overlay || '#000000'}
                                        onChange={(e) => updateStyle('background.image.overlay', e.target.value)}
                                        className="h-10 w-16"
                                    />
                                    <Input
                                        value={style.background?.image?.overlay || ''}
                                        onChange={(e) => updateStyle('background.image.overlay', e.target.value)}
                                        placeholder="بدون تغطية"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>شفافية التغطية ({style.background?.image?.overlayOpacity || 50}%)</Label>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={style.background?.image?.overlayOpacity || 50}
                                    onChange={(e) => updateStyle('background.image.overlayOpacity', parseInt(e.target.value))}
                                    className="w-full"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>حجم الصورة</Label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'cover', label: 'ملء' },
                                    { value: 'contain', label: 'احتواء' },
                                    { value: 'fixed', label: 'ثابت' },
                                ].map((pos) => {
                                    const isSelected = style.background?.image?.position === pos.value
                                    return (
                                        <button
                                            key={pos.value}
                                            type="button"
                                            onClick={() => updateStyle('background.image.position', pos.value)}
                                            className={cn(
                                                "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                                isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                            )}
                                        >
                                            {pos.label}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                )}
            </TabsContent>

            {/* Spacing Tab */}
            <TabsContent value="spacing" className="space-y-4 mt-4">
                <div className="space-y-3">
                    <Label>التباعد العلوي</Label>
                    <div className="grid grid-cols-5 gap-2">
                        {PADDING_OPTIONS.map((opt) => {
                            const isSelected = style.padding?.top === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateStyle('padding.top', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-xs",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-3">
                    <Label>التباعد السفلي</Label>
                    <div className="grid grid-cols-5 gap-2">
                        {PADDING_OPTIONS.map((opt) => {
                            const isSelected = style.padding?.bottom === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateStyle('padding.bottom', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-xs",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-3">
                    <Label>محاذاة المحتوى</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {ALIGNMENT_OPTIONS.map((opt) => {
                            const isSelected = style.layout?.alignment === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateStyle('layout.alignment', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-3">
                    <Label>أقصى عرض للمحتوى</Label>
                    <div className="grid grid-cols-4 gap-2">
                        {MAX_WIDTH_OPTIONS.map((opt) => {
                            const isSelected = style.layout?.maxWidth === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateStyle('layout.maxWidth', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-3">
                    <Label>عدد الأعمدة (للأقسام التي تدعم)</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {COLUMN_OPTIONS.map((opt) => {
                            const isSelected = style.layout?.columns === opt.value
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => updateStyle('layout.columns', opt.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </div>
            </TabsContent>

            {/* Animation Tab */}
            <TabsContent value="animation" className="space-y-4 mt-4">
                <div className="space-y-3">
                    <Label>نوع الحركة</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {ANIMATION_TYPES.map((anim) => {
                            const isSelected = style.animation?.type === anim.value
                            return (
                                <button
                                    key={anim.value}
                                    type="button"
                                    onClick={() => updateStyle('animation.type', anim.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {anim.label}
                                </button>
                            )
                        })}
                    </div>
                </div>

                {style.animation?.type !== 'none' && (
                    <div className="space-y-2">
                        <Label>تأخير الحركة ({style.animation?.delay || 0}ms)</Label>
                        <input
                            type="range"
                            min="0"
                            max="1000"
                            step="100"
                            value={style.animation?.delay || 0}
                            onChange={(e) => updateStyle('animation.delay', parseInt(e.target.value))}
                            className="w-full"
                        />
                    </div>
                )}
            </TabsContent>

            {/* Visibility Tab */}
            <TabsContent value="visibility" className="space-y-4 mt-4">
                <p className="text-sm text-muted-foreground">
                    تحكم في ظهور القسم على أحجام الشاشات المختلفة
                </p>
                
                <div className="space-y-3">
                    <div className="flex items-center justify-between rounded-lg border p-3">
                        <div className="flex items-center gap-2">
                            <Monitor className="h-4 w-4" />
                            <Label>سطح المكتب</Label>
                        </div>
                        <Switch
                            checked={style.visibility?.desktop !== false}
                            onCheckedChange={(checked) => updateStyle('visibility.desktop', checked)}
                        />
                    </div>
                    
                    <div className="flex items-center justify-between rounded-lg border p-3">
                        <div className="flex items-center gap-2">
                            <Tablet className="h-4 w-4" />
                            <Label>الأجهزة اللوحية</Label>
                        </div>
                        <Switch
                            checked={style.visibility?.tablet !== false}
                            onCheckedChange={(checked) => updateStyle('visibility.tablet', checked)}
                        />
                    </div>
                    
                    <div className="flex items-center justify-between rounded-lg border p-3">
                        <div className="flex items-center gap-2">
                            <Smartphone className="h-4 w-4" />
                            <Label>الهواتف</Label>
                        </div>
                        <Switch
                            checked={style.visibility?.mobile !== false}
                            onCheckedChange={(checked) => updateStyle('visibility.mobile', checked)}
                        />
                    </div>
                </div>
            </TabsContent>

            {/* Advanced Tab */}
            <TabsContent value="advanced" className="space-y-4 mt-4">
                <p className="text-sm text-muted-foreground">
                    تجاوز الإعدادات العامة لهذا القسم فقط
                </p>

                {/* Card Variant Override */}
                <div className="space-y-3">
                    <Label>نمط البطاقات (لهذا القسم)</Label>
                    <div className="grid grid-cols-5 gap-2">
                        {[
                            { value: 'default', label: 'افتراضي', desc: 'يتبع الإعدادات العامة' },
                            { value: 'premium', label: 'متقدم', desc: 'تأثيرات متقدمة وتوهج' },
                            { value: 'glass', label: 'زجاجي', desc: 'تأثير شفافية' },
                            { value: 'flat', label: 'مسطح', desc: 'بدون ظل أو حدود' },
                            { value: 'outlined', label: 'محدد', desc: 'حدود فقط' },
                        ].map((variant) => {
                            const isSelected = (style.cardVariant || 'default') === variant.value
                            return (
                                <button
                                    key={variant.value}
                                    type="button"
                                    onClick={() => updateStyle('cardVariant', variant.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    <div className="text-sm font-medium">{variant.label}</div>
                                    <div className="text-[10px] text-muted-foreground">{variant.desc}</div>
                                </button>
                            )
                        })}
                    </div>
                </div>

                {/* Heading Style Override */}
                <div className="space-y-3">
                    <Label>نمط العنوان (لهذا القسم)</Label>
                    <div className="grid grid-cols-3 gap-2">
                        {[
                            { value: 'gradient', label: 'متدرج', desc: 'تدرج لوني' },
                            { value: 'solid', label: 'لون واحد', desc: 'لون أساسي فقط' },
                            { value: 'underline', label: 'مع خط سفلي', desc: 'خط تحت العنوان' },
                        ].map((hs) => {
                            const isSelected = (style.headingStyle || 'gradient') === hs.value
                            return (
                                <button
                                    key={hs.value}
                                    type="button"
                                    onClick={() => updateStyle('headingStyle', hs.value)}
                                    className={cn(
                                        "p-3 rounded-lg border-2 transition-all text-center",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    <div className="text-sm font-medium">{hs.label}</div>
                                    <div className="text-[10px] text-muted-foreground">{hs.desc}</div>
                                </button>
                            )
                        })}
                    </div>
                </div>

                {/* Custom CSS Class */}
                <div className="space-y-2">
                    <Label>فئة CSS مخصصة</Label>
                    <Input
                        value={style.customClass || ''}
                        onChange={(e) => updateStyle('customClass', e.target.value)}
                        placeholder="مثال: my-custom-section"
                        dir="ltr"
                        className="font-mono text-sm"
                    />
                    <p className="text-xs text-muted-foreground">
                        أضف فئة CSS مخصصة لتطبيق أنماط إضافية
                    </p>
                </div>
            </TabsContent>
        </Tabs>
    )
}
