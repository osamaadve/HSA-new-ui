"use client"

import { useState, useEffect, useCallback } from "react"
import { useToast } from "@/components/ui/use-toast"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    MessageCircle,
    Settings,
    Info,
    Loader2,
    Save,
    CheckCircle,
    XCircle,
    Globe,
    Users,
    Shield,
} from "lucide-react"

interface WebChatConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface WebChannelConfig {
    is_enabled: boolean
    config: {
        allow_visitors: boolean
        allow_authenticated: boolean
        show_on_landing_page: boolean
        show_on_customer_portal: boolean
        require_name_for_visitor: boolean
        max_message_length: number
        auto_greeting_enabled: boolean
        widget_position: string
    }
    auth_settings: {
        session_timeout_minutes: number
        allow_guest_tickets: boolean
    }
    rate_limits: {
        messages_per_minute: number
        messages_per_hour: number
        messages_per_day: number
    }
}

const DEFAULT_CONFIG: WebChannelConfig = {
    is_enabled: false,
    config: {
        allow_visitors: true,
        allow_authenticated: true,
        show_on_landing_page: true,
        show_on_customer_portal: true,
        require_name_for_visitor: false,
        max_message_length: 2000,
        auto_greeting_enabled: true,
        widget_position: "bottom-right",
    },
    auth_settings: {
        session_timeout_minutes: 1440,
        allow_guest_tickets: true,
    },
    rate_limits: {
        messages_per_minute: 10,
        messages_per_hour: 100,
        messages_per_day: 500,
    },
}

