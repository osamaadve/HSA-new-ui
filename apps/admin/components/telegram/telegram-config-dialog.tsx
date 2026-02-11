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
import { Loader2, CheckCircle, XCircle, Settings, Info, Save, Send, ExternalLink, Copy } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface TelegramConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface TelegramConfig {
    provider_type: string
    is_enabled: boolean
    config: {
        bot_token?: string
        bot_username?: string
    }
    webhook_secret?: string
}

const DEFAULT_CONFIG: TelegramConfig = {
    provider_type: "telegram_bot",
    is_enabled: false,
    config: {},
}

export function TelegramConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: TelegramConfigDialogProps) {
    const [activeTab, setActiveTab] = useState("settings")
    const [config, setConfig] = useState<TelegramConfig>(DEFAULT_CONFIG)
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
            // Build webhook URL with tenant_id
            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
            setWebhookUrl(`${supabaseUrl}/functions/v1/telegram-webhook?tenant_id=${tenantId}`)

            const { data, error } = await supabase
                .rpc("get_telegram_config", {
                    p_tenant_id: tenantId
                })

            if (error) throw error

            if (data?.[0]) {
                setConfig({
                    provider_type: data[0].provider_type || "telegram_bot",
                    is_enabled: data[0].is_enabled || false,
                    config: data[0].config || {},
                    webhook_secret: data[0].webhook_secret || "",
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
                .rpc("update_telegram_config", {
                    p_tenant_id: tenantId,
                    p_is_enabled: config.is_enabled,
                    p_bot_token: config.config.bot_token || null,
                    p_bot_username: config.config.bot_username || null,
                    p_webhook_secret: config.webhook_secret || null,
                    p_auth_settings: null,
                    p_rate_limits: null,
                    p_config: null,
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات تليجرام بنجاح",
            })

            // Switch to setup tab if enabled
            if (config.is_enabled && config.config.bot_token) {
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

    // Generate setWebhook curl command
    const setWebhookCommand = config.config.bot_token
        ? `curl -X POST "https://api.telegram.org/bot${config.config.bot_token}/setWebhook" \\
  -H "Content-Type: application/json" \\
  -d '{"url": "${webhookUrl}"${config.webhook_secret ? `, "secret_token": "${config.webhook_secret}"` : ""}}'`
        : ""

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Send className="h-5 w-5 text-blue-500" />
                        إعدادات تليجرام
                    </DialogTitle>
                    <DialogDescription>
                        إدارة تكامل Telegram Bot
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
                                    {config.is_enabled && config.config.bot_token ? (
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
                                    <Label htmlFor="enabled" className="cursor-pointer">تفعيل تليجرام</Label>
                                    <Switch
                                        id="enabled"
                                        checked={config.is_enabled}
                                        onCheckedChange={(checked) => setConfig({ ...config, is_enabled: checked })}
                                    />
                                </div>

                                {/* Telegram Bot Config */}
                                <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                    <div className="space-y-2">
                                        <Label>Bot Token</Label>
                                        <Input
                                            type="password"
                                            dir="ltr"
                                            placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                                            value={config.config.bot_token || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, bot_token: e.target.value }
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            احصل عليه من <span dir="ltr">@BotFather</span> في تليجرام
                                        </p>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Bot Username</Label>
                                        <Input
                                            dir="ltr"
                                            placeholder="@YourBotUsername"
                                            value={config.config.bot_username || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                config: { ...config.config, bot_username: e.target.value }
                                            })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Webhook Secret Token (اختياري)</Label>
                                        <Input
                                            type="password"
                                            dir="ltr"
                                            placeholder="your-secret-token"
                                            value={config.webhook_secret || ""}
                                            onChange={(e) => setConfig({
                                                ...config,
                                                webhook_secret: e.target.value
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            يُرسل في <code dir="ltr">X-Telegram-Bot-Api-Secret-Token</code> للتحقق من الأمان
                                        </p>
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

                        {/* setWebhook Command */}
                        {setWebhookCommand && (
                            <div className="p-3 border rounded-lg bg-muted/50 space-y-2">
                                <Label>أمر تسجيل الـ Webhook</Label>
                                <div className="flex gap-2">
                                    <code className="flex-1 block bg-background p-2 rounded text-xs font-mono overflow-x-auto whitespace-pre-wrap" dir="ltr">
                                        {setWebhookCommand}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => copyToClipboard(setWebhookCommand, "setWebhook Command")}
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
                                                href="https://t.me/BotFather"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-blue-600 hover:underline inline-flex items-center gap-1"
                                            >
                                                @BotFather
                                                <ExternalLink className="h-3 w-3" />
                                            </a>
                                            {" "}في تليجرام
                                        </span>
                                    </li>
                                    <li>أرسل <code dir="ltr">/newbot</code> لإنشاء بوت جديد</li>
                                    <li>اختر اسم وعنوان للبوت</li>
                                    <li>انسخ الـ Bot Token وألصقه في الإعدادات</li>
                                    <li>احفظ الإعدادات ثم انسخ أمر تسجيل الـ Webhook أعلاه</li>
                                    <li>شغّل الأمر في Terminal لربط البوت</li>
                                    <li>أرسل رسالة للبوت للتأكد من عمل التكامل</li>
                                </ol>
                            </AlertDescription>
                        </Alert>

                        {/* Status */}
                        {config.config.bot_token && (
                            <div className="flex items-center gap-3 p-4 border rounded-lg bg-green-50 dark:bg-green-950/20">
                                <CheckCircle className="h-5 w-5 text-green-500" />
                                <div>
                                    <p className="font-medium text-green-900 dark:text-green-100">البوت مربوط</p>
                                    {config.config.bot_username && (
                                        <p className="text-sm text-green-700 dark:text-green-300" dir="ltr">
                                            @{config.config.bot_username}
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

export default TelegramConfigDialog
