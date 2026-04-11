'use client'

import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Megaphone, Link, Palette } from 'lucide-react'
import { LandingIcon } from '@/components/landing/sections/landing-icons'
import type { BannerSettings } from '@/lib/types/landing-page'

const bannerSettingsSchema = z.object({
    enabled: z.boolean(),
    text: z.string().max(200),
    linkText: z.string().max(50).optional(),
    linkUrl: z.string().max(500).optional(),
    backgroundColor: z.string(),
    textColor: z.string(),
    position: z.enum(['top', 'bottom']),
    dismissible: z.boolean(),
    icon: z.string().max(10).optional(),
})

type BannerSettingsFormData = z.infer<typeof bannerSettingsSchema>

interface BannerSettingsEditorProps {
    settings: Partial<BannerSettings>
    onChange: (settings: BannerSettings) => void
}

const DEFAULT_BANNER: BannerSettings = {
    enabled: false,
    text: '',
    linkText: '',
    linkUrl: '',
    backgroundColor: '#3B82F6',
    textColor: '#FFFFFF',
    position: 'top',
    dismissible: true,
    icon: 'megaphone',
}

const BANNER_ICONS = [
    { value: 'megaphone', label: 'مكبر صوت' },
    { value: 'party-popper', label: 'احتفال' },
    { value: 'zap', label: 'برق' },
    { value: 'flame', label: 'نار' },
    { value: 'sparkles', label: 'نجوم' },
    { value: 'gift', label: 'هدية' },
    { value: 'rocket', label: 'صاروخ' },
    { value: 'lightbulb', label: 'فكرة' },
    { value: 'clock', label: 'ساعة' },
    { value: 'tag', label: 'تخفيض' },
]

export function BannerSettingsEditor({ settings, onChange }: BannerSettingsEditorProps) {
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    const form = useForm<BannerSettingsFormData>({
        resolver: zodResolver(bannerSettingsSchema),
        defaultValues: { ...DEFAULT_BANNER, ...settings },
    })

    const { watch, setValue } = form
    const formValues = watch()

    useEffect(() => {
        const subscription = form.watch((value) => {
            onChangeRef.current({ ...DEFAULT_BANNER, ...value } as BannerSettings)
        })
        return () => subscription.unsubscribe()
    }, [form])

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Megaphone className="h-5 w-5" />
                    شريط الإعلانات
                </CardTitle>
                <CardDescription>
                    أضف شريط إعلانات في أعلى أو أسفل الصفحة للعروض والتنبيهات
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {/* Enable Banner */}
                <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg">
                    <div>
                        <Label className="text-base font-medium">تفعيل شريط الإعلانات</Label>
                        <p className="text-sm text-muted-foreground">عرض شريط إعلانات على صفحة الهبوط</p>
                    </div>
                    <Switch
                        checked={formValues.enabled}
                        onCheckedChange={(checked) => setValue('enabled', checked)}
                    />
                </div>

                {formValues.enabled && (
                    <>
                        {/* Banner Text */}
                        <div className="space-y-2">
                            <Label>نص الإعلان</Label>
                            <Input
                                value={formValues.text}
                                onChange={(e) => setValue('text', e.target.value)}
                                placeholder="مثال: خصم 20% على جميع الخدمات لفترة محدودة!"
                                maxLength={200}
                            />
                            <p className="text-xs text-muted-foreground">{formValues.text?.length || 0}/200</p>
                        </div>

                        {/* Icon Selection */}
                        <div className="space-y-2">
                            <Label>أيقونة</Label>
                            <Select
                                value={formValues.icon || 'megaphone'}
                                onValueChange={(value) => setValue('icon', value)}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {BANNER_ICONS.map((icon) => (
                                        <SelectItem key={icon.value} value={icon.value}>
                                            <span className="flex items-center gap-2">
                                                <LandingIcon name={icon.value} size={18} />
                                                <span>{icon.label}</span>
                                            </span>
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Link Settings */}
                        <div className="border rounded-lg p-4 space-y-4">
                            <div className="flex items-center gap-2 mb-2">
                                <Link className="h-4 w-4" />
                                <Label className="font-medium">رابط (اختياري)</Label>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-sm">نص الرابط</Label>
                                    <Input
                                        value={formValues.linkText || ''}
                                        onChange={(e) => setValue('linkText', e.target.value)}
                                        placeholder="اعرف المزيد"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-sm">عنوان URL</Label>
                                    <Input
                                        value={formValues.linkUrl || ''}
                                        onChange={(e) => setValue('linkUrl', e.target.value)}
                                        placeholder="https://..."
                                        dir="ltr"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Colors */}
                        <div className="border rounded-lg p-4 space-y-4">
                            <div className="flex items-center gap-2 mb-2">
                                <Palette className="h-4 w-4" />
                                <Label className="font-medium">الألوان</Label>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label className="text-sm">لون الخلفية</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            type="color"
                                            value={formValues.backgroundColor}
                                            onChange={(e) => setValue('backgroundColor', e.target.value)}
                                            className="w-12 h-10 p-1 cursor-pointer"
                                        />
                                        <Input
                                            value={formValues.backgroundColor}
                                            onChange={(e) => setValue('backgroundColor', e.target.value)}
                                            className="flex-1"
                                            dir="ltr"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-sm">لون النص</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            type="color"
                                            value={formValues.textColor}
                                            onChange={(e) => setValue('textColor', e.target.value)}
                                            className="w-12 h-10 p-1 cursor-pointer"
                                        />
                                        <Input
                                            value={formValues.textColor}
                                            onChange={(e) => setValue('textColor', e.target.value)}
                                            className="flex-1"
                                            dir="ltr"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Position & Behavior */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>موضع الشريط</Label>
                                <Select
                                    value={formValues.position}
                                    onValueChange={(value: 'top' | 'bottom') => setValue('position', value)}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="top">أعلى الصفحة</SelectItem>
                                        <SelectItem value="bottom">أسفل الصفحة</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>السماح بالإغلاق</Label>
                                <div className="flex items-center gap-2 h-10">
                                    <Switch
                                        checked={formValues.dismissible}
                                        onCheckedChange={(checked) => setValue('dismissible', checked)}
                                    />
                                    <span className="text-sm text-muted-foreground">
                                        {formValues.dismissible ? 'يمكن إغلاقه' : 'ثابت'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Preview */}
                        {formValues.text && (
                            <div className="space-y-2">
                                <Label>معاينة</Label>
                                <div
                                    className="p-3 rounded-lg text-center text-sm font-medium flex items-center justify-center gap-2"
                                    style={{
                                        backgroundColor: formValues.backgroundColor,
                                        color: formValues.textColor,
                                    }}
                                >
                                    {formValues.icon && <span className="inline-flex"><LandingIcon name={formValues.icon} size={16} /></span>}
                                    <span>{formValues.text}</span>
                                    {formValues.linkText && (
                                        <span className="underline cursor-pointer">{formValues.linkText}</span>
                                    )}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    )
}
