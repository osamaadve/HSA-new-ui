'use client'

import { UseFormReturn, useWatch } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Upload, X, Palette, Check } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '@/components/ui/use-toast'
import type { LandingPageConfig, ColorTemplate } from '@/lib/types/landing-page'
import { COLOR_TEMPLATE_PRESETS } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'
import { getForegroundForHex } from '@/components/landing/sections/landing-css-injector'

// Use centralized color templates from types

const FONT_OPTIONS = [
    { value: 'Readex Pro', label: 'Readex Pro', preview: 'أب Aa' },
    { value: 'Inter', label: 'Inter', preview: 'Aa' },
    { value: 'Cairo', label: 'Cairo (عربي)', preview: 'أب' },
    { value: 'Tajawal', label: 'Tajawal (عربي)', preview: 'أب' },
    { value: 'Almarai', label: 'Almarai (عربي)', preview: 'أب' },
    { value: 'Noto Sans Arabic', label: 'Noto Sans Arabic', preview: 'أب' },
    { value: 'Roboto', label: 'Roboto', preview: 'Aa' },
    { value: 'Open Sans', label: 'Open Sans', preview: 'Aa' },
    { value: 'Poppins', label: 'Poppins', preview: 'Aa' }
]

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    tenantId: string
    onUpdate: () => void
}

