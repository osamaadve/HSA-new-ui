'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { LogIn, UserPlus, Shield, Smartphone, MessageSquare, Mail, Clock, Hash, RefreshCw, Timer, Loader2, AlertTriangle, CheckCircle, Eye, EyeOff, Paintbrush } from 'lucide-react'
import type { AuthSettings, AuthStyleSettings } from '@/lib/types/landing-page'
import { AUTH_SETTINGS_DEFAULTS, AUTH_STYLE_DEFAULTS } from '@/lib/types/landing-page'
import WhatsAppTemplatePreview from '@/components/whatsapp/WhatsAppTemplatePreview'

const authSettingsSchema = z.object({
    allow_login: z.boolean(),
    allow_signup: z.boolean(),
    login_methods: z.array(z.enum(['email', 'phone'])),
    phone_country_codes: z.array(z.string()),
    signup_requires_approval: z.boolean(),
    redirect_after_login: z.string(),
    signup_default_role: z.enum(['customer', 'support_agent']),
    login_button_text: z.string().max(50).nullable().optional(),
    signup_button_text: z.string().max(50).nullable().optional(),
    // Phone OTP
    otp_method: z.enum(['whatsapp', 'sms', 'both']),
    otp_whatsapp_template_name: z.string().max(100).nullable().optional(),
    otp_whatsapp_template_language: z.string().max(10).nullable().optional(),
    otp_expiry_seconds: z.number().int().min(60).max(600),
    otp_max_attempts: z.number().int().min(1).max(10),
    otp_cooldown_seconds: z.number().int().min(30).max(300),
    sms_provider: z.enum(['supabase', 'twilio_direct']),
    // Session / Remember Me
    remember_me_enabled: z.boolean(),
    remember_me_hours: z.number().int().min(1).max(720),
    default_session_hours: z.number().int().min(1).max(720),
    // Auth Style
    auth_style: z.object({
        modal_style: z.enum(['glass', 'solid', 'gradient', 'minimal']),
        modal_position: z.enum(['center', 'right', 'left']),
        modal_size: z.enum(['sm', 'md', 'lg']),
        show_backdrop_pattern: z.boolean(),
        input_style: z.enum(['default', 'filled', 'underline', 'pill']),
        input_radius: z.enum(['none', 'sm', 'md', 'lg', 'full']),
        floating_labels: z.boolean(),
        show_input_icons: z.boolean(),
        button_style: z.enum(['solid', 'gradient', 'outline', 'glass']),
        button_radius: z.enum(['none', 'sm', 'md', 'lg', 'full']),
        button_size: z.enum(['sm', 'md', 'lg']),
        button_shimmer: z.boolean(),
        header_login_style: z.enum(['text', 'outline', 'ghost', 'pill']),
        header_signup_style: z.enum(['solid', 'gradient', 'pill', 'glow']),
        modal_animation: z.enum(['fade', 'slide-up', 'scale', 'none']),
        field_animation: z.enum(['fade', 'slide', 'none']),
        tab_animation: z.enum(['slide', 'fade', 'none']),
        show_logo: z.boolean(),
        show_tenant_name: z.boolean(),
        header_style: z.enum(['gradient', 'solid', 'minimal', 'none']),
        show_header_divider: z.boolean(),
    }).optional(),
})

type AuthSettingsFormData = z.infer<typeof authSettingsSchema>

interface WaTemplate {
    id: string
    name: string
    language: string
    body_text: string | null
    header_text: string | null
    header_format: string | null
    footer_text: string | null
    parameter_count: number
    status: string
    category: string
    components: unknown[] | null
}

interface AuthSettingsEditorProps {
    settings: Partial<AuthSettings>
    onChange: (settings: AuthSettings) => void
    tenantId: string
    onPreviewScroll?: (target?: string, selector?: string) => void
    onOpenAuthModal?: (tab?: 'login' | 'signup') => void
    onCloseAuthModal?: () => void
}

