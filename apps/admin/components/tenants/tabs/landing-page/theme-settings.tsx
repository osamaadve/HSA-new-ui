'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Type, Palette, Layout, Sparkles, Moon, Sun, Monitor, Check, Wand2 } from 'lucide-react'
import type { LandingPageConfig, ThemeSettings as ThemeSettingsType } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'
import { DIVIDER_SHAPES, SectionDivider } from '@/components/landing/sections/section-dividers'

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    onUpdate: () => void
    onPreviewScroll?: (target?: string, selector?: string) => void
}

// Map setting paths to the preview section/selector they affect
const SETTING_SCROLL_MAP: Record<string, { target?: string; selector?: string }> = {
    // Typography
    'typography.headingFont': { target: 'hero' },
    'typography.bodyFont': { target: 'features' },
    'typography.headingWeight': { target: 'hero' },
    'typography.baseFontSize': { target: 'features' },
    'typography.lineHeight': { target: 'features' },
    // Colors
    'colors.textMuted': { target: 'features' },
    'colors.border': { target: 'features' },
    'colors.cardBackground': { target: 'features' },
    // Spacing
    'spacing.sectionPadding': { target: 'features' },
    'spacing.containerWidth': { target: 'features' },
    // Style — shapes & cards
    'style.borderRadius': { target: 'contact' },
    'style.buttonRadius': { target: 'hero' },
    'style.cardRadius': { target: 'features' },
    'style.dividerShape': { selector: '.lp-divider-glow, .lp-section-divider, svg[preserveAspectRatio]' },
    'style.shadowIntensity': { target: 'features' },
    'style.cardStyle': { target: 'features' },
    'style.headingGradient': { target: 'features' },
    'style.glassEffect': { target: 'testimonials' },
    'style.showDividers': { selector: '.lp-divider-glow, .lp-section-divider' },
    'style.hoverLift': { target: 'features' },
    'style.scrollAnimations': { target: 'features' },
    // Premium effects
    'style.premiumEffects': { target: 'features' },
    'style.meshBackground': { target: 'hero' },
    'style.grainTexture': { target: 'hero' },
    'style.spotlightCursor': { target: 'features' },
    'style.floatingDecorations': { target: 'hero' },
    'style.glowDividers': { selector: '.lp-divider-glow' },
    'style.stepNumbers': { target: 'features' },
    'style.progressRings': { target: 'statistics' },
    // Animations
    'animations.enabled': { target: 'features' },
    'animations.speed': { target: 'features' },
    'animations.type': { target: 'features' },
    // Mode
    'mode': { target: 'hero' },
}

const HEADING_FONTS = [
    { value: 'Readex Pro', label: 'Readex Pro', preview: 'أب Aa' },
    { value: 'Cairo', label: 'Cairo', preview: 'أب ت' },
    { value: 'Tajawal', label: 'Tajawal', preview: 'أب ت' },
    { value: 'Almarai', label: 'Almarai', preview: 'أب ت' },
    { value: 'Noto Sans Arabic', label: 'Noto Sans', preview: 'أب ت' },
    { value: 'Inter', label: 'Inter', preview: 'Aa' },
    { value: 'Poppins', label: 'Poppins', preview: 'Aa' },
]

const BODY_FONTS = [
    { value: '', label: 'مثل العناوين', preview: '—' },
    { value: 'Readex Pro', label: 'Readex Pro', preview: 'أب Aa' },
    { value: 'Cairo', label: 'Cairo', preview: 'أب ت' },
    { value: 'Tajawal', label: 'Tajawal', preview: 'أب ت' },
    { value: 'Almarai', label: 'Almarai', preview: 'أب ت' },
    { value: 'Noto Sans Arabic', label: 'Noto Sans', preview: 'أب ت' },
    { value: 'Inter', label: 'Inter', preview: 'Aa' },
]

const HEADING_WEIGHTS = [
    { value: 500, label: 'متوسط' },
    { value: 600, label: 'شبه سميك' },
    { value: 700, label: 'سميك' },
    { value: 800, label: 'سميك جداً' },
]

