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
import { Textarea } from '@/components/ui/textarea'
import { MessageCircle, Bot, Headphones, Palette, Layout, Bell, Settings2 } from 'lucide-react'
import type { WebChatSettings } from '@/lib/types/landing-page'
import { WEB_CHAT_SETTINGS_DEFAULTS } from '@/lib/types/landing-page'

const webChatSettingsSchema = z.object({
    enabled: z.boolean(),
    position: z.enum(['bottom-right', 'bottom-left']),
    welcome_message: z.string().max(500).optional(),
    placeholder_text: z.string().max(200).optional(),
    offline_message: z.string().max(500).optional(),
    primary_color: z.string().max(20).optional().nullable(),
    icon_style: z.enum(['bot', 'chat', 'headset', 'custom']),
    icon_size: z.enum(['sm', 'md', 'lg']),
    window_height: z.enum(['compact', 'default', 'tall']),
    show_branding: z.boolean(),
    show_suggestions: z.boolean(),
    show_sound_toggle: z.boolean(),
    show_handoff_button: z.boolean(),
    show_ticket_button: z.boolean(),
    show_new_conversation_button: z.boolean(),
    auto_open_delay_seconds: z.number().int().min(0).max(60).nullable(),
    require_name_for_visitor: z.boolean(),
    header_title: z.string().max(100).optional(),
    header_subtitle: z.string().max(200).optional(),
    border_radius: z.enum(['none', 'sm', 'md', 'lg', 'full']),
    animation: z.enum(['slide-up', 'fade', 'scale', 'none']),
})

type WebChatSettingsFormData = z.infer<typeof webChatSettingsSchema>

interface WebChatSettingsEditorProps {
    settings: Partial<WebChatSettings>
    onChange: (settings: WebChatSettings) => void
}

