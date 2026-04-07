'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Trash2, Image, Layout, Sparkles, Type, MousePointer, Play, ChevronUp, ChevronDown } from 'lucide-react'
import type { HeroEnhancedContent, HeroCta, HeroLayout, HeroBackground, HeroDecoration, HeroContentAnimation, HeroTransitionStyle, HeroBgShape, HeroIntroAnimation, HeroMaskStyle, HeroCustomMask } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'
import { MediaPickerInline } from '@/components/media/media-picker-inline'
import { getMediaFileUrl, urlToMediaStub } from '@/lib/media/media-url-helpers'

interface Props {
    content: HeroEnhancedContent
    onChange: (content: HeroEnhancedContent) => void
    tenantId?: string
}

const LAYOUT_VARIANTS = [
    { value: 'centered', label: 'مركزي', preview: '═══\n░░░\n═══' },
    { value: 'left-aligned', label: 'يسار', preview: '═══\n░░░░░░\n═══' },
    { value: 'right-aligned', label: 'يمين', preview: '     ═══\n░░░░░░\n     ═══' },
    { value: 'split-image-right', label: 'صورة يمين', preview: '░░░ | [IMG]' },
    { value: 'split-image-left', label: 'صورة يسار', preview: '[IMG] | ░░░' },
] as const

const HEIGHT_OPTIONS = [
    { value: 'auto', label: 'تلقائي' },
    { value: 'medium', label: 'متوسط' },
    { value: 'large', label: 'كبير' },
    { value: 'screen', label: 'كامل الشاشة' },
] as const

const CONTENT_WIDTH_OPTIONS = [
    { value: 'narrow', label: 'ضيق' },
    { value: 'default', label: 'افتراضي' },
    { value: 'wide', label: 'عريض' },
] as const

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
    { value: 'slideshow', label: 'شرائح' },
]

const TRANSITION_STYLES: { value: HeroTransitionStyle; label: string }[] = [
    { value: 'fade', label: 'تلاشي' },
    { value: 'slide', label: 'انزلاق' },
    { value: 'zoom', label: 'تكبير' },
    { value: 'blur', label: 'ضبابي' },
    { value: 'flip', label: 'انقلاب' },
    { value: 'kenburns', label: 'Ken Burns' },
]

const INTRO_ANIMATIONS: { value: HeroIntroAnimation; label: string }[] = [
    { value: 'none', label: 'بدون' },
    { value: 'fade-up', label: 'ظهور للأعلى' },
    { value: 'fade-down', label: 'ظهور للأسفل' },
    { value: 'slide-right', label: 'انزلاق يمين' },
    { value: 'slide-left', label: 'انزلاق يسار' },
    { value: 'zoom-in', label: 'تكبير' },
    { value: 'blur-in', label: 'ظهور ضبابي' },
]

const BG_SHAPES: { value: HeroBgShape; label: string }[] = [
    { value: 'none', label: 'بدون' },
    { value: 'shatter', label: 'تكسير' },
    { value: 'paint-splash', label: 'رشّة طلاء' },
    { value: 'geometric', label: 'هندسي' },
    { value: 'liquid', label: 'سائل' },
    { value: 'waves-abstract', label: 'موجات' },
    { value: 'dots-grid', label: 'شبكة نقاط' },
    { value: 'circles', label: 'دوائر' },
]

