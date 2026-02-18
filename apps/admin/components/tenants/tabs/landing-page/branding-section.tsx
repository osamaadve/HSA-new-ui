'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Upload, X, Palette, Check } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '@/components/ui/use-toast'
import type { LandingPageConfig } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'

const COLOR_PRESETS = [
    {
        name: 'أزرق احترافي',
        primary: '#3B82F6',
        secondary: '#1E40AF',
        accent: '#F59E0B',
        background: '#FFFFFF'
    },
    {
        name: 'أخضر طبيعي',
        primary: '#10B981',
        secondary: '#047857',
        accent: '#F59E0B',
        background: '#FFFFFF'
    },
    {
        name: 'بنفسجي أنيق',
        primary: '#8B5CF6',
        secondary: '#6D28D9',
        accent: '#EC4899',
        background: '#FFFFFF'
    },
    {
        name: 'أحمر جريء',
        primary: '#EF4444',
        secondary: '#B91C1C',
        accent: '#F59E0B',
        background: '#FFFFFF'
    },
    {
        name: 'داكن عصري',
        primary: '#6366F1',
        secondary: '#4F46E5',
        accent: '#22D3EE',
        background: '#0F172A'
    },
    {
        name: 'ذهبي فاخر',
        primary: '#D97706',
        secondary: '#92400E',
        accent: '#059669',
        background: '#FFFBEB'
    }
]

const FONT_OPTIONS = [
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
        } catch (error: any) {
            console.error('Upload error:', error)
            toast({
                title: "خطأ",
                description: error.message || "فشل في رفع الشعار",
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
                                        accept="image/*"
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
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
                        {COLOR_PRESETS.map((preset) => {
                            const isSelected = 
                                form.watch('color_primary') === preset.primary &&
                                form.watch('color_secondary') === preset.secondary
                            return (
                                <button
                                    key={preset.name}
                                    type="button"
                                    onClick={() => {
                                        form.setValue('color_primary', preset.primary)
                                        form.setValue('color_secondary', preset.secondary)
                                        form.setValue('color_accent', preset.accent)
                                        form.setValue('color_background', preset.background)
                                        onUpdate()
                                    }}
                                    className={cn(
                                        "relative p-3 rounded-lg border-2 transition-all text-right",
                                        isSelected ? "border-primary ring-2 ring-primary/20" : "border-gray-200 hover:border-gray-300"
                                    )}
                                >
                                    {isSelected && (
                                        <div className="absolute top-2 left-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center">
                                            <Check className="h-3 w-3 text-white" />
                                        </div>
                                    )}
                                    <div className="flex gap-1 mb-2">
                                        <div className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.primary }} />
                                        <div className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.secondary }} />
                                        <div className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.accent }} />
                                        <div className="w-6 h-6 rounded-full border" style={{ backgroundColor: preset.background }} />
                                    </div>
                                    <span className="text-sm font-medium">{preset.name}</span>
                                </button>
                            )
                        })}
                    </div>

                    {/* Color Preview Bar */}
                    <div className="mb-6 p-4 rounded-lg border" style={{ backgroundColor: form.watch('color_background') || '#FFFFFF' }}>
                        <div className="flex items-center gap-4 mb-3">
                            <div 
                                className="px-4 py-2 rounded-lg text-white font-medium"
                                style={{ backgroundColor: form.watch('color_primary') || '#3B82F6' }}
                            >
                                زر أساسي
                            </div>
                            <div 
                                className="px-4 py-2 rounded-lg text-white font-medium"
                                style={{ backgroundColor: form.watch('color_secondary') || '#1E40AF' }}
                            >
                                زر ثانوي
                            </div>
                            <div 
                                className="px-4 py-2 rounded-lg text-white font-medium"
                                style={{ backgroundColor: form.watch('color_accent') || '#F59E0B' }}
                            >
                                تمييز
                            </div>
                        </div>
                        <p style={{ color: form.watch('color_primary') || '#3B82F6' }} className="font-semibold">
                            هذا نص عنوان بلون أساسي
                        </p>
                        <p style={{ color: form.watch('color_secondary') || '#1E40AF' }} className="text-sm">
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
                                                value={field.value || '#3B82F6'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#3B82F6'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#3B82F6"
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
                                                value={field.value || '#1E40AF'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#1E40AF'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#1E40AF"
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
                                                value={field.value || '#F59E0B'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#F59E0B'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#F59E0B"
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
                                                value={field.value || '#FFFFFF'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#FFFFFF'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#FFFFFF"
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
                                                    isSelected ? "border-primary ring-2 ring-primary/20" : "border-gray-200 hover:border-gray-300"
                                                )}
                                                style={{ fontFamily: font.value }}
                                            >
                                                {isSelected && (
                                                    <div className="absolute top-2 right-2 w-4 h-4 bg-primary rounded-full flex items-center justify-center">
                                                        <Check className="h-2.5 w-2.5 text-white" />
                                                    </div>
                                                )}
                                                <div className="text-2xl mb-1">{font.preview}</div>
                                                <div className="text-xs text-gray-600">{font.label}</div>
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
                        className="mt-4 p-4 rounded-lg border bg-gray-50"
                        style={{ fontFamily: form.watch('font_family') || 'Inter' }}
                    >
                        <p className="text-2xl font-bold mb-2" style={{ color: form.watch('color_primary') || '#3B82F6' }}>
                            مرحباً بكم في موقعنا
                        </p>
                        <p className="text-lg mb-2" style={{ color: form.watch('color_secondary') || '#1E40AF' }}>
                            Welcome to our website
                        </p>
                        <p className="text-sm text-gray-600">
                            هذا نص تجريبي لمعاينة الخط المختار. This is sample text to preview the selected font.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
