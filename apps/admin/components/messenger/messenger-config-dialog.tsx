"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, CheckCircle, XCircle, Settings, Info, Save, Facebook, ExternalLink, Copy } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface MessengerConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface MessengerConfig {
    provider_type: string
    is_enabled: boolean
    config: {
        page_id?: string
        page_access_token?: string
        system_user_access_token?: string
        app_secret?: string
        verify_token?: string
        page_name?: string
    }
}

const DEFAULT_CONFIG: MessengerConfig = {
    provider_type: "meta_messenger",
    is_enabled: false,
    config: {},
}

export function MessengerConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: MessengerConfigDialogProps) {
    const [activeTab, setActiveTab] = useState("settings")
    const [config, setConfig] = useState<MessengerConfig>(DEFAULT_CONFIG)
    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [webhookUrl, setWebhookUrl] = useState("")

    const { toast } = useToast()
    const supabase = createSupabaseClient()

    // Fetch Config
    const fetchConfig = useCallback(async () => {
        if (!open) return
        setLoading(true)
        try {
            // Build webhook URL
            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
            setWebhookUrl(`${supabaseUrl}/functions/v1/messenger-webhook`)

            const { data, error } = await supabase
                .rpc("get_messenger_config", {
                    p_tenant_id: tenantId
                })

            if (error) throw error

            if (data?.[0]) {
                setConfig({
                    provider_type: data[0].provider_type || "meta_messenger",
                    is_enabled: data[0].is_enabled || false,
                    config: data[0].config || {},
                })
            }
        } catch (err) {
            console.error("Error fetching config:", err)
        } finally {
            setLoading(false)
        }
    }, [tenantId, supabase, open])

    useEffect(() => {
        if (open) {
            fetchConfig()
        }
    }, [open, fetchConfig])

    // Save Config
    const handleSave = async () => {
        setSaving(true)
        try {
            // Build config with system_user_access_token
            const configToSave = {
                ...config.config,
                system_user_access_token: config.config.system_user_access_token || null,
            }

            const { error } = await supabase
                .rpc("update_messenger_config", {
                    p_tenant_id: tenantId,
                    p_is_enabled: config.is_enabled,
                    // Pass individual fields so the RPC can handle either individual or p_config merge path
                    p_page_id: config.config.page_id || null,
                    p_page_name: config.config.page_name || null,
                    p_page_access_token: config.config.page_access_token || null,
                    p_webhook_secret: config.config.app_secret || null,
                    p_config: configToSave,
                    p_auth_settings: null,
                    p_rate_limits: null,
                })

            if (error) throw error

            // If page_access_token is empty but system_user_access_token is provided, try to auto-generate
            if (!config.config.page_access_token && config.config.system_user_access_token && config.config.page_id) {
                toast({
                    title: "جاري توليد Page Access Token...",
                    description: "يتم الآن استدعاء Meta Graph API",
                })

                const exchangeResponse = await fetch("/api/messenger/exchange-token", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        tenant_id: tenantId,
                        page_id: config.config.page_id,
                        system_user_access_token: config.config.system_user_access_token,
                    }),
                })

                const exchangeResult = await exchangeResponse.json()

                if (!exchangeResponse.ok || exchangeResult.error) {
                    toast({
                        variant: "destructive",
                        title: "فشل توليد Page Access Token",
                        description: exchangeResult.error || "فشل في الحصول على التوكن من Meta",
                    })
                    // Don't fail the entire save - config is saved, just token exchange failed
                } else {
                    toast({
                        title: "تم الحفظ",
                        description: "تم حفظ الإعدادات وتوليد Page Access Token بنجاح",
                    })
                    // Refresh config to show the new token
                    await fetchConfig()
                    return
                }
            }

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات ماسنجر بنجاح",
            })

            // Switch to setup tab if enabled
            if (config.is_enabled && config.config.page_id) {
                setActiveTab("setup")
            }

        } catch (err) {
            console.error("Error saving config:", err)
            const message = err instanceof Error ? err.message : (err as { message?: string })?.message || "فشل في حفظ الإعدادات"
            toast({
                variant: "destructive",
                title: "خطأ",
                description: message,
            })
        } finally {
            setSaving(false)
        }
    }

    // Copy to clipboard
    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text)
        toast({
            title: "تم النسخ",
            description: `تم نسخ ${label} إلى الحافظة`,
        })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Facebook className="h-5 w-5 text-blue-600" />
                        إعدادات ماسنجر
                    </DialogTitle>
                    <DialogDescription>
                        إدارة تكامل Facebook Messenger
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="settings" className="gap-2">
                            <Settings className="h-4 w-4" />
                            الإعدادات
                        </TabsTrigger>
                        <TabsTrigger value="setup" className="gap-2">
                            <Info className="h-4 w-4" />
                            دليل الإعداد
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
                                {/* Status Badge */}
                                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                    <span className="text-sm font-medium">حالة التكامل:</span>
                                    {config.is_enabled && config.config.page_id ? (
                                        <Badge variant="default" className="bg-green-500">
                                            <CheckCircle className="h-3 w-3 ml-1" />
                                            مكون
                                        </Badge>
                                    ) : (
                                        <Badge variant="secondary">
                                            <XCircle className="h-3 w-3 ml-1" />
                                            غير مكون
                                        </Badge>
                                    )}
                                </div>

                                {/* Enable Toggle */}
                                <div className="flex items-center justify-between p-3 border rounded-lg">
                                    <Label htmlFor="enabled" className="cursor-pointer">تفعيل ماسنجر</Label>
                                    <Switch
                                        id="enabled"
                                        checked={config.is_enabled}
                                        onCheckedChange={(checked) => setConfig({ ...config, is_enabled: checked })}
                                    />
                                </div>

                                {/* Meta Messenger Config */}
                                <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                    <div className="space-y-2">
                                        <Label>Page ID <span className="text-destructive">*</span></Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="102590736123456"
                                            value={config.config.page_id || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, page_id: e.target.value }
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>System User Access Token <span className="text-destructive">*</span></Label>
                                        <Input
                                            type="password"
                                            dir="ltr"
                                            placeholder="EAAh10D4WJJwBO..."
                                            value={config.config.system_user_access_token || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, system_user_access_token: e.target.value }
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            توكن مستخدم النظام من Meta Business Suite. مطلوب للحصول على Page Access Token.
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Page Access Token (اختياري)</Label>
                                        <Input
                                            type="password"
                                            dir="ltr"
                                            placeholder="••••••••••••"
                                            value={config.config.page_access_token || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, page_access_token: e.target.value }
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            اتركه فارغاً للتوليد التلقائي من System User Token. مطلوب لصفحات NPE (New Pages Experience).
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Verify Token <span className="text-destructive">*</span></Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="suppra_messenger_verify"
                                            value={config.config.verify_token || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, verify_token: e.target.value }
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>App Secret <span className="text-destructive">*</span></Label>
                                        <Input
                                            type="password"
                                            dir="ltr"
                                            placeholder="65f9482c0bc30a06..."
                                            value={config.config.app_secret || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, app_secret: e.target.value }
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            App Secret من إعدادات التطبيق في Meta Developer Console. مطلوب للتحقق من توقيع Webhook.
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>اسم الصفحة (للعرض)</Label>
                                        <Input
                                            dir="rtl"
                                            placeholder="صفحتنا على فيسبوك"
                                            value={config.config.page_name || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, page_name: e.target.value }
                                            })}
                                        />
                                    </div>
                                </div>

                                <Button className="w-full" onClick={handleSave} disabled={saving}>
                                    {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                                    حفظ الإعدادات
                                </Button>
                            </div>
                        )}
                    </TabsContent>

                    {/* SETUP TAB */}
                    <TabsContent value="setup" className="space-y-4 mt-4">
                        {/* Webhook URL */}
                        <div className="p-3 border rounded-lg bg-muted/50 space-y-2">
                            <Label>Webhook URL</Label>
                            <div className="flex gap-2">
                                <code className="flex-1 block bg-background p-2 rounded text-xs font-mono overflow-x-auto" dir="ltr">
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
                        </div>

                        {/* Verify Token */}
                        {config.config.verify_token && (
                            <div className="p-3 border rounded-lg bg-muted/50 space-y-2">
                                <Label>Verify Token</Label>
                                <div className="flex gap-2">
                                    <code className="flex-1 block bg-background p-2 rounded text-sm font-mono" dir="ltr">
                                        {config.config.verify_token}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => copyToClipboard(config.config.verify_token || "", "Verify Token")}
                                    >
                                        <Copy className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* Setup Steps */}
                        <Alert>
                            <Info className="h-4 w-4" />
                            <AlertDescription>
                                <p className="font-medium mb-2">خطوات الإعداد:</p>
                                <ol className="list-decimal list-inside space-y-2 text-sm">
                                    <li className="flex items-start gap-2">
                                        <span className="shrink-0">1.</span>
                                        <span>
                                            افتح{" "}
                                            <a
                                                href="https://developers.facebook.com"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-blue-600 hover:underline inline-flex items-center gap-1"
                                            >
                                                Meta Developer Console
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        </span>
                                    </li>
                                    <li>أنشئ تطبيق جديد أو استخدم تطبيق موجود</li>
                                    <li>أضف منتج &quot;Messenger&quot; للتطبيق</li>
                                    <li>في Webhooks، أضف عنوان Callback URL أعلاه</li>
                                    <li>أدخل Verify Token الذي أنشأته</li>
                                    <li>اشترك في أحداث messages و messaging_postbacks</li>
                                    <li>اربط صفحة الفيسبوك بالتطبيق</li>
                                    <li>انسخ Page Access Token وأضفه في الإعدادات</li>
                                </ol>
                            </AlertDescription>
                        </Alert>

                        {/* Status */}
                        {config.config.page_id && (
                            <div className="flex items-center gap-3 p-4 border rounded-lg bg-green-50 dark:bg-green-950/20">
                                <CheckCircle className="h-5 w-5 text-green-500" />
                                <div>
                                    <p className="font-medium text-green-900 dark:text-green-100">الصفحة مربوطة</p>
                                    <p className="text-sm text-green-700 dark:text-green-300" dir="ltr">
                                        Page ID: {config.config.page_id}
                                    </p>
                                    {config.config.page_name && (
                                        <p className="text-sm text-green-700 dark:text-green-300">
                                            {config.config.page_name}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    )
}

export default MessengerConfigDialog