const FONT_SIZES = [
    { value: 14, label: 'صغير', desc: '14px' },
    { value: 16, label: 'متوسط', desc: '16px' },
    { value: 18, label: 'كبير', desc: '18px' },
]

const LINE_HEIGHTS = [
    { value: 'tight', label: 'ضيق', multiplier: '1.25' },
    { value: 'normal', label: 'عادي', multiplier: '1.5' },
    { value: 'relaxed', label: 'مريح', multiplier: '1.75' },
]

const SECTION_PADDINGS = [
    { value: 'compact', label: 'مضغوط', py: 'py-12' },
    { value: 'normal', label: 'عادي', py: 'py-24' },
    { value: 'spacious', label: 'واسع', py: 'py-32' },
]

const CONTAINER_WIDTHS = [
    { value: 'narrow', label: 'ضيق', width: 'max-w-4xl' },
    { value: 'default', label: 'افتراضي', width: 'max-w-6xl' },
    { value: 'wide', label: 'عريض', width: 'max-w-7xl' },
    { value: 'full', label: 'كامل', width: 'max-w-full' },
]

const BORDER_RADII = [
    { value: 'none', label: 'حاد', preview: 'rounded-none' },
    { value: 'sm', label: 'صغير', preview: 'rounded-sm' },
    { value: 'md', label: 'متوسط', preview: 'rounded-md' },
    { value: 'lg', label: 'كبير', preview: 'rounded-lg' },
    { value: 'full', label: 'دائري', preview: 'rounded-2xl' },
]

const SHADOW_INTENSITIES = [
    { value: 'none', label: 'بدون', shadow: 'shadow-none' },
    { value: 'subtle', label: 'خفيف', shadow: 'shadow-sm' },
    { value: 'medium', label: 'متوسط', shadow: 'shadow-card-soft' },
    { value: 'strong', label: 'قوي', shadow: 'shadow-elevated' },
]

const CARD_STYLES = [
    { value: 'flat', label: 'مسطح', desc: 'بدون حدود أو ظل' },
    { value: 'bordered', label: 'محدد', desc: 'حدود فقط' },
    { value: 'elevated', label: 'مرتفع', desc: 'ظل وارتفاع' },
]

const ANIMATION_SPEEDS = [
    { value: 'slow', label: 'بطيء', duration: '0.8s' },
    { value: 'normal', label: 'عادي', duration: '0.5s' },
    { value: 'fast', label: 'سريع', duration: '0.3s' },
]

const ANIMATION_TYPES = [
    { value: 'fade', label: 'تلاشي', desc: 'ظهور تدريجي' },
    { value: 'slide', label: 'انزلاق', desc: 'انزلاق من الأسفل' },
    { value: 'scale', label: 'تكبير', desc: 'تكبير من الصغر' },
]

const BUTTON_RADII = [
    { value: 'sharp', label: 'حاد', preview: 'rounded-none' },
    { value: 'rounded', label: 'مستدير', preview: 'rounded-md' },
    { value: 'pill', label: 'كبسولة', preview: 'rounded-full' },
]

const CARD_RADII = [
    { value: 'none', label: 'حاد', preview: 'rounded-none' },
    { value: 'sm', label: 'صغير', preview: 'rounded-sm' },
    { value: 'md', label: 'متوسط', preview: 'rounded-md' },
    { value: 'lg', label: 'كبير', preview: 'rounded-lg' },
    { value: 'xl', label: 'كبير جداً', preview: 'rounded-2xl' },
]

const DEFAULT_THEME: ThemeSettingsType = {
    typography: {
        headingFont: null,
        bodyFont: null,
        headingWeight: 700,
        baseFontSize: 16,
        lineHeight: 'normal',
    },
    colors: {
        textMuted: '#737373',
        border: '#E5E5E5',
        cardBackground: '#FFFFFF',
    },
    spacing: {
        sectionPadding: 'normal',
        containerWidth: 'default',
    },
    style: {
        borderRadius: 'md',
        buttonRadius: 'rounded',
        cardRadius: 'md',
        dividerShape: 'none',
        shadowIntensity: 'medium',
        cardStyle: 'elevated',
        headingGradient: true,
        glassEffect: true,
        showDividers: true,
        hoverLift: true,
        scrollAnimations: true,
        premiumEffects: true,
        meshBackground: true,
        grainTexture: true,
        spotlightCursor: true,
        floatingDecorations: true,
        glowDividers: true,
        stepNumbers: true,
        progressRings: true,
    },
    animations: {
        enabled: true,
        speed: 'normal',
        type: 'fade',
    },
    mode: 'light',
}