const MASK_STYLES: { value: HeroMaskStyle; label: string; desc: string }[] = [
    { value: 'none', label: 'بدون', desc: 'بدون قناع' },
    { value: 'brush-stroke', label: 'فرشاة', desc: 'حواف ضربة فرشاة' },
    { value: 'torn-paper', label: 'ورق ممزق', desc: 'حواف ممزقة' },
    { value: 'distressed', label: 'متهالك', desc: 'حدود متآكلة' },
    { value: 'deckle-edge', label: 'حافة ناعمة', desc: 'ورق يدوي' },
    { value: 'painted', label: 'مطلي', desc: 'حواف طلاء عريضة' },
    { value: 'diagonal-rough', label: 'قطع مائل', desc: 'قص مائل خشن' },
    { value: 'wave-rough', label: 'موجة خشنة', desc: 'حواف موجية' },
    { value: 'custom', label: 'مخصص', desc: 'تحكم متقدم' },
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

export function HeroSettingsEditor({ content, onChange, tenantId }: Props) {
    const mediaApiBasePath = tenantId ? `/api/admin/tenants/${tenantId}/media` : undefined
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

    const updateLayout = <K extends keyof HeroLayout>(field: K, value: HeroLayout[K]) => {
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

    const updateContentAnimation = (field: keyof HeroContentAnimation, value: HeroContentAnimation[keyof HeroContentAnimation]) => {
        onChange({ ...hero, contentAnimation: { ...hero.contentAnimation, [field]: value } })
    }

    const updateCustomMask = (field: keyof HeroCustomMask, value: HeroCustomMask[keyof HeroCustomMask]) => {
        onChange({ ...hero, decoration: { ...hero.decoration, customMask: { ...hero.decoration?.customMask, [field]: value } } })
    }

    // ── Slideshow helpers ──
    const slideshowImages = hero.background?.slideshow?.images || []

    const addSlideshowImage = (url: string) => {
        if (slideshowImages.length >= 10) return
        const images = [...slideshowImages, { url }]
        onChange({ ...hero, background: { ...hero.background!, slideshow: { ...hero.background?.slideshow, images } } })
    }

    const removeSlideshowImage = (index: number) => {
        const images = slideshowImages.filter((_, i) => i !== index)
        onChange({ ...hero, background: { ...hero.background!, slideshow: { ...hero.background?.slideshow, images } } })
    }

    const moveSlideshowImage = (index: number, direction: 'up' | 'down') => {
        const images = [...slideshowImages]
        const target = direction === 'up' ? index - 1 : index + 1
        if (target < 0 || target >= images.length) return
        ;[images[index], images[target]] = [images[target], images[index]]
        onChange({ ...hero, background: { ...hero.background!, slideshow: { ...hero.background?.slideshow, images } } })
    }

    const updateSlideshow = (field: string, value: string | number | boolean) => {
        onChange({ ...hero, background: { ...hero.background!, slideshow: { ...hero.background?.slideshow, images: slideshowImages, [field]: value } } })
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
            <TabsList className="grid w-full grid-cols-5 mb-4">
                <TabsTrigger value="content" className="text-xs">
                    <Type className="h-3 w-3 ms-1" />
                    المحتوى
                </TabsTrigger>
                <TabsTrigger value="layout" className="text-xs">
                    <Layout className="h-3 w-3 ms-1" />
                    التخطيط
                </TabsTrigger>
                <TabsTrigger value="background" className="text-xs">
                    <Image className="h-3 w-3 ms-1" />
                    الخلفية
                </TabsTrigger>
                <TabsTrigger value="effects" className="text-xs">
                    <Play className="h-3 w-3 ms-1" />
                    التأثيرات
                </TabsTrigger>
                <TabsTrigger value="ctas" className="text-xs">
                    <MousePointer className="h-3 w-3 ms-1" />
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
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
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
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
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
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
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
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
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
                        <MediaPickerInline
                            value={urlToMediaStub(hero.media?.url)}
                            onChange={(file) => update('media', { ...hero.media, type: 'image', url: getMediaFileUrl(file), position: 'side' })}
                            fileTypeFilter="image"
                            placeholder="اختر صورة القسم المنقسم"
                            apiBasePath={mediaApiBasePath}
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
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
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
                            <Label>صورة الخلفية</Label>
                            <MediaPickerInline
                                value={urlToMediaStub(hero.background?.image?.url)}
                                onChange={(file) => updateBackground('image.url', getMediaFileUrl(file))}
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
                            <Label>فيديو الخلفية (MP4)</Label>
                            <MediaPickerInline
                                value={urlToMediaStub(hero.background?.video?.url)}
                                onChange={(file) => updateBackground('video.url', getMediaFileUrl(file))}
                                fileTypeFilter="video"
                                placeholder="اختر فيديو الخلفية"
                                apiBasePath={mediaApiBasePath}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>صورة البوستر (اختياري)</Label>
                            <MediaPickerInline
                                value={urlToMediaStub(hero.background?.video?.poster)}
                                onChange={(file) => updateBackground('video.poster', getMediaFileUrl(file))}
                                fileTypeFilter="image"
                                placeholder="اختر صورة البوستر"
                                apiBasePath={mediaApiBasePath}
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

                {/* ── Slideshow Settings ── */}
                {hero.background?.type === 'slideshow' && (
                    <div className="space-y-4">
                        {/* Slideshow Images */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label className="font-semibold">صور الشرائح</Label>
                                <span className="text-xs text-muted-foreground">{slideshowImages.length}/10</span>
                            </div>
                            {slideshowImages.length > 0 && (
                                <div className="space-y-2">
                                    {slideshowImages.map((img, idx) => (
                                        <div key={idx} className="flex items-center gap-2 border rounded-lg p-2 bg-muted/30">
                                            <div className="w-16 h-10 rounded bg-cover bg-center flex-shrink-0 border" style={{ backgroundImage: `url(${img.url})` }} />
                                            <span className="text-xs text-muted-foreground flex-1 truncate" dir="ltr">{img.url.split('/').pop()}</span>
                                            <div className="flex items-center gap-1">
                                                <button type="button" onClick={() => moveSlideshowImage(idx, 'up')} disabled={idx === 0} className="p-1 rounded hover:bg-muted disabled:opacity-30">
                                                    <ChevronUp className="h-3 w-3" />
                                                </button>
                                                <button type="button" onClick={() => moveSlideshowImage(idx, 'down')} disabled={idx === slideshowImages.length - 1} className="p-1 rounded hover:bg-muted disabled:opacity-30">
                                                    <ChevronDown className="h-3 w-3" />
                                                </button>
                                                <button type="button" onClick={() => removeSlideshowImage(idx)} className="p-1 rounded hover:bg-destructive/10 text-destructive">
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {slideshowImages.length < 10 && (
                                <MediaPickerInline
                                    value={null}
                                    onChange={(file) => addSlideshowImage(getMediaFileUrl(file))}
                                    fileTypeFilter="image"
                                    placeholder="إضافة صورة للشرائح"
                                    apiBasePath={mediaApiBasePath}
                                />
                            )}
                        </div>

                        {/* Transition Style */}
                        <div className="space-y-2">
                            <Label>نمط الانتقال</Label>
                            <div className="grid grid-cols-3 gap-2">
                                {TRANSITION_STYLES.map((ts) => (
                                    <button
                                        key={ts.value}
                                        type="button"
                                        onClick={() => updateSlideshow('transition', ts.value)}
                                        className={cn(
                                            "p-2 rounded-lg border-2 transition-all text-center text-sm",
                                            (hero.background?.slideshow?.transition || 'fade') === ts.value ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        {ts.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Interval & Duration */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>المدة بين الشرائح ({hero.background?.slideshow?.interval || 5}ث)</Label>
                                <input type="range" min="3" max="15" value={hero.background?.slideshow?.interval || 5} onChange={(e) => updateSlideshow('interval', parseInt(e.target.value))} className="w-full" />
                            </div>
                            <div className="space-y-2">
                                <Label>مدة الانتقال ({hero.background?.slideshow?.transitionDuration || 800}ms)</Label>
                                <input type="range" min="300" max="2000" step="100" value={hero.background?.slideshow?.transitionDuration || 800} onChange={(e) => updateSlideshow('transitionDuration', parseInt(e.target.value))} className="w-full" />
                            </div>
                        </div>

                        {/* Controls */}
                        <div className="grid grid-cols-2 gap-3">
                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <Label className="text-sm">تشغيل تلقائي</Label>
                                <Switch checked={hero.background?.slideshow?.autoPlay !== false} onCheckedChange={(v) => updateSlideshow('autoPlay', v)} />
                            </div>
                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <Label className="text-sm">إيقاف عند التمرير</Label>
                                <Switch checked={hero.background?.slideshow?.pauseOnHover !== false} onCheckedChange={(v) => updateSlideshow('pauseOnHover', v)} />
                            </div>
                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <Label className="text-sm">أسهم التنقل</Label>
                                <Switch checked={hero.background?.slideshow?.showArrows !== false} onCheckedChange={(v) => updateSlideshow('showArrows', v)} />
                            </div>
                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <Label className="text-sm">مؤشرات النقاط</Label>
                                <Switch checked={hero.background?.slideshow?.showIndicators !== false} onCheckedChange={(v) => updateSlideshow('showIndicators', v)} />
                            </div>
                        </div>

                        {/* Overlay */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>لون التغطية</Label>
                                <div className="flex gap-2">
                                    <Input type="color" value={hero.background?.slideshow?.overlay || '#000000'} onChange={(e) => updateSlideshow('overlay', e.target.value)} className="w-16" />
                                    <Input value={hero.background?.slideshow?.overlay || ''} onChange={(e) => updateSlideshow('overlay', e.target.value)} placeholder="بدون" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>الشفافية ({hero.background?.slideshow?.overlayOpacity ?? 40}%)</Label>
                                <input type="range" min="0" max="100" value={hero.background?.slideshow?.overlayOpacity ?? 40} onChange={(e) => updateSlideshow('overlayOpacity', parseInt(e.target.value))} className="w-full mt-2" />
                            </div>
                        </div>
                    </div>
                )}
            </TabsContent>

            {/* Effects Tab */}
            <TabsContent value="effects" className="space-y-4">
                {/* Content Intro Animation */}
                <div className="space-y-3 border rounded-lg p-4">
                    <Label className="font-semibold">حركة ظهور المحتوى</Label>
                    <div className="grid grid-cols-4 gap-2">
                        {INTRO_ANIMATIONS.map((anim) => {
                            const isSelected = (hero.contentAnimation?.intro || 'none') === anim.value
                            return (
                                <button
                                    key={anim.value}
                                    type="button"
                                    onClick={() => updateContentAnimation('intro', anim.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-xs",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {anim.label}
                                </button>
                            )
                        })}
                    </div>
                    {hero.contentAnimation?.intro && hero.contentAnimation.intro !== 'none' && (
                        <div className="space-y-3 pt-2">
                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <Label className="text-sm">حركة متتابعة للعناصر</Label>
                                <Switch
                                    checked={hero.contentAnimation?.stagger !== false}
                                    onCheckedChange={(v) => updateContentAnimation('stagger', v)}
                                />
                            </div>
                            {hero.contentAnimation?.stagger !== false && (
                                <div className="space-y-2">
                                    <Label className="text-sm">التأخير بين العناصر ({hero.contentAnimation?.staggerDelay || 120}ms)</Label>
                                    <input
                                        type="range"
                                        min="50"
                                        max="300"
                                        step="10"
                                        value={hero.contentAnimation?.staggerDelay || 120}
                                        onChange={(e) => updateContentAnimation('staggerDelay', parseInt(e.target.value))}
                                        className="w-full"
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Background Shape */}
                <div className="space-y-3 border rounded-lg p-4">
                    <Label className="font-semibold">شكل الخلفية الزخرفي</Label>
                    <div className="grid grid-cols-4 gap-2">
                        {BG_SHAPES.map((shape) => {
                            const isSelected = (hero.decoration?.bgShape || 'none') === shape.value
                            return (
                                <button
                                    key={shape.value}
                                    type="button"
                                    onClick={() => updateDecoration('bgShape', shape.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center text-xs",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    {shape.label}
                                </button>
                            )
                        })}
                    </div>
                    {hero.decoration?.bgShape && hero.decoration.bgShape !== 'none' && (
                        <div className="grid grid-cols-2 gap-4 pt-2">
                            <div className="space-y-2">
                                <Label className="text-sm">لون الشكل</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="color"
                                        value={hero.decoration?.bgShapeColor || '#ffffff'}
                                        onChange={(e) => updateDecoration('bgShapeColor', e.target.value)}
                                        className="w-16"
                                    />
                                    <Input
                                        value={hero.decoration?.bgShapeColor || '#ffffff'}
                                        onChange={(e) => updateDecoration('bgShapeColor', e.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label className="text-sm">الشفافية ({hero.decoration?.bgShapeOpacity ?? 30}%)</Label>
                                <input
                                    type="range"
                                    min="0"
                                    max="100"
                                    value={hero.decoration?.bgShapeOpacity ?? 30}
                                    onChange={(e) => updateDecoration('bgShapeOpacity', parseInt(e.target.value))}
                                    className="w-full mt-2"
                                />
                            </div>
                        </div>
                    )}
                </div>

                {/* Mask Style */}
                <div className="space-y-3 border rounded-lg p-4">
                    <Label className="font-semibold">قناع الحواف (Mask)</Label>
                    <p className="text-xs text-muted-foreground">تأثير CSS mask-image لحواف فنية على الخلفية</p>
                    <div className="grid grid-cols-4 gap-2">
                        {MASK_STYLES.map((mask) => {
                            const isSelected = (hero.decoration?.maskStyle || 'none') === mask.value
                            return (
                                <button
                                    key={mask.value}
                                    type="button"
                                    onClick={() => updateDecoration('maskStyle', mask.value)}
                                    className={cn(
                                        "p-2 rounded-lg border-2 transition-all text-center",
                                        isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                    )}
                                >
                                    <div className="text-xs font-medium">{mask.label}</div>
                                    <div className="text-[10px] text-muted-foreground">{mask.desc}</div>
                                </button>
                            )
                        })}
                    </div>
                    {hero.decoration?.maskStyle && hero.decoration.maskStyle !== 'none' && (
                        <div className="grid grid-cols-2 gap-4 pt-2">
                            <div className="space-y-2">
                                <Label className="text-sm">عرض القناع ({hero.decoration?.maskWidth ?? 100}%)</Label>
                                <input
                                    type="range"
                                    min="80"
                                    max="120"
                                    value={hero.decoration?.maskWidth ?? 100}
                                    onChange={(e) => updateDecoration('maskWidth', parseInt(e.target.value))}
                                    className="w-full"
                                />
                            </div>
                            <div className="space-y-2">
                                <Label className="text-sm">ارتفاع القناع ({hero.decoration?.maskHeight ?? 100}%)</Label>
                                <input
                                    type="range"
                                    min="80"
                                    max="120"
                                    value={hero.decoration?.maskHeight ?? 100}
                                    onChange={(e) => updateDecoration('maskHeight', parseInt(e.target.value))}
                                    className="w-full"
                                />
                            </div>
                        </div>
                    )}

                    {/* Advanced Custom Mask Controls */}
                    {hero.decoration?.maskStyle === 'custom' && (() => {
                        const cm = hero.decoration?.customMask || {}
                        return (
                            <div className="space-y-3 border-t pt-3 mt-2">
                                <Label className="text-sm font-semibold">تحكم متقدم</Label>

                                {/* Noise Type */}
                                <div className="space-y-1">
                                    <Label className="text-xs">نوع التشويش</Label>
                                    <div className="flex gap-2">
                                        {(['turbulence', 'fractalNoise'] as const).map((nt) => (
                                            <button
                                                key={nt}
                                                type="button"
                                                onClick={() => updateCustomMask('noiseType', nt)}
                                                className={cn(
                                                    "flex-1 px-3 py-1.5 rounded-md border text-xs transition-all",
                                                    (cm.noiseType || 'turbulence') === nt ? "border-primary bg-primary/10 font-medium" : "border-border"
                                                )}
                                            >
                                                {nt === 'turbulence' ? 'اضطراب' : 'كسري'}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* Frequency X */}
                                <div className="space-y-1">
                                    <Label className="text-xs">خشونة أفقية ({(cm.frequencyX ?? 0.02).toFixed(3)})</Label>
                                    <input type="range" min="5" max="100" value={Math.round((cm.frequencyX ?? 0.02) * 1000)} onChange={(e) => updateCustomMask('frequencyX', parseInt(e.target.value) / 1000)} className="w-full" />
                                </div>

                                {/* Frequency Y */}
                                <div className="space-y-1">
                                    <Label className="text-xs">خشونة عمودية ({(cm.frequencyY ?? 0.04).toFixed(3)})</Label>
                                    <input type="range" min="5" max="100" value={Math.round((cm.frequencyY ?? 0.04) * 1000)} onChange={(e) => updateCustomMask('frequencyY', parseInt(e.target.value) / 1000)} className="w-full" />
                                </div>

                                {/* Octaves */}
                                <div className="space-y-1">
                                    <Label className="text-xs">مستوى التفاصيل ({cm.octaves ?? 4})</Label>
                                    <input type="range" min="1" max="6" value={cm.octaves ?? 4} onChange={(e) => updateCustomMask('octaves', parseInt(e.target.value))} className="w-full" />
                                </div>

                                {/* Scale */}
                                <div className="space-y-1">
                                    <Label className="text-xs">شدة التشويه ({cm.scale ?? 35})</Label>
                                    <input type="range" min="10" max="80" value={cm.scale ?? 35} onChange={(e) => updateCustomMask('scale', parseInt(e.target.value))} className="w-full" />
                                </div>

                                {/* Seed */}
                                <div className="space-y-1">
                                    <Label className="text-xs">بذرة العشوائية ({cm.seed ?? 2})</Label>
                                    <input type="range" min="1" max="100" value={cm.seed ?? 2} onChange={(e) => updateCustomMask('seed', parseInt(e.target.value))} className="w-full" />
                                </div>

                                {/* Blur */}
                                <div className="space-y-1">
                                    <Label className="text-xs">نعومة الحواف ({(cm.blur ?? 0).toFixed(1)})</Label>
                                    <input type="range" min="0" max="50" value={Math.round((cm.blur ?? 0) * 10)} onChange={(e) => updateCustomMask('blur', parseInt(e.target.value) / 10)} className="w-full" />
                                </div>

                                {/* Inset */}
                                <div className="space-y-1">
                                    <Label className="text-xs">هامش داخلي ({cm.inset ?? 30}px)</Label>
                                    <input type="range" min="0" max="80" value={cm.inset ?? 30} onChange={(e) => updateCustomMask('inset', parseInt(e.target.value))} className="w-full" />
                                </div>

                                {/* Border Radius */}
                                <div className="space-y-1">
                                    <Label className="text-xs">استدارة الزوايا ({cm.borderRadius ?? 8})</Label>
                                    <input type="range" min="0" max="40" value={cm.borderRadius ?? 8} onChange={(e) => updateCustomMask('borderRadius', parseInt(e.target.value))} className="w-full" />
                                </div>
                            </div>
                        )
                    })()}
                </div>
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
                            <Plus className="h-4 w-4 ms-1" />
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
                                                            ? "bg-primary text-primary-foreground" 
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
                                                            ? "bg-primary text-primary-foreground" 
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
                        <Plus className="h-4 w-4 ms-1" />
                        إضافة زر آخر
                    </Button>
                )}
            </TabsContent>
        </Tabs>
    )
}
