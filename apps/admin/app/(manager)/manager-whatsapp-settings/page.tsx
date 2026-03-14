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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Skeleton } from "@/components/ui/skeleton"
import {
    MessageSquare,
    Settings,
    Shield,
    Gauge,
    CheckCircle,
    XCircle,
    Loader2,
    Save,
    RefreshCw,
    QrCode,
    Wifi,
    WifiOff,
    Info,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

// =====================================================
// TYPES
// =====================================================

interface WhatsAppConfig {
    id?: string
    provider_type: string
    is_enabled: boolean
    session_name?: string
    phone_number?: string
    session_status?: string
    auth_settings: {
        allow_guest_tickets: boolean
        require_name_for_guest: boolean
        prompt_linking_after_messages: number
        otp_expiry_minutes: number
        max_otp_attempts: number
        session_timeout_minutes: number
        authenticated_greeting: string
        unauthenticated_greeting: string
        auto_conversion?: {
            auto_recognize?: {
                enabled: boolean
                rules?: {
                    min_messages: number
                    min_sessions: number
                    on_ticket_created: boolean
                    require_name: boolean
                    active_days: number
                }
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
        // WAHA fields
        waha_server_url?: string
        waha_api_key?: string
        waha_session_name?: string
        
        // Meta Cloud fields
        phone_number_id?: string
        access_token?: string
        business_account_id?: string
        verify_token?: string
        app_secret?: string
    }
}

const DEFAULT_CONFIG: WhatsAppConfig = {
    provider_type: "waha",
    is_enabled: false,
    auth_settings: {
        allow_guest_tickets: true,
        require_name_for_guest: true,
        prompt_linking_after_messages: 5,
        otp_expiry_minutes: 10,
        max_otp_attempts: 3,
        session_timeout_minutes: 30,
        authenticated_greeting: "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟",
        auto_conversion: {
            auto_recognize: {
                enabled: false,
                rules: {
                    min_messages: 5,
                    min_sessions: 3,
                    on_ticket_created: true,
                    require_name: true,
                    active_days: 7,
                },
                rule_logic: 'conservative',
            },
        },
        unauthenticated_greeting: "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟",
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

export default function WhatsAppSettingsPage() {
    const [config, setConfig] = useState<WhatsAppConfig>(DEFAULT_CONFIG)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [sessionStatus, setSessionStatus] = useState<{
        connected: boolean
        checking: boolean
    }>({ connected: false, checking: false })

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

            // Fetch WhatsApp config
            const { data, error } = await supabase
                .rpc("get_whatsapp_config", {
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
            // For Meta Cloud: auto-derive session_name from business_account_id
            // The webhook uses entry[0].id (business_account_id) to identify the tenant
            const sessionName = config.provider_type === "meta_cloud"
                ? config.config.business_account_id || config.session_name
                : config.session_name

            const { error } = await supabase
                .rpc("update_whatsapp_config", {
                    p_tenant_id: tenantId,
                    p_provider_type: config.provider_type,
                    p_is_enabled: config.is_enabled,
                    p_session_name: sessionName,
                    p_phone_number: config.phone_number,
                    p_auth_settings: config.auth_settings,
                    p_rate_limits: config.rate_limits,
                    p_config: config.config,
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات واتساب بنجاح",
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
    // CHECK SESSION STATUS
    // =====================================================

    const checkSessionStatus = async () => {
        if (!config.config.waha_server_url) return

        setSessionStatus({ ...sessionStatus, checking: true })
        try {
            const response = await fetch(
                `${config.config.waha_server_url}/api/sessions/${config.session_name || "default"}`,
                {
                    headers: {
                        "X-Api-Key": config.config.waha_api_key || "",
                    },
                }
            )

            if (response.ok) {
                const data = await response.json()
                setSessionStatus({
                    connected: data.status === "WORKING",
                    checking: false,
                })
            } else {
                setSessionStatus({ connected: false, checking: false })
            }
        } catch {
            setSessionStatus({ connected: false, checking: false })
        }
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
                        <MessageSquare className="h-6 w-6 text-green-600" />
                        إعدادات واتساب
                    </h1>
                    <p className="text-muted-foreground">
                        إدارة تكامل واتساب مع نظام التذاكر
                    </p>
                </div>

                <div className="flex items-center gap-2">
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
                    <TabsTrigger value="status" className="gap-2">
                        <Wifi className="h-4 w-4" />
                        الحالة
                    </TabsTrigger>
                </TabsList>

                {/* General Tab */}
                <TabsContent value="general" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>الإعدادات العامة</CardTitle>
                            <CardDescription>
                                تكوين مزود واتساب والاتصال
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Enable Toggle */}
                            <div className="flex items-center justify-between">
                                <Label htmlFor="enabled">تفعيل واتساب</Label>
                                <Switch
                                    id="enabled"
                                    checked={config.is_enabled}
                                    onCheckedChange={(checked) =>
                                        setConfig({ ...config, is_enabled: checked })
                                    }
                                />
                            </div>

                            {/* Provider Select */}
                            <div className="space-y-2">
                                <Label>مزود الخدمة</Label>
                                <Select
                                    value={config.provider_type}
                                    onValueChange={(value) =>
                                        setConfig({ ...config, provider_type: value })
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="waha">WAHA (مستضاف ذاتياً)</SelectItem>
                                        <SelectItem value="meta_cloud">Meta Cloud API</SelectItem>
                                        <SelectItem value="twilio">Twilio</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            {/* WAHA Config */}
                            {config.provider_type === "waha" && (
                                <>
                                    <div className="space-y-2">
                                        <Label>عنوان خادم WAHA</Label>
                                        <Input
                                            placeholder="https://waha.example.com"
                                            value={config.config.waha_server_url || ""}
                                            onChange={(e) =>
                                                setConfig({
                                                    ...config,
                                                    config: { ...config.config, waha_server_url: e.target.value }
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label>مفتاح API</Label>
                                        <Input
                                            type="password"
                                            placeholder="••••••••••••"
                                            value={config.config.waha_api_key || ""}
                                            onChange={(e) =>
                                                setConfig({
                                                    ...config,
                                                    config: { ...config.config, waha_api_key: e.target.value }
                                                })
                                            }
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label>اسم الجلسة</Label>
                                        <Input
                                            placeholder="default"
                                            value={config.session_name || ""}
                                            onChange={(e) =>
                                                setConfig({ ...config, session_name: e.target.value })
                                            }
                                        />
                                    </div>
                                </>
                            )}{/* Meta Cloud Config */}
                            {config.provider_type === "meta_cloud" && (
                                <>
                                    <div className="space-y-2">
                                        <Label>Phone Number ID</Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="102590736123456"
                                            value={config.config.phone_number_id || ""}
                                            onChange={(e) =>
                                                setConfig({
                                                    ...config,
                                                    config: { ...config.config, phone_number_id: e.target.value }
                                                })
                                            }
                                        />
                                        <p className="text-xs text-muted-foreground" dir="ltr">
                                            From WhatsApp → API Setup in Meta Developer Console
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Access Token</Label>
                                        <Input
                                            type="password"
                                            placeholder="••••••••••••"
                                            value={config.config.access_token || ""}
                                            onChange={(e) =>
                                                setConfig({
                                                    ...config,
                                                    config: { ...config.config, access_token: e.target.value }
                                                })
                                            }
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Permanent access token from Meta API Setup
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Business Account ID</Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="123456789012345"
                                            value={config.config.business_account_id || ""}
                                            onChange={(e) =>
                                                setConfig({
                                                    ...config,
                                                    config: { ...config.config, business_account_id: e.target.value }
                                                })
                                            }
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            WhatsApp Business Account ID from Meta
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Verify Token</Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="ES_whatsapp_verify"
                                            value={config.config.verify_token || ""}
                                            onChange={(e) =>
                                                setConfig({
                                                    ...config,
                                                    config: { ...config.config, verify_token: e.target.value }
                                                })
                                            }
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            Custom token for webhook verification (you create this)
                                        </p>
                                    </div>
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
                                    <Alert>
                                        <Info className="h-4 w-4" />
                                        <AlertDescription>
                                            <strong>Setup Instructions:</strong>
                                            <ol className="list-decimal list-inside mt-2 space-y-1 text-sm">
                                                <li>Get credentials from Meta Developer Console</li>
                                                <li>Save this configuration</li>
                                                <li>Configure webhook URL in Meta Console</li>
                                                <li>Subscribe to &quot;messages&quot; webhook field</li>
                                            </ol>
                                        </AlertDescription>
                                    </Alert>
                                </>
                            )}
                            {/* Phone Number */}
                            <div className="space-y-2">
                                <Label>رقم واتساب</Label>
                                <Input
                                    dir="ltr"
                                    placeholder="+966XXXXXXXXX"
                                    value={config.phone_number || ""}
                                    onChange={(e) =>
                                        setConfig({ ...config, phone_number: e.target.value })
                                    }
                                />
                            </div>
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

                            {/* Auto-Recognize Settings */}
                            <div className="space-y-4">
                                <div>
                                    <h4 className="text-sm font-semibold">اعتماد العملاء التلقائي</h4>
                                    <p className="text-xs text-muted-foreground">
                                        ترقية العملاء المجهولين تلقائياً إلى عملاء معتمدين بناءً على قواعد محددة
                                    </p>
                                </div>

                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label>تفعيل الاعتماد التلقائي</Label>
                                        <p className="text-sm text-muted-foreground">
                                            ترقية العملاء عند استيفاء الشروط
                                        </p>
                                    </div>
                                    <Switch
                                        checked={config.auth_settings.auto_conversion?.auto_recognize?.enabled || false}
                                        onCheckedChange={(checked) =>
                                            setConfig({
                                                ...config,
                                                auth_settings: {
                                                    ...config.auth_settings,
                                                    auto_conversion: {
                                                        ...config.auth_settings.auto_conversion,
                                                        auto_recognize: {
                                                            ...config.auth_settings.auto_conversion?.auto_recognize,
                                                            enabled: checked,
                                                            rules: config.auth_settings.auto_conversion?.auto_recognize?.rules || {
                                                                min_messages: 5, min_sessions: 3, on_ticket_created: true, require_name: true, active_days: 7,
                                                            },
                                                            rule_logic: config.auth_settings.auto_conversion?.auto_recognize?.rule_logic || 'conservative',
                                                        },
                                                    },
                                                },
                                            })
                                        }
                                    />
                                </div>

                                {config.auth_settings.auto_conversion?.auto_recognize?.enabled && (
                                    <div className="space-y-3 p-3 rounded-lg bg-muted/50 border">
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <Label className="text-xs">الحد الأدنى للرسائل</Label>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    value={config.auth_settings.auto_conversion?.auto_recognize?.rules?.min_messages || 5}
                                                    onChange={(e) => setConfig({
                                                        ...config,
                                                        auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...config.auth_settings.auto_conversion?.auto_recognize!, rules: { ...config.auth_settings.auto_conversion?.auto_recognize?.rules!, min_messages: parseInt(e.target.value) || 5 } } } }
                                                    })}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-xs">الحد الأدنى للجلسات</Label>
                                                <Input
                                                    type="number"
                                                    min={1}
                                                    value={config.auth_settings.auto_conversion?.auto_recognize?.rules?.min_sessions || 3}
                                                    onChange={(e) => setConfig({
                                                        ...config,
                                                        auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...config.auth_settings.auto_conversion?.auto_recognize!, rules: { ...config.auth_settings.auto_conversion?.auto_recognize?.rules!, min_sessions: parseInt(e.target.value) || 3 } } } }
                                                    })}
                                                />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="flex items-center gap-2">
                                                <Switch
                                                    checked={config.auth_settings.auto_conversion?.auto_recognize?.rules?.on_ticket_created ?? true}
                                                    onCheckedChange={(checked) => setConfig({
                                                        ...config,
                                                        auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...config.auth_settings.auto_conversion?.auto_recognize!, rules: { ...config.auth_settings.auto_conversion?.auto_recognize?.rules!, on_ticket_created: checked } } } }
                                                    })}
                                                />
                                                <Label className="text-xs">عند إنشاء تذكرة</Label>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Switch
                                                    checked={config.auth_settings.auto_conversion?.auto_recognize?.rules?.require_name ?? true}
                                                    onCheckedChange={(checked) => setConfig({
                                                        ...config,
                                                        auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...config.auth_settings.auto_conversion?.auto_recognize!, rules: { ...config.auth_settings.auto_conversion?.auto_recognize?.rules!, require_name: checked } } } }
                                                    })}
                                                />
                                                <Label className="text-xs">يتطلب اسم</Label>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label className="text-xs">منطق القواعد</Label>
                                            <select
                                                className="w-full rounded-md border bg-background px-3 py-2 text-sm"
                                                value={config.auth_settings.auto_conversion?.auto_recognize?.rule_logic || 'conservative'}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    auth_settings: { ...config.auth_settings, auto_conversion: { ...config.auth_settings.auto_conversion, auto_recognize: { ...config.auth_settings.auto_conversion?.auto_recognize!, rule_logic: e.target.value as 'conservative' | 'moderate' | 'aggressive' } } }
                                                })}
                                            >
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

                {/* Status Tab */}
                <TabsContent value="status" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>حالة الاتصال</CardTitle>
                            <CardDescription>
                                مراقبة حالة اتصال واتساب
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {config.provider_type === "waha" && (
                                <>
                                    <div className="flex items-center justify-between p-4 border rounded-lg">
                                        <div className="flex items-center gap-3">
                                            {sessionStatus.connected ? (
                                                <Wifi className="h-6 w-6 text-green-500" />
                                            ) : (
                                                <WifiOff className="h-6 w-6 text-muted-foreground" />
                                            )}
                                            <div>
                                                <p className="font-medium">
                                                    {sessionStatus.connected ? "متصل" : "غير متصل"}
                                                </p>
                                                <p className="text-sm text-muted-foreground">
                                                    جلسة WAHA: {config.session_name || "default"}
                                                </p>
                                            </div>
                                        </div>

                                        <Button
                                            variant="outline"
                                            onClick={checkSessionStatus}
                                            disabled={sessionStatus.checking}
                                        >
                                            {sessionStatus.checking ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <RefreshCw className="h-4 w-4" />
                                            )}
                                        </Button>
                                    </div>

                                    {!sessionStatus.connected && (
                                        <Alert>
                                            <QrCode className="h-4 w-4" />
                                            <AlertDescription>
                                                قد تحتاج إلى مسح رمز QR لربط واتساب. تحقق من لوحة WAHA.
                                            </AlertDescription>
                                        </Alert>
                                    )}
                                </>
                            )}

                            {/* Meta Cloud Status */}
                            {config.provider_type === "meta_cloud" && (
                                <div className="space-y-4">
                                    <Alert>
                                        <CheckCircle className="h-4 w-4 text-green-500" />
                                        <AlertDescription>
                                            <div className="space-y-2">
                                                <p className="font-medium">Meta Cloud API متصل دائماً</p>
                                                <p className="text-sm">
                                                    لا حاجة لمسح QR أو إدارة الجلسات. الخدمة نشطة وجاهزة للاستخدام.
                                                </p>
                                            </div>
                                        </AlertDescription>
                                    </Alert>

                                    {config.config.phone_number_id && (
                                        <div className="p-4 border rounded-lg space-y-2">
                                            <Label className="text-muted-foreground">Phone Number ID</Label>
                                            <p className="text-lg font-mono" dir="ltr">
                                                {config.config.phone_number_id}
                                            </p>
                                        </div>
                                    )}

                                    <Alert variant="default">
                                        <Info className="h-4 w-4" />
                                        <AlertDescription>
                                            <p className="font-medium mb-1">Webhook Configuration</p>
                                            <div className="text-sm space-y-1">
                                                <p>Configure in Meta Developer Console:</p>
                                                <code className="block bg-muted p-2 rounded text-xs" dir="ltr">
                                                    https://[your-project].supabase.co/functions/v1/whatsapp-webhook
                                                </code>
                                                <p className="mt-2">Verify Token: <code>{config.config.verify_token || "Not set"}</code></p>
                                            </div>
                                        </AlertDescription>
                                    </Alert>
                                </div>
                            )}

                            {config.phone_number && (
                                <div className="p-4 border rounded-lg">
                                    <Label className="text-muted-foreground">رقم واتساب المربوط</Label>
                                    <p className="text-lg font-mono" dir="ltr">{config.phone_number}</p>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    )
}
