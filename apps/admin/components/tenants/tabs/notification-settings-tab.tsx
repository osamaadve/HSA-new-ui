"use client"

import { useState } from "react"
import { Bell, Mail, MessageSquare, Smartphone } from "lucide-react"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"

interface NotificationSettingsTabProps {
    tenantId: string
}

interface NotificationSettings {
    email_enabled: boolean
    email_from_name: string
    email_from_address: string
    email_reply_to: string
    in_app_enabled: boolean
    in_app_retention_days: number
    slack_enabled: boolean
    slack_webhook_url: string
    slack_channel: string
    discord_enabled: boolean
    discord_webhook_url: string
    events: Record<string, NotificationEventConfig>
}

interface NotificationEventConfig {
    email: boolean
    in_app: boolean
    slack: boolean
    discord: boolean
}

const NOTIFICATION_EVENTS = [
    { id: "ticket_created", name: "تم إنشاء تذكرة" },
    { id: "ticket_assigned", name: "تم تعيين تذكرة" },
    { id: "ticket_status_changed", name: "تغيرت حالة التذكرة" },
    { id: "ticket_resolved", name: "تم حل التذكرة" },
    { id: "new_customer_message", name: "رسالة عميل جديدة" },
    { id: "sla_breach_warning", name: "تحذير انتهاك SLA" },
    { id: "team_assignment", name: "تعيين فريق" },
]

