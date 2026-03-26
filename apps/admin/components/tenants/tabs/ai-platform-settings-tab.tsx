"use client"

import { useState, useEffect, useCallback } from "react"
import { Tenant } from "@/lib/types/tenant"
import { tenantChannelSettingsSchema } from "@/lib/validations/ai-settings"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Loader2,
    MessageSquare,
    Facebook,
    Send,
    Instagram,
    Music2,
    Globe,
    Bot,
    Sparkles,
    Settings2,
    Save,
    RotateCcw,
    AlertCircle,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface AIPlatformSettingsTabProps {
    tenant: Tenant
}

interface ChannelAISettings {
    channelType: string
    displayName: string
    displayNameAr: string
    category: string
    maxMessageLength: number
    preferredResponseStyle: string
    useEmojis: boolean
    emojiFrequency: string
    supportsRichText: boolean
    supportsMarkdown: boolean
    supportsMedia: boolean
    supportsButtons: boolean
    supportsQuickReplies: boolean
    sessionTimeoutMinutes: number
    typingIndicatorEnabled: boolean
    responseDelayMinMs: number
    responseDelayMaxMs: number
    languageDetectionEnabled: boolean
    defaultLanguage: string
    welcomeFlowEnabled: boolean
    maxConsecutiveAiMessages: number
    defaultGreeting: string
    defaultGreetingAr: string
    features: Record<string, boolean>
    // Tenant overrides (merged by RPC)
    responseStyle?: string
    language?: string
    customGreeting?: string
    customGreetingAr?: string
    customPromptAddition?: string
    forbiddenTopics?: string[]
    escalationKeywords?: string[]
    personalityTraits?: Record<string, unknown>
    autoTicketCreation?: boolean
    requireNameBeforeTicket?: boolean
    sendSatisfactionSurvey?: boolean
    rateLimitOverride?: Record<string, number>
    aiEnabled?: boolean
    kbSearchEnabled?: boolean
    ticketFlowEnabled?: boolean
    humanHandoffEnabled?: boolean
}

interface ChannelCard {
    id: string
    name: string
    nameAr: string
    icon: React.ReactNode
    category: "internal" | "social_media"
    aiEnabled: boolean
    loading: boolean
    settings?: ChannelAISettings
}

const CHANNEL_ICONS: Record<string, React.ReactNode> = {
    web: <Globe className="h-6 w-6 text-blue-600" />,
    whatsapp: <MessageSquare className="h-6 w-6 text-green-600" />,
    messenger: <Facebook className="h-6 w-6 text-blue-500" />,
    instagram: <Instagram className="h-6 w-6 text-pink-600" />,
    telegram: <Send className="h-6 w-6 text-blue-400" />,
    tiktok: <Music2 className="h-6 w-6" />,
}