export function AuthSettingsEditor({ settings, onChange, tenantId, onPreviewScroll, onOpenAuthModal, onCloseAuthModal }: AuthSettingsEditorProps) {
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    const form = useForm<AuthSettingsFormData>({
        resolver: zodResolver(authSettingsSchema),
        defaultValues: {
            ...AUTH_SETTINGS_DEFAULTS,
            ...settings,
            auth_style: { ...AUTH_STYLE_DEFAULTS, ...(settings?.auth_style || {}) },
        },
    })

    const { watch, setValue } = form
    const formValues = watch()

    // WhatsApp templates state
    const [waTemplates, setWaTemplates] = useState<WaTemplate[]>([])
    const [waLoading, setWaLoading] = useState(false)
    const [waError, setWaError] = useState(false)
    const [waFetched, setWaFetched] = useState(false)
    const [showTemplatePreview, setShowTemplatePreview] = useState(false)

    const fetchWaTemplates = useCallback(async () => {
        if (!tenantId) return
        setWaLoading(true)
        setWaError(false)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/whatsapp-templates?status=APPROVED`)
            if (!res.ok) throw new Error('Failed to fetch')
            const data = await res.json()
            setWaTemplates(data.templates || [])
            setWaFetched(true)
        } catch {
            setWaError(true)
        } finally {
            setWaLoading(false)
        }
    }, [tenantId])

    // Find the currently selected template object
    const selectedWaTemplate = waTemplates.find(
        t => t.name === formValues.otp_whatsapp_template_name && t.language === (formValues.otp_whatsapp_template_language || 'ar')
    ) || waTemplates.find(t => t.name === formValues.otp_whatsapp_template_name) || null

    useEffect(() => {
        const subscription = form.watch((value) => {
            onChangeRef.current({ ...AUTH_SETTINGS_DEFAULTS, ...value } as AuthSettings)
        })
        return () => subscription.unsubscribe()
    }, [form])

    const hasPhoneMethod = formValues.login_methods?.includes('phone')
    const hasEmailMethod = formValues.login_methods?.includes('email')
    const showWhatsAppConfig = hasPhoneMethod && (formValues.otp_method === 'whatsapp' || formValues.otp_method === 'both')
    const showSmsConfig = hasPhoneMethod && (formValues.otp_method === 'sms' || formValues.otp_method === 'both')

    // Auto-fetch templates when WhatsApp config section becomes visible
    useEffect(() => {
        if (showWhatsAppConfig && !waFetched && !waLoading) {
            fetchWaTemplates()
        }
    }, [showWhatsAppConfig, waFetched, waLoading, fetchWaTemplates])

    const toggleLoginMethod = (method: 'email' | 'phone', checked: boolean) => {
        const current = formValues.login_methods || []
        if (checked) {
            setValue('login_methods', [...current.filter(m => m !== method), method])
        } else {
            const next = current.filter(m => m !== method)
            // Must have at least one method
            if (next.length === 0) return
            setValue('login_methods', next)
        }
    }

    // Auth style helpers
    const sty: AuthStyleSettings = { ...AUTH_STYLE_DEFAULTS, ...(formValues.auth_style || {}) }
    const setStyleField = <K extends keyof AuthStyleSettings>(key: K, val: AuthStyleSettings[K]) => {
        setValue('auth_style', { ...sty, [key]: val })
    }

    // Preview focus helpers — scroll to header for button styles, open modal for modal/form styles
    const focusHeader = () => { onCloseAuthModal?.(); onPreviewScroll?.(undefined, 'header') }
    const focusModal = () => onOpenAuthModal?.('login')

    return (
        <div className="space-y-6">
            {/* ═══════ General Auth Settings ═══════ */}
            <Card onFocus={focusHeader}>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Shield className="h-5 w-5" />
                        إعدادات تسجيل الدخول
                    </CardTitle>
                    <CardDescription>
                        تحكم في ظهور أزرار تسجيل الدخول والتسجيل في صفحة الهبوط
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Allow Login */}
                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label className="flex items-center gap-2">
                                <LogIn className="h-4 w-4" />
                                تفعيل تسجيل الدخول
                            </Label>
                            <p className="text-xs text-muted-foreground">
                                عرض زر تسجيل الدخول في شريط التنقل
                            </p>
                        </div>
                        <Switch
                            checked={formValues.allow_login}
                            onCheckedChange={(checked) => setValue('allow_login', checked)}
                        />
                    </div>

                    {/* Login Methods */}
                    {formValues.allow_login && (
                        <div className="space-y-3 ps-6 border-s-2 border-muted">
                            <Label className="text-sm font-medium">طرق تسجيل الدخول</Label>
                            <div className="flex flex-col gap-3">
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        id="method-email"
                                        checked={hasEmailMethod}
                                        onCheckedChange={(checked) => toggleLoginMethod('email', !!checked)}
                                    />
                                    <label htmlFor="method-email" className="flex items-center gap-2 text-sm cursor-pointer">
                                        <Mail className="h-4 w-4 text-muted-foreground" />
                                        البريد الإلكتروني وكلمة المرور
                                    </label>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Checkbox
                                        id="method-phone"
                                        checked={hasPhoneMethod}
                                        onCheckedChange={(checked) => toggleLoginMethod('phone', !!checked)}
                                    />
                                    <label htmlFor="method-phone" className="flex items-center gap-2 text-sm cursor-pointer">
                                        <Smartphone className="h-4 w-4 text-muted-foreground" />
                                        رقم الهاتف (رمز تحقق OTP)
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Allow Signup */}
                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label className="flex items-center gap-2">
                                <UserPlus className="h-4 w-4" />
                                تفعيل التسجيل الذاتي
                            </Label>
                            <p className="text-xs text-muted-foreground">
                                السماح للزوار بإنشاء حسابات جديدة
                            </p>
                        </div>
                        <Switch
                            checked={formValues.allow_signup}
                            onCheckedChange={(checked) => setValue('allow_signup', checked)}
                        />
                    </div>

                    {/* Signup Requires Approval */}
                    {formValues.allow_signup && (
                        <div className="flex items-center justify-between ps-6 border-s-2 border-muted">
                            <div className="space-y-0.5">
                                <Label>يتطلب موافقة المدير</Label>
                                <p className="text-xs text-muted-foreground">
                                    الحسابات الجديدة تحتاج موافقة قبل التفعيل
                                </p>
                            </div>
                            <Switch
                                checked={formValues.signup_requires_approval}
                                onCheckedChange={(checked) => setValue('signup_requires_approval', checked)}
                            />
                        </div>
                    )}

                    {/* Signup Default Role */}
                    {formValues.allow_signup && (
                        <div className="space-y-2 ps-6 border-s-2 border-muted">
                            <Label>الدور الافتراضي للمسجلين الجدد</Label>
                            <Select
                                value={formValues.signup_default_role}
                                onValueChange={(value) => setValue('signup_default_role', value as 'customer' | 'support_agent')}
                            >
                                <SelectTrigger className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="customer">عميل</SelectItem>
                                    <SelectItem value="support_agent">وكيل دعم</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    {/* Redirect After Login */}
                    <div className="space-y-2">
                        <Label>التوجيه بعد تسجيل الدخول</Label>
                        <Select
                            value={formValues.redirect_after_login}
                            onValueChange={(value) => setValue('redirect_after_login', value)}
                        >
                            <SelectTrigger className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="auto">تلقائي (حسب الدور)</SelectItem>
                                <SelectItem value="/manager-dashboard">لوحة المدير</SelectItem>
                                <SelectItem value="/customer-dashboard">لوحة العميل</SelectItem>
                            </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">
                            &quot;تلقائي&quot; يوجه المستخدم إلى لوحة التحكم حسب دوره
                        </p>
                    </div>

                    {/* Custom Button Texts */}
                    {formValues.allow_login && (
                        <div className="space-y-4 pt-4 border-t">
                            <Label className="text-sm font-medium">نصوص الأزرار (اختياري)</Label>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نص زر تسجيل الدخول</Label>
                                    <Input
                                        placeholder="تسجيل الدخول"
                                        value={formValues.login_button_text || ''}
                                        onChange={(e) => setValue('login_button_text', e.target.value || null)}
                                        maxLength={50}
                                    />
                                </div>
                                {formValues.allow_signup && (
                                    <div className="space-y-1.5">
                                        <Label className="text-xs text-muted-foreground">نص زر إنشاء حساب</Label>
                                        <Input
                                            placeholder="إنشاء حساب"
                                            value={formValues.signup_button_text || ''}
                                            onChange={(e) => setValue('signup_button_text', e.target.value || null)}
                                            maxLength={50}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ═══════ Phone OTP Settings ═══════ */}
            {hasPhoneMethod && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Smartphone className="h-5 w-5" />
                            إعدادات رمز التحقق (OTP)
                        </CardTitle>
                        <CardDescription>
                            تحكم في طريقة إرسال رمز التحقق عبر الهاتف — واتساب أو رسائل SMS أو كلاهما
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* OTP Delivery Method */}
                        <div className="space-y-2">
                            <Label className="flex items-center gap-2">
                                <MessageSquare className="h-4 w-4" />
                                طريقة إرسال رمز التحقق
                            </Label>
                            <Select
                                value={formValues.otp_method}
                                onValueChange={(value) => setValue('otp_method', value as 'whatsapp' | 'sms' | 'both')}
                            >
                                <SelectTrigger className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="whatsapp">
                                        واتساب — عبر قناة الواتساب المُعدّة
                                    </SelectItem>
                                    <SelectItem value="sms">
                                        رسالة SMS — عبر مزوّد الرسائل القصيرة
                                    </SelectItem>
                                    <SelectItem value="both">
                                        واتساب + SMS احتياطي — يحاول واتساب أولاً ثم SMS
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* WhatsApp Template Config */}
                        {showWhatsAppConfig && (
                            <div className="space-y-4 p-4 rounded-lg bg-muted/50 border">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2 text-sm font-medium">
                                        <MessageSquare className="h-4 w-4 text-green-600" />
                                        إعدادات واتساب OTP
                                    </div>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="h-7 text-xs gap-1"
                                        onClick={fetchWaTemplates}
                                        disabled={waLoading}
                                    >
                                        {waLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                                        مزامنة القوالب
                                    </Button>
                                </div>

                                {/* Template Selector */}
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">اختر قالب واتساب (AUTHENTICATION)</Label>
                                    <Select
                                        value={formValues.otp_whatsapp_template_name ? `${formValues.otp_whatsapp_template_name}::${formValues.otp_whatsapp_template_language || 'ar'}` : '__none__'}
                                        onValueChange={(val) => {
                                            if (val === '__none__') {
                                                setValue('otp_whatsapp_template_name', null)
                                                setValue('otp_whatsapp_template_language', 'ar')
                                            } else {
                                                const [name, lang] = val.split('::')
                                                setValue('otp_whatsapp_template_name', name)
                                                setValue('otp_whatsapp_template_language', lang || 'ar')
                                            }
                                        }}
                                        onOpenChange={(open) => {
                                            if (open && !waFetched && !waLoading) {
                                                fetchWaTemplates()
                                            }
                                        }}
                                    >
                                        <SelectTrigger className="w-full" dir="ltr">
                                            <SelectValue placeholder="اختر قالب OTP معتمد..." />
                                        </SelectTrigger>
                                        <SelectContent dir="ltr">
                                            <SelectItem value="__none__">بدون قالب — إدخال يدوي</SelectItem>
                                            {waLoading && (
                                                <SelectItem value="__loading__" disabled>جارِ التحميل...</SelectItem>
                                            )}
                                            {/* AUTHENTICATION templates (recommended for OTP) */}
                                            {(() => {
                                                const authTemplates = waTemplates.filter(t => t.category === 'AUTHENTICATION')
                                                if (authTemplates.length === 0 && waFetched && !waLoading) return null
                                                return [
                                                    authTemplates.length > 0 && (
                                                        <SelectItem key="__cat_auth__" value="__cat_auth__" disabled className="text-[10px] font-bold text-muted-foreground bg-muted/50 py-1">
                                                            🔐 مصادقة (AUTHENTICATION) — مُوصى به
                                                        </SelectItem>
                                                    ),
                                                    ...authTemplates.map(tpl => (
                                                        <SelectItem key={tpl.id} value={`${tpl.name}::${tpl.language}`}>
                                                            <span className="font-mono text-xs">{tpl.name}</span>
                                                            <span className="text-[10px] text-muted-foreground me-2">
                                                                [{tpl.language.toUpperCase()}]
                                                                {tpl.parameter_count > 0 && ` · ${tpl.parameter_count} متغير`}
                                                            </span>
                                                        </SelectItem>
                                                    ))
                                                ]
                                            })()}
                                            {/* UTILITY templates (fallback) */}
                                            {(() => {
                                                const utilityTemplates = waTemplates.filter(t => t.category === 'UTILITY')
                                                if (utilityTemplates.length === 0) return null
                                                return [
                                                    <SelectItem key="__cat_util__" value="__cat_util__" disabled className="text-[10px] font-bold text-muted-foreground bg-muted/50 py-1">
                                                        🔧 خدمي (UTILITY)
                                                    </SelectItem>,
                                                    ...utilityTemplates.map(tpl => (
                                                        <SelectItem key={tpl.id} value={`${tpl.name}::${tpl.language}`}>
                                                            <span className="font-mono text-xs">{tpl.name}</span>
                                                            <span className="text-[10px] text-muted-foreground me-2">
                                                                [{tpl.language.toUpperCase()}]
                                                                {tpl.parameter_count > 0 && ` · ${tpl.parameter_count} متغير`}
                                                            </span>
                                                        </SelectItem>
                                                    ))
                                                ]
                                            })()}
                                            {/* Other category templates */}
                                            {waTemplates.filter(t => !['AUTHENTICATION', 'UTILITY'].includes(t.category)).map(tpl => (
                                                <SelectItem key={tpl.id} value={`${tpl.name}::${tpl.language}`}>
                                                    <span className="font-mono text-xs">{tpl.name}</span>
                                                    <span className="text-[10px] text-muted-foreground me-2">
                                                        [{tpl.language.toUpperCase()}] {tpl.category}
                                                    </span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">
                                        يجب أن يكون القالب معتمداً من Meta بفئة AUTHENTICATION ويحتوي على متغير {'{{1}}'} لرمز التحقق
                                    </p>
                                </div>

                                {/* Selected template info & preview */}
                                {formValues.otp_whatsapp_template_name && (
                                    <div className="space-y-3">
                                        {/* Status badge */}
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-mono bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 px-2 py-0.5 rounded">
                                                {formValues.otp_whatsapp_template_name}
                                            </span>
                                            <span className="text-[10px] text-muted-foreground">
                                                لغة: {(formValues.otp_whatsapp_template_language || 'ar').toUpperCase()}
                                            </span>
                                            {selectedWaTemplate ? (
                                                <span className="text-[10px] text-green-600 flex items-center gap-0.5">
                                                    <CheckCircle className="h-3 w-3" />
                                                    قالب معتمد
                                                </span>
                                            ) : waFetched ? (
                                                <span className="text-[10px] text-amber-600 flex items-center gap-0.5">
                                                    <AlertTriangle className="h-3 w-3" />
                                                    غير موجود في القوالب المحملة
                                                </span>
                                            ) : null}
                                        </div>

                                        {/* Category warning if not AUTHENTICATION */}
                                        {selectedWaTemplate && selectedWaTemplate.category !== 'AUTHENTICATION' && (
                                            <div className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded flex items-start gap-1.5">
                                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                                                هذا القالب من فئة {selectedWaTemplate.category} وليس AUTHENTICATION. يُنصح باستخدام قالب من فئة AUTHENTICATION لرموز التحقق.
                                            </div>
                                        )}

                                        {/* Preview toggle + preview */}
                                        {selectedWaTemplate?.body_text && (
                                            <>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="w-full h-7 text-xs gap-1"
                                                    onClick={() => setShowTemplatePreview(!showTemplatePreview)}
                                                    type="button"
                                                >
                                                    {showTemplatePreview ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                                                    {showTemplatePreview ? 'إخفاء المعاينة' : 'معاينة القالب'}
                                                </Button>
                                                {showTemplatePreview && (
                                                    <WhatsAppTemplatePreview
                                                        templateName={selectedWaTemplate.name}
                                                        headerText={selectedWaTemplate.header_format === 'TEXT' ? selectedWaTemplate.header_text : null}
                                                        headerFormat={selectedWaTemplate.header_format}
                                                        bodyText={selectedWaTemplate.body_text}
                                                        footerText={selectedWaTemplate.footer_text}
                                                        buttons={(selectedWaTemplate.components as Array<{ type: string; buttons?: Array<{ type: string; text: string; url?: string }> }> | null)
                                                            ?.find(c => c.type === 'BUTTONS')
                                                            ?.buttons || null}
                                                        language={selectedWaTemplate.language}
                                                        category={selectedWaTemplate.category}
                                                        compact
                                                    />
                                                )}
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* No template selected warning */}
                                {!formValues.otp_whatsapp_template_name && (
                                    <div className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded">
                                        ⚠️ لم يتم تحديد قالب. اختر قالب AUTHENTICATION من القائمة أعلاه، أو أنشئ قالباً في
                                        {' '}
                                        <a
                                            href="https://business.facebook.com/wa/manage/message-templates/"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="underline font-medium"
                                        >
                                            لوحة Meta Business ↗
                                        </a>
                                        {' '}
                                        ثم اضغط &quot;مزامنة القوالب&quot;.
                                    </div>
                                )}

                                {/* Error state */}
                                {waError && (
                                    <div className="text-xs text-destructive bg-destructive/10 p-2 rounded flex items-center gap-1.5">
                                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                        فشل تحميل القوالب. تأكد من إعداد قناة واتساب للعميل ثم اضغط &quot;مزامنة القوالب&quot;.
                                    </div>
                                )}

                                {/* Manual override for template name (fallback) */}
                                <details className="text-xs">
                                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground transition-colors">
                                        إدخال يدوي (متقدم)
                                    </summary>
                                    <div className="space-y-3 mt-2 p-3 rounded border bg-background">
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-muted-foreground">اسم القالب (Template Name)</Label>
                                            <Input
                                                placeholder="otp_verification"
                                                value={formValues.otp_whatsapp_template_name || ''}
                                                onChange={(e) => setValue('otp_whatsapp_template_name', e.target.value || null)}
                                                maxLength={100}
                                                dir="ltr"
                                                className="font-mono text-sm"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label className="text-xs text-muted-foreground">لغة القالب</Label>
                                            <Select
                                                value={formValues.otp_whatsapp_template_language || 'ar'}
                                                onValueChange={(value) => setValue('otp_whatsapp_template_language', value)}
                                            >
                                                <SelectTrigger className="w-full">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="ar">العربية (ar)</SelectItem>
                                                    <SelectItem value="en">English (en)</SelectItem>
                                                    <SelectItem value="en_US">English US (en_US)</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </details>
                            </div>
                        )}

                        {/* SMS Provider Config */}
                        {showSmsConfig && (
                            <div className="space-y-4 p-4 rounded-lg bg-muted/50 border">
                                <div className="flex items-center gap-2 text-sm font-medium">
                                    <Smartphone className="h-4 w-4 text-blue-600" />
                                    إعدادات SMS
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-xs text-muted-foreground">مزوّد الرسائل القصيرة</Label>
                                    <Select
                                        value={formValues.sms_provider}
                                        onValueChange={(value) => setValue('sms_provider', value as 'supabase' | 'twilio_direct')}
                                    >
                                        <SelectTrigger className="w-full">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="supabase">Supabase Auth (Twilio مدمج)</SelectItem>
                                            <SelectItem value="twilio_direct">Twilio مباشر (API مخصص)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">
                                        {formValues.sms_provider === 'supabase'
                                            ? 'يستخدم نظام Supabase المدمج — يجب تفعيل Phone Auth في لوحة Supabase'
                                            : 'يتصل بـ Twilio مباشرة — يجب تعبئة بيانات Twilio في إعدادات القناة'
                                        }
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* OTP Timing Settings */}
                        <div className="space-y-4 pt-4 border-t">
                            <Label className="text-sm font-medium">إعدادات التوقيت والأمان</Label>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Clock className="h-3 w-3" />
                                        صلاحية الرمز (ثانية)
                                    </Label>
                                    <Input
                                        type="number"
                                        min={60}
                                        max={600}
                                        value={formValues.otp_expiry_seconds}
                                        onChange={(e) => setValue('otp_expiry_seconds', parseInt(e.target.value) || 300)}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        {Math.floor((formValues.otp_expiry_seconds || 300) / 60)} دقائق
                                    </p>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Hash className="h-3 w-3" />
                                        عدد المحاولات
                                    </Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={10}
                                        value={formValues.otp_max_attempts}
                                        onChange={(e) => setValue('otp_max_attempts', parseInt(e.target.value) || 5)}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        قبل إبطال الرمز
                                    </p>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground flex items-center gap-1">
                                        <RefreshCw className="h-3 w-3" />
                                        فترة الانتظار (ثانية)
                                    </Label>
                                    <Input
                                        type="number"
                                        min={30}
                                        max={300}
                                        value={formValues.otp_cooldown_seconds}
                                        onChange={(e) => setValue('otp_cooldown_seconds', parseInt(e.target.value) || 60)}
                                    />
                                    <p className="text-xs text-muted-foreground">
                                        قبل إعادة الإرسال
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Country Codes */}
                        <div className="space-y-2 pt-4 border-t">
                            <Label className="text-sm font-medium">أكواد الدول المسموحة</Label>
                            <Input
                                placeholder="+966, +971, +967"
                                value={(formValues.phone_country_codes || []).join(', ')}
                                onChange={(e) => {
                                    const codes = e.target.value
                                        .split(',')
                                        .map(c => c.trim())
                                        .filter(c => c.startsWith('+'))
                                    setValue('phone_country_codes', codes.length > 0 ? codes : ['+966'])
                                }}
                                dir="ltr"
                                className="font-mono text-sm"
                            />
                            <p className="text-xs text-muted-foreground">
                                أدخل أكواد الدول مفصولة بفاصلة (مثال: +966, +971)
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}
            {/* ═══════ Session / Remember Me Settings ═══════ */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Timer className="h-5 w-5" />
                        إعدادات الجلسة وتذكرني
                    </CardTitle>
                    <CardDescription>
                        تحكم في مدة الجلسة وخيار &quot;تذكرني&quot; في نموذج تسجيل الدخول
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Remember Me Toggle */}
                    <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                            <Label>إظهار خيار &quot;تذكرني&quot;</Label>
                            <p className="text-xs text-muted-foreground">
                                يظهر مربع اختيار في نموذج تسجيل الدخول لتمديد مدة الجلسة
                            </p>
                        </div>
                        <Switch
                            checked={formValues.remember_me_enabled}
                            onCheckedChange={(checked) => setValue('remember_me_enabled', checked)}
                        />
                    </div>

                    {/* Session Durations */}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs text-muted-foreground flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                مدة الجلسة الافتراضية (ساعة)
                            </Label>
                            <Input
                                type="number"
                                min={1}
                                max={720}
                                value={formValues.default_session_hours}
                                onChange={(e) => setValue('default_session_hours', parseInt(e.target.value) || 24)}
                            />
                            <p className="text-xs text-muted-foreground">
                                {formValues.default_session_hours >= 24
                                    ? `${Math.floor(formValues.default_session_hours / 24)} يوم${formValues.default_session_hours >= 48 ? '' : ''}`
                                    : `${formValues.default_session_hours} ساعة`
                                }
                            </p>
                        </div>
                        {formValues.remember_me_enabled && (
                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground flex items-center gap-1">
                                    <Timer className="h-3 w-3" />
                                    مدة &quot;تذكرني&quot; (ساعة)
                                </Label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={720}
                                    value={formValues.remember_me_hours}
                                    onChange={(e) => setValue('remember_me_hours', parseInt(e.target.value) || 168)}
                                />
                                <p className="text-xs text-muted-foreground">
                                    {formValues.remember_me_hours >= 24
                                        ? `${Math.floor(formValues.remember_me_hours / 24)} يوم`
                                        : `${formValues.remember_me_hours} ساعة`
                                    }
                                </p>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* ═══════ Auth Style Customization ═══════ */}
            {formValues.allow_login && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Paintbrush className="h-5 w-5" />
                            تخصيص مظهر نماذج المصادقة
                        </CardTitle>
                        <CardDescription>
                            تحكم في شكل نافذة تسجيل الدخول والأزرار والحقول والرسوم المتحركة
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* ── Modal ── */}
                        <div className="space-y-4" onFocus={focusModal}>
                            <Label className="text-sm font-semibold">النافذة المنبثقة</Label>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نمط النافذة</Label>
                                    <Select value={sty.modal_style} onValueChange={(v) => setStyleField('modal_style', v as AuthStyleSettings['modal_style'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="glass">زجاجي (Glass)</SelectItem>
                                            <SelectItem value="solid">صلب (Solid)</SelectItem>
                                            <SelectItem value="gradient">متدرج (Gradient)</SelectItem>
                                            <SelectItem value="minimal">بسيط (Minimal)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">موضع النافذة</Label>
                                    <Select value={sty.modal_position} onValueChange={(v) => setStyleField('modal_position', v as AuthStyleSettings['modal_position'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="center">وسط</SelectItem>
                                            <SelectItem value="right">يمين</SelectItem>
                                            <SelectItem value="left">يسار</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">حجم النافذة</Label>
                                    <Select value={sty.modal_size} onValueChange={(v) => setStyleField('modal_size', v as AuthStyleSettings['modal_size'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="sm">صغير</SelectItem>
                                            <SelectItem value="md">متوسط</SelectItem>
                                            <SelectItem value="lg">كبير</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <Label className="text-xs">خلفية نمطية</Label>
                                <Switch checked={sty.show_backdrop_pattern} onCheckedChange={(v) => setStyleField('show_backdrop_pattern', v)} />
                            </div>
                        </div>

                        {/* ── Modal Header / Branding ── */}
                        <div className="space-y-4 pt-4 border-t" onFocus={focusModal}>
                            <Label className="text-sm font-semibold">ترويسة النافذة</Label>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نمط الترويسة</Label>
                                    <Select value={sty.header_style} onValueChange={(v) => setStyleField('header_style', v as AuthStyleSettings['header_style'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="gradient">متدرج</SelectItem>
                                            <SelectItem value="solid">صلب</SelectItem>
                                            <SelectItem value="minimal">بسيط</SelectItem>
                                            <SelectItem value="none">بدون ترويسة</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="flex flex-col gap-3">
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs">إظهار الشعار</Label>
                                    <Switch checked={sty.show_logo} onCheckedChange={(v) => setStyleField('show_logo', v)} />
                                </div>
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs">إظهار اسم المنظمة</Label>
                                    <Switch checked={sty.show_tenant_name} onCheckedChange={(v) => setStyleField('show_tenant_name', v)} />
                                </div>
                                <div className="flex items-center justify-between">
                                    <Label className="text-xs">خط فاصل تحت الترويسة</Label>
                                    <Switch checked={sty.show_header_divider} onCheckedChange={(v) => setStyleField('show_header_divider', v)} />
                                </div>
                            </div>
                        </div>

                        {/* ── Inputs ── */}
                        <div className="space-y-4 pt-4 border-t" onFocus={focusModal}>
                            <Label className="text-sm font-semibold">حقول الإدخال</Label>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نمط الحقل</Label>
                                    <Select value={sty.input_style} onValueChange={(v) => setStyleField('input_style', v as AuthStyleSettings['input_style'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="default">افتراضي</SelectItem>
                                            <SelectItem value="filled">مملوء (Filled)</SelectItem>
                                            <SelectItem value="underline">خط سفلي (Underline)</SelectItem>
                                            <SelectItem value="pill">كبسولة (Pill)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">استدارة الحقل</Label>
                                    <Select value={sty.input_radius} onValueChange={(v) => setStyleField('input_radius', v as AuthStyleSettings['input_radius'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">بدون</SelectItem>
                                            <SelectItem value="sm">صغير</SelectItem>
                                            <SelectItem value="md">متوسط</SelectItem>
                                            <SelectItem value="lg">كبير</SelectItem>
                                            <SelectItem value="full">كامل</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <Label className="text-xs">إظهار أيقونات الحقول</Label>
                                <Switch checked={sty.show_input_icons} onCheckedChange={(v) => setStyleField('show_input_icons', v)} />
                            </div>
                        </div>

                        {/* ── Buttons ── */}
                        <div className="space-y-4 pt-4 border-t" onFocus={focusModal}>
                            <Label className="text-sm font-semibold">الأزرار</Label>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نمط زر الإرسال</Label>
                                    <Select value={sty.button_style} onValueChange={(v) => setStyleField('button_style', v as AuthStyleSettings['button_style'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="solid">صلب</SelectItem>
                                            <SelectItem value="gradient">متدرج</SelectItem>
                                            <SelectItem value="outline">إطار</SelectItem>
                                            <SelectItem value="glass">زجاجي</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">استدارة الزر</Label>
                                    <Select value={sty.button_radius} onValueChange={(v) => setStyleField('button_radius', v as AuthStyleSettings['button_radius'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">بدون</SelectItem>
                                            <SelectItem value="sm">صغير</SelectItem>
                                            <SelectItem value="md">متوسط</SelectItem>
                                            <SelectItem value="lg">كبير</SelectItem>
                                            <SelectItem value="full">كامل</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">حجم الزر</Label>
                                    <Select value={sty.button_size} onValueChange={(v) => setStyleField('button_size', v as AuthStyleSettings['button_size'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="sm">صغير</SelectItem>
                                            <SelectItem value="md">متوسط</SelectItem>
                                            <SelectItem value="lg">كبير</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <Label className="text-xs">تأثير لمعان (Shimmer)</Label>
                                <Switch checked={sty.button_shimmer} onCheckedChange={(v) => setStyleField('button_shimmer', v)} />
                            </div>
                        </div>

                        {/* ── Header Auth Buttons ── */}
                        <div className="space-y-4 pt-4 border-t" onFocus={focusHeader}>
                            <Label className="text-sm font-semibold">أزرار الشريط العلوي</Label>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نمط زر تسجيل الدخول</Label>
                                    <Select value={sty.header_login_style} onValueChange={(v) => setStyleField('header_login_style', v as AuthStyleSettings['header_login_style'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="text">نص</SelectItem>
                                            <SelectItem value="outline">إطار</SelectItem>
                                            <SelectItem value="ghost">شبحي</SelectItem>
                                            <SelectItem value="pill">كبسولة</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">نمط زر إنشاء حساب</Label>
                                    <Select value={sty.header_signup_style} onValueChange={(v) => setStyleField('header_signup_style', v as AuthStyleSettings['header_signup_style'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="solid">صلب</SelectItem>
                                            <SelectItem value="gradient">متدرج</SelectItem>
                                            <SelectItem value="pill">كبسولة</SelectItem>
                                            <SelectItem value="glow">متوهج</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>

                        {/* ── Animations ── */}
                        <div className="space-y-4 pt-4 border-t" onFocus={focusModal}>
                            <Label className="text-sm font-semibold">الرسوم المتحركة</Label>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">دخول النافذة</Label>
                                    <Select value={sty.modal_animation} onValueChange={(v) => setStyleField('modal_animation', v as AuthStyleSettings['modal_animation'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="scale">تكبير</SelectItem>
                                            <SelectItem value="fade">تلاشي</SelectItem>
                                            <SelectItem value="slide-up">انزلاق للأعلى</SelectItem>
                                            <SelectItem value="none">بدون</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">ظهور الحقول</Label>
                                    <Select value={sty.field_animation} onValueChange={(v) => setStyleField('field_animation', v as AuthStyleSettings['field_animation'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="fade">تلاشي</SelectItem>
                                            <SelectItem value="slide">انزلاق</SelectItem>
                                            <SelectItem value="none">بدون</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">تبديل التبويبات</Label>
                                    <Select value={sty.tab_animation} onValueChange={(v) => setStyleField('tab_animation', v as AuthStyleSettings['tab_animation'])}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="slide">انزلاق</SelectItem>
                                            <SelectItem value="fade">تلاشي</SelectItem>
                                            <SelectItem value="none">بدون</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        </div>

                        {/* Reset to defaults */}
                        <div className="pt-4 border-t">
                            <Button
                                variant="outline"
                                size="sm"
                                type="button"
                                onClick={() => setValue('auth_style', { ...AUTH_STYLE_DEFAULTS })}
                            >
                                إعادة تعيين المظهر للافتراضي
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
