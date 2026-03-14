"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import {
    Instagram,
    Settings,
    Shield,
    Gauge,
    CheckCircle,
    XCircle,
    Loader2,
    Save,
    ExternalLink,
    Info,
    Copy,
    MessageCircle,
    Image,
    Heart,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

// =====================================================
// TYPES
// =====================================================

interface InstagramConfig {
    id?: string
    provider_type: string
    is_enabled: boolean
    auth_settings: {
        allow_guest_tickets: boolean
        require_name_for_guest: boolean
        session_timeout_minutes: number
        authenticated_greeting: string
        unauthenticated_greeting: string
        auto_conversion?: {
            auto_recognize?: {
                enabled: boolean
                rules?: { min_messages: number; min_sessions: number; on_ticket_created: boolean; require_name: boolean; active_days: number }
                rule_logic?: 'conservative' | 'moderate' | 'aggressive'
            }
        }
    }
    rate_limits: {
        messages_per_minute: number
        messages_per_hour: number
        messages_per_day: number
    }
    config: {
        instagram_business_account_id?: string
        page_access_token?: string
        app_secret?: string
        verify_token?: string
        account_name?: string
        // Instagram-specific features
        enable_private_replies?: boolean
        private_reply_message?: string
        private_reply_triggers?: string[]
        story_mention_reply?: string
    }
}

