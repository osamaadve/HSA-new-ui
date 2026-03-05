"use client"

import { useState, useEffect, useCallback, useRef } from "react"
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
import { Separator } from "@/components/ui/separator"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Loader2, RefreshCw, CheckCircle2, CheckCircle, XCircle, QrCode, Smartphone, Settings, Wifi, Save, Info } from "lucide-react"
import { WhatsAppSessionControls } from "./whatsapp-session-controls"
import { useToast } from "@/components/ui/use-toast"

interface WhatsAppConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface SessionStatus {
    status: string
    providerType?: string
    isConnected: boolean
    needsQrScan: boolean
    phoneNumber?: string
    sessionName?: string
    message: string
}

interface WhatsAppConfig {
    provider_type: string
    is_enabled: boolean
    session_name?: string
    phone_number?: string
    config: {
        waha_server_url?: string
        waha_api_key?: string
        waha_session_name?: string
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
    config: {},
}

export function WhatsAppConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: WhatsAppConfigDialogProps) {
    const [activeTab, setActiveTab] = useState("status")
    const [sessionStatus, setSessionStatus] = useState<SessionStatus | null>(null)
    const [config, setConfig] = useState<WhatsAppConfig>(DEFAULT_CONFIG)
    const [qrCode, setQrCode] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [configLoading, setConfigLoading] = useState(false)
    const [saving, setSaving] = useState(false)
    const [qrLoading, setQrLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const { toast } = useToast()
    const supabase = createSupabaseClient()

    // Refs to prevent stale closures and duplicate requests
    const needsQrScanRef = useRef(false)
    const fetchingQrRef = useRef(false)
    const fetchingStatusRef = useRef(false)

    // Keep ref in sync with state
    useEffect(() => {
        needsQrScanRef.current = sessionStatus?.needsQrScan ?? false
    }, [sessionStatus?.needsQrScan])

    // Fetch Config
    const fetchConfig = useCallback(async () => {
        if (!open) return
        setConfigLoading(true)
        try {
            const { data, error } = await supabase
                .rpc("get_whatsapp_config", {
                    p_tenant_id: tenantId
                })

            if (error) throw error

            if (data?.[0]) {
                setConfig({
                    provider_type: data[0].provider_type || "waha",
                    is_enabled: data[0].is_enabled || false,
                    session_name: data[0].session_name,
                    phone_number: data[0].phone_number,
                    config: data[0].config || {},
                })
                
                // If not configured, switch to settings tab automatically
                if (!data[0].is_enabled) {
                    setActiveTab("settings")
                }
            }
        } catch (err) {
            console.error("Error fetching config:", err)
        } finally {
            setConfigLoading(false)
        }
    }, [tenantId, supabase, open])

    // Fetch QR code with duplicate request protection
    const fetchQrCode = useCallback(async () => {
        if (fetchingQrRef.current) return
        fetchingQrRef.current = true

        setQrLoading(true)
        try {
            const response = await fetch(`/api/agent/whatsapp/qr-code?tenantId=${tenantId}`)
            const data = await response.json()
            setQrCode(data.qrCode)
        } catch (err) {
            console.error("Failed to fetch QR code:", err)
        } finally {
            setQrLoading(false)
            fetchingQrRef.current = false
        }
    }, [tenantId])

    // Fetch session status
    const fetchStatus = useCallback(async () => {
        if (fetchingStatusRef.current) return
        fetchingStatusRef.current = true

        setLoading(true)
        setError(null)
        try {
            const response = await fetch(`/api/agent/whatsapp/session-status?tenantId=${tenantId}`)
            const data = await response.json()
            setSessionStatus(data)

            if (!data.needsQrScan) {
                setQrCode(null)
            }
        } catch (err) {
            setError("فشل في جلب حالة الجلسة")
            console.error(err)
        } finally {
            setLoading(false)
            fetchingStatusRef.current = false
        }
    }, [tenantId])

    // Initial fetch
    useEffect(() => {
        if (open) {
            fetchStatus()
            fetchConfig()
        }
    }, [open, fetchStatus, fetchConfig])

    // Poll for status updates
    useEffect(() => {
        if (open && activeTab === "status") {
            const interval = setInterval(() => {
                if (needsQrScanRef.current) {
                    fetchStatus()
                }
            }, 5000)
            return () => clearInterval(interval)
        }
    }, [open, activeTab, fetchStatus])

    // Fetch QR code when needed
    useEffect(() => {
        if (open && activeTab === "status" && sessionStatus?.needsQrScan) {
            fetchQrCode()
        }
    }, [open, activeTab, sessionStatus?.needsQrScan, fetchQrCode])

    // Save Config
    const handleSave = async () => {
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
                    p_config: config.config,
                    // Pass existing values for other fields to avoid overwriting with null
                    p_auth_settings: null, 
                    p_rate_limits: null
                })

            if (error) throw error

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات واتساب بنجاح",
            })
            
            // Refresh status after save
            fetchStatus()
            
            // If enabled, switch to status tab
            if (config.is_enabled) {
                setActiveTab("status")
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

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Smartphone className="h-5 w-5" />
                        إعدادات واتساب
                    </DialogTitle>
                    <DialogDescription>
                        إدارة تكامل واتساب للأعمال
                    </DialogDescription>
                </DialogHeader>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="status" className="gap-2">
                            <Wifi className="h-4 w-4" />
                            الحالة والاتصال
                        </TabsTrigger>
                        <TabsTrigger value="settings" className="gap-2">
                            <Settings className="h-4 w-4" />
                            الإعدادات
                        </TabsTrigger>
                    </TabsList>

                    {/* STATUS TAB */}
                    <TabsContent value="status" className="space-y-4 mt-4">
                        <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-2">
                                <span className="text-sm font-medium">حالة الاتصال:</span>
                                {loading ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                ) : sessionStatus?.isConnected ? (
                                    <Badge variant="default" className="bg-green-500">
                                        <CheckCircle2 className="h-3 w-3 ml-1" />
                                        متصل
                                    </Badge>
                                ) : sessionStatus?.needsQrScan ? (
                                    <Badge variant="secondary">
                                        <QrCode className="h-3 w-3 ml-1" />
                                        في انتظار المسح
                                    </Badge>
                                ) : (
                                    <Badge variant="destructive">
                                        <XCircle className="h-3 w-3 ml-1" />
                                        غير متصل
                                    </Badge>
                                )}
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={fetchStatus}
                                disabled={loading}
                            >
                                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                            </Button>
                        </div>

                        {sessionStatus?.isConnected && sessionStatus.phoneNumber && (
                            <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-900">
                                <p className="text-sm text-green-700 dark:text-green-300">
                                    <span className="font-medium">الرقم المتصل:</span>{" "}
                                    <span dir="ltr">{sessionStatus.phoneNumber}</span>
                                </p>
                            </div>
                        )}

                        {/* Meta Cloud Status */}
                        {sessionStatus?.providerType === 'meta_cloud' && (
                            <div className="p-4 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-900">
                                <div className="flex items-start gap-3">
                                    <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400 mt-0.5" />
                                    <div className="space-y-1">
                                        <p className="text-sm font-medium text-green-900 dark:text-green-100">
                                            Meta Cloud API متصل دائماً
                                        </p>
                                        <p className="text-xs text-green-700 dark:text-green-300">
                                            لا حاجة لمسح QR. تأكد من صحة بيانات الاعتماد في الإعدادات.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* WAHA Session Controls */}
                        {sessionStatus?.providerType !== 'meta_cloud' && sessionStatus?.status !== "not_configured" && (
                            <>
                                <Separator />
                                <div className="space-y-2">
                                    <p className="text-sm font-medium">إدارة الجلسة</p>
                                    <WhatsAppSessionControls
                                        tenantId={tenantId}
                                        sessionStatus={sessionStatus?.status || "disconnected"}
                                        isConnected={sessionStatus?.isConnected || false}
                                        onStatusChange={fetchStatus}
                                    />
                                </div>
                            </>
                        )}

                        {/* QR Code */}
                        {sessionStatus?.providerType !== 'meta_cloud' && sessionStatus?.needsQrScan && (
                            <div className="flex flex-col items-center space-y-4 p-4 border rounded-lg">
                                <p className="text-sm text-muted-foreground text-center">
                                    امسح رمز QR باستخدام تطبيق واتساب على هاتفك
                                </p>
                                {qrLoading ? (
                                    <div className="w-64 h-64 flex items-center justify-center bg-muted rounded-lg">
                                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                    </div>
                                ) : qrCode ? (
                                    <div className="bg-white p-4 rounded-lg">
                                        <img src={qrCode} alt="WhatsApp QR Code" className="w-64 h-64 object-contain" />
                                    </div>
                                ) : (
                                    <div className="w-64 h-64 flex items-center justify-center bg-muted rounded-lg">
                                        <p className="text-sm text-muted-foreground">فشل في تحميل رمز QR</p>
                                    </div>
                                )}
                                <Button variant="outline" size="sm" onClick={fetchQrCode} disabled={qrLoading}>
                                    <RefreshCw className={`h-4 w-4 ml-2 ${qrLoading ? "animate-spin" : ""}`} />
                                    تحديث الرمز
                                </Button>
                            </div>
                        )}

                        {error && (
                            <div className="p-3 bg-destructive/10 rounded-lg">
                                <p className="text-sm text-destructive">{error}</p>
                            </div>
                        )}
                    </TabsContent>

                    {/* SETTINGS TAB */}
                    <TabsContent value="settings" className="space-y-4 mt-4">
                        {configLoading ? (
                            <div className="flex justify-center py-8">
                                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {/* Enable Toggle */}
                                <div className="flex items-center justify-between p-3 border rounded-lg">
                                    <Label htmlFor="enabled" className="cursor-pointer">تفعيل واتساب</Label>
                                    <Switch
                                        id="enabled"
                                        checked={config.is_enabled}
                                        onCheckedChange={(checked) => setConfig({ ...config, is_enabled: checked })}
                                    />
                                </div>

                                {/* Provider Select */}
                                <div className="space-y-2">
                                    <Label>مزود الخدمة</Label>
                                    <Select
                                        value={config.provider_type}
                                        onValueChange={(value) => setConfig({ ...config, provider_type: value })}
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

                                {/* Meta Cloud Config */}
                                {config.provider_type === "meta_cloud" && (
                                    <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                        <div className="space-y-2">
                                            <Label>Phone Number ID</Label>
                                            <Input
                                                dir="ltr"
                                                placeholder="102590736123456"
                                                value={config.config.phone_number_id || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, phone_number_id: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Access Token</Label>
                                            <Input
                                                type="password"
                                                placeholder="••••••••••••"
                                                value={config.config.access_token || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, access_token: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Business Account ID</Label>
                                            <Input
                                                dir="ltr"
                                                placeholder="123456789012345"
                                                value={config.config.business_account_id || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, business_account_id: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>Verify Token</Label>
                                            <Input
                                                dir="ltr"
                                                placeholder="hsa_whatsapp_verify"
                                                value={config.config.verify_token || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, verify_token: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <Alert className="mt-2">
                                            <Info className="h-4 w-4" />
                                            <AlertDescription className="text-xs">
                                                احصل على هذه البيانات من Meta Developer Console
                                            </AlertDescription>
                                        </Alert>
                                    </div>
                                )}

                                {/* WAHA Config */}
                                {config.provider_type === "waha" && (
                                    <div className="space-y-3 border p-3 rounded-lg bg-muted/20">
                                        <div className="space-y-2">
                                            <Label>عنوان خادم WAHA</Label>
                                            <Input
                                                dir="ltr"
                                                placeholder="https://waha.example.com"
                                                value={config.config.waha_server_url || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, waha_server_url: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>مفتاح API</Label>
                                            <Input
                                                type="password"
                                                placeholder="••••••••••••"
                                                value={config.config.waha_api_key || ""}
                                                onChange={(e) => setConfig({
                                                    ...config,
                                                    config: { ...config.config, waha_api_key: e.target.value }
                                                })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>اسم الجلسة</Label>
                                            <Input
                                                dir="ltr"
                                                placeholder="default"
                                                value={config.session_name || ""}
                                                onChange={(e) => setConfig({ ...config, session_name: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label>رقم واتساب</Label>
                                    <Input
                                        dir="ltr"
                                        placeholder="+966XXXXXXXXX"
                                        value={config.phone_number || ""}
                                        onChange={(e) => setConfig({ ...config, phone_number: e.target.value })}
                                    />
                                </div>

                                <Button className="w-full" onClick={handleSave} disabled={saving}>
                                    {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                                    حفظ الإعدادات
                                </Button>
                            </div>
                        )}
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    )
}

export default WhatsAppConfigDialog
