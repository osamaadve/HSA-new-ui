'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { LayoutTemplate, Navigation, Share2, Check, Sun, Moon, Globe, Link2 } from 'lucide-react'
import type { LandingPageConfig, HeaderSettings as HeaderSettingsType } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'
import { SocialLinksEditor } from './social-links-editor'
import { NavItemsEditor } from './nav-items-editor'

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    onUpdate: () => void
}

const HEADER_STYLES = [
    { value: 'solid', label: 'صلب', desc: 'خلفية ملونة ثابتة' },
    { value: 'transparent', label: 'شفاف', desc: 'بدون خلفية' },
    { value: 'gradient', label: 'متدرج', desc: 'خلفية متدرجة' },
] as const

const HEADER_LAYOUTS = [
    { value: 'logo-right', label: 'الشعار يمين', preview: '[Logo] ━━━ ☰' },
    { value: 'logo-center', label: 'الشعار وسط', preview: '☰ ━ [Logo] ━ ☰' },
    { value: 'logo-left', label: 'الشعار يسار', preview: '☰ ━━━ [Logo]' },
] as const

const HEADER_HEIGHTS = [
    { value: 'compact', label: 'مضغوط', height: '60px' },
    { value: 'normal', label: 'عادي', height: '80px' },
    { value: 'tall', label: 'طويل', height: '100px' },
] as const

const DEFAULT_HEADER: HeaderSettingsType = {
    style: 'solid',
    sticky: true,
    showLogo: true,
    showTenantName: true,
    showCta: true,
    navItems: [],
    autoGenerateSectionLinks: true,
    showPhone: false,
    showEmail: false,
    socialLinks: [],
    layout: 'logo-right',
    height: 'normal',
    showThemeToggle: false,
    showLanguageSelector: false,
    availableLanguages: ['ar'],
}

