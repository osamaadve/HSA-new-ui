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
    Music2,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

// =====================================================
// TYPES
// =====================================================

interface TikTokConfig {
    id?: string
    provider_type: string
    is_enabled: boolean
    webhook_secret?: string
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
        client_key?: string
        client_secret?: string
        business_id?: string
        access_token?: string
        refresh_token?: string
        token_expires_at?: string
        open_id?: string
    }
}

const DEFAULT_CONFIG: TikTokConfig = {
    provider_type: "tiktok_business",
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
        messages_per_minute: 30,
        messages_per_hour: 500,
        messages_per_day: 1000,
    },
    config: {},
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function TikTokSettingsPage() {
    const [config, setConfig] = useState<TikTokConfig>(DEFAULT_CONFIG)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [testing, setTesting] = useState(false)
    const [connectionStatus, setConnectionStatus] = useState<"unknown" | "connected" | "error">("unknown")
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

            // Build webhook URL with tenant_id
            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
            setWebhookUrl(`${supabaseUrl}/functions/v1/tiktok-webhook?tenant_id=${userData.tenant_id}`)

            // Fetch TikTok config
            const { data, error } = await supabase
                .rpc("get_tiktok_config", {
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
                    webhook_secret: data[0].webhook_secret || "",
                })

                // Check connection status
                if (data[0].config?.access_token) {
                    setConnectionStatus("connected")
                }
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
                .rpc("update_tiktok_config", {
                    p_tenant_id: tenantId,
                    p_is_enabled: config.is_enabled,
                    p_client_key: config.config.client_key || null,
                    p_client_secret: config.config.client_secret || null,
                    p_business_id: config.config.business_id || null,
                    p_access_token: config.config.access_token || null,
                    p_refresh_token: config.config.refresh_token || null,
                    p_token_expires_at: config.config.token_expires_at || null,
                    p_auth_settings: config.auth_settings,
                    p_rate_limits: config.rate_limits,
                    p_config: null,
                    p_webhook_secret: config.webhook_secret || null,
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات تيك توك بنجاح",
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
    // TEST CONNECTION
    // =====================================================

    const handleTestConnection = async () => {
        if (!tenantId) return

        setTesting(true)
        setConnectionStatus("unknown")

        try {
            const response = await fetch(`/api/tiktok/status?tenantId=${tenantId}`)
            const data = await response.json()

            if (data.healthy) {
                setConnectionStatus("connected")
                toast({
                    title: "الاتصال ناجح",
                    description: data.username
                        ? `متصل بحساب @${data.username}`
                        : "تم التحقق من الاتصال بنجاح",
                })
            } else {
                setConnectionStatus("error")
                toast({
                    variant: "destructive",
                    title: "فشل الاتصال",
                    description: data.error || "تعذر الاتصال بـ TikTok API",
                })
            }
        } catch (err) {
            console.error("Test connection error:", err)
            setConnectionStatus("error")
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في اختبار الاتصال",
            })
        } finally {
            setTesting(false)
        }
    }

    // =====================================================
    // OAUTH FLOW
    // =====================================================

    const handleStartOAuth = () => {
        const clientKey = config.config.client_key
        if (!clientKey) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "يرجى إدخال Client Key أولاً",
            })
            return
        }

        const redirectUri = `${window.location.origin}/api/tiktok/callback`
        const scopes = [
            "user.info.basic",
            "user.info.profile",
            "video.list",
            "comment.list",
            "comment.list.manage"
        ].join(",")
        const state = btoa(JSON.stringify({ tenant_id: tenantId }))

        const authUrl = `https://www.tiktok.com/v2/auth/authorize/?client_key=${clientKey}&response_type=code&scope=${scopes}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`

        window.open(authUrl, "_blank", "width=600,height=700")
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
                        <Music2 className="h-6 w-6 text-pink-500" />
                        إعدادات تيك توك
                    </h1>
                    <p className="text-muted-foreground">
                        إدارة تكامل TikTok Business مع نظام التذاكر
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {/* Connection Status */}
                    <Badge
                        variant={connectionStatus === "connected" ? "default" : connectionStatus === "error" ? "destructive" : "secondary"}
                        className="gap-1"
                    >
                        {connectionStatus === "connected" && (
                            <><CheckCircle className="h-3 w-3" /> متصل</>
                        )}
                        {connectionStatus === "error" && (
                            <><XCircle className="h-3 w-3" /> غير متصل</>
                        )}
                        {connectionStatus === "unknown" && "غير معروف"}
                    </Badge>

                    <Badge
                        variant={config.is_enabled ? "default" : "secondary"}
                        className="gap-1"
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
                    <TabsTrigger value="auth" className="gap-2">
                        <Shield className="h-4 w-4" />
                        المصادقة
                    </TabsTrigger>
                    <TabsTrigger value="limits" className="gap-2">
                        <Gauge className="h-4 w-4" />
                        الحدود
                    </TabsTrigger>
                    <TabsTrigger value="setup" className="gap-2">
                        <Info className="h-4 w-4" />
                        الإعداد
                    </TabsTrigger>
                </TabsList>

                {/* General Tab */}
                <TabsContent value="general" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>الإعدادات العامة</CardTitle>
                            <CardDescription>
                                تكوين TikTok Business API
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Enable Toggle */}
                            <div className="flex items-center justify-between">
                                <div>
                                    <Label htmlFor="enabled">تفعيل تيك توك</Label>
                                    <p className="text-sm text-muted-foreground">
                                        استقبال والرد على التعليقات والرسائل
                                    </p>
                                </div>
                                <Switch
                                    id="enabled"
                                    checked={config.is_enabled}
                                    onCheckedChange={(checked) =>
                                        setConfig({ ...config, is_enabled: checked })
                                    }
                                />
                            </div>

                            {/* Client Key */}
                            <div className="space-y-2">
                                <Label>Client Key</Label>
                                <Input
                                    type="text"
                                    dir="ltr"
                                    placeholder="awxxxxxxxxxxxxxx"
                                    value={config.config.client_key || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, client_key: e.target.value }
                                        })
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    من{" "}
                                    <a
                                        href="https://developers.tiktok.com/"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-primary hover:underline"
                                    >
                                        TikTok for Developers
                                    </a>
                                </p>
                            </div>

                            {/* Client Secret */}
                            <div className="space-y-2">
                                <Label>Client Secret</Label>
                                <Input
                                    type="password"
                                    dir="ltr"
                                    placeholder="••••••••••••••••"
                                    value={config.config.client_secret || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, client_secret: e.target.value }
                                        })
                                    }
                                />
                            </div>

                            {/* Business ID */}
                            <div className="space-y-2">
                                <Label>Business ID (اختياري)</Label>
                                <Input
                                    type="text"
                                    dir="ltr"
                                    placeholder="Business Account ID"
                                    value={config.config.business_id || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, business_id: e.target.value }
                                        })
                                    }
                                />
                            </div>

                            {/* Webhook Secret */}
                            <div className="space-y-2">
                                <Label>Webhook Secret Token (اختياري)</Label>
                                <div className="flex gap-2">
                                    <Input
                                        type="password"
                                        dir="ltr"
                                        placeholder="your-secret-token"
                                        value={config.webhook_secret || ""}
                                        onChange={(e) =>
                                            setConfig({
                                                ...config,
                                                webhook_secret: e.target.value
                                            })
                                        }
                                    />
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => copyToClipboard(config.webhook_secret || "", "Webhook Secret")}
                                    >
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>

                            {/* OAuth Button */}
                            {config.config.client_key && config.config.client_secret && (
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={handleStartOAuth}
                                >
                                    <ExternalLink className="h-4 w-4 ml-2" />
                                    ربط حساب TikTok
                                </Button>
                            )}

                            {/* Access Token Status */}
                            {config.config.access_token && (
                                <Alert>
                                    <CheckCircle className="h-4 w-4 text-green-600" />
                                    <AlertDescription>
                                        تم ربط الحساب بنجاح
                                        {config.config.token_expires_at && (
                                            <span className="block text-xs text-muted-foreground mt-1">
                                                ينتهي: {new Date(config.config.token_expires_at).toLocaleDateString("ar")}
                                            </span>
                                        )}
                                    </AlertDescription>
                                </Alert>
                            )}

                            {/* Test Connection */}
                            <Button
                                variant="outline"
                                onClick={handleTestConnection}
                                disabled={testing || !config.config.access_token}
                            >
                                {testing ? (
                                    <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                ) : (
                                    <CheckCircle className="h-4 w-4 ml-2" />
                                )}
                                اختبار الاتصال
                            </Button>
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
                                                    messages_per_minute: parseInt(e.target.value) || 30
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
                                                    messages_per_hour: parseInt(e.target.value) || 500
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
                            <CardTitle>إعداد TikTok Business</CardTitle>
                            <CardDescription>
                                خطوات ربط حساب تيك توك مع النظام
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {/* Webhook URL */}
                            <div className="p-4 border rounded-lg bg-muted/50 space-y-2">
                                <Label>Webhook URL</Label>
                                <div className="flex gap-2">
                                    <code className="flex-1 block bg-background p-2 rounded text-sm font-mono overflow-x-auto" dir="ltr">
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
                                    يُستخدم هذا الرابط عند تسجيل الـ Webhook في TikTok Developer Console
                                </p>
                            </div>

                            {/* Redirect URI */}
                            <div className="p-4 border rounded-lg bg-muted/50 space-y-2">
                                <Label>Redirect URI</Label>
                                <div className="flex gap-2">
                                    <code className="flex-1 block bg-background p-2 rounded text-sm font-mono overflow-x-auto" dir="ltr">
                                        {typeof window !== "undefined" ? `${window.location.origin}/api/tiktok/callback` : ""}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => copyToClipboard(
                                            `${window.location.origin}/api/tiktok/callback`,
                                            "Redirect URI"
                                        )}
                                    >
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    أضف هذا الرابط في إعدادات تطبيق TikTok كـ Redirect URI
                                </p>
                            </div>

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
                                                    href="https://developers.tiktok.com/"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-blue-600 hover:underline inline-flex items-center gap-1"
                                                >
                                                    TikTok for Developers
                                                    <ExternalLink className="h-3 w-3" />
                                                </a>
                                                {" "}وأنشئ تطبيقًا جديدًا
                                            </span>
                                        </li>
                                        <li>أضف الصلاحيات التالية: <code dir="ltr">user.info.basic</code>, <code dir="ltr">user.info.profile</code>, <code dir="ltr">video.list</code>, <code dir="ltr">comment.list</code>, <code dir="ltr">comment.list.manage</code></li>
                                        <li>أضف الـ Redirect URI من أعلاه في إعدادات التطبيق</li>
                                        <li>انسخ Client Key و Client Secret والصقهما في تبويب &quot;عام&quot;</li>
                                        <li>احفظ الإعدادات ثم اضغط &quot;ربط حساب TikTok&quot;</li>
                                        <li>سجّل الدخول بحساب TikTok ووافق على الصلاحيات</li>
                                        <li>أضف الـ Webhook URL في Developer Console لاستقبال الإشعارات</li>
                                    </ol>
                                </AlertDescription>
                            </Alert>

                            {/* Connection Status */}
                            {config.config.access_token && (
                                <div className="flex items-center gap-3 p-4 border rounded-lg">
                                    <CheckCircle className="h-6 w-6 text-green-500" />
                                    <div>
                                        <p className="font-medium">الحساب مربوط</p>
                                        {config.config.open_id && (
                                            <p className="text-sm text-muted-foreground" dir="ltr">
                                                Open ID: {config.config.open_id}
                                            </p>
                                        )}
                                        {config.config.token_expires_at && (
                                            <p className="text-sm text-muted-foreground">
                                                ينتهي: {new Date(config.config.token_expires_at).toLocaleDateString("ar")}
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
