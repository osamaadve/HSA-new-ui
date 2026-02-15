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
import { Loader2, CheckCircle, XCircle, Settings, Info, Save, ExternalLink, Copy, Music2 } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface TikTokConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface TikTokConfig {
    provider_type: string
    is_enabled: boolean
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
    config: {},
}

export function TikTokConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: TikTokConfigDialogProps) {
    const [activeTab, setActiveTab] = useState("settings")
    const [config, setConfig] = useState<TikTokConfig>(DEFAULT_CONFIG)
    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [testing, setTesting] = useState(false)
    const [connectionStatus, setConnectionStatus] = useState<"unknown" | "connected" | "error">("unknown")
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
            setWebhookUrl(`${supabaseUrl}/functions/v1/tiktok-webhook?tenant_id=${tenantId}`)

            const { data, error } = await supabase
                .rpc("get_tiktok_config", {
                    p_tenant_id: tenantId
                })

            if (error) throw error

            if (data?.[0]) {
                setConfig({
                    provider_type: data[0].provider_type || "tiktok_business",
                    is_enabled: data[0].is_enabled || false,
                    config: data[0].config || {},
                })
                
                // Check if we have tokens configured
                if (data[0].config?.access_token) {
                    setConnectionStatus("connected")
                }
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
                    p_auth_settings: null,
                    p_rate_limits: null,
                    p_config: null,
                    p_webhook_secret: null
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات تيك توك بنجاح",
            })

            // Switch to setup tab if enabled
            if (config.is_enabled && config.config.client_key) {
                setActiveTab("setup")
            }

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

    // Test Connection
    const handleTestConnection = async () => {
        setTesting(true)
        setConnectionStatus("unknown")
        
        try {
            const response = await fetch("/api/messenger/tiktok/status", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tenant_id: tenantId }),
            })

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

    // Start OAuth flow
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

        const redirectUri = `${window.location.origin}/api/messenger/tiktok/callback`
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
                        <Music2 className="h-5 w-5" />
                        إعدادات تيك توك
                    </DialogTitle>
                    <DialogDescription>
                        ربط حساب TikTok Business للرد على التعليقات والرسائل
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <div className="flex justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : (
                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="settings" className="flex items-center gap-1">
                                <Settings className="h-4 w-4" />
                                الإعدادات
                            </TabsTrigger>
                            <TabsTrigger value="setup" className="flex items-center gap-1">
                                <Info className="h-4 w-4" />
                                دليل الإعداد
                            </TabsTrigger>
                        </TabsList>

                        {/* Settings Tab */}
                        <TabsContent value="settings" className="space-y-4 mt-4">
                            {/* Enable Toggle */}
                            <div className="flex items-center justify-between">
                                <div className="space-y-0.5">
                                    <Label>تفعيل تيك توك</Label>
                                    <p className="text-xs text-muted-foreground">
                                        استقبال والرد على التعليقات
                                    </p>
                                </div>
                                <Switch
                                    checked={config.is_enabled}
                                    onCheckedChange={(checked) =>
                                        setConfig({ ...config, is_enabled: checked })
                                    }
                                />
                            </div>

                            {/* Connection Status */}
                            <div className="flex items-center gap-2">
                                <span className="text-sm">حالة الاتصال:</span>
                                {connectionStatus === "connected" && (
                                    <Badge variant="outline" className="text-green-600 border-green-600">
                                        <CheckCircle className="h-3 w-3 ml-1" />
                                        متصل
                                    </Badge>
                                )}
                                {connectionStatus === "error" && (
                                    <Badge variant="outline" className="text-red-600 border-red-600">
                                        <XCircle className="h-3 w-3 ml-1" />
                                        غير متصل
                                    </Badge>
                                )}
                                {connectionStatus === "unknown" && (
                                    <Badge variant="outline" className="text-gray-500">
                                        غير معروف
                                    </Badge>
                                )}
                            </div>

                            {/* Client Key */}
                            <div className="space-y-2">
                                <Label htmlFor="client_key">Client Key</Label>
                                <Input
                                    id="client_key"
                                    type="text"
                                    placeholder="awxxxxxxxxxxxxxx"
                                    value={config.config.client_key || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, client_key: e.target.value },
                                        })
                                    }
                                    dir="ltr"
                                />
                                <p className="text-xs text-muted-foreground">
                                    من TikTok for Developers Console
                                </p>
                            </div>

                            {/* Client Secret */}
                            <div className="space-y-2">
                                <Label htmlFor="client_secret">Client Secret</Label>
                                <Input
                                    id="client_secret"
                                    type="password"
                                    placeholder="••••••••••••••••"
                                    value={config.config.client_secret || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, client_secret: e.target.value },
                                        })
                                    }
                                    dir="ltr"
                                />
                            </div>

                            {/* Business ID (Optional) */}
                            <div className="space-y-2">
                                <Label htmlFor="business_id">Business ID (اختياري)</Label>
                                <Input
                                    id="business_id"
                                    type="text"
                                    placeholder="Business Account ID"
                                    value={config.config.business_id || ""}
                                    onChange={(e) =>
                                        setConfig({
                                            ...config,
                                            config: { ...config.config, business_id: e.target.value },
                                        })
                                    }
                                    dir="ltr"
                                />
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

                            {/* Action Buttons */}
                            <div className="flex gap-2 pt-4">
                                <Button onClick={handleSave} disabled={saving} className="flex-1">
                                    {saving ? (
                                        <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                    ) : (
                                        <Save className="h-4 w-4 ml-2" />
                                    )}
                                    حفظ
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={handleTestConnection}
                                    disabled={testing || !config.config.access_token}
                                >
                                    {testing ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        "اختبار"
                                    )}
                                </Button>
                            </div>
                        </TabsContent>

                        {/* Setup Guide Tab */}
                        <TabsContent value="setup" className="space-y-4 mt-4">
                            <Alert>
                                <Info className="h-4 w-4" />
                                <AlertDescription>
                                    اتبع الخطوات التالية لإعداد تكامل TikTok
                                </AlertDescription>
                            </Alert>

                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <h4 className="font-medium">1. إنشاء تطبيق TikTok</h4>
                                    <p className="text-sm text-muted-foreground">
                                        اذهب إلى{" "}
                                        <a
                                            href="https://developers.tiktok.com/"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-primary hover:underline"
                                        >
                                            TikTok for Developers
                                        </a>{" "}
                                        وأنشئ تطبيقًا جديدًا
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="font-medium">2. إضافة الصلاحيات</h4>
                                    <p className="text-sm text-muted-foreground">
                                        أضف الصلاحيات التالية لتطبيقك:
                                    </p>
                                    <ul className="text-sm text-muted-foreground list-disc list-inside mr-4">
                                        <li>user.info.basic</li>
                                        <li>user.info.profile</li>
                                        <li>video.list</li>
                                        <li>comment.list</li>
                                        <li>comment.list.manage</li>
                                    </ul>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="font-medium">3. إعداد Redirect URI</h4>
                                    <div className="flex items-center gap-2">
                                        <Input
                                            readOnly
                                            value={`${typeof window !== "undefined" ? window.location.origin : ""}/api/messenger/tiktok/callback`}
                                            dir="ltr"
                                            className="text-xs"
                                        />
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => copyToClipboard(
                                                `${window.location.origin}/api/messenger/tiktok/callback`,
                                                "Redirect URI"
                                            )}
                                        >
                                            <Copy className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="font-medium">4. إعداد Webhook URL</h4>
                                    <div className="flex items-center gap-2">
                                        <Input
                                            readOnly
                                            value={webhookUrl}
                                            dir="ltr"
                                            className="text-xs"
                                        />
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => copyToClipboard(webhookUrl, "Webhook URL")}
                                        >
                                            <Copy className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="font-medium">5. نسخ بيانات التطبيق</h4>
                                    <p className="text-sm text-muted-foreground">
                                        انسخ Client Key و Client Secret من صفحة التطبيق والصقهما في تبويب الإعدادات
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <h4 className="font-medium">6. ربط الحساب</h4>
                                    <p className="text-sm text-muted-foreground">
                                        اضغط على "ربط حساب TikTok" لتسجيل الدخول والموافقة على الصلاحيات
                                    </p>
                                </div>
                            </div>
                        </TabsContent>
                    </Tabs>
                )}
            </DialogContent>
        </Dialog>
    )
}