export function AIPlatformSettingsTab({ tenant }: AIPlatformSettingsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.ai_channels_edit')
    const [channels, setChannels] = useState<ChannelCard[]>([
        { id: "web", name: "Web Portal", nameAr: "البوابة الإلكترونية", icon: CHANNEL_ICONS.web, category: "internal", aiEnabled: true, loading: true },
        { id: "whatsapp", name: "WhatsApp", nameAr: "واتساب", icon: CHANNEL_ICONS.whatsapp, category: "social_media", aiEnabled: true, loading: true },
        { id: "messenger", name: "Messenger", nameAr: "ماسنجر", icon: CHANNEL_ICONS.messenger, category: "social_media", aiEnabled: true, loading: true },
        { id: "instagram", name: "Instagram", nameAr: "انستقرام", icon: CHANNEL_ICONS.instagram, category: "social_media", aiEnabled: true, loading: true },
        { id: "telegram", name: "Telegram", nameAr: "تيليجرام", icon: CHANNEL_ICONS.telegram, category: "social_media", aiEnabled: true, loading: true },
        { id: "tiktok", name: "TikTok", nameAr: "تيك توك", icon: CHANNEL_ICONS.tiktok, category: "social_media", aiEnabled: true, loading: true },
    ])

    const [selectedChannel, setSelectedChannel] = useState<string | null>(null)
    const [editSettings, setEditSettings] = useState<Partial<ChannelAISettings> | null>(null)
    const [dialogOpen, setDialogOpen] = useState(false)
    const [saving, setSaving] = useState(false)

    // Fetch all AI settings for tenant
    const fetchAISettings = useCallback(async () => {
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-settings`)
            if (!response.ok) throw new Error("Failed to fetch AI settings")
            
            const data = await response.json()
            const settingsArray: ChannelAISettings[] = data.settings || []

            setChannels(prev => prev.map(channel => {
                const settings = settingsArray.find(s => s.channelType === channel.id)
                return {
                    ...channel,
                    loading: false,
                    aiEnabled: settings?.aiEnabled ?? true,
                    settings,
                }
            }))
        } catch (error) {
            console.error("Failed to fetch AI settings:", error)
            setChannels(prev => prev.map(ch => ({ ...ch, loading: false })))
            toast({
                title: "خطأ",
                description: "فشل في تحميل إعدادات الذكاء الاصطناعي",
                variant: "destructive",
            })
        }
    }, [tenant.id, toast])

    useEffect(() => {
        fetchAISettings()
    }, [fetchAISettings])

    const handleOpenSettings = (channelId: string) => {
        const channel = channels.find(c => c.id === channelId)
        if (channel) {
            setSelectedChannel(channelId)
            setEditSettings(channel.settings ? { ...channel.settings } : {
                channelType: channelId,
                responseStyle: "adaptive",
                emojiFrequency: channel.category === "social_media" ? "minimal" : "none",
                autoTicketCreation: true,
                requireNameBeforeTicket: false,
                sendSatisfactionSurvey: false,
                responseDelayMinMs: 0,
                responseDelayMaxMs: 0,
                aiEnabled: true,
                kbSearchEnabled: true,
                ticketFlowEnabled: true,
                humanHandoffEnabled: true,
            })
            setDialogOpen(true)
        }
    }

    const handleToggleAI = async (channelId: string, enabled: boolean) => {
        // Optimistic update
        setChannels(prev => prev.map(ch =>
            ch.id === channelId ? { ...ch, aiEnabled: enabled } : ch
        ))

        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-settings/${channelId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ aiEnabled: enabled }),
            })

            if (!response.ok) throw new Error("Failed to update")

            toast({
                title: enabled ? "تم التفعيل" : "تم الإيقاف",
                description: `تم ${enabled ? "تفعيل" : "إيقاف"} الذكاء الاصطناعي للقناة`,
            })
        } catch {
            // Revert on error
            setChannels(prev => prev.map(ch =>
                ch.id === channelId ? { ...ch, aiEnabled: !enabled } : ch
            ))
            toast({
                title: "خطأ",
                description: "فشل في تحديث الإعدادات",
                variant: "destructive",
            })
        }
    }

    const handleSaveSettings = async () => {
        if (!selectedChannel || !editSettings) return

        // Validate with zod before sending
        const validation = tenantChannelSettingsSchema.safeParse(editSettings)
        if (!validation.success) {
            const firstError = validation.error.errors[0]
            toast({
                title: "خطأ في التحقق",
                description: `${firstError.path.join('.')}: ${firstError.message}`,
                variant: "destructive",
            })
            return
        }

        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-settings/${selectedChannel}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(editSettings),
            })

            if (!response.ok) throw new Error("Failed to save")

            const result = await response.json()

            // Update local state
            setChannels(prev => prev.map(ch =>
                ch.id === selectedChannel
                    ? { ...ch, settings: result.settings, aiEnabled: result.settings?.aiEnabled ?? true }
                    : ch
            ))

            toast({
                title: "تم الحفظ",
                description: "تم حفظ إعدادات الذكاء الاصطناعي بنجاح",
            })

            setDialogOpen(false)
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في حفظ الإعدادات",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleResetToDefaults = () => {
        if (!selectedChannel) return

        const channel = channels.find(c => c.id === selectedChannel)
        if (channel) {
            setEditSettings({
                channelType: selectedChannel,
                responseStyle: undefined,
                emojiFrequency: undefined,
                customGreeting: undefined,
                customGreetingAr: undefined,
                customPromptAddition: undefined,
                forbiddenTopics: [],
                escalationKeywords: [],
                autoTicketCreation: true,
                requireNameBeforeTicket: false,
                sendSatisfactionSurvey: false,
                responseDelayMinMs: 0,
                responseDelayMaxMs: 0,
                aiEnabled: true,
                kbSearchEnabled: true,
                ticketFlowEnabled: true,
                humanHandoffEnabled: true,
            })
        }
    }

    const getCategoryLabel = (category: string) => {
        return category === "internal" ? "داخلي" : "وسائل التواصل"
    }

    const getResponseStyleLabel = (style: string) => {
        switch (style) {
            case "concise": return "مختصر"
            case "detailed": return "مفصل"
            case "adaptive": return "تكيفي"
            default: return style
        }
    }

    const getEmojiLabel = (freq: string) => {
        switch (freq) {
            case "none": return "بدون"
            case "minimal": return "قليل"
            case "moderate": return "متوسط"
            case "frequent": return "كثير"
            default: return freq
        }
    }

    const selectedChannelData = channels.find(c => c.id === selectedChannel)

    return (
        <>
            <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-gradient-to-br from-purple-500 to-blue-500">
                            <Bot className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <h2 className="text-lg font-semibold">إعدادات الذكاء الاصطناعي للمنصات</h2>
                            <p className="text-sm text-muted-foreground">
                                تخصيص سلوك الذكاء الاصطناعي لكل قناة تواصل
                            </p>
                        </div>
                    </div>
                </div>

                {/* Channel Cards Grid */}
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {channels.map((channel) => (
                        <Card
                            key={channel.id}
                            className={`transition-all ${channel.aiEnabled ? "border-primary/50 shadow-sm" : "opacity-75"}`}
                        >
                            <CardHeader>
                                <div className="flex items-start justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="rounded-lg border p-2 bg-muted/50">
                                            {channel.icon}
                                        </div>
                                        <div>
                                            <CardTitle className="text-base">{channel.name}</CardTitle>
                                            <div className="flex items-center gap-2 mt-1">
                                                {channel.loading ? (
                                                    <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />
                                                ) : (
                                                    <>
                                                        <Badge
                                                            variant="secondary"
                                                            className="text-xs font-normal"
                                                        >
                                                            {getCategoryLabel(channel.category)}
                                                        </Badge>
                                                        {channel.aiEnabled ? (
                                                            <Badge className="text-xs font-normal bg-green-500">
                                                                <Sparkles className="h-3 w-3 mr-1" />
                                                                AI نشط
                                                            </Badge>
                                                        ) : (
                                                            <Badge variant="secondary" className="text-xs font-normal">
                                                                AI متوقف
                                                            </Badge>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                    <Switch
                                        checked={channel.aiEnabled}
                                        onCheckedChange={(checked) => handleToggleAI(channel.id, checked)}
                                        disabled={channel.loading || !canEdit}
                                    />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <CardDescription className="min-h-[60px]">
                                    {channel.settings ? (
                                        <div className="space-y-1 text-xs">
                                            <div className="flex justify-between">
                                                <span>نمط الرد:</span>
                                                <span className="font-medium">
                                                    {getResponseStyleLabel(channel.settings.responseStyle || channel.settings.preferredResponseStyle)}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>الإيموجي:</span>
                                                <span className="font-medium">
                                                    {getEmojiLabel(channel.settings.emojiFrequency)}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>الحد الأقصى:</span>
                                                <span className="font-medium">
                                                    {channel.settings.maxMessageLength} حرف
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground">
                                            تخصيص إعدادات الذكاء الاصطناعي لهذه القناة
                                        </span>
                                    )}
                                </CardDescription>
                            </CardContent>
                            <CardFooter>
                                <Button
                                    variant="outline"
                                    className="w-full"
                                    onClick={() => handleOpenSettings(channel.id)}
                                    disabled={channel.loading || !canEdit}
                                >
                                    <Settings2 className="h-4 w-4 mr-2" />
                                    {canEdit ? "تخصيص" : "عرض"}
                                </Button>
                            </CardFooter>
                        </Card>
                    ))}
                </div>
            </div>

            {/* Settings Dialog */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {selectedChannelData?.icon}
                            إعدادات AI - {selectedChannelData?.name}
                        </DialogTitle>
                        <DialogDescription>
                            تخصيص سلوك الذكاء الاصطناعي لقناة {selectedChannelData?.nameAr}
                        </DialogDescription>
                    </DialogHeader>

                    {editSettings && (
                        <Tabs defaultValue="behavior" className="w-full">
                            <TabsList className="grid w-full grid-cols-4">
                                <TabsTrigger value="behavior">السلوك</TabsTrigger>
                                <TabsTrigger value="greetings">الترحيب</TabsTrigger>
                                <TabsTrigger value="automation">الأتمتة</TabsTrigger>
                                <TabsTrigger value="advanced">متقدم</TabsTrigger>
                            </TabsList>

                            {/* Behavior Tab */}
                            <TabsContent value="behavior" className="space-y-4 mt-4">
                                <div className="grid gap-4">
                                    <div className="grid gap-2">
                                        <Label>نمط الرد</Label>
                                        <Select
                                            value={editSettings.responseStyle || "adaptive"}
                                            onValueChange={(value) => setEditSettings({ ...editSettings, responseStyle: value })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="concise">مختصر - ردود قصيرة ومباشرة</SelectItem>
                                                <SelectItem value="detailed">مفصل - ردود شاملة ومفصلة</SelectItem>
                                                <SelectItem value="adaptive">تكيفي - حسب سياق المحادثة</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>استخدام الإيموجي</Label>
                                        <Select
                                            value={editSettings.emojiFrequency || "minimal"}
                                            onValueChange={(value) => setEditSettings({
                                                ...editSettings,
                                                emojiFrequency: value,
                                                useEmojis: value !== "none",
                                            })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">بدون إيموجي</SelectItem>
                                                <SelectItem value="minimal">قليل 👋</SelectItem>
                                                <SelectItem value="moderate">متوسط 😊✨</SelectItem>
                                                <SelectItem value="frequent">كثير 🎉🔥💪</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>أقصى طول رسالة (حرف)</Label>
                                        <Input
                                            type="number"
                                            min={100}
                                            max={10000}
                                            placeholder={String(editSettings.maxMessageLength || 4096)}
                                            value={editSettings.maxMessageLength ?? ""}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                maxMessageLength: parseInt(e.target.value) || undefined
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            الافتراضي: {editSettings.maxMessageLength || 4096} حرف
                                        </p>
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>أقصى رسائل AI متتالية</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={20}
                                            placeholder={String(editSettings.maxConsecutiveAiMessages || 3)}
                                            value={editSettings.maxConsecutiveAiMessages ?? ""}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                maxConsecutiveAiMessages: parseInt(e.target.value) || undefined
                                            })}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>اللغة</Label>
                                        <Select
                                            value={editSettings.language || editSettings.defaultLanguage || "ar"}
                                            onValueChange={(value) => setEditSettings({ ...editSettings, language: value })}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="ar">العربية</SelectItem>
                                                <SelectItem value="en">English</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>تأخير الرد الأدنى (مللي ثانية)</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            max={5000}
                                            step={100}
                                            value={editSettings.responseDelayMinMs || 0}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                responseDelayMinMs: parseInt(e.target.value) || 0
                                            })}
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>تأخير الرد الأقصى (مللي ثانية)</Label>
                                        <Input
                                            type="number"
                                            min={0}
                                            max={5000}
                                            step={100}
                                            value={editSettings.responseDelayMaxMs || 0}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                responseDelayMaxMs: parseInt(e.target.value) || 0
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            تأخير عشوائي بين الأدنى والأقصى لجعله أكثر طبيعية
                                        </p>
                                    </div>
                                </div>
                            </TabsContent>

                            {/* Greetings Tab */}
                            <TabsContent value="greetings" className="space-y-4 mt-4">
                                <div className="grid gap-4">
                                    <div className="grid gap-2">
                                        <Label>رسالة الترحيب (عربي)</Label>
                                        <Textarea
                                            placeholder="أهلاً! كيف يمكنني مساعدتك اليوم؟"
                                            value={editSettings.customGreetingAr || ""}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                customGreetingAr: e.target.value
                                            })}
                                            dir="rtl"
                                        />
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>رسالة الترحيب (إنجليزي)</Label>
                                        <Textarea
                                            placeholder="Hello! How can I help you today?"
                                            value={editSettings.customGreeting || ""}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                customGreeting: e.target.value
                                            })}
                                            dir="ltr"
                                        />
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>إضافة مخصصة للـ Prompt</Label>
                                        <Textarea
                                            placeholder="تعليمات إضافية للذكاء الاصطناعي..."
                                            value={editSettings.customPromptAddition || ""}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                customPromptAddition: e.target.value
                                            })}
                                            rows={4}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            سيتم إضافة هذا النص إلى تعليمات النظام الأساسية
                                        </p>
                                    </div>
                                </div>
                            </TabsContent>

                            {/* Automation Tab */}
                            <TabsContent value="automation" className="space-y-4 mt-4">
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>إنشاء تذاكر تلقائي</Label>
                                            <p className="text-xs text-muted-foreground">
                                                إنشاء تذكرة دعم عند اكتشاف مشكلة
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.autoTicketCreation ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                autoTicketCreation: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>طلب الاسم قبل التذكرة</Label>
                                            <p className="text-xs text-muted-foreground">
                                                طلب اسم العميل قبل إنشاء التذكرة
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.requireNameBeforeTicket ?? false}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                requireNameBeforeTicket: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>استبيان الرضا</Label>
                                            <p className="text-xs text-muted-foreground">
                                                إرسال استبيان رضا بعد حل المشكلة
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.sendSatisfactionSurvey ?? false}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                sendSatisfactionSurvey: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>تدفق التذاكر</Label>
                                            <p className="text-xs text-muted-foreground">
                                                تمكين تدفق إنشاء ومتابعة التذاكر
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.ticketFlowEnabled ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                ticketFlowEnabled: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>البحث في قاعدة المعرفة</Label>
                                            <p className="text-xs text-muted-foreground">
                                                تمكين البحث التلقائي في قاعدة المعرفة
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.kbSearchEnabled ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                kbSearchEnabled: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>التحويل للدعم البشري</Label>
                                            <p className="text-xs text-muted-foreground">
                                                تمكين خيار التحويل لموظف دعم بشري
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.humanHandoffEnabled ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                humanHandoffEnabled: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>مؤشر الكتابة</Label>
                                            <p className="text-xs text-muted-foreground">
                                                إظهار مؤشر &quot;يكتب...&quot; أثناء إعداد الرد
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.typingIndicatorEnabled ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                typingIndicatorEnabled: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>تدفق الترحيب</Label>
                                            <p className="text-xs text-muted-foreground">
                                                إرسال رسالة ترحيب تلقائية للجلسات الجديدة
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.welcomeFlowEnabled ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                welcomeFlowEnabled: checked
                                            })}
                                        />
                                    </div>

                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label>كشف اللغة</Label>
                                            <p className="text-xs text-muted-foreground">
                                                اكتشاف لغة العميل تلقائياً والرد بنفس اللغة
                                            </p>
                                        </div>
                                        <Switch
                                            checked={editSettings.languageDetectionEnabled ?? true}
                                            onCheckedChange={(checked) => setEditSettings({
                                                ...editSettings,
                                                languageDetectionEnabled: checked
                                            })}
                                        />
                                    </div>

                                    <div className="grid gap-2 rounded-lg border p-4">
                                        <Label>مهلة انتهاء الجلسة (دقائق)</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={1440}
                                            placeholder={String(editSettings.sessionTimeoutMinutes || 30)}
                                            value={editSettings.sessionTimeoutMinutes ?? ""}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                sessionTimeoutMinutes: e.target.value ? parseInt(e.target.value) : undefined
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            اتركه فارغًا لاستخدام الإعداد الافتراضي ({editSettings.sessionTimeoutMinutes || 30} دقيقة)
                                        </p>
                                    </div>
                                </div>
                            </TabsContent>

                            {/* Advanced Tab */}
                            <TabsContent value="advanced" className="space-y-4 mt-4">
                                <div className="grid gap-4">
                                    <div className="grid gap-2">
                                        <Label>كلمات التصعيد</Label>
                                        <Textarea
                                            placeholder="غاضب، مستاء، شكوى، مدير..."
                                            value={(editSettings.escalationKeywords || []).join(", ")}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                escalationKeywords: e.target.value
                                                    .split(",")
                                                    .map(s => s.trim())
                                                    .filter(Boolean)
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            كلمات تؤدي للتصعيد التلقائي (مفصولة بفاصلة)
                                        </p>
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>مواضيع محظورة</Label>
                                        <Textarea
                                            placeholder="سياسة، دين، موضوعات حساسة..."
                                            value={(editSettings.forbiddenTopics || []).join(", ")}
                                            onChange={(e) => setEditSettings({
                                                ...editSettings,
                                                forbiddenTopics: e.target.value
                                                    .split(",")
                                                    .map(s => s.trim())
                                                    .filter(Boolean)
                                            })}
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            مواضيع لا يجب على AI مناقشتها (مفصولة بفاصلة)
                                        </p>
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>سمات الشخصية (JSON)</Label>
                                        <Textarea
                                            placeholder='{"formality": "casual", "humor": false, "empathy": "high"}'
                                            value={editSettings.personalityTraits ? JSON.stringify(editSettings.personalityTraits, null, 2) : ""}
                                            onChange={(e) => {
                                                const val = e.target.value.trim()
                                                if (!val) {
                                                    setEditSettings({ ...editSettings, personalityTraits: undefined })
                                                    return
                                                }
                                                try {
                                                    const parsed = JSON.parse(val)
                                                    setEditSettings({ ...editSettings, personalityTraits: parsed })
                                                } catch {
                                                    // Let user keep typing — only update state when valid JSON
                                                }
                                            }}
                                            rows={3}
                                            dir="ltr"
                                            className="font-mono text-xs"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            تخصيص شخصية الذكاء الاصطناعي — مثال: formality, humor, empathy
                                        </p>
                                    </div>

                                    <div className="grid gap-2">
                                        <Label>تجاوز حد المعدل (JSON)</Label>
                                        <Textarea
                                            placeholder='{"messages_per_minute": 10, "messages_per_hour": 100}'
                                            value={editSettings.rateLimitOverride ? JSON.stringify(editSettings.rateLimitOverride, null, 2) : ""}
                                            onChange={(e) => {
                                                const val = e.target.value.trim()
                                                if (!val) {
                                                    setEditSettings({ ...editSettings, rateLimitOverride: undefined })
                                                    return
                                                }
                                                try {
                                                    const parsed = JSON.parse(val)
                                                    setEditSettings({ ...editSettings, rateLimitOverride: parsed })
                                                } catch {
                                                    // Let user keep typing
                                                }
                                            }}
                                            rows={2}
                                            dir="ltr"
                                            className="font-mono text-xs"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            تجاوز حدود المعدل لهذه القناة فقط (اختياري)
                                        </p>
                                    </div>

                                    <div className="rounded-lg border p-4 bg-amber-50 dark:bg-amber-950/20">
                                        <div className="flex gap-2">
                                            <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                                            <div className="space-y-1">
                                                <p className="text-sm font-medium text-amber-800 dark:text-amber-200">
                                                    إعدادات متقدمة
                                                </p>
                                                <p className="text-xs text-amber-700 dark:text-amber-300">
                                                    هذه الإعدادات تؤثر على سلوك الذكاء الاصطناعي بشكل مباشر.
                                                    تأكد من اختبار التغييرات قبل تطبيقها على الإنتاج.
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </TabsContent>
                        </Tabs>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            variant="outline"
                            onClick={handleResetToDefaults}
                            disabled={saving}
                        >
                            <RotateCcw className="h-4 w-4 mr-2" />
                            إعادة للافتراضي
                        </Button>
                        <Button onClick={handleSaveSettings} disabled={saving}>
                            {saving ? (
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4 mr-2" />
                            )}
                            حفظ الإعدادات
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
