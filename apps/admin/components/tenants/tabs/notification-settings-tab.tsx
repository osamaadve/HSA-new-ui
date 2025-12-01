"use client"

import { useState } from "react"
import { Bell, Mail, MessageSquare, Smartphone } from "lucide-react"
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
    { id: "ticket_created", name: "Ticket Created" },
    { id: "ticket_assigned", name: "Ticket Assigned" },
    { id: "ticket_status_changed", name: "Ticket Status Changed" },
    { id: "ticket_resolved", name: "Ticket Resolved" },
    { id: "new_customer_message", name: "New Customer Message" },
    { id: "sla_breach_warning", name: "SLA Breach Warning" },
    { id: "team_assignment", name: "Team Assignment" },
]

export function NotificationSettingsTab({ tenantId }: NotificationSettingsTabProps) {
    const { toast } = useToast()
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

            if (!response.ok) throw new Error("Failed to save notification settings")

            toast({
                title: "Success",
                description: "Notification settings saved successfully",
                variant: "success",
            })
        } catch (error) {
            console.error("Error saving notification settings:", error)
            toast({
                title: "Error",
                description: "Failed to save notification settings",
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

            if (!response.ok) throw new Error("Failed to send test notification")

            toast({
                title: "Success",
                description: `Test ${channel} notification sent`,
                variant: "success",
            })
        } catch (error) {
            console.error("Error sending test notification:", error)
            toast({
                title: "Error",
                description: `Failed to send test ${channel} notification`,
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
                        <CardTitle>Email Notifications</CardTitle>
                    </div>
                    <CardDescription>
                        Configure email notification settings for this tenant
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="email-enabled">Enable Email Notifications</Label>
                            <p className="text-sm text-muted-foreground">
                                Send notifications via email to users
                            </p>
                        </div>
                        <Switch
                            id="email-enabled"
                            checked={settings.email_enabled}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, email_enabled: checked })
                            }
                        />
                    </div>

                    {settings.email_enabled && (
                        <div className="grid gap-4 pt-4 border-t">
                            <div className="grid gap-2">
                                <Label htmlFor="email-from-name">From Name</Label>
                                <Input
                                    id="email-from-name"
                                    value={settings.email_from_name}
                                    onChange={(e) =>
                                        setSettings({ ...settings, email_from_name: e.target.value })
                                    }
                                    placeholder="Support Team"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email-from-address">From Email Address</Label>
                                <Input
                                    id="email-from-address"
                                    type="email"
                                    value={settings.email_from_address}
                                    onChange={(e) =>
                                        setSettings({ ...settings, email_from_address: e.target.value })
                                    }
                                    placeholder="support@example.com"
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email-reply-to">Reply-To Email</Label>
                                <Input
                                    id="email-reply-to"
                                    type="email"
                                    value={settings.email_reply_to}
                                    onChange={(e) =>
                                        setSettings({ ...settings, email_reply_to: e.target.value })
                                    }
                                    placeholder="support@example.com"
                                />
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTestNotification("email")}
                            >
                                Send Test Email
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
                        <CardTitle>In-App Notifications</CardTitle>
                    </div>
                    <CardDescription>
                        Configure in-app notification preferences
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="in-app-enabled">Enable In-App Notifications</Label>
                            <p className="text-sm text-muted-foreground">
                                Show notifications within the application
                            </p>
                        </div>
                        <Switch
                            id="in-app-enabled"
                            checked={settings.in_app_enabled}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, in_app_enabled: checked })
                            }
                        />
                    </div>

                    {settings.in_app_enabled && (
                        <div className="grid gap-2 pt-4 border-t">
                            <Label htmlFor="retention-days">Notification Retention (days)</Label>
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
                                How long to keep notifications before auto-deletion (7-90 days)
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
                        <CardTitle>Slack Integration</CardTitle>
                    </div>
                    <CardDescription>
                        Send notifications to a Slack channel
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="slack-enabled">Enable Slack Notifications</Label>
                            <p className="text-sm text-muted-foreground">
                                Post notifications to Slack
                            </p>
                        </div>
                        <Switch
                            id="slack-enabled"
                            checked={settings.slack_enabled}
                            onCheckedChange={(checked) =>
                                setSettings({ ...settings, slack_enabled: checked })
                            }
                        />
                    </div>

                    {settings.slack_enabled && (
                        <div className="grid gap-4 pt-4 border-t">
                            <div className="grid gap-2">
                                <Label htmlFor="slack-webhook">Webhook URL</Label>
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
                                    Get this from Slack's Incoming Webhooks app
                                </p>
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="slack-channel">Channel</Label>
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
                                Test Slack Connection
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
                        <CardTitle>Discord Integration</CardTitle>
                    </div>
                    <CardDescription>
                        Send notifications to a Discord channel
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <Label htmlFor="discord-enabled">Enable Discord Notifications</Label>
                            <p className="text-sm text-muted-foreground">
                                Post notifications to Discord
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
                                <Label htmlFor="discord-webhook">Webhook URL</Label>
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
                                    Get this from Discord's channel settings → Integrations → Webhooks
                                </p>
                            </div>

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleTestNotification("discord")}
                                disabled={!settings.discord_webhook_url}
                            >
                                Test Discord Connection
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Event Configuration */}
            <Card>
                <CardHeader>
                    <CardTitle>Notification Events</CardTitle>
                    <CardDescription>
                        Configure which events trigger notifications on each channel
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Event</TableHead>
                                <TableHead className="text-center">Email</TableHead>
                                <TableHead className="text-center">In-App</TableHead>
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
            <div className="flex justify-end gap-2">
                <Button onClick={handleSave} disabled={loading}>
                    {loading ? "Saving..." : "Save Notification Settings"}
                </Button>
            </div>
        </div>
    )
}