const DEFAULT_CONFIG: InstagramConfig = {
    provider_type: "meta_instagram",
    is_enabled: false,
    auth_settings: {
        allow_guest_tickets: true,
        require_name_for_guest: true,
        session_timeout_minutes: 30,
        authenticated_greeting: "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟",
        unauthenticated_greeting: "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟",
        auto_conversion: { auto_recognize: { enabled: false, rules: { min_messages: 5, min_sessions: 3, on_ticket_created: true, require_name: true, active_days: 7 }, rule_logic: 'conservative' } },
    },
    rate_limits: {
        messages_per_minute: 20,
        messages_per_hour: 200,
        messages_per_day: 1000,
    },
    config: {},
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function InstagramSettingsPage() {
    const [config, setConfig] = useState<InstagramConfig>(DEFAULT_CONFIG)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [webhookUrl, setWebhookUrl] = useState<string>("")

    const { toast } = useToast()
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH CONFIG
    // =====================================================

    const fetchConfig = useCallback(async () => {
        try {
            // Get current user's tenant
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return

            const { data: userData } = await supabase
                .from("users")
                .select("tenant_id")
                .eq("id", user.id)
                .single()

            if (!userData?.tenant_id) return
            setTenantId(userData.tenant_id)

            // Build webhook URL
            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
            setWebhookUrl(`${supabaseUrl}/functions/v1/instagram-webhook`)

            // Fetch Instagram config
            const { data, error } = await supabase
                .rpc("get_instagram_config", {
                    p_tenant_id: userData.tenant_id
                })

            if (error) throw error

            if (data?.[0]) {
                setConfig({
                    ...DEFAULT_CONFIG,
                    ...data[0],
                    auth_settings: {
                        ...DEFAULT_CONFIG.auth_settings,
                        ...(data[0].auth_settings || {}),
                    },
                    rate_limits: {
                        ...DEFAULT_CONFIG.rate_limits,
                        ...(data[0].rate_limits || {}),
                    },
                    config: data[0].config || {},
                })
            }

        } catch (err) {
            console.error("Error fetching config:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل الإعدادات",
            })
        } finally {
            setLoading(false)
        }
    }, [supabase, toast])

    useEffect(() => {
        fetchConfig()
    }, [fetchConfig])

    // =====================================================
    // SAVE CONFIG
    // =====================================================

    const handleSave = async () => {
        if (!tenantId) return

        setSaving(true)
        try {
            const { error } = await supabase
                .rpc("update_instagram_config", {
                    p_tenant_id: tenantId,
                    p_is_enabled: config.is_enabled,
                    p_auth_settings: config.auth_settings,
                    p_rate_limits: config.rate_limits,
                    p_config: config.config,
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات إنستغرام بنجاح",
            })

        } catch (err) {
            console.error("Error saving config:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في حفظ الإعدادات",
            })
        } finally {
            setSaving(false)
        }
    }

    // =====================================================
    // COPY TO CLIPBOARD
    // =====================================================

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text)
        toast({
            title: "تم النسخ",
            description: `تم نسخ ${label} إلى الحافظة`,
        })
    }

    // =====================================================
    // HELPER FUNCTIONS
    // =====================================================

    const handleTriggersChange = (value: string) => {
        const triggers = value.split(",").map(t => t.trim()).filter(t => t)
        setConfig({
            ...config,
            config: { ...config.config, private_reply_triggers: triggers }
        })
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[600px] w-full" />
            </div>
        )
    }

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Instagram className="h-6 w-6 text-pink-600" />
                        إعدادات إنستغرام
                    </h1>
                    <p className="text-muted-foreground">
                        إدارة تكامل Instagram Direct مع نظام التذاكر
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <Badge
                        variant={config.is_enabled ? "default" : "secondary"}
                        className={`gap-1 ${config.is_enabled ? "bg-gradient-to-r from-purple-500 to-pink-500" : ""}`}
                    >
                        {config.is_enabled ? (
                            <><CheckCircle className="h-3 w-3" /> مفعّل</>
                        ) : (
                            <><XCircle className="h-3 w-3" /> معطّل</>
                        )}
                    </Badge>

                    <Button onClick={handleSave} disabled={saving}>
                        {saving ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        ) : (
                            <Save className="h-4 w-4 mr-2" />
                        )}
                        حفظ
                    </Button>
                </div>
            </div>

            {/* Tabs */}
            <Tabs defaultValue="general" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="general" className="gap-2">
                        <Settings className="h-4 w-4" />
                        عام
                    </TabsTrigger>
                    <TabsTrigger value="features" className="gap-2">
                        <Heart className="h-4 w-4" />
                        الميزات
                    </TabsTrigger>
                    <TabsTrigger value="auth" className="gap-2">
                        <Shield className="h-4 w-4" />
                        المصادقة
                    </TabsTrigger>
                    <TabsTrigger value="limits" className="gap-2">
                        <Gauge className="h-4 w-4" />
                        الحدود
                    </TabsTrigger>
                    <TabsTrigger value="setup" className="gap-2">
                        <MessageCircle className="h-4 w-4" />
                        الإعداد
                    </TabsTrigger>
                </TabsList>

                {/* General Tab */}
                <TabsContent value="general" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>الإعدادات العامة</CardTitle>
                            <CardDescription>
                                تكوين Instagram Graph API
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Enable Toggle */}
                            <div className="flex items-center justify-between">
                                <Label htmlFor="enabled">تفعيل إنستغرام</Label>
                                <Switch
                                    id="enabled"
                                    checked={config.is_enabled}
                                    onCheckedChange={(checked) =>
                                        setConfig({ ...config, is_enabled: checked })
                                    }
                                />
                            </div>

                            {/* Instagram Business Account ID */}
                            <div className="space-y-2">
                                <Label>Instagram Business Account ID</Label>
                                <Input
                                    dir="ltr"
                                    placeholder="17841400000000000"
                                    value={config.config.instagram_business_account_id || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, instagram_business_account_id: e.target.value }
                                        })
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    معرف حساب Instagram Business المربوط بصفحة Facebook
                                </p>
                            </div>

                            {/* Page Access Token */}
                            <div className="space-y-2">
                                <Label>Page Access Token</Label>
                                <Input
                                    type="password"
                                    placeholder="••••••••••••"
                                    value={config.config.page_access_token || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, page_access_token: e.target.value }
                                        })
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    نفس Page Access Token المستخدم لـ Messenger
                                </p>
                            </div>

                            {/* Verify Token */}
                            <div className="space-y-2">
                                <Label>Verify Token</Label>
                                <div className="flex gap-2">
                                    <Input
                                        dir="ltr"
                                        placeholder="suppra_instagram_verify"
                                        value={config.config.verify_token || ""}
                                        onChange={(e) =>
                                            setConfig({
                                                ...config,
                                                config: { ...config.config, verify_token: e.target.value }
                                            })
                                        }
                                    />
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => copyToClipboard(config.config.verify_token || "", "Verify Token")}
                                    >
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Custom token for webhook verification (you create this)
                                </p>
                            </div>

                            {/* App Secret */}
                            <div className="space-y-2">
                                <Label>App Secret (Optional)</Label>
                                <Input
                                    type="password"
                                    placeholder="••••••••••••"
                                    value={config.config.app_secret || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, app_secret: e.target.value }
                                        })
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    For webhook signature verification (recommended)
                                </p>
                            </div>

                            {/* Account Name */}
                            <div className="space-y-2">
                                <Label>اسم الحساب (للعرض)</Label>
                                <Input
                                    dir="rtl"
                                    placeholder="حسابنا على إنستغرام"
                                    value={config.config.account_name || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, account_name: e.target.value }
                                        })
                                    }
                                />
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Features Tab - Instagram Specific */}
                <TabsContent value="features" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Heart className="h-5 w-5 text-pink-500" />
                                ميزات إنستغرام الخاصة
                            </CardTitle>
                            <CardDescription>
                                إعدادات الردود الخاصة والقصص
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {/* Private Replies */}
                            <div className="space-y-4 p-4 border rounded-lg">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label className="text-base font-medium">الردود الخاصة على التعليقات</Label>
                                        <p className="text-sm text-muted-foreground mt-1">
                                            إرسال رسالة خاصة للمستخدمين الذين يعلقون على منشوراتك
                                        </p>
                                    </div>
                                    <Switch
                                        checked={config.config.enable_private_replies || false}
                                        onCheckedChange={(checked) =>
                                            setConfig({
                                                ...config,
                                                config: { ...config.config, enable_private_replies: checked }
                                            })
                                        }
                                    />
                                </div>

                                {config.config.enable_private_replies && (
                                    <div className="space-y-4 pt-4 border-t">
                                        <div className="space-y-2">
                                            <Label>رسالة الرد الخاص</Label>
                                            <Input
                                                dir="rtl"
                                                placeholder="مرحباً! شكراً على تعليقك. كيف يمكنني مساعدتك؟"
                                                value={config.config.private_reply_message || ""}
                                                onChange={(e) =>
                                                    setConfig({
                                                        ...config,
                                                        config: { ...config.config, private_reply_message: e.target.value }
                                                    })
                                                }
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>كلمات تشغيل الرد (اختياري)</Label>
                                            <Input
                                                dir="rtl"
                                                placeholder="سعر, معلومات, طلب"
                                                value={(config.config.private_reply_triggers || []).join(", ")}
                                                onChange={(e) => handleTriggersChange(e.target.value)}
                                            />
                                            <p className="text-xs text-muted-foreground">
                                                اترك فارغاً للرد على جميع التعليقات، أو أدخل كلمات مفصولة بفواصل
                                            </p>
                                        </div>

                                        <Alert>
                                            <Info className="h-4 w-4" />
                                            <AlertDescription className="text-sm">
                                                <strong>ملاحظة:</strong> يمكن إرسال رد خاص واحد فقط لكل تعليق خلال 7 أيام.
                                            </AlertDescription>
                                        </Alert>
                                    </div>
                                )}
                            </div>

                            {/* Story Mentions */}
                            <div className="space-y-4 p-4 border rounded-lg">
                                <div className="flex items-center gap-2">
                                    <Image className="h-5 w-5 text-purple-500" />
                                    <Label className="text-base font-medium">رد ذكر القصة</Label>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    الرسالة المرسلة تلقائياً عندما يذكرك شخص في قصته
                                </p>
                                <Input
                                    dir="rtl"
                                    placeholder="شكراً لمشاركتنا في قصتك! 🙏"
                                    value={config.config.story_mention_reply || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, story_mention_reply: e.target.value }
                                        })
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    اتركه فارغاً لتعطيل الرد التلقائي على ذكر القصة
                                </p>
                            </div>

                            {/* Messaging Windows Info */}
                            <Alert>
                                <Info className="h-4 w-4" />
                                <AlertDescription>
                                    <p className="font-medium mb-2">نوافذ الرسائل في إنستغرام:</p>
                                    <ul className="list-disc list-inside space-y-1 text-sm">
                                        <li><strong>24 ساعة:</strong> للرد على الرسائل العادية</li>
                                        <li><strong>7 أيام:</strong> مع علامة human_agent للدعم البشري</li>
                                        <li><strong>7 أيام:</strong> للردود الخاصة على التعليقات</li>
                                    </ul>
                                </AlertDescription>
                            </Alert>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Auth Tab */}
                <TabsContent value="auth" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>إعدادات المصادقة</CardTitle>
                            <CardDescription>
                                إدارة طرق مصادقة العملاء
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <Label>السماح بتذاكر الضيوف</Label>
                                    <p className="text-sm text-muted-foreground">
                                        السماح للعملاء غير المسجلين بإنشاء تذاكر
                                    </p>
                                </div>
                                <Switch
                                    checked={config.auth_settings.allow_guest_tickets}
                                    onCheckedChange={(checked) =>
                                        setConfig({
                                            ...config,
                                            auth_settings: { ...config.auth_settings, allow_guest_tickets: checked }
                                        })
                                    }
                                />
                            </div>

                            <div className="flex items-center justify-between">
                                <div>
                                    <Label>طلب الاسم من الضيوف</Label>
                                    <p className="text-sm text-muted-foreground">
                                        طلب الاسم قبل إنشاء التذكرة
                                    </p>
                                </div>
                                <Switch
                                    checked={config.auth_settings.require_name_for_guest}
                                    onCheckedChange={(checked) =>
                                        setConfig({
                                            ...config,
                                            auth_settings: { ...config.auth_settings, require_name_for_guest: checked }
                                        })
                                    }
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>مهلة الجلسة (دقائق)</Label>
                                <Input
                                    type="number"
                                    value={config.auth_settings.session_timeout_minutes}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            auth_settings: {
                                                ...config.auth_settings,
                                                session_timeout_minutes: parseInt(e.target.value) || 30
                                            }
                                        })
                                    }
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>رسالة ترحيب للمسجلين</Label>
                                <Input
                                    dir="rtl"
                                    value={config.auth_settings.authenticated_greeting}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            auth_settings: {
                                                ...config.auth_settings,
                                                authenticated_greeting: e.target.value
                                            }
                                        })
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    استخدم {"{name}"} لإدراج اسم العميل
                                </p>
                            </div>

                            <Separator className="my-4" />
                            <div className="space-y-4">
                                <div>
                                    <h4 className="text-sm font-semibold">اعتماد العملاء التلقائي</h4>
                                    <p className="text-xs text-muted-foreground">ترقية العملاء المجهولين تلقائياً إلى عملاء معتمدين</p>
                                </div>
                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label>تفعيل الاعتماد التلقائي</Label>
                                        <p className="text-sm text-muted-foreground">ترقية العملاء عند استيفاء الشروط</p>
                                    </div>
                                    <Switch
                                        checked={config.auth_settings.auto_conversion?.auto_recognize?.enabled || false}
                                        onCheckedChange={(checked) => setConfig({ ...config, auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...config.auth_settings.auto_conversion?.auto_recognize, enabled: checked, rules: config.auth_settings.auto_conversion?.auto_recognize?.rules || { min_messages: 5, min_sessions: 3, on_ticket_created: true, require_name: true, active_days: 7 }, rule_logic: config.auth_settings.auto_conversion?.auto_recognize?.rule_logic || 'conservative' } } } })}
                                    />
                                </div>
                                {config.auth_settings.auto_conversion?.auto_recognize?.enabled && (
                                    <div className="space-y-3 p-3 rounded-lg bg-muted/50 border">
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <Label className="text-xs">الحد الأدنى للرسائل</Label>
                                                <Input type="number" min={1} value={config.auth_settings.auto_conversion?.auto_recognize?.rules?.min_messages || 5} onChange={(e) => setConfig({ ...config, auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...(config.auth_settings.auto_conversion?.auto_recognize || { enabled: true }), rules: { ...(config.auth_settings.auto_conversion?.auto_recognize?.rules || {}), min_messages: parseInt(e.target.value) || 5 } } } } })} />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-xs">الحد الأدنى للجلسات</Label>
                                                <Input type="number" min={1} value={config.auth_settings.auto_conversion?.auto_recognize?.rules?.min_sessions || 3} onChange={(e) => setConfig({ ...config, auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...(config.auth_settings.auto_conversion?.auto_recognize || { enabled: true }), rules: { ...(config.auth_settings.auto_conversion?.auto_recognize?.rules || {}), min_sessions: parseInt(e.target.value) || 3 } } } } })} />
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs">منطق القواعد</Label>
                                            <select className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={config.auth_settings.auto_conversion?.auto_recognize?.rule_logic || 'conservative'} onChange={(e) => setConfig({ ...config, auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...(config.auth_settings.auto_conversion?.auto_recognize || { enabled: true }), rule_logic: e.target.value as 'conservative' | 'moderate' | 'aggressive' } } } })}>
                                                <option value="conservative">متحفظ (جميع الشروط)</option>
                                                <option value="moderate">معتدل (أغلبية الشروط)</option>
                                                <option value="aggressive">متساهل (أي شرط)</option>
                                            </select>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <Separator className="my-4" />
                            <div className="space-y-2">
                                <Label>رسالة ترحيب للضيوف</Label>
                                <Input
                                    dir="rtl"
                                    value={config.auth_settings.unauthenticated_greeting}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            auth_settings: {
                                                ...config.auth_settings,
                                                unauthenticated_greeting: e.target.value
                                            }
                                        })
                                    }
                                />
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Limits Tab */}
                <TabsContent value="limits" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>حدود الإرسال</CardTitle>
                            <CardDescription>
                                تحديد معدل الرسائل لمنع إساءة الاستخدام
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <Alert>
                                <Info className="h-4 w-4" />
                                <AlertDescription className="text-sm">
                                    حدود Instagram API: 100 رسالة نصية/ثانية، 10 رسائل وسائط/ثانية
                                </AlertDescription>
                            </Alert>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <Label>لكل دقيقة</Label>
                                    <Input
                                        type="number"
                                        value={config.rate_limits.messages_per_minute}
                                        onChange={(e) =>
                                            setConfig({
                                                ...config,
                                                rate_limits: {
                                                    ...config.rate_limits,
                                                    messages_per_minute: parseInt(e.target.value) || 20
                                                }
                                            })
                                        }
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>لكل ساعة</Label>
                                    <Input
                                        type="number"
                                        value={config.rate_limits.messages_per_hour}
                                        onChange={(e) =>
                                            setConfig({
                                                ...config,
                                                rate_limits: {
                                                    ...config.rate_limits,
                                                    messages_per_hour: parseInt(e.target.value) || 200
                                                }
                                            })
                                        }
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>لكل يوم</Label>
                                    <Input
                                        type="number"
                                        value={config.rate_limits.messages_per_day}
                                        onChange={(e) =>
                                            setConfig({
                                                ...config,
                                                rate_limits: {
                                                    ...config.rate_limits,
                                                    messages_per_day: parseInt(e.target.value) || 1000
                                                }
                                            })
                                        }
                                    />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Setup Tab */}
                <TabsContent value="setup" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>إعداد Instagram Business</CardTitle>
                            <CardDescription>
                                خطوات ربط حساب Instagram Business مع النظام
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {/* Webhook URL */}
                            <div className="p-4 border rounded-lg bg-muted/50 space-y-2">
                                <Label>Webhook URL</Label>
                                <div className="flex gap-2">
                                    <code className="flex-1 block bg-background p-2 rounded text-sm font-mono" dir="ltr">
                                        {webhookUrl}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => copyToClipboard(webhookUrl, "Webhook URL")}
                                    >
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    أدخل هذا الرابط في إعدادات Webhook بـ Meta Developer Console
                                </p>
                            </div>

                            {/* Required Permissions */}
                            <Alert>
                                <Info className="h-4 w-4" />
                                <AlertDescription>
                                    <p className="font-medium mb-2">الأذونات المطلوبة:</p>
                                    <ul className="text-xs space-y-1 font-mono" dir="ltr">
                                        <li>• instagram_basic</li>
                                        <li>• instagram_manage_messages</li>
                                        <li>• instagram_manage_comments</li>
                                        <li>• pages_manage_metadata</li>
                                    </ul>
                                </AlertDescription>
                            </Alert>

                            {/* Setup Steps */}
                            <Alert>
                                <Info className="h-4 w-4" />
                                <AlertDescription>
                                    <p className="font-medium mb-3">خطوات الإعداد:</p>
                                    <ol className="list-decimal list-inside space-y-3 text-sm">
                                        <li className="flex items-start gap-2">
                                            <span className="shrink-0">1.</span>
                                            <span>
                                                اذهب إلى{" "}
                                                <a
                                                    href="https://developers.facebook.com"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-pink-600 hover:underline inline-flex items-center gap-1"
                                                >
                                                    Meta Developer Console
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                            </span>
                                        </li>
                                        <li>أنشئ تطبيق جديد أو استخدم تطبيق موجود</li>
                                        <li>أضف منتج &quot;Instagram&quot; للتطبيق</li>
                                        <li>في &quot;Webhooks&quot;، أضف عنوان Callback URL أعلاه</li>
                                        <li>أدخل Verify Token الذي أنشأته</li>
                                        <li>اشترك في أحداث &quot;messages&quot; و &quot;comments&quot;</li>
                                        <li>اربط صفحة Facebook المرتبطة بحساب Instagram Business</li>
                                        <li>انسخ Instagram Business Account ID من Graph API Explorer</li>
                                        <li>استخدم نفس Page Access Token</li>
                                    </ol>
                                </AlertDescription>
                            </Alert>

                            {/* Get Account ID Help */}
                            <Alert variant="default">
                                <MessageCircle className="h-4 w-4" />
                                <AlertDescription>
                                    <div className="space-y-2">
                                        <p className="font-medium">كيفية الحصول على Instagram Business Account ID</p>
                                        <p className="text-sm">
                                            استخدم Graph API Explorer مع الاستعلام:
                                        </p>
                                        <code className="block bg-muted p-2 rounded text-xs overflow-x-auto" dir="ltr">
                                            GET /me/accounts?fields=instagram_business_account
                                        </code>
                                    </div>
                                </AlertDescription>
                            </Alert>

                            {/* Status */}
                            {config.config.instagram_business_account_id && (
                                <div className="flex items-center gap-3 p-4 border rounded-lg bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-950/20 dark:to-pink-950/20">
                                    <CheckCircle className="h-6 w-6 text-pink-500" />
                                    <div>
                                        <p className="font-medium">الحساب مربوط</p>
                                        <p className="text-sm text-muted-foreground" dir="ltr">
                                            Account ID: {config.config.instagram_business_account_id}
                                        </p>
                                        {config.config.account_name && (
                                            <p className="text-sm text-muted-foreground">
                                                {config.config.account_name}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    )
}
