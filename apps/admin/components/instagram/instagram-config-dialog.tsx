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
import { Loader2, CheckCircle, XCircle, Settings, Info, Save, Instagram, ExternalLink, Copy, MessageCircle } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface InstagramConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface InstagramConfig {
    provider_type: string
    is_enabled: boolean
    config: {
        instagram_business_account_id?: string
        facebook_page_id?: string
        page_access_token?: string
        app_secret?: string
        verify_token?: string
        account_name?: string
        // Private replies settings
        enable_private_replies?: boolean
        private_reply_message?: string
        private_reply_triggers?: string[]
        // Story mention settings
        story_mention_reply?: string
    }
}

const DEFAULT_CONFIG: InstagramConfig = {
    provider_type: "meta_instagram",
    is_enabled: false,
    config: {},
}

export function InstagramConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: InstagramConfigDialogProps) {
    const [activeTab, setActiveTab] = useState("settings")
    const [config, setConfig] = useState<InstagramConfig>(DEFAULT_CONFIG)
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
            setWebhookUrl(`${supabaseUrl}/functions/v1/instagram-webhook`)

            const { data, error } = await supabase
                .rpc("get_instagram_config", {
                    p_tenant_id: tenantId
                })

            if (error) throw error

            if (data?.[0]) {
                setConfig({
                    provider_type: data[0].provider_type || "meta_instagram",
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
            const { error } = await supabase
                .rpc("update_instagram_config", {
                    p_tenant_id: tenantId,
                    p_is_enabled: config.is_enabled,
                    p_config: config.config,
                    p_auth_settings: null,
                    p_rate_limits: null
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات إنستغرام بنجاح",
            })

            // Switch to setup tab if enabled
            if (config.is_enabled && config.config.instagram_business_account_id) {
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

    // Copy to clipboard
    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text)
        toast({
            title: "تم النسخ",
            description: `تم نسخ ${label} إلى الحافظة`,
        })
    }

    // Update triggers as comma-separated string
    const handleTriggersChange = (value: string) => {
        const triggers = value.split(",").map(t => t.trim()).filter(t => t)
        setConfig({
            ...config,
            config: { ...config.config, private_reply_triggers: triggers }
        })
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Instagram className="h-5 w-5 text-pink-600" />
                        إعدادات إنستغرام
                    </DialogTitle>
                    <DialogDescription>
                        إدارة تكامل Instagram Direct Messages
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="settings" className="gap-2">
                            <Settings className="h-4 w-4" />
                            الإعدادات
                        </TabsTrigger>
                        <TabsTrigger value="features" className="gap-2">
                            <MessageCircle className="h-4 w-4" />
                            الميزات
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
                                    {config.is_enabled && config.config.instagram_business_account_id ? (
                                        <Badge variant="default" className="bg-gradient-to-r from-purple-500 to-pink-500">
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
                                    <Label htmlFor="enabled" className="cursor-pointer">تفعيل إنستغرام</Label>
                                    <Switch
                                        id="enabled"
                                        checked={config.is_enabled}
                                        onCheckedChange={(checked) => setConfig({ ...config, is_enabled: checked })}
                                    />
                                </div>

                                {/* Meta Instagram Config */}
                                <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                    <div className="space-y-2">
                                        <Label>Instagram Business Account ID</Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="17841400000000000"
                                            value={config.config.instagram_business_account_id || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, instagram_business_account_id: e.target.value }
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            معرف حساب Instagram Business — يُستخدم للتعرف على المستأجر عند وصول الرسائل (entry[0].id)
                                        </p>
                                    </div>

                                    <div className="space-y-2">
                                        <Label className="flex items-center gap-1">
                                            Facebook Page ID
                                            <span className="text-xs font-normal text-destructive">(مطلوب للإرسال)</span>
                                        </Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="565595954854784"
                                            value={config.config.facebook_page_id || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, facebook_page_id: e.target.value }
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            معرف صفحة Facebook المرتبطة بحساب Instagram — يُستخدم في نقطة نهاية API لإرسال الرسائل.
                                            ابحث عنه عبر: <code className="bg-muted px-1 rounded" dir="ltr">GET /me/accounts</code>
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Page Access Token</Label>
                                        <Input
                                            type="password"
                                            placeholder="••••••••••••"
                                            value={config.config.page_access_token || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, page_access_token: e.target.value }
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Verify Token</Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="suppra_instagram_verify"
                                            value={config.config.verify_token || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, verify_token: e.target.value }
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>App Secret (اختياري)</Label>
                                        <Input
                                            type="password"
                                            placeholder="••••••••••••"
                                            value={config.config.app_secret || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, app_secret: e.target.value }
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>اسم الحساب (للعرض)</Label>
                                        <Input
                                            dir="rtl"
                                            placeholder="حسابنا على إنستغرام"
                                            value={config.config.account_name || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, account_name: e.target.value }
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

                    {/* FEATURES TAB */}
                    <TabsContent value="features" className="space-y-4 mt-4">
                        <div className="space-y-4">
                            {/* Private Replies */}
                            <div className="space-y-3 border p-3 rounded-lg">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label className="font-medium">الردود الخاصة على التعليقات</Label>
                                        <p className="text-xs text-muted-foreground mt-1">
                                            إرسال رسالة خاصة للمستخدمين الذين يعلقون على منشوراتك
                                        </p>
                                    </div>
                                    <Switch
                                        checked={config.config.enable_private_replies || false}
                                        onCheckedChange={(checked) => setConfig({
                                            ...config,
                                            config: { ...config.config, enable_private_replies: checked }
                                        })}
                                    />
                                </div>

                                {config.config.enable_private_replies && (
                                    <div className="space-y-3 pt-2 border-t">
                                        <div className="space-y-2">
                                            <Label>رسالة الرد الخاص</Label>
                                            <Input
                                                dir="rtl"
                                                placeholder="مرحباً! شكراً على تعليقك. كيف يمكنني مساعدتك؟"
                                                value={config.config.private_reply_message || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, private_reply_message: e.target.value }
                                                })}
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
                                                اترك فارغاً للرد على جميع التعليقات
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Story Mentions */}
                            <div className="space-y-3 border p-3 rounded-lg">
                                <Label className="font-medium">رد ذكر القصة</Label>
                                <p className="text-xs text-muted-foreground">
                                    الرسالة المرسلة عندما يذكرك شخص ما في قصته
                                </p>
                                <Input
                                    dir="rtl"
                                    placeholder="شكراً لمشاركتنا في قصتك! 🙏"
                                    value={config.config.story_mention_reply || ""}
                                    onChange={(e) => setConfig({
                                        ...config,
                                        config: { ...config.config, story_mention_reply: e.target.value }
                                    })}
                                />
                            </div>

                            {/* Info about messaging windows */}
                            <Alert>
                                <Info className="h-4 w-4" />
                                <AlertDescription className="text-sm">
                                    <strong>نوافذ الرسائل:</strong>
                                    <ul className="list-disc list-inside mt-2 space-y-1">
                                        <li>24 ساعة للرد على الرسائل العادية</li>
                                        <li>7 أيام مع علامة human_agent</li>
                                        <li>7 أيام للردود الخاصة على التعليقات</li>
                                    </ul>
                                </AlertDescription>
                            </Alert>

                            <Button className="w-full" onClick={handleSave} disabled={saving}>
                                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                                حفظ الإعدادات
                            </Button>
                        </div>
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
                                                className="text-pink-600 hover:underline inline-flex items-center gap-1"
                                            >
                                                Meta Developer Console
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                        </span>
                                    </li>
                                    <li>أنشئ تطبيق جديد أو استخدم تطبيق موجود</li>
                                    <li>أضف منتج &quot;Instagram&quot; للتطبيق</li>
                                    <li>في Webhooks، أضف عنوان Callback URL أعلاه</li>
                                    <li>أدخل Verify Token الذي أنشأته</li>
                                    <li>اشترك في أحداث messages و comments</li>
                                    <li>اربط صفحة الفيسبوك المرتبطة بحساب Instagram Business</li>
                                    <li>انسخ <strong>Instagram Business Account ID</strong> من Graph API: <code className="bg-muted px-1 rounded" dir="ltr">GET /me?fields=instagram_business_account</code></li>
                                    <li>انسخ <strong>Facebook Page ID</strong> من Graph API: <code className="bg-muted px-1 rounded" dir="ltr">GET /me/accounts</code></li>
                                    <li>أنشئ Page Access Token للصفحة (وليس System User Token)</li>
                                </ol>
                            </AlertDescription>
                        </Alert>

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

                        {/* Status */}
                        {config.config.instagram_business_account_id && (
                            <div className="flex items-center gap-3 p-4 border rounded-lg bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-950/20 dark:to-pink-950/20">
                                <CheckCircle className="h-5 w-5 text-pink-500" />
                                <div>
                                    <p className="font-medium text-pink-900 dark:text-pink-100">الحساب مربوط</p>
                                    <p className="text-sm text-pink-700 dark:text-pink-300" dir="ltr">
                                        IG Account ID: {config.config.instagram_business_account_id}
                                    </p>
                                    {config.config.facebook_page_id && (
                                        <p className="text-sm text-pink-700 dark:text-pink-300" dir="ltr">
                                            FB Page ID: {config.config.facebook_page_id}
                                        </p>
                                    )}
                                    {config.config.account_name && (
                                        <p className="text-sm text-pink-700 dark:text-pink-300">
                                            {config.config.account_name}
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

export default InstagramConfigDialog