export function NotificationSettingsTab({ tenantId }: NotificationSettingsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.notifications')
    const [loading, setLoading] = useState(false)
    const [settings, setSettings] = useState<NotificationSettings>({
        email_enabled: true,
        email_from_name: "Support Team",
        email_from_address: "support@example.com",
        email_reply_to: "support@example.com",
        in_app_enabled: true,
        in_app_retention_days: 30,
        slack_enabled: false,
        slack_webhook_url: "",
        slack_channel: "#support",
        discord_enabled: false,
        discord_webhook_url: "",
        events: NOTIFICATION_EVENTS.reduce((acc, event) => ({
            ...acc,
            [event.id]: {
                email: true,
                in_app: true,
                slack: false,
                discord: false,
            }
        }), {}),
    })

    const handleSave = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenantId}/notification-settings`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(settings),
            })

            if (!response.ok) throw new Error("فشل في حفظ إعدادات الإشعارات")

            toast({
                title: "تم بنجاح",
                description: "تم حفظ إعدادات الإشعارات بنجاح",
                variant: "success",
            })
        } catch (error) {
            console.error("Error saving notification settings:", error)
            toast({
                title: "خطأ",
                description: "فشل في حفظ إعدادات الإشعارات",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleTestNotification = async (channel: "slack" | "discord" | "email") => {
        try {
            const response = await fetch(`/api/admin/tenants/${tenantId}/notification-settings/test`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ channel }),
            })

            if (!response.ok) throw new Error("فشل في إرسال إشعار الاختبار")

            toast({
                title: "تم بنجاح",
                description: `تم إرسال إشعار اختبار ${channel}`,
                variant: "success",
            })
        } catch (error) {
            console.error("Error sending test notification:", error)
            toast({
                title: "خطأ",
                description: `فشل في إرسال إشعار اختبار ${channel}`,
                variant: "destructive",
            })
        }
    }

    const updateEventConfig = (eventId: string, channel: keyof NotificationEventConfig, value: boolean) => {
        setSettings(prev => ({
            ...prev,
            events: {
                ...prev.events,
                [eventId]: {
                    ...prev.events[eventId],
                    [channel]: value,
                }
            }
        }))
    }

    return (
        <div className="space-y-6">
            {/* Email Notifications */}
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-2">
                        <Mail className="h-5 w-5" />
                        <CardTitle>إشعارات البريد الإلكتروني</CardTitle>
                    </div>
                    <CardDescription>
                        تكوين إعدادات إشعارات البريد الإلكتروني لهذا المستأجر
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="email-enabled">تمكين إشعارات البريد الإلكتروني</Label>
                            <p className="text-sm text-muted-foreground">
                                إرسال الإشعارات عبر البريد الإلكتروني للمستخدمين
                            </p>
                        </div>
                        <Switch
                            id="email-enabled"
                            checked={settings.email_enabled}
                            disabled={!canEdit}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, email_enabled: checked })
                            }
                        />
                    </div>

                    {settings.email_enabled && (
                        <div className="grid gap-4 pt-4 border-t">
                            <div className="grid gap-2">
                                <Label htmlFor="email-from-name">اسم المرسل</Label>
                                <Input
                                    id="email-from-name"
                                    value={settings.email_from_name}
                                    onChange={(e) =>
                                        setSettings({ ...settings, email_from_name: e.target.value })
                                    }
                                    placeholder="فريق الدعم"
                                    disabled={!canEdit}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email-from-address">عنوان بريد المرسل</Label>
                                <Input
                                    id="email-from-address"
                                    type="email"
                                    value={settings.email_from_address}
                                    onChange={(e) =>
                                        setSettings({ ...settings, email_from_address: e.target.value })
                                    }
                                    placeholder="support@example.com"
                                    disabled={!canEdit}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email-reply-to">بريد الرد</Label>
                                <Input
                                    id="email-reply-to"
                                    type="email"
                                    value={settings.email_reply_to}
                                    onChange={(e) =>
                                        setSettings({ ...settings, email_reply_to: e.target.value })
                                    }
                                    placeholder="support@example.com"
                                    disabled={!canEdit}
                                />
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTestNotification("email")}
                            >
                                إرسال بريد اختبار
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* In-App Notifications */}
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-2">
                        <Bell className="h-5 w-5" />
                        <CardTitle>إشعارات داخل التطبيق</CardTitle>
                    </div>
                    <CardDescription>
                        تكوين تفضيلات الإشعارات داخل التطبيق
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="in-app-enabled">تمكين الإشعارات داخل التطبيق</Label>
                            <p className="text-sm text-muted-foreground">
                                إظهار الإشعارات داخل التطبيق
                            </p>
                        </div>
                        <Switch
                            id="in-app-enabled"
                            checked={settings.in_app_enabled}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, in_app_enabled: checked })
                            }
                            disabled={!canEdit}
                        />
                    </div>

                    {settings.in_app_enabled && (
                        <div className="grid gap-2 pt-4 border-t">
                            <Label htmlFor="retention-days">مدة الاحتفاظ بالإشعارات (بالأيام)</Label>
                            <Input
                                id="retention-days"
                                type="number"
                                min="7"
                                max="90"
                                value={settings.in_app_retention_days}
                                onChange={(e) =>
                                    setSettings({
                                        ...settings,
                                        in_app_retention_days: parseInt(e.target.value) || 30,
                                    })
                                }
                            />
                            <p className="text-sm text-muted-foreground">
                                مدة الاحتفاظ بالإشعارات قبل الحذف التلقائي (7-90 يومًا)
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Slack Integration */}
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-2">
                        <MessageSquare className="h-5 w-5" />
                        <CardTitle>ربط Slack</CardTitle>
                    </div>
                    <CardDescription>
                        إرسال الإشعارات إلى قناة Slack
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="slack-enabled">تمكين إشعارات Slack</Label>
                            <p className="text-sm text-muted-foreground">
                                نشر الإشعارات على Slack
                            </p>
                        </div>
                        <Switch
                            id="slack-enabled"
                            checked={settings.slack_enabled}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, slack_enabled: checked })
                            }
                            disabled={!canEdit}
                        />
                    </div>

                    {settings.slack_enabled && (
                        <div className="grid gap-4 pt-4 border-t">
                            <div className="grid gap-2">
                                <Label htmlFor="slack-webhook">رابط Webhook</Label>
                                <Input
                                    id="slack-webhook"
                                    type="url"
                                    value={settings.slack_webhook_url}
                                    onChange={(e) =>
                                        setSettings({ ...settings, slack_webhook_url: e.target.value })
                                    }
                                    placeholder="https://hooks.slack.com/services/..."
                                />
                                <p className="text-sm text-muted-foreground">
                                    احصل على هذا من تطبيق Incoming Webhooks في Slack
                                </p>
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="slack-channel">القناة</Label>
                                <Input
                                    id="slack-channel"
                                    value={settings.slack_channel}
                                    onChange={(e) =>
                                        setSettings({ ...settings, slack_channel: e.target.value })
                                    }
                                    placeholder="#support-tickets"
                                />
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTestNotification("slack")}
                                disabled={!settings.slack_webhook_url}
                            >
                                اختبار اتصال Slack
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Discord Integration */}
            <Card>
                <CardHeader>
                    <div className="flex items-center gap-2">
                        <Smartphone className="h-5 w-5" />
                        <CardTitle>ربط Discord</CardTitle>
                    </div>
                    <CardDescription>
                        إرسال الإشعارات إلى قناة Discord
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="discord-enabled">تمكين إشعارات Discord</Label>
                            <p className="text-sm text-muted-foreground">
                                نشر الإشعارات على Discord
                            </p>
                        </div>
                        <Switch
                            id="discord-enabled"
                            checked={settings.discord_enabled}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, discord_enabled: checked })
                            }
                        />
                    </div>

                    {settings.discord_enabled && (
                        <div className="grid gap-4 pt-4 border-t">
                            <div className="grid gap-2">
                                <Label htmlFor="discord-webhook">رابط Webhook</Label>
                                <Input
                                    id="discord-webhook"
                                    type="url"
                                    value={settings.discord_webhook_url}
                                    onChange={(e) =>
                                        setSettings({ ...settings, discord_webhook_url: e.target.value })
                                    }
                                    placeholder="https://discord.com/api/webhooks/..."
                                />
                                <p className="text-sm text-muted-foreground">
                                    احصل على هذا من إعدادات قناة Discord ← Integrations ← Webhooks
                                </p>
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTestNotification("discord")}
                                disabled={!settings.discord_webhook_url}
                            >
                                اختبار اتصال Discord
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Event Configuration */}
            <Card>
                <CardHeader>
                    <CardTitle>أحداث الإشعارات</CardTitle>
                    <CardDescription>
                        تكوين الأحداث التي تطلق الإشعارات لكل قناة
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>الحدث</TableHead>
                                <TableHead className="text-center">البريد الإلكتروني</TableHead>
                                <TableHead className="text-center">داخل التطبيق</TableHead>
                                <TableHead className="text-center">Slack</TableHead>
                                <TableHead className="text-center">Discord</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {NOTIFICATION_EVENTS.map((event) => (
                                <TableRow key={event.id}>
                                    <TableCell className="font-medium">{event.name}</TableCell>
                                    <TableCell className="text-center">
                                        <Checkbox
                                            checked={settings.events[event.id]?.email ?? false}
                                            onCheckedChange={(checked) =>
                                                updateEventConfig(event.id, "email", checked as boolean)
                                            }
                                            disabled={!settings.email_enabled}
                                        />
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <Checkbox
                                            checked={settings.events[event.id]?.in_app ?? false}
                                            onCheckedChange={(checked) =>
                                                updateEventConfig(event.id, "in_app", checked as boolean)
                                            }
                                            disabled={!settings.in_app_enabled}
                                        />
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <Checkbox
                                            checked={settings.events[event.id]?.slack ?? false}
                                            onCheckedChange={(checked) =>
                                                updateEventConfig(event.id, "slack", checked as boolean)
                                            }
                                            disabled={!settings.slack_enabled}
                                        />
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <Checkbox
                                            checked={settings.events[event.id]?.discord ?? false}
                                            onCheckedChange={(checked) =>
                                                updateEventConfig(event.id, "discord", checked as boolean)
                                            }
                                            disabled={!settings.discord_enabled}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Save Button */}
            {canEdit && (
                <div className="flex justify-end gap-2">
                    <Button onClick={handleSave} disabled={loading}>
                        {loading ? "جاري الحفظ..." : "حفظ إعدادات الإشعارات"}
                    </Button>
                </div>
            )}
        </div>
    )
}
