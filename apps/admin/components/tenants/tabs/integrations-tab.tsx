"use client"

import { useState, useEffect, useCallback } from "react"
import { Tenant } from "@/lib/types/tenant"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
    CardFooter,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Slack, Mail, Webhook, MessageSquare, Loader2, Facebook, Send, Instagram, Music2 } from "lucide-react"
import { WhatsAppConfigDialog } from "@/components/whatsapp/whatsapp-config-dialog"
import { MessengerConfigDialog } from "@/components/messenger/messenger-config-dialog"
import { TelegramConfigDialog } from "@/components/telegram/telegram-config-dialog"
import { InstagramConfigDialog } from "@/components/instagram/instagram-config-dialog"
import { TikTokConfigDialog } from "@/components/tiktok/tiktok-config-dialog"

interface IntegrationsTabProps {
    tenant: Tenant
}

interface Integration {
    id: string
    name: string
    description: string
    icon: React.ReactNode
    status: "connected" | "disconnected" | "configured" | "scanning"
    enabled: boolean
    loading?: boolean
}

export function IntegrationsTab({ tenant }: IntegrationsTabProps) {
    const [whatsappDialogOpen, setWhatsappDialogOpen] = useState(false)
    const [messengerDialogOpen, setMessengerDialogOpen] = useState(false)
    const [telegramDialogOpen, setTelegramDialogOpen] = useState(false)
    const [instagramDialogOpen, setInstagramDialogOpen] = useState(false)
    const [tiktokDialogOpen, setTiktokDialogOpen] = useState(false)
    const [integrations, setIntegrations] = useState<Integration[]>([
        // {
        //     id: "slack",
        //     name: "Slack",
        //     description: "تلقي إشعارات التذاكر والرد مباشرة من قنوات سلاك.",
        //     icon: <Slack className="h-6 w-6" />,
        //     status: "connected",
        //     enabled: true,
        // },
        // {
        //     id: "email",
        //     name: "SMTP / البريد الإلكتروني",
        //     description: "تكوين خوادم البريد الإلكتروني المخصصة لإرسال تحديثات التذاكر.",
        //     icon: <Mail className="h-6 w-6" />,
        //     status: "configured",
        //     enabled: true,
        // },
        // {
        //     id: "webhook",
        //     name: "Webhooks",
        //     description: "إرسال حمولات JSON إلى عناوين URL خارجية عند أحداث التذاكر.",
        //     icon: <Webhook className="h-6 w-6" />,
        //     status: "disconnected",
        //     enabled: false,
        // },
        {
            id: "whatsapp",
            name: "WhatsApp Business",
            description: "ربط واجهة برمجة تطبيقات واتساب للأعمال لدعم العملاء.",
            icon: <MessageSquare className="h-6 w-6" />,
            status: "disconnected",
            enabled: false,
            loading: true,
        },
        {
            id: "messenger",
            name: "Facebook Messenger",
            description: "ربط Facebook Messenger لدعم العملاء عبر صفحة الفيسبوك.",
            icon: <Facebook className="h-6 w-6 text-blue-600" />,
            status: "disconnected",
            enabled: false,
            loading: true,
        },
        {
            id: "telegram",
            name: "Telegram",
            description: "ربط Telegram Bot للتواصل مع العملاء عبر تليجرام.",
            icon: <Send className="h-6 w-6 text-blue-500" />,
            status: "disconnected",
            enabled: false,
            loading: true,
        },
        {
            id: "instagram",
            name: "Instagram Direct",
            description: "ربط Instagram Direct Messages والرد على التعليقات.",
            icon: <Instagram className="h-6 w-6 text-pink-600" />,
            status: "disconnected",
            enabled: false,
            loading: true,
        },
        {
            id: "tiktok",
            name: "TikTok",
            description: "ربط حساب TikTok Business للرد على التعليقات.",
            icon: <Music2 className="h-6 w-6" />,
            status: "disconnected",
            enabled: false,
            loading: true,
        },
    ])

    // Fetch WhatsApp status on mount and when dialog closes
    const fetchWhatsAppStatus = useCallback(async () => {
        try {
            const response = await fetch(`/api/agent/whatsapp/session-status?tenantId=${tenant.id}`)
            const data = await response.json()

            let status: "connected" | "disconnected" | "scanning" = "disconnected"
            if (data.isConnected) {
                status = "connected"
            } else if (data.needsQrScan) {
                status = "scanning"
            }

            setIntegrations(prev => prev.map(int =>
                int.id === "whatsapp"
                    ? { ...int, status, enabled: data.isConnected, loading: false }
                    : int
            ))
        } catch (error) {
            console.error("Failed to fetch WhatsApp status:", error)
            setIntegrations(prev => prev.map(int =>
                int.id === "whatsapp"
                    ? { ...int, loading: false }
                    : int
            ))
        }
    }, [tenant.id])

    // Fetch Messenger status
    const fetchMessengerStatus = useCallback(async () => {
        try {
            const response = await fetch(`/api/messenger/status?tenantId=${tenant.id}`)
            const data = await response.json()

            let status: "connected" | "disconnected" | "configured" = "disconnected"
            if (data.isConfigured && data.isEnabled) {
                status = "connected"
            } else if (data.isConfigured) {
                status = "configured"
            }

            setIntegrations(prev => prev.map(int =>
                int.id === "messenger"
                    ? { ...int, status, enabled: data.isEnabled || false, loading: false }
                    : int
            ))
        } catch (error) {
            console.error("Failed to fetch Messenger status:", error)
            setIntegrations(prev => prev.map(int =>
                int.id === "messenger"
                    ? { ...int, loading: false }
                    : int
            ))
        }
    }, [tenant.id])

    // Fetch Telegram status
    const fetchTelegramStatus = useCallback(async () => {
        try {
            const response = await fetch(`/api/telegram/status?tenantId=${tenant.id}`)
            const data = await response.json()

            let status: "connected" | "disconnected" | "configured" = "disconnected"
            if (data.isConfigured && data.isEnabled) {
                status = "connected"
            } else if (data.isConfigured) {
                status = "configured"
            }

            setIntegrations(prev => prev.map(int =>
                int.id === "telegram"
                    ? { ...int, status, enabled: data.isEnabled || false, loading: false }
                    : int
            ))
        } catch (error) {
            console.error("Failed to fetch Telegram status:", error)
            setIntegrations(prev => prev.map(int =>
                int.id === "telegram"
                    ? { ...int, loading: false }
                    : int
            ))
        }
    }, [tenant.id])

    // Fetch Instagram status
    const fetchInstagramStatus = useCallback(async () => {
        try {
            const response = await fetch(`/api/instagram/status?tenantId=${tenant.id}`)
            const data = await response.json()

            let status: "connected" | "disconnected" | "configured" = "disconnected"
            if (data.isConfigured && data.isEnabled) {
                status = "connected"
            } else if (data.isConfigured) {
                status = "configured"
            }

            setIntegrations(prev => prev.map(int =>
                int.id === "instagram"
                    ? { ...int, status, enabled: data.isEnabled || false, loading: false }
                    : int
            ))
        } catch (error) {
            console.error("Failed to fetch Instagram status:", error)
            setIntegrations(prev => prev.map(int =>
                int.id === "instagram"
                    ? { ...int, loading: false }
                    : int
            ))
        }
    }, [tenant.id])

    // Fetch TikTok status
    const fetchTikTokStatus = useCallback(async () => {
        try {
            const response = await fetch(`/api/tiktok/status?tenantId=${tenant.id}`)
            const data = await response.json()

            let status: "connected" | "disconnected" | "configured" = "disconnected"
            if (data.healthy) {
                status = "connected"
            } else if (data.isConfigured) {
                status = "configured"
            }

            setIntegrations(prev => prev.map(int =>
                int.id === "tiktok"
                    ? { ...int, status, enabled: data.isEnabled || false, loading: false }
                    : int
            ))
        } catch (error) {
            console.error("Failed to fetch TikTok status:", error)
            setIntegrations(prev => prev.map(int =>
                int.id === "tiktok"
                    ? { ...int, loading: false }
                    : int
            ))
        }
    }, [tenant.id])

    useEffect(() => {
        fetchWhatsAppStatus()
        fetchMessengerStatus()
        fetchTelegramStatus()
        fetchInstagramStatus()
        fetchTikTokStatus()
    }, [fetchWhatsAppStatus, fetchMessengerStatus, fetchTelegramStatus, fetchInstagramStatus, fetchTikTokStatus])

    // Refresh status when dialog closes
    const handleWhatsAppDialogChange = (open: boolean) => {
        setWhatsappDialogOpen(open)
        if (!open) {
            fetchWhatsAppStatus()
        }
    }

    const handleMessengerDialogChange = (open: boolean) => {
        setMessengerDialogOpen(open)
        if (!open) {
            fetchMessengerStatus()
        }
    }

    const handleTelegramDialogChange = (open: boolean) => {
        setTelegramDialogOpen(open)
        if (!open) {
            fetchTelegramStatus()
        }
    }

    const handleInstagramDialogChange = (open: boolean) => {
        setInstagramDialogOpen(open)
        if (!open) {
            fetchInstagramStatus()
        }
    }

    const handleTiktokDialogChange = (open: boolean) => {
        setTiktokDialogOpen(open)
        if (!open) {
            fetchTikTokStatus()
        }
    }

    const toggleIntegration = (id: string) => {
        setIntegrations(integrations.map(int =>
            int.id === id ? { ...int, enabled: !int.enabled } : int
        ))
    }

    const handleConfigure = (integrationId: string) => {
        if (integrationId === "whatsapp") {
            setWhatsappDialogOpen(true)
        } else if (integrationId === "messenger") {
            setMessengerDialogOpen(true)
        } else if (integrationId === "telegram") {
            setTelegramDialogOpen(true)
        } else if (integrationId === "instagram") {
            setInstagramDialogOpen(true)
        } else if (integrationId === "tiktok") {
            setTiktokDialogOpen(true)
        }
    }

    const getStatusLabel = (status: string) => {
        switch (status) {
            case "connected": return "متصل"
            case "configured": return "مكون"
            case "disconnected": return "غير متصل"
            case "scanning": return "في انتظار المسح"
            default: return status
        }
    }

    return (
        <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {integrations.map((integration) => (
                    <Card key={integration.id} className={integration.enabled ? "border-primary/50" : ""}>
                        <CardHeader>
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                    <div className="rounded-lg border p-2 bg-muted/50">
                                        {integration.icon}
                                    </div>
                                    <div>
                                        <CardTitle className="text-base">{integration.name}</CardTitle>
                                        <div className="flex items-center gap-2 mt-1">
                                            {integration.loading ? (
                                                <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                                            ) : (
                                                <Badge
                                                    variant={integration.status === "connected" ? "default" : integration.status === "scanning" ? "secondary" : "secondary"}
                                                    className={`text-xs font-normal ${integration.status === "connected" ? "bg-green-500" : ""}`}
                                                >
                                                    {getStatusLabel(integration.status)}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <Switch
                                    checked={integration.enabled}
                                    onCheckedChange={() => toggleIntegration(integration.id)}
                                />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <CardDescription className="min-h-[40px]">
                                {integration.description}
                            </CardDescription>
                        </CardContent>
                        <CardFooter>
                            <Button
                                variant="outline"
                                className="w-full"
                                onClick={() => handleConfigure(integration.id)}
                            >
                                تكوين
                            </Button>
                        </CardFooter>
                    </Card>
                ))}
            </div>

            {/* WhatsApp Config Dialog */}
            <WhatsAppConfigDialog
                open={whatsappDialogOpen}
                onOpenChange={handleWhatsAppDialogChange}
                tenantId={tenant.id}
            />

            {/* Messenger Config Dialog */}
            <MessengerConfigDialog
                open={messengerDialogOpen}
                onOpenChange={handleMessengerDialogChange}
                tenantId={tenant.id}
            />

            {/* Telegram Config Dialog */}
            <TelegramConfigDialog
                open={telegramDialogOpen}
                onOpenChange={handleTelegramDialogChange}
                tenantId={tenant.id}
            />

            {/* Instagram Config Dialog */}
            <InstagramConfigDialog
                open={instagramDialogOpen}
                onOpenChange={handleInstagramDialogChange}
                tenantId={tenant.id}
            />

            {/* TikTok Config Dialog */}
            <TikTokConfigDialog
                open={tiktokDialogOpen}
                onOpenChange={handleTiktokDialogChange}
                tenantId={tenant.id}
            />
        </>
    )
}