export function BrandingSection({ form, tenantId, onUpdate }: Props) {
    const { toast } = useToast()
    const [isUploading, setIsUploading] = useState(false)

    // Batch watch all color fields at once instead of 11 inline form.watch() calls (§6.8)
    const watchedColors = useWatch({
        control: form.control,
        name: ['color_primary', 'color_secondary', 'color_accent', 'color_background'],
    })
    const colorPrimary = watchedColors[0] || '#7038BE'
    const colorSecondary = watchedColors[1] || '#42C4BE'
    const colorAccent = watchedColors[2] || '#4F5BD5'
    const colorBackground = watchedColors[3] || '#FAFAFA'

    const handleLogoUpload = async (file: File) => {
        setIsUploading(true)
        try {
            const formData = new FormData()
            formData.append('file', file)
            formData.append('asset_type', 'logo')
            formData.append('usage_context', 'logo_header')

            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/assets/upload`, {
                method: 'POST',
                body: formData
            })

            if (!res.ok) {
                const error = await res.json()
                throw new Error(error.error || 'فشل في رفع الملف')
            }

            const { publicUrl } = await res.json()
            form.setValue('logo_url', publicUrl)
            onUpdate()
            toast({
                title: "نجاح",
                description: "تم رفع الشعار بنجاح"
            })
        } catch (error: unknown) {
            console.error('Upload error:', error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في رفع الشعار",
                variant: "destructive"
            })
        } finally {
            setIsUploading(false)
        }
    }

    return (
        <div className="space-y-6">
            {/* Logo */}
            <Card>
                <CardHeader>
                    <CardTitle>الشعار</CardTitle>
                    <CardDescription>قم برفع شعار شركتك أو علامتك التجارية</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <FormField
                        control={form.control}
                        name="logo_url"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>رابط الشعار</FormLabel>
                                <div className="flex gap-2">
                                    <FormControl>
                                        <Input {...field} value={field.value || ''} placeholder="https://..." />
                                    </FormControl>
                                    <input
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp,image/svg+xml"
                                        className="hidden"
                                        id="logo-upload"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0]
                                            if (file) handleLogoUpload(file)
                                        }}
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => document.getElementById('logo-upload')?.click()}
                                        disabled={isUploading}
                                    >
                                        <Upload className="h-4 w-4" />
                                    </Button>
                                    {field.value && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            onClick={() => {
                                                form.setValue('logo_url', null)
                                                onUpdate()
                                            }}
                                        >
                                            <X className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                                {field.value && (
                                    <div className="mt-2">
                                        <img src={field.value} alt="Logo preview" className="h-16 object-contain" />
                                    </div>
                                )}
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="logo_position"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>موضع الشعار</FormLabel>
                                <FormControl>
                                    <select
                                        className="w-full px-3 py-2 border rounded-md"
                                        {...field}
                                        value={field.value || 'header'}
                                        onChange={(e) => {
                                            field.onChange(e.target.value)
                                            onUpdate()
                                        }}
                                    >
                                        <option value="header">الرأس (Header)</option>
                                        <option value="hero">القسم الرئيسي (Hero)</option>
                                        <option value="footer">التذييل (Footer)</option>
                                        <option value="none">لا يظهر</option>
                                    </select>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </CardContent>
            </Card>

            {/* Color Presets */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Palette className="h-5 w-5" />
                        قوالب الألوان
                    </CardTitle>
                    <CardDescription>اختر قالب ألوان جاهز أو خصص ألوانك</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="max-h-[480px] overflow-y-auto pe-1 space-y-4 mb-6">
                        {(() => {
                            const categories: { label: string; ids: string[] }[] = [
                                { label: 'المنصة', ids: ['platform'] },
                                { label: 'مؤسسي وأعمال', ids: ['corporate-blue', 'executive', 'trust'] },
                                { label: 'تقنية وبرمجيات', ids: ['neon-tech', 'cyber', 'startup'] },
                                { label: 'صحة وطب', ids: ['medical', 'wellness', 'pharma'] },
                                { label: 'مطاعم وأغذية', ids: ['restaurant', 'cafe', 'fresh'] },
                                { label: 'عقارات', ids: ['realestate', 'modern-home'] },
                                { label: 'تعليم', ids: ['education', 'academy'] },
                                { label: 'تجارة إلكترونية', ids: ['shop', 'luxury', 'minimal-store'] },
                                { label: 'إبداع وتصميم', ids: ['creative', 'bold-art', 'minimal'] },
                                { label: 'طبيعة وبيئة', ids: ['forest', 'ocean', 'earth'] },
                                { label: 'أنيق ومميز', ids: ['royal', 'rose', 'gold'] },
                                { label: 'جريء ونابض', ids: ['crimson', 'sunset', 'electric'] },
                                { label: 'داكن', ids: ['midnight', 'dark-emerald', 'dark-amber'] },
                                { label: 'هادئ وباستيل', ids: ['pastel-dream', 'soft-sky', 'lavender'] },
                                { label: 'خدمات مهنية', ids: ['law', 'finance', 'consulting'] },
                                { label: 'محايد ومتعدد', ids: ['slate', 'warm-neutral'] },
                            ]
                            const presetMap = Object.fromEntries(COLOR_TEMPLATE_PRESETS.map(p => [p.id, p]))
                            return categories.map(cat => (
                                <div key={cat.label}>
                                    <p className="text-xs font-semibold text-muted-foreground mb-2">{cat.label}</p>
                                    <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
                                        {cat.ids.map(id => {
                                            const preset = presetMap[id]
                                            if (!preset) return null
                                            const isSelected =
                                                colorPrimary?.toLowerCase() === preset.primary.toLowerCase() &&
                                                colorSecondary?.toLowerCase() === preset.secondary.toLowerCase()
                                            return (
                                                <button
                                                    key={preset.id}
                                                    type="button"
                                                    onClick={() => {
                                                        form.setValue('color_primary', preset.primary)
                                                        form.setValue('color_secondary', preset.secondary)
                                                        form.setValue('color_accent', preset.accent)
                                                        form.setValue('color_background', preset.background)
                                                        onUpdate()
                                                    }}
                                                    className={cn(
                                                        "relative p-2.5 rounded-lg border-2 transition-all hover:scale-105",
                                                        isSelected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-border/80"
                                                    )}
                                                >
                                                    {isSelected && (
                                                        <div className="absolute top-1.5 start-1.5 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                                                            <Check className="h-2.5 w-2.5 text-primary-foreground" />
                                                        </div>
                                                    )}
                                                    <div className="flex gap-0.5 mb-1.5 justify-center">
                                                        <div className="w-5 h-5 rounded-full border border-black/5" style={{ backgroundColor: preset.primary }} />
                                                        <div className="w-5 h-5 rounded-full border border-black/5" style={{ backgroundColor: preset.secondary }} />
                                                        <div className="w-5 h-5 rounded-full border border-black/5" style={{ backgroundColor: preset.accent }} />
                                                    </div>
                                                    <span className="text-[10px] font-medium text-center block leading-tight">{preset.name}</span>
                                                    <div
                                                        className="mt-1.5 h-1.5 rounded-full"
                                                        style={{ background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})` }}
                                                    />
                                                </button>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))
                        })()}
                    </div>

                    {/* Color Preview Bar */}
                    <div className="mb-6 p-4 rounded-lg border" style={{ backgroundColor: colorBackground }}>
                        <div className="flex items-center gap-4 mb-3">
                            <div 
                                className="px-4 py-2 rounded-lg font-medium"
                                style={{ backgroundColor: colorPrimary, color: getForegroundForHex(colorPrimary) }}
                            >
                                زر أساسي
                            </div>
                            <div 
                                className="px-4 py-2 rounded-lg font-medium"
                                style={{ backgroundColor: colorSecondary, color: getForegroundForHex(colorSecondary) }}
                            >
                                زر ثانوي
                            </div>
                            <div 
                                className="px-4 py-2 rounded-lg font-medium"
                                style={{ backgroundColor: colorAccent, color: getForegroundForHex(colorAccent) }}
                            >
                                تمييز
                            </div>
                        </div>
                        <p style={{ color: colorPrimary }} className="font-semibold">
                            هذا نص عنوان بلون أساسي
                        </p>
                        <p style={{ color: colorSecondary }} className="text-sm">
                            هذا نص فرعي بلون ثانوي
                        </p>
                    </div>
                </CardContent>
            </Card>

            {/* Custom Colors */}
            <Card>
                <CardHeader>
                    <CardTitle>تخصيص الألوان</CardTitle>
                    <CardDescription>عدّل الألوان يدوياً حسب رغبتك</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="color_primary"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اللون الأساسي</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#7038BE'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#7038BE'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#7038BE"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color_secondary"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اللون الثانوي</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#42C4BE'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#42C4BE'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#42C4BE"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color_accent"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>لون التمييز</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#4F5BD5'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#4F5BD5'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#4F5BD5"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color_background"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>لون الخلفية</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#FAFAFA'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#FAFAFA'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#FAFAFA"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Typography */}
            <Card>
                <CardHeader>
                    <CardTitle>الخط</CardTitle>
                    <CardDescription>اختر عائلة الخط للنصوص</CardDescription>
                </CardHeader>
                <CardContent>
                    <FormField
                        control={form.control}
                        name="font_family"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>عائلة الخط</FormLabel>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-2">
                                    {FONT_OPTIONS.map((font) => {
                                        const isSelected = field.value === font.value
                                        return (
                                            <button
                                                key={font.value}
                                                type="button"
                                                onClick={() => {
                                                    field.onChange(font.value)
                                                    onUpdate()
                                                }}
                                                className={cn(
                                                    "relative p-4 rounded-lg border-2 transition-all text-center",
                                                    isSelected ? "border-primary ring-2 ring-primary/20" : "border-border hover:border-border/80"
                                                )}
                                                style={{ fontFamily: font.value }}
                                            >
                                                {isSelected && (
                                                    <div className="absolute top-2 end-2 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                                                        <Check className="h-2.5 w-2.5 text-primary-foreground" />
                                                    </div>
                                                )}
                                                <div className="text-2xl mb-1">{font.preview}</div>
                                                <div className="text-xs text-muted-foreground">{font.label}</div>
                                            </button>
                                        )
                                    })}
                                </div>
                                <FormDescription className="mt-3">
                                    سيتم تطبيق هذا الخط على جميع النصوص في الصفحة
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    {/* Font Preview */}
                    <div 
                        className="mt-4 p-4 rounded-lg border bg-background"
                        style={{ fontFamily: form.watch('font_family') || 'Readex Pro' }}
                    >
                        <p className="text-2xl font-bold mb-2" style={{ color: form.watch('color_primary') || '#7038BE' }}>
                            مرحباً بكم في موقعنا
                        </p>
                        <p className="text-lg mb-2" style={{ color: form.watch('color_secondary') || '#42C4BE' }}>
                            Welcome to our website
                        </p>
                        <p className="text-sm text-muted-foreground">
                            هذا نص تجريبي لمعاينة الخط المختار. This is sample text to preview the selected font.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