export function HeaderSettingsSection({ form, onUpdate }: Props) {
    const headerSettings: HeaderSettingsType = {
        ...DEFAULT_HEADER,
        ...form.watch('header_settings'),
    }

    const updateHeader = <K extends keyof HeaderSettingsType>(field: K, value: HeaderSettingsType[K]) => {
        const current = form.getValues('header_settings') || {} as HeaderSettingsType
        form.setValue('header_settings', { ...current, [field]: value })
        onUpdate()
    }

    return (
        <div className="space-y-6">
            {/* Style & Layout */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <LayoutTemplate className="h-5 w-5" />
                        نمط الترويسة
                    </CardTitle>
                    <CardDescription>اختر شكل ومظهر الترويسة</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Header Style */}
                    <div className="space-y-3">
                        <Label>نمط الخلفية</Label>
                        <div className="grid grid-cols-3 gap-3">
                            {HEADER_STYLES.map((style) => {
                                const isSelected = headerSettings.style === style.value
                                return (
                                    <button
                                        key={style.value}
                                        type="button"
                                        onClick={() => updateHeader('style', style.value as HeaderSettingsType['style'])}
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

                    {/* Header Layout */}
                    <div className="space-y-3">
                        <Label>تخطيط الترويسة</Label>
                        <div className="grid grid-cols-3 gap-3">
                            {HEADER_LAYOUTS.map((layout) => {
                                const isSelected = headerSettings.layout === layout.value
                                return (
                                    <button
                                        key={layout.value}
                                        type="button"
                                        onClick={() => updateHeader('layout', layout.value)}
                                        className={cn(
                                            "p-4 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <div className="text-lg mb-1 font-mono">{layout.preview}</div>
                                        <div className="text-sm">{layout.label}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Header Height */}
                    <div className="space-y-3">
                        <Label>ارتفاع الترويسة</Label>
                        <div className="grid grid-cols-3 gap-3">
                            {HEADER_HEIGHTS.map((h) => {
                                const isSelected = headerSettings.height === h.value
                                return (
                                    <button
                                        key={h.value}
                                        type="button"
                                        onClick={() => updateHeader('height', h.value)}
                                        className={cn(
                                            "p-3 rounded-lg border-2 transition-all text-center",
                                            isSelected ? "border-primary bg-primary/5" : "border-border hover:border-border/80"
                                        )}
                                    >
                                        <div className="font-medium">{h.label}</div>
                                        <div className="text-xs text-muted-foreground">{h.height}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Sticky Toggle */}
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base">ترويسة ثابتة</Label>
                            <p className="text-sm text-muted-foreground">
                                الترويسة تبقى ظاهرة عند التمرير
                            </p>
                        </div>
                        <Switch
                            checked={headerSettings.sticky}
                            onCheckedChange={(checked) => updateHeader('sticky', checked)}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Visibility Options */}
            <Card>
                <CardHeader>
                    <CardTitle>عناصر الترويسة</CardTitle>
                    <CardDescription>اختر العناصر التي تظهر في الترويسة</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار الشعار</Label>
                            <Switch
                                checked={headerSettings.showLogo}
                                onCheckedChange={(checked) => updateHeader('showLogo', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار اسم الشركة</Label>
                            <Switch
                                checked={headerSettings.showTenantName}
                                onCheckedChange={(checked) => updateHeader('showTenantName', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار زر CTA</Label>
                            <Switch
                                checked={headerSettings.showCta}
                                onCheckedChange={(checked) => updateHeader('showCta', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار رقم الهاتف</Label>
                            <Switch
                                checked={headerSettings.showPhone}
                                onCheckedChange={(checked) => updateHeader('showPhone', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار البريد</Label>
                            <Switch
                                checked={headerSettings.showEmail}
                                onCheckedChange={(checked) => updateHeader('showEmail', checked)}
                            />
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Navigation Items */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Navigation className="h-5 w-5" />
                        قائمة التنقل
                    </CardTitle>
                    <CardDescription>أضف روابط التنقل في الترويسة</CardDescription>
                </CardHeader>
                <CardContent>
                    <NavItemsEditor
                        items={headerSettings.navItems || []}
                        onChange={(items) => updateHeader('navItems', items)}
                        maxItems={8}
                    />
                </CardContent>
            </Card>

            {/* Social Links */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Share2 className="h-5 w-5" />
                        روابط التواصل
                    </CardTitle>
                    <CardDescription>أيقونات التواصل الاجتماعي في الترويسة</CardDescription>
                </CardHeader>
                <CardContent>
                    <SocialLinksEditor
                        links={headerSettings.socialLinks || []}
                        onChange={(links) => updateHeader('socialLinks', links)}
                        maxLinks={6}
                    />
                </CardContent>
            </Card>

            {/* Phase 5: Advanced Header Features */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Link2 className="h-5 w-5" />
                        ميزات إضافية
                    </CardTitle>
                    <CardDescription>روابط الأقسام التلقائية والوضع الداكن واللغات</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Auto-generate Section Links */}
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base">إنشاء روابط الأقسام تلقائياً</Label>
                            <p className="text-sm text-muted-foreground">
                                إنشاء روابط تنقل تلقائية من الأقسام المرئية
                            </p>
                        </div>
                        <Switch
                            checked={headerSettings.autoGenerateSectionLinks ?? true}
                            onCheckedChange={(checked) => updateHeader('autoGenerateSectionLinks', checked)}
                        />
                    </div>

                    {/* Theme Toggle */}
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1">
                                <Sun className="h-4 w-4 text-warning" />
                                <span>/</span>
                                <Moon className="h-4 w-4 text-primary" />
                            </div>
                            <div className="space-y-0.5">
                                <Label className="text-base">زر تبديل الوضع</Label>
                                <p className="text-sm text-muted-foreground">
                                    إظهار زر التبديل بين الوضع الفاتح والداكن
                                </p>
                            </div>
                        </div>
                        <Switch
                            checked={headerSettings.showThemeToggle ?? false}
                            onCheckedChange={(checked) => updateHeader('showThemeToggle', checked)}
                        />
                    </div>

                    {/* Language Selector */}
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="flex items-center gap-3">
                            <Globe className="h-5 w-5 text-success" />
                            <div className="space-y-0.5">
                                <Label className="text-base">محدد اللغة</Label>
                                <p className="text-sm text-muted-foreground">
                                    إظهار قائمة اختيار اللغة
                                </p>
                            </div>
                        </div>
                        <Switch
                            checked={headerSettings.showLanguageSelector ?? false}
                            onCheckedChange={(checked) => updateHeader('showLanguageSelector', checked)}
                        />
                    </div>

                    {/* Available Languages */}
                    {headerSettings.showLanguageSelector && (
                        <div className="space-y-3 p-4 bg-muted/50 rounded-lg">
                            <Label>اللغات المتاحة</Label>
                            <div className="flex gap-3">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={(headerSettings.availableLanguages || []).includes('ar')}
                                        onChange={(e) => {
                                            const current = headerSettings.availableLanguages || []
                                            const updated = e.target.checked
                                                ? [...current, 'ar' as const]
                                                : current.filter(l => l !== 'ar')
                                            updateHeader('availableLanguages', updated as Array<'ar' | 'en'>)
                                        }}
                                        className="rounded"
                                    />
                                    <span>العربية</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={(headerSettings.availableLanguages || []).includes('en')}
                                        onChange={(e) => {
                                            const current = headerSettings.availableLanguages || []
                                            const updated = e.target.checked
                                                ? [...current, 'en' as const]
                                                : current.filter(l => l !== 'en')
                                            updateHeader('availableLanguages', updated as Array<'ar' | 'en'>)
                                        }}
                                        className="rounded"
                                    />
                                    <span>English</span>
                                </label>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