export function WebChatSettingsEditor({ settings, onChange }: WebChatSettingsEditorProps) {
    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange

    const form = useForm<WebChatSettingsFormData>({
        resolver: zodResolver(webChatSettingsSchema),
        defaultValues: {
            ...WEB_CHAT_SETTINGS_DEFAULTS,
            ...settings,
        },
    })

    const { watch, setValue } = form
    const formValues = watch()

    useEffect(() => {
        const subscription = form.watch((value) => {
            onChangeRef.current({ ...WEB_CHAT_SETTINGS_DEFAULTS, ...value } as WebChatSettings)
        })
        return () => subscription.unsubscribe()
    }, [form])

    return (
        <div className="space-y-6" dir="rtl">
            {/* Enable/Disable */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <MessageCircle className="h-5 w-5 text-primary" />
                            <div>
                                <CardTitle className="text-base">المحادثة الذكية على الويب</CardTitle>
                                <CardDescription>
                                    تفعيل نافذة المحادثة الذكية على صفحة الهبوط للزوار
                                </CardDescription>
                            </div>
                        </div>
                        <Switch
                            checked={formValues.enabled}
                            onCheckedChange={(checked) => setValue('enabled', checked)}
                        />
                    </div>
                </CardHeader>
            </Card>

            {formValues.enabled && (
                <>
                    {/* Header & Messages */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-2">
                                <Bot className="h-4 w-4 text-muted-foreground" />
                                <CardTitle className="text-base">العنوان والرسائل</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>عنوان النافذة</Label>
                                    <Input
                                        value={formValues.header_title || ''}
                                        onChange={(e) => setValue('header_title', e.target.value)}
                                        placeholder="المساعد الذكي"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <Label>العنوان الفرعي</Label>
                                    <Input
                                        value={formValues.header_subtitle || ''}
                                        onChange={(e) => setValue('header_subtitle', e.target.value)}
                                        placeholder="مدعوم بالذكاء الاصطناعي"
                                    />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <Label>رسالة الترحيب</Label>
                                <Textarea
                                    value={formValues.welcome_message || ''}
                                    onChange={(e) => setValue('welcome_message', e.target.value)}
                                    placeholder="مرحباً! كيف يمكنني مساعدتك؟"
                                    rows={2}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>نص الحقل</Label>
                                <Input
                                    value={formValues.placeholder_text || ''}
                                    onChange={(e) => setValue('placeholder_text', e.target.value)}
                                    placeholder="اكتب رسالتك هنا..."
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>رسالة عدم التوفر</Label>
                                <Textarea
                                    value={formValues.offline_message || ''}
                                    onChange={(e) => setValue('offline_message', e.target.value)}
                                    placeholder="نحن غير متاحين حالياً..."
                                    rows={2}
                                />
                            </div>
                        </CardContent>
                    </Card>

                    {/* Appearance */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-2">
                                <Palette className="h-4 w-4 text-muted-foreground" />
                                <CardTitle className="text-base">المظهر</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>موضع النافذة</Label>
                                    <Select
                                        value={formValues.position}
                                        onValueChange={(v) => setValue('position', v as 'bottom-right' | 'bottom-left')}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="bottom-right">أسفل اليمين</SelectItem>
                                            <SelectItem value="bottom-left">أسفل اليسار</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>شكل الأيقونة</Label>
                                    <Select
                                        value={formValues.icon_style}
                                        onValueChange={(v) => setValue('icon_style', v as 'bot' | 'chat' | 'headset' | 'custom')}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="chat">
                                                <span className="flex items-center gap-2"><MessageCircle className="h-4 w-4" /> محادثة</span>
                                            </SelectItem>
                                            <SelectItem value="bot">
                                                <span className="flex items-center gap-2"><Bot className="h-4 w-4" /> روبوت</span>
                                            </SelectItem>
                                            <SelectItem value="headset">
                                                <span className="flex items-center gap-2"><Headphones className="h-4 w-4" /> سماعة دعم</span>
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label>حجم الأيقونة</Label>
                                    <Select
                                        value={formValues.icon_size}
                                        onValueChange={(v) => setValue('icon_size', v as 'sm' | 'md' | 'lg')}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="sm">صغير</SelectItem>
                                            <SelectItem value="md">متوسط</SelectItem>
                                            <SelectItem value="lg">كبير</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>ارتفاع النافذة</Label>
                                    <Select
                                        value={formValues.window_height}
                                        onValueChange={(v) => setValue('window_height', v as 'compact' | 'default' | 'tall')}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="compact">مدمج</SelectItem>
                                            <SelectItem value="default">افتراضي</SelectItem>
                                            <SelectItem value="tall">طويل</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>حواف النافذة</Label>
                                    <Select
                                        value={formValues.border_radius}
                                        onValueChange={(v) => setValue('border_radius', v as 'none' | 'sm' | 'md' | 'lg' | 'full')}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="none">حادة</SelectItem>
                                            <SelectItem value="sm">خفيفة</SelectItem>
                                            <SelectItem value="md">متوسطة</SelectItem>
                                            <SelectItem value="lg">دائرية</SelectItem>
                                            <SelectItem value="full">كاملة</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>تأثير الظهور</Label>
                                    <Select
                                        value={formValues.animation}
                                        onValueChange={(v) => setValue('animation', v as 'slide-up' | 'fade' | 'scale' | 'none')}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="slide-up">انزلاق للأعلى</SelectItem>
                                            <SelectItem value="fade">تلاشي</SelectItem>
                                            <SelectItem value="scale">تكبير</SelectItem>
                                            <SelectItem value="none">بدون</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>لون مخصص (اختياري)</Label>
                                    <div className="flex gap-2">
                                        <Input
                                            type="color"
                                            value={formValues.primary_color || '#7038BE'}
                                            onChange={(e) => setValue('primary_color', e.target.value)}
                                            className="w-12 h-9 p-1 cursor-pointer"
                                        />
                                        <Input
                                            value={formValues.primary_color || ''}
                                            onChange={(e) => setValue('primary_color', e.target.value || null)}
                                            placeholder="ألوان الصفحة"
                                            className="flex-1"
                                        />
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        اتركه فارغاً لاستخدام لون الصفحة الرئيسي
                                    </p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Layout & Features */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-2">
                                <Layout className="h-4 w-4 text-muted-foreground" />
                                <CardTitle className="text-base">العناصر والميزات</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="flex items-center justify-between p-3 rounded-lg border">
                                    <Label className="text-sm">اقتراحات الأسئلة</Label>
                                    <Switch
                                        checked={formValues.show_suggestions}
                                        onCheckedChange={(v) => setValue('show_suggestions', v)}
                                    />
                                </div>
                                <div className="flex items-center justify-between p-3 rounded-lg border">
                                    <Label className="text-sm">زر الصوت</Label>
                                    <Switch
                                        checked={formValues.show_sound_toggle}
                                        onCheckedChange={(v) => setValue('show_sound_toggle', v)}
                                    />
                                </div>
                                <div className="flex items-center justify-between p-3 rounded-lg border">
                                    <Label className="text-sm">التحويل لموظف</Label>
                                    <Switch
                                        checked={formValues.show_handoff_button}
                                        onCheckedChange={(v) => setValue('show_handoff_button', v)}
                                    />
                                </div>
                                <div className="flex items-center justify-between p-3 rounded-lg border">
                                    <Label className="text-sm">إنشاء تذكرة</Label>
                                    <Switch
                                        checked={formValues.show_ticket_button}
                                        onCheckedChange={(v) => setValue('show_ticket_button', v)}
                                    />
                                </div>
                                <div className="flex items-center justify-between p-3 rounded-lg border">
                                    <Label className="text-sm">محادثة جديدة</Label>
                                    <Switch
                                        checked={formValues.show_new_conversation_button}
                                        onCheckedChange={(v) => setValue('show_new_conversation_button', v)}
                                    />
                                </div>
                                <div className="flex items-center justify-between p-3 rounded-lg border">
                                    <Label className="text-sm">شعار المنصة</Label>
                                    <Switch
                                        checked={formValues.show_branding}
                                        onCheckedChange={(v) => setValue('show_branding', v)}
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Visitor Settings */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-2">
                                <Settings2 className="h-4 w-4 text-muted-foreground" />
                                <CardTitle className="text-base">إعدادات الزوار</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center justify-between p-3 rounded-lg border">
                                <div>
                                    <Label className="text-sm">طلب اسم الزائر</Label>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        يطلب من الزائر إدخال اسمه قبل بدء المحادثة
                                    </p>
                                </div>
                                <Switch
                                    checked={formValues.require_name_for_visitor}
                                    onCheckedChange={(v) => setValue('require_name_for_visitor', v)}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>فتح تلقائي بعد (ثواني)</Label>
                                <div className="flex items-center gap-3">
                                    <Switch
                                        checked={formValues.auto_open_delay_seconds !== null}
                                        onCheckedChange={(checked) =>
                                            setValue('auto_open_delay_seconds', checked ? 5 : null)
                                        }
                                    />
                                    {formValues.auto_open_delay_seconds !== null && (
                                        <Input
                                            type="number"
                                            min={0}
                                            max={60}
                                            value={formValues.auto_open_delay_seconds ?? 5}
                                            onChange={(e) => setValue('auto_open_delay_seconds', parseInt(e.target.value) || 0)}
                                            className="w-24"
                                        />
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {formValues.auto_open_delay_seconds !== null
                                        ? `ستفتح نافذة المحادثة تلقائياً بعد ${formValues.auto_open_delay_seconds} ثوانٍ`
                                        : 'الزائر يفتح النافذة يدوياً'}
                                </p>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Notification hint */}
                    <Card className="border-dashed">
                        <CardContent className="flex items-start gap-3 py-4">
                            <Bell className="h-5 w-5 text-muted-foreground mt-0.5 flex-shrink-0" />
                            <div>
                                <p className="text-sm font-medium">ملاحظة</p>
                                <p className="text-xs text-muted-foreground mt-1">
                                    لتفعيل المحادثة الذكية، تأكد من تفعيل قناة الويب في تبويب &quot;التكاملات&quot;
                                    وتكوين إعدادات الذكاء الاصطناعي لقناة الويب.
                                    المحادثات ستظهر في لوحة إدارة المحادثات ضمن القنوات الأخرى.
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                </>
            )}
        </div>
    )
}