export function WebChatConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: WebChatConfigDialogProps) {
    const [activeTab, setActiveTab] = useState("settings")
    const [config, setConfig] = useState<WebChannelConfig>(DEFAULT_CONFIG)
    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [aiEnabled, setAiEnabled] = useState(false)

    const { toast } = useToast()

    const fetchConfig = useCallback(async () => {
        if (!open) return
        setLoading(true)
        try {
            // Fetch all channel statuses via API route
            const res = await fetch(`/api/manager/channel-status?tenantId=${tenantId}`)
            if (!res.ok) throw new Error(`HTTP ${res.status}`)
            const channels = await res.json()

            const webChannel = Array.isArray(channels)
                ? channels.find((c: { channel_type: string }) => c.channel_type === "web")
                : null

            if (webChannel) {
                setConfig({
                    is_enabled: webChannel.is_enabled || false,
                    config: { ...DEFAULT_CONFIG.config, ...(webChannel.config || {}) },
                    auth_settings: { ...DEFAULT_CONFIG.auth_settings, ...(webChannel.auth_settings || {}) },
                    rate_limits: { ...DEFAULT_CONFIG.rate_limits, ...(webChannel.rate_limits || {}) },
                })
            }

            // Check AI status via the public web chat config RPC (has ai_enabled field)
            const configRes = await fetch(`/api/public/chat/config?tenant_id=${tenantId}`)
            if (configRes.ok) {
                const configData = await configRes.json()
                setAiEnabled(configData?.ai_enabled || false)
            }
        } catch (err) {
            console.error("Error fetching web chat config:", err)
        } finally {
            setLoading(false)
        }
    }, [tenantId, open])

    useEffect(() => {
        if (open) {
            fetchConfig()
        }
    }, [open, fetchConfig])

    const handleSave = async () => {
        setSaving(true)
        try {
            const res = await fetch(`/api/manager/channel-status`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    channel_type: "web",
                    is_enabled: config.is_enabled,
                    config: config.config,
                    auth_settings: config.auth_settings,
                    rate_limits: config.rate_limits,
                }),
            })
            if (!res.ok) throw new Error("Failed to save")

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات قناة الويب بنجاح",
            })
        } catch (err) {
            console.error("Error saving web chat config:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في حفظ الإعدادات",
            })
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <MessageCircle className="h-5 w-5 text-primary" />
                        إعدادات قناة الويب
                    </DialogTitle>
                    <DialogDescription>
                        إدارة المحادثة الذكية على الويب للزوار والعملاء المسجلين
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="settings" className="gap-2">
                            <Settings className="h-4 w-4" />
                            الإعدادات
                        </TabsTrigger>
                        <TabsTrigger value="access" className="gap-2">
                            <Shield className="h-4 w-4" />
                            الوصول
                        </TabsTrigger>
                        <TabsTrigger value="info" className="gap-2">
                            <Info className="h-4 w-4" />
                            معلومات
                        </TabsTrigger>
                    </TabsList>

                    {/* SETTINGS TAB */}
                    <TabsContent value="settings" className="space-y-4 mt-4">
                        {loading ? (
                            <div className="flex justify-center py-8">
                                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {/* Status */}
                                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                    <span className="text-sm font-medium">حالة القناة:</span>
                                    {config.is_enabled ? (
                                        <Badge variant="default" className="bg-success">
                                            <CheckCircle className="h-3 w-3 ms-1" />
                                            مفعّلة
                                        </Badge>
                                    ) : (
                                        <Badge variant="secondary">
                                            <XCircle className="h-3 w-3 ms-1" />
                                            معطّلة
                                        </Badge>
                                    )}
                                </div>

                                {/* AI Status */}
                                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                    <span className="text-sm font-medium">الذكاء الاصطناعي:</span>
                                    {aiEnabled ? (
                                        <Badge variant="default" className="bg-primary">
                                            مفعّل
                                        </Badge>
                                    ) : (
                                        <Badge variant="secondary">
                                            غير مفعّل
                                        </Badge>
                                    )}
                                </div>

                                {/* Enable Toggle */}
                                <div className="flex items-center justify-between p-3 border rounded-lg">
                                    <Label htmlFor="web-enabled" className="cursor-pointer">تفعيل قناة الويب</Label>
                                    <Switch
                                        id="web-enabled"
                                        checked={config.is_enabled}
                                        onCheckedChange={(checked) => setConfig({ ...config, is_enabled: checked })}
                                    />
                                </div>

                                {/* Widget Position */}
                                <div className="space-y-2 border p-3 rounded-lg bg-muted/20">
                                    <Label>موضع النافذة</Label>
                                    <Select
                                        value={config.config.widget_position}
                                        onValueChange={(v) => setConfig({
                                            ...config,
                                            config: { ...config.config, widget_position: v },
                                        })}
                                    >
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="bottom-right">أسفل اليمين</SelectItem>
                                            <SelectItem value="bottom-left">أسفل اليسار</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Max Message Length */}
                                <div className="space-y-2 border p-3 rounded-lg bg-muted/20">
                                    <Label>الحد الأقصى لطول الرسالة</Label>
                                    <Input
                                        type="number"
                                        min={100}
                                        max={5000}
                                        value={config.config.max_message_length}
                                        onChange={(e) => setConfig({
                                            ...config,
                                            config: { ...config.config, max_message_length: parseInt(e.target.value) || 2000 },
                                        })}
                                    />
                                </div>

                                {/* Toggles */}
                                <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                    <div className="flex items-center justify-between">
                                        <Label>ترحيب تلقائي</Label>
                                        <Switch
                                            checked={config.config.auto_greeting_enabled}
                                            onCheckedChange={(v) => setConfig({
                                                ...config,
                                                config: { ...config.config, auto_greeting_enabled: v },
                                            })}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <Label>طلب اسم الزائر</Label>
                                        <Switch
                                            checked={config.config.require_name_for_visitor}
                                            onCheckedChange={(v) => setConfig({
                                                ...config,
                                                config: { ...config.config, require_name_for_visitor: v },
                                            })}
                                        />
                                    </div>
                                </div>

                                <Button className="w-full" onClick={handleSave} disabled={saving}>
                                    {saving ? <Loader2 className="h-4 w-4 animate-spin me-2" /> : <Save className="h-4 w-4 me-2" />}
                                    حفظ الإعدادات
                                </Button>
                            </div>
                        )}
                    </TabsContent>

                    {/* ACCESS TAB */}
                    <TabsContent value="access" className="space-y-4 mt-4">
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 p-4 border rounded-lg">
                                <Globe className="h-5 w-5 text-primary flex-shrink-0" />
                                <div className="flex-1">
                                    <Label className="font-medium">السماح للزوار</Label>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        زوار صفحة الهبوط غير المسجلين
                                    </p>
                                </div>
                                <Switch
                                    checked={config.config.allow_visitors}
                                    onCheckedChange={(v) => setConfig({
                                        ...config,
                                        config: { ...config.config, allow_visitors: v },
                                    })}
                                />
                            </div>

                            <div className="flex items-center gap-3 p-4 border rounded-lg">
                                <Users className="h-5 w-5 text-primary flex-shrink-0" />
                                <div className="flex-1">
                                    <Label className="font-medium">السماح للعملاء المسجلين</Label>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        العملاء المسجلين في بوابة العملاء
                                    </p>
                                </div>
                                <Switch
                                    checked={config.config.allow_authenticated}
                                    onCheckedChange={(v) => setConfig({
                                        ...config,
                                        config: { ...config.config, allow_authenticated: v },
                                    })}
                                />
                            </div>

                            <div className="flex items-center gap-3 p-4 border rounded-lg">
                                <Globe className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                                <div className="flex-1">
                                    <Label className="font-medium">عرض على صفحة الهبوط</Label>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        إظهار نافذة المحادثة على صفحة الهبوط العامة
                                    </p>
                                </div>
                                <Switch
                                    checked={config.config.show_on_landing_page}
                                    onCheckedChange={(v) => setConfig({
                                        ...config,
                                        config: { ...config.config, show_on_landing_page: v },
                                    })}
                                />
                            </div>

                            <div className="flex items-center gap-3 p-4 border rounded-lg">
                                <Users className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                                <div className="flex-1">
                                    <Label className="font-medium">عرض في بوابة العملاء</Label>
                                    <p className="text-xs text-muted-foreground mt-0.5">
                                        إظهار نافذة المحادثة في صفحات العملاء المسجلين
                                    </p>
                                </div>
                                <Switch
                                    checked={config.config.show_on_customer_portal}
                                    onCheckedChange={(v) => setConfig({
                                        ...config,
                                        config: { ...config.config, show_on_customer_portal: v },
                                    })}
                                />
                            </div>

                            {/* Rate Limits */}
                            <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                <Label className="font-medium">حدود المعدل</Label>
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="space-y-1">
                                        <Label className="text-xs">بالدقيقة</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={60}
                                            value={config.rate_limits.messages_per_minute}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                rate_limits: { ...config.rate_limits, messages_per_minute: parseInt(e.target.value) || 10 },
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">بالساعة</Label>
                                        <Input
                                            type="number"
                                            min={10}
                                            max={1000}
                                            value={config.rate_limits.messages_per_hour}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                rate_limits: { ...config.rate_limits, messages_per_hour: parseInt(e.target.value) || 100 },
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label className="text-xs">باليوم</Label>
                                        <Input
                                            type="number"
                                            min={50}
                                            max={10000}
                                            value={config.rate_limits.messages_per_day}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                rate_limits: { ...config.rate_limits, messages_per_day: parseInt(e.target.value) || 500 },
                                            })}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Session Timeout */}
                            <div className="space-y-2 border p-3 rounded-lg bg-muted/20">
                                <Label>مهلة الجلسة (بالدقائق)</Label>
                                <Input
                                    type="number"
                                    min={5}
                                    max={10080}
                                    value={config.auth_settings.session_timeout_minutes}
                                    onChange={(e) => setConfig({
                                        ...config,
                                        auth_settings: { ...config.auth_settings, session_timeout_minutes: parseInt(e.target.value) || 1440 },
                                    })}
                                />
                                <p className="text-xs text-muted-foreground">
                                    الافتراضي: 1440 دقيقة (24 ساعة)
                                </p>
                            </div>

                            <Button className="w-full" onClick={handleSave} disabled={saving}>
                                {saving ? <Loader2 className="h-4 w-4 animate-spin me-2" /> : <Save className="h-4 w-4 me-2" />}
                                حفظ الإعدادات
                            </Button>
                        </div>
                    </TabsContent>

                    {/* INFO TAB */}
                    <TabsContent value="info" className="space-y-4 mt-4">
                        <Alert>
                            <Info className="h-4 w-4" />
                            <AlertDescription>
                                <p className="font-medium mb-2">كيفية الإعداد:</p>
                                <ol className="list-decimal list-inside space-y-2 text-sm">
                                    <li>فعّل قناة الويب من تبويب الإعدادات</li>
                                    <li>فعّل الذكاء الاصطناعي لقناة الويب من إعدادات الذكاء الاصطناعي</li>
                                    <li>خصّص مظهر نافذة المحادثة من تبويب &quot;المحادثة&quot; في صفحة الهبوط</li>
                                    <li>اضبط صلاحيات الوصول من تبويب &quot;الوصول&quot;</li>
                                    <li>انشر صفحة الهبوط لتفعيل المحادثة للزوار</li>
                                </ol>
                            </AlertDescription>
                        </Alert>

                        <Alert>
                            <MessageCircle className="h-4 w-4" />
                            <AlertDescription>
                                <p className="font-medium mb-2">الميزات:</p>
                                <ul className="space-y-1 text-sm">
                                    <li>• محادثة ذكية مدعومة بـ ai-chat-rag</li>
                                    <li>• دعم الزوار المجهولين والعملاء المسجلين</li>
                                    <li>• بث الردود التدريجي (SSE Streaming)</li>
                                    <li>• إنشاء تذاكر دعم من المحادثة</li>
                                    <li>• التحويل لموظف الدعم (Handoff)</li>
                                    <li>• تتبع الجلسات والمحادثات في لوحة الإدارة</li>
                                    <li>• تخصيص المظهر حسب صفحة الهبوط أو بوابة العملاء</li>
                                </ul>
                            </AlertDescription>
                        </Alert>

                        {/* Current Status */}
                        <div className="space-y-2">
                            <Label className="font-medium text-sm">الحالة الحالية</Label>
                            <div className="grid grid-cols-2 gap-2">
                                <div className="p-3 border rounded-lg text-center">
                                    <div className={`text-lg font-bold ${config.is_enabled ? "text-success" : "text-muted-foreground"}`}>
                                        {config.is_enabled ? "مفعّلة" : "معطّلة"}
                                    </div>
                                    <div className="text-xs text-muted-foreground">القناة</div>
                                </div>
                                <div className="p-3 border rounded-lg text-center">
                                    <div className={`text-lg font-bold ${aiEnabled ? "text-primary" : "text-muted-foreground"}`}>
                                        {aiEnabled ? "مفعّل" : "معطّل"}
                                    </div>
                                    <div className="text-xs text-muted-foreground">الذكاء الاصطناعي</div>
                                </div>
                            </div>
                        </div>
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    )
}