type ResolvedTheme = Required<Pick<ThemeSettingsType, 'typography' | 'colors' | 'spacing' | 'style' | 'animations'>> & Pick<ThemeSettingsType, 'mode'>

export function ThemeSettingsSection({ form, onUpdate, onPreviewScroll }: Props) {
    const themeSettings: ResolvedTheme = {
        ...DEFAULT_THEME,
        ...form.watch('theme_settings'),
        typography: { ...DEFAULT_THEME.typography, ...form.watch('theme_settings')?.typography },
        colors: { ...DEFAULT_THEME.colors, ...form.watch('theme_settings')?.colors },
        spacing: { ...DEFAULT_THEME.spacing, ...form.watch('theme_settings')?.spacing },
        style: { ...DEFAULT_THEME.style, ...form.watch('theme_settings')?.style },
        animations: { ...DEFAULT_THEME.animations, ...form.watch('theme_settings')?.animations },
    }

    const updateTheme = (path: string, value: string | number | boolean | null) => {
        const current = form.getValues('theme_settings') || {} as ThemeSettingsType
        const keys = path.split('.')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const obj: Record<string, unknown> = { ...current }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let ref: Record<string, unknown> = obj

        for (let i = 0; i < keys.length - 1; i++) {
            ref[keys[i]] = { ...(ref[keys[i]] as Record<string, unknown>) }
            ref = ref[keys[i]] as Record<string, unknown>
        }
        ref[keys[keys.length - 1]] = value

        form.setValue('theme_settings', obj as unknown as ThemeSettingsType)
        onUpdate()

        // Auto-scroll preview to the affected section
        const scrollTarget = SETTING_SCROLL_MAP[path]
        if (scrollTarget && onPreviewScroll) {
            // Small delay so the preview update renders first
            setTimeout(() => onPreviewScroll(scrollTarget.target, scrollTarget.selector), 150)
        }
    }

    return (
        <div className="space-y-6">
            {/* Typography */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Type className="h-5 w-5" />
                        الخطوط والنصوص
                    </CardTitle>
                    <CardDescription>تخصيص الخطوط وأحجام النصوص</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Heading Font */}
                    <div className="space-y-3">
                        <Label>خط العناوين</Label>
                        <div className="grid grid-cols-3 gap-2">
                            {HEADING_FONTS.map((font) => {
                                const isSelected = (themeSettings.typography.headingFont || form.watch('font_family')) === font.value
                                return (
                                    <button
                                        key={font.value}
                                        type="button"
                                        onClick={() => updateTheme('typography.headingFont', font.value)}
                                        className={cn(
                                            "relative p-3 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-border/80"
                                        )}
                                        style={{ fontFamily: font.value }}
                                    >
                                        {isSelected && (
                                            <div className="absolute top-1 end-1 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                                                <Check className="h-2.5 w-2.5 text-primary-foreground" />
                                            </div>
                                        )}
                                        <div className="text-xl mb-1">{font.preview}</div>
                                        <div className="text-xs text-muted-foreground">{font.label}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Body Font */}
                    <div className="space-y-3">
                        <Label>خط النصوص</Label>
                        <p className="text-xs text-muted-foreground">الخط المستخدم للفقرات والأوصاف (افتراضياً يتبع خط العناوين)</p>
                        <div className="grid grid-cols-4 gap-2">
                            {BODY_FONTS.map((font) => {
                                const currentBody = themeSettings.typography.bodyFont || ''
                                const isSelected = currentBody === font.value
                                return (
                                    <button
                                        key={font.value || '__same'}
                                        type="button"
                                        onClick={() => updateTheme('typography.bodyFont', font.value || null)}
                                        className={cn(
                                            "p-2 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-border/80"
                                        )}
                                        style={font.value ? { fontFamily: font.value } : undefined}
                                    >
                                        <div className="text-sm mb-0.5">{font.preview}</div>
                                        <div className="text-[10px] text-muted-foreground">{font.label}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Heading Weight */}
                    <div className="space-y-3">
                        <Label>وزن العناوين</Label>
                        <div className="grid grid-cols-4 gap-2">
                            {HEADING_WEIGHTS.map((weight) => {
                                const isSelected = themeSettings.typography.headingWeight === weight.value
                                return (
                                    <button
                                        key={weight.value}
                                        type="button"
                                        onClick={() => updateTheme('typography.headingWeight', weight.value)}
                                        className={cn(
                                            "p-2 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <span style={{ fontWeight: weight.value }}>{weight.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Base Font Size */}
                    <div className="space-y-3">
                        <Label>حجم النص الأساسي</Label>
                        <div className="grid grid-cols-3 gap-2">
                            {FONT_SIZES.map((size) => {
                                const isSelected = themeSettings.typography.baseFontSize === size.value
                                return (
                                    <button
                                        key={size.value}
                                        type="button"
                                        onClick={() => updateTheme('typography.baseFontSize', size.value)}
                                        className={cn(
                                            "p-3 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <div className="font-medium">{size.label}</div>
                                        <div className="text-xs text-muted-foreground">{size.desc}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Line Height */}
                    <div className="space-y-3">
                        <Label>ارتفاع السطر</Label>
                        <div className="grid grid-cols-3 gap-2">
                            {LINE_HEIGHTS.map((lh) => {
                                const isSelected = themeSettings.typography.lineHeight === lh.value
                                return (
                                    <button
                                        key={lh.value}
                                        type="button"
                                        onClick={() => updateTheme('typography.lineHeight', lh.value)}
                                        className={cn(
                                            "p-3 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <div className="font-medium">{lh.label}</div>
                                        <div className="text-xs text-muted-foreground">×{lh.multiplier}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Extended Colors */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Palette className="h-5 w-5" />
                        ألوان النصوص والعناصر
                    </CardTitle>
                    <CardDescription>تخصيص ألوان النصوص والحدود والخلفيات</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        {/* Text Muted */}
                        <div className="space-y-2">
                            <Label>لون النص الخافت</Label>
                            <div className="flex gap-2">
                                <Input
                                    type="color"
                                    value={themeSettings.colors.textMuted}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateTheme('colors.textMuted', e.target.value)}
                                    className="h-10 w-16"
                                />
                                <Input
                                    value={themeSettings.colors.textMuted}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateTheme('colors.textMuted', e.target.value)}
                                    placeholder="#6B7280"
                                />
                            </div>
                        </div>

                        {/* Border Color */}
                        <div className="space-y-2">
                            <Label>لون الحدود</Label>
                            <div className="flex gap-2">
                                <Input
                                    type="color"
                                    value={themeSettings.colors.border}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateTheme('colors.border', e.target.value)}
                                    className="h-10 w-16"
                                />
                                <Input
                                    value={themeSettings.colors.border}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateTheme('colors.border', e.target.value)}
                                    placeholder="#E5E7EB"
                                />
                            </div>
                        </div>

                        {/* Card Background */}
                        <div className="space-y-2">
                            <Label>خلفية البطاقات</Label>
                            <div className="flex gap-2">
                                <Input
                                    type="color"
                                    value={themeSettings.colors.cardBackground}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateTheme('colors.cardBackground', e.target.value)}
                                    className="h-10 w-16"
                                />
                                <Input
                                    value={themeSettings.colors.cardBackground}
                                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateTheme('colors.cardBackground', e.target.value)}
                                    placeholder="#FFFFFF"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Preview */}
                    <div 
                        className="mt-4 p-4 rounded-lg border"
                        style={{ 
                            borderColor: themeSettings.colors.border,
                            backgroundColor: themeSettings.colors.cardBackground
                        }}
                    >
                        <p className="text-sm font-medium mb-1" style={{ color: form.watch('color_primary') || '#7038BE' }}>
                            عنوان بلون أساسي
                        </p>
                        <p className="text-sm" style={{ color: themeSettings.colors.textMuted }}>
                            هذا نص تجريبي بلون خافت للوصف والنصوص الثانوية
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* Spacing */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Layout className="h-5 w-5" />
                        المسافات والتخطيط
                    </CardTitle>
                    <CardDescription>تحكم في المسافات بين الأقسام وعرض المحتوى</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Section Padding */}
                    <div className="space-y-3">
                        <Label>تباعد الأقسام</Label>
                        <div className="grid grid-cols-3 gap-2">
                            {SECTION_PADDINGS.map((padding) => {
                                const isSelected = themeSettings.spacing.sectionPadding === padding.value
                                return (
                                    <button
                                        key={padding.value}
                                        type="button"
                                        onClick={() => updateTheme('spacing.sectionPadding', padding.value)}
                                        className={cn(
                                            "p-3 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <div className="font-medium">{padding.label}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Container Width */}
                    <div className="space-y-3">
                        <Label>عرض المحتوى</Label>
                        <div className="grid grid-cols-4 gap-2">
                            {CONTAINER_WIDTHS.map((width) => {
                                const isSelected = themeSettings.spacing.containerWidth === width.value
                                return (
                                    <button
                                        key={width.value}
                                        type="button"
                                        onClick={() => updateTheme('spacing.containerWidth', width.value)}
                                        className={cn(
                                            "p-2 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <span className="text-sm">{width.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Style */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Sparkles className="h-5 w-5" />
                        نمط العناصر
                    </CardTitle>
                    <CardDescription>تخصيص مظهر البطاقات والأزرار</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Border Radius (General) */}
                    <div className="space-y-3">
                        <Label>استدارة عامة</Label>
                        <p className="text-xs text-muted-foreground -mt-1">تؤثر على حقول الإدخال والعناصر العامة (الأزرار والبطاقات لها إعدادات منفصلة)</p>
                        <div className="grid grid-cols-5 gap-2">
                            {BORDER_RADII.map((radius) => {
                                const isSelected = themeSettings.style.borderRadius === radius.value
                                return (
                                    <button
                                        key={radius.value}
                                        type="button"
                                        onClick={() => updateTheme('style.borderRadius', radius.value)}
                                        className={cn(
                                            "p-3 transition-all text-center border-2",
                                            radius.preview,
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <span className="text-sm">{radius.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Button Radius */}
                    <div className="space-y-3">
                        <Label>شكل الأزرار</Label>
                        <div className="grid grid-cols-3 gap-2">
                            {BUTTON_RADII.map((radius) => {
                                const isSelected = themeSettings.style.buttonRadius === radius.value
                                return (
                                    <button
                                        key={radius.value}
                                        type="button"
                                        onClick={() => updateTheme('style.buttonRadius', radius.value)}
                                        className={cn(
                                            "p-3 transition-all text-center border-2",
                                            radius.preview,
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <span className="text-sm">{radius.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Card Radius */}
                    <div className="space-y-3">
                        <Label>استدارة البطاقات</Label>
                        <div className="grid grid-cols-5 gap-2">
                            {CARD_RADII.map((radius) => {
                                const isSelected = themeSettings.style.cardRadius === radius.value
                                return (
                                    <button
                                        key={radius.value}
                                        type="button"
                                        onClick={() => updateTheme('style.cardRadius', radius.value)}
                                        className={cn(
                                            "p-3 transition-all text-center border-2",
                                            radius.preview,
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <span className="text-sm">{radius.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Divider Shape */}
                    <div className={cn("space-y-3", themeSettings.style.showDividers === false && "opacity-50 pointer-events-none")}>
                        <Label>شكل فاصل الأقسام</Label>
                        {themeSettings.style.showDividers === false && (
                            <p className="text-xs text-destructive -mt-1">غير متاح — فواصل الأقسام معطلة</p>
                        )}
                        <div className="grid grid-cols-4 gap-2">
                            {DIVIDER_SHAPES.map((shape) => {
                                const isSelected = themeSettings.style.dividerShape === shape.value
                                return (
                                    <button
                                        key={shape.value}
                                        type="button"
                                        disabled={themeSettings.style.showDividers === false}
                                        onClick={() => updateTheme('style.dividerShape', shape.value)}
                                        className={cn(
                                            "p-3 rounded-lg border-2 transition-all text-center flex flex-col items-center gap-1",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        {shape.value !== 'none' ? (
                                            <div className="w-full h-6 overflow-hidden">
                                                <SectionDivider shape={shape.value} position="bottom" color="currentColor" />
                                            </div>
                                        ) : (
                                            <span className="text-lg leading-6">{shape.preview}</span>
                                        )}
                                        <span className="text-xs">{shape.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Shadow Intensity */}
                    <div className="space-y-3">
                        <Label>شدة الظل</Label>
                        <div className="grid grid-cols-4 gap-2">
                            {SHADOW_INTENSITIES.map((shadow) => {
                                const isSelected = themeSettings.style.shadowIntensity === shadow.value
                                return (
                                    <button
                                        key={shadow.value}
                                        type="button"
                                        onClick={() => updateTheme('style.shadowIntensity', shadow.value)}
                                        className={cn(
                                            "p-3 rounded-lg border-2 transition-all text-center",
                                            shadow.shadow,
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <span className="text-sm">{shadow.label}</span>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Card Style */}
                    <div className="space-y-3">
                        <Label>نمط البطاقات</Label>
                        <div className="grid grid-cols-3 gap-3">
                            {CARD_STYLES.map((style) => {
                                const isSelected = themeSettings.style.cardStyle === style.value
                                return (
                                    <button
                                        key={style.value}
                                        type="button"
                                        onClick={() => updateTheme('style.cardStyle', style.value)}
                                        className={cn(
                                            "p-4 rounded-lg border-2 transition-all text-end",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <div className="font-medium">{style.label}</div>
                                        <div className="text-xs text-muted-foreground">{style.desc}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Card Preview */}
                    <div className="mt-4">
                        <Label className="mb-3 block">معاينة البطاقة</Label>
                        <div 
                            className={cn(
                                "p-4 transition-all",
                                CARD_RADII.find(r => r.value === themeSettings.style.cardRadius)?.preview,
                                SHADOW_INTENSITIES.find(s => s.value === themeSettings.style.shadowIntensity)?.shadow,
                                themeSettings.style.cardStyle === 'flat' && "bg-background",
                                themeSettings.style.cardStyle === 'bordered' && "border-2",
                                themeSettings.style.cardStyle === 'elevated' && "bg-card text-card-foreground",
                            )}
                            style={{
                                borderColor: themeSettings.style.cardStyle === 'bordered' ? themeSettings.colors.border : undefined,
                                backgroundColor: themeSettings.colors.cardBackground,
                            }}
                        >
                            <h3 className="font-semibold mb-2" style={{ 
                                fontWeight: themeSettings.typography.headingWeight,
                                color: form.watch('color_primary') || '#7038BE'
                            }}>
                                عنوان البطاقة
                            </h3>
                            <p className="text-sm" style={{ color: themeSettings.colors.textMuted }}>
                                هذه معاينة لشكل البطاقات في صفحتك المقصودة
                            </p>
                        </div>
                    </div>
                    {/* Global Style Toggles */}
                    <div className="mt-6 space-y-3">
                        <Label className="text-base font-semibold">خيارات المظهر العامة</Label>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                                <Label>عناوين متدرجة</Label>
                                <p className="text-xs text-muted-foreground">تدرج لوني على عناوين الأقسام</p>
                            </div>
                            <Switch
                                checked={themeSettings.style.headingGradient !== false}
                                onCheckedChange={(checked) => updateTheme('style.headingGradient', checked)}
                            />
                        </div>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                                <Label>تأثير الزجاج</Label>
                                <p className="text-xs text-muted-foreground">تأثير شفافية ضبابية على العناصر</p>
                            </div>
                            <Switch
                                checked={themeSettings.style.glassEffect !== false}
                                onCheckedChange={(checked) => updateTheme('style.glassEffect', checked)}
                            />
                        </div>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                                <Label>فواصل الأقسام</Label>
                                <p className="text-xs text-muted-foreground">خط فاصل بين أقسام الصفحة</p>
                            </div>
                            <Switch
                                checked={themeSettings.style.showDividers !== false}
                                onCheckedChange={(checked) => updateTheme('style.showDividers', checked)}
                            />
                        </div>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                                <Label>رفع البطاقات عند التمرير</Label>
                                <p className="text-xs text-muted-foreground">تأثير ارتفاع عند تمرير المؤشر فوق البطاقات</p>
                            </div>
                            <Switch
                                checked={themeSettings.style.hoverLift !== false}
                                onCheckedChange={(checked) => updateTheme('style.hoverLift', checked)}
                            />
                        </div>

                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <div className="space-y-0.5">
                                <Label>حركات عند التمرير</Label>
                                <p className="text-xs text-muted-foreground">ظهور تدريجي للأقسام عند التمرير لأسفل</p>
                            </div>
                            <Switch
                                checked={themeSettings.style.scrollAnimations !== false}
                                onCheckedChange={(checked) => updateTheme('style.scrollAnimations', checked)}
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Premium Effects (Phase 3) */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Wand2 className="h-5 w-5" />
                        التأثيرات المتقدمة
                    </CardTitle>
                    <CardDescription>تحكم في المؤثرات البصرية المتقدمة للصفحة</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                    {/* Master Toggle */}
                    <div className="flex items-center justify-between rounded-lg border-2 border-primary/20 bg-primary/5 p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base font-semibold">تفعيل التأثيرات المتقدمة</Label>
                            <p className="text-xs text-muted-foreground">تشغيل/إيقاف جميع المؤثرات البصرية المتقدمة دفعة واحدة</p>
                        </div>
                        <Switch
                            checked={themeSettings.style.premiumEffects !== false}
                            onCheckedChange={(checked) => updateTheme('style.premiumEffects', checked)}
                        />
                    </div>

                    {themeSettings.style.premiumEffects !== false && (
                        <div className="space-y-3 pt-2">
                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>خلفية شبكية متدرجة</Label>
                                    <p className="text-xs text-muted-foreground">تدرج لوني خفيف في خلفية الأقسام</p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.meshBackground !== false}
                                    onCheckedChange={(checked) => updateTheme('style.meshBackground', checked)}
                                />
                            </div>

                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>نسيج حبيبي</Label>
                                    <p className="text-xs text-muted-foreground">طبقة نسيج خفيفة تضيف عمقاً بصرياً</p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.grainTexture !== false}
                                    onCheckedChange={(checked) => updateTheme('style.grainTexture', checked)}
                                />
                            </div>

                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>ضوء تتبع المؤشر</Label>
                                    <p className="text-xs text-muted-foreground">توهج خفيف يتتبع حركة المؤشر على البطاقات</p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.spotlightCursor !== false}
                                    onCheckedChange={(checked) => updateTheme('style.spotlightCursor', checked)}
                                />
                            </div>

                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>عناصر زخرفية عائمة</Label>
                                    <p className="text-xs text-muted-foreground">حلقات ونقاط متحركة في خلفية الأقسام</p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.floatingDecorations !== false}
                                    onCheckedChange={(checked) => updateTheme('style.floatingDecorations', checked)}
                                />
                            </div>

                            <div className={cn(
                                "flex items-center justify-between rounded-lg border p-3",
                                (themeSettings.style.showDividers === false || (themeSettings.style.dividerShape && themeSettings.style.dividerShape !== 'none')) && "opacity-50 pointer-events-none"
                            )}>
                                <div className="space-y-0.5">
                                    <Label>فواصل متوهجة</Label>
                                    <p className="text-xs text-muted-foreground">
                                        {themeSettings.style.showDividers === false
                                            ? 'غير متاح — فواصل الأقسام معطلة'
                                            : themeSettings.style.dividerShape && themeSettings.style.dividerShape !== 'none'
                                                ? 'غير متاح — تم اختيار شكل SVG للفواصل'
                                                : 'خطوط فاصلة متوهجة بين الأقسام بدلاً من العادية'}
                                    </p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.glowDividers !== false}
                                    onCheckedChange={(checked) => updateTheme('style.glowDividers', checked)}
                                    disabled={themeSettings.style.showDividers === false || (!!themeSettings.style.dividerShape && themeSettings.style.dividerShape !== 'none')}
                                />
                            </div>

                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>أرقام الخطوات</Label>
                                    <p className="text-xs text-muted-foreground">شارات أرقام متسلسلة على بطاقات المميزات</p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.stepNumbers !== false}
                                    onCheckedChange={(checked) => updateTheme('style.stepNumbers', checked)}
                                />
                            </div>

                            <div className="flex items-center justify-between rounded-lg border p-3">
                                <div className="space-y-0.5">
                                    <Label>حلقات التقدم</Label>
                                    <p className="text-xs text-muted-foreground">حلقات دائرية متحركة في قسم الإحصائيات</p>
                                </div>
                                <Switch
                                    checked={themeSettings.style.progressRings !== false}
                                    onCheckedChange={(checked) => updateTheme('style.progressRings', checked)}
                                />
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Animations */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Sparkles className="h-5 w-5" />
                        الحركات والتأثيرات
                    </CardTitle>
                    <CardDescription>تحكم في الحركات عند ظهور العناصر</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Enable Animations */}
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base">تفعيل الحركات</Label>
                            <p className="text-sm text-muted-foreground">
                                تأثيرات حركية عند ظهور العناصر في الصفحة
                            </p>
                        </div>
                        <Switch
                            checked={themeSettings.animations.enabled}
                            onCheckedChange={(checked) => updateTheme('animations.enabled', checked)}
                        />
                    </div>

                    {themeSettings.animations.enabled && (
                        <>
                            {/* Animation Speed */}
                            <div className="space-y-3">
                                <Label>سرعة الحركة</Label>
                                <div className="grid grid-cols-3 gap-2">
                                    {ANIMATION_SPEEDS.map((speed) => {
                                        const isSelected = themeSettings.animations.speed === speed.value
                                        return (
                                            <button
                                                key={speed.value}
                                                type="button"
                                                onClick={() => updateTheme('animations.speed', speed.value)}
                                                className={cn(
                                                    "p-3 rounded-lg border-2 transition-all text-center",
                                                    isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                                )}
                                            >
                                                <div className="font-medium">{speed.label}</div>
                                                <div className="text-xs text-muted-foreground">{speed.duration}</div>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>

                            {/* Animation Type */}
                            <div className="space-y-3">
                                <Label>نوع الحركة</Label>
                                <div className="grid grid-cols-3 gap-3">
                                    {ANIMATION_TYPES.map((anim) => {
                                        const isSelected = themeSettings.animations.type === anim.value
                                        return (
                                            <button
                                                key={anim.value}
                                                type="button"
                                                onClick={() => updateTheme('animations.type', anim.value)}
                                                className={cn(
                                                    "p-4 rounded-lg border-2 transition-all text-end",
                                                    isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                                )}
                                            >
                                                <div className="font-medium">{anim.label}</div>
                                                <div className="text-xs text-muted-foreground">{anim.desc}</div>
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>

            {/* Theme Mode */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Moon className="h-5 w-5" />
                        وضع العرض
                    </CardTitle>
                    <CardDescription>اختر وضع الإضاءة للصفحة</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-3 gap-3">
                        <button
                            type="button"
                            onClick={() => updateTheme('mode', 'light')}
                            className={cn(
                                "p-4 rounded-lg border-2 transition-all flex flex-col items-center gap-2",
                                themeSettings.mode === 'light' ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                            )}
                        >
                            <Sun className="h-6 w-6" />
                            <span className="font-medium">فاتح</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => updateTheme('mode', 'dark')}
                            className={cn(
                                "p-4 rounded-lg border-2 transition-all flex flex-col items-center gap-2",
                                themeSettings.mode === 'dark' ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                            )}
                        >
                            <Moon className="h-6 w-6" />
                            <span className="font-medium">داكن</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => updateTheme('mode', 'auto')}
                            className={cn(
                                "p-4 rounded-lg border-2 transition-all flex flex-col items-center gap-2",
                                themeSettings.mode === 'auto' ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                            )}
                        >
                            <Monitor className="h-6 w-6" />
                            <span className="font-medium">تلقائي</span>
                        </button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                        الوضع التلقائي يتبع إعدادات جهاز الزائر
                    </p>
                </CardContent>
            </Card>
        </div>
    )
}
