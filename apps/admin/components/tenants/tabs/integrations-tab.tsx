"use client"

import { useState } from "react"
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
import { Slack, Mail, Webhook, MessageSquare } from "lucide-react"
import { WhatsAppConfigDialog } from "@/components/whatsapp/whatsapp-config-dialog"

interface IntegrationsTabProps {
    tenant: Tenant
}

interface Integration {
    id: string
    name: string
    description: string
    icon: React.ReactNode
    status: "connected" | "disconnected" | "configured"
    enabled: boolean
}

export function IntegrationsTab({ tenant }: IntegrationsTabProps) {
    const [whatsappDialogOpen, setWhatsappDialogOpen] = useState(false)
    const [integrations, setIntegrations] = useState<Integration[]>([
        {
            id: "slack",
            name: "Slack",
            description: "تلقي إشعارات التذاكر والرد مباشرة من قنوات سلاك.",
            icon: <Slack className="h-6 w-6" />,
            status: "connected",
            enabled: true,
        },
        {
            id: "email",
            name: "SMTP / البريد الإلكتروني",
            description: "تكوين خوادم البريد الإلكتروني المخصصة لإرسال تحديثات التذاكر.",
            icon: <Mail className="h-6 w-6" />,
            status: "configured",
            enabled: true,
        },
        {
            id: "webhook",
            name: "Webhooks",
            description: "إرسال حمولات JSON إلى عناوين URL خارجية عند أحداث التذاكر.",
            icon: <Webhook className="h-6 w-6" />,
            status: "disconnected",
            enabled: false,
        },
        {
            id: "whatsapp",
            name: "WhatsApp Business",
            description: "ربط واجهة برمجة تطبيقات واتساب للأعمال لدعم العملاء.",
            icon: <MessageSquare className="h-6 w-6" />,
            status: "disconnected",
            enabled: false,
        },
    ])

    const toggleIntegration = (id: string) => {
        setIntegrations(integrations.map(int =>
            int.id === id ? { ...int, enabled: !int.enabled } : int
        ))
    }

    const handleConfigure = (integrationId: string) => {
        if (integrationId === "whatsapp") {
            setWhatsappDialogOpen(true)
        }
        // Add other integration handlers here
    }

    const getStatusLabel = (status: string) => {
        switch (status) {
            case "connected": return "متصل"
            case "configured": return "مكون"
            case "disconnected": return "غير متصل"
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
                                            <Badge
                                                variant={integration.status === "connected" ? "default" : "secondary"}
                                                className="text-xs font-normal"
                                            >
                                                {getStatusLabel(integration.status)}
                                            </Badge>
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
                onOpenChange={setWhatsappDialogOpen}
                tenantId={tenant.id}
            />
        </>
    )
}
