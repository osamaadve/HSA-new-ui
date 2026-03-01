"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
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
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import {
    Loader2,
    Save,
    Zap,
    Crown,
    Star,
    Sparkles,
    Gift,
    MessageSquare,
    Globe,
    Settings2,
    Shield,
    Brain,
    Server,
    CheckCircle2,
    XCircle,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

// Types
interface SubscriptionTier {
    tier: string
    messages_per_day: number | null
    messages_per_month: number | null
    ai_tokens_per_month: number | null
    messages_per_minute: number
    messages_per_hour: number
    cooldown_after_limit_seconds: number
    contact_messages_per_day: number
    primary_ai_provider: string
    fallback_enabled: boolean
    model_temperature: number
    max_response_tokens: number
    max_input_message_length: number
    max_history_messages: number
    max_context_chars: number
    max_messages_per_session: number
    enable_conversation_state: boolean
    enable_multi_problem_detection: boolean
    enable_problem_refinement: boolean
    enable_entity_extraction: boolean
    enable_intent_classification: boolean
    enable_few_shot_learning: boolean
    enable_smart_context: boolean
    enable_duplicate_detection: boolean
    enable_structured_output: boolean
    enable_civil_services: boolean
    enable_conversation_summary: boolean
    enable_customer_profile: boolean
    enable_business_hours_context: boolean
    enable_knowledge_base: boolean
    enable_ticket_creation: boolean
    enable_human_handoff: boolean
    allowed_channels: string[]
    max_channels: number
    content_filter_level: string
    auto_escalate_after_turns: number | null
    escalate_on_negative_sentiment: boolean
}

interface AIProvider {
    provider: string
    isEnabled: boolean
    isDefaultFallback: boolean
    apiBaseUrl: string | null
    defaultModel: string
    availableModels: string[]
    maxTokensLimit: number
    supportsStreaming: boolean
    supportsEmbeddings: boolean
    rateLimitRpm: number | null
    rateLimitTpd: number | null
}

interface ChannelDefault {
    channel_type: string
    display_name: string
    display_name_ar: string
    category: string
    max_message_length: number
    supports_rich_text: boolean
    supports_markdown: boolean
    supports_media: boolean
    supports_buttons: boolean
    supports_quick_replies: boolean
    response_style: string
    emoji_frequency: string
    use_emojis: boolean
    default_greeting: string | null
    default_greeting_ar: string | null
    auto_ticket_creation: boolean
    require_name_before_ticket: boolean
    send_satisfaction_survey: boolean
    session_timeout_minutes: number
    response_delay_min_ms: number
    response_delay_max_ms: number
    ai_enabled: boolean
    kb_search_enabled: boolean
    ticket_flow_enabled: boolean
    human_handoff_enabled: boolean
}

const TIER_ICONS: Record<string, React.ReactNode> = {
    free: <Gift className="h-5 w-5" />,
    basic: <Star className="h-5 w-5" />,
    pro: <Sparkles className="h-5 w-5" />,
    enterprise: <Crown className="h-5 w-5" />,
}

const TIER_COLORS: Record<string, string> = {
    free: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    basic: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    pro: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    enterprise: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
}

const CHANNEL_ICONS: Record<string, React.ReactNode> = {
    web: <Globe className="h-5 w-5" />,
    whatsapp: <MessageSquare className="h-5 w-5 text-green-500" />,
    messenger: <MessageSquare className="h-5 w-5 text-blue-500" />,
    instagram: <MessageSquare className="h-5 w-5 text-pink-500" />,
    telegram: <MessageSquare className="h-5 w-5 text-sky-500" />,
    tiktok: <MessageSquare className="h-5 w-5 text-black dark:text-white" />,
}

export default function AISettingsPage() {
    const { toast } = useToast()
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [tiers, setTiers] = useState<SubscriptionTier[]>([])
    const [channels, setChannels] = useState<ChannelDefault[]>([])
    const [providers, setProviders] = useState<AIProvider[]>([])
    const [selectedTier, setSelectedTier] = useState<SubscriptionTier | null>(null)
    const [selectedChannel, setSelectedChannel] = useState<ChannelDefault | null>(null)
    const [editTier, setEditTier] = useState<Partial<SubscriptionTier>>({})
    const [editChannel, setEditChannel] = useState<Partial<ChannelDefault>>({})

    const fetchData = useCallback(async () => {
        try {
            setLoading(true)
            const [tiersRes, channelsRes, providersRes] = await Promise.all([
                fetch("/api/admin/ai-settings/subscription-tiers"),
                fetch("/api/admin/ai-settings/channel-defaults"),
                fetch("/api/admin/ai-settings/providers"),
            ])

            if (tiersRes.ok) {
                const data = await tiersRes.json()
                setTiers(data.tiers || [])
            }

            if (channelsRes.ok) {
                const data = await channelsRes.json()
                setChannels(data.channels || [])
            }

            if (providersRes.ok) {
                const data = await providersRes.json()
                setProviders(data.providers || [])
            }
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحميل الإعدادات",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }, [toast])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    const handleSaveTier = async () => {
        if (!selectedTier || Object.keys(editTier).length === 0) return

        setSaving(true)
        try {
            const response = await fetch(
                `/api/admin/ai-settings/subscription-tiers/${selectedTier.tier}`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(editTier),
                }
            )

            if (!response.ok) throw new Error("Failed to save")

            toast({
                title: "تم الحفظ",
                description: `تم حفظ إعدادات باقة ${selectedTier.tier}`,
            })

            setSelectedTier(null)
            setEditTier({})
            await fetchData()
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

    const handleSaveChannel = async () => {
        if (!selectedChannel || Object.keys(editChannel).length === 0) return

        setSaving(true)
        try {
            const response = await fetch(
                `/api/admin/ai-settings/channel-defaults/${selectedChannel.channel_type}`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(editChannel),
                }
            )

            if (!response.ok) throw new Error("Failed to save")

            toast({
                title: "تم الحفظ",
                description: `تم حفظ إعدادات قناة ${selectedChannel.display_name}`,
            })

            setSelectedChannel(null)
            setEditChannel({})
            await fetchData()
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

    if (loading) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <div className="container mx-auto py-6 space-y-6">
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600">
                    <Zap className="h-6 w-6 text-white" />
                </div>
                <div>
                    <h1 className="text-2xl font-bold">إعدادات الذكاء الاصطناعي</h1>
                    <p className="text-muted-foreground">
                        إدارة الإعدادات الافتراضية للباقات والقنوات
                    </p>
                </div>
            </div>

            <Tabs defaultValue="tiers" className="space-y-6">
                <TabsList>
                    <TabsTrigger value="tiers" className="gap-2">
                        <Crown className="h-4 w-4" />
                        باقات الاشتراك
                    </TabsTrigger>
                    <TabsTrigger value="channels" className="gap-2">
                        <Globe className="h-4 w-4" />
                        قنوات التواصل
                    </TabsTrigger>
                    <TabsTrigger value="providers" className="gap-2">
                        <Server className="h-4 w-4" />
                        مزودي AI
                    </TabsTrigger>
                </TabsList>

                {/* Subscription Tiers Tab */}
                <TabsContent value="tiers" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>إعدادات باقات الاشتراك</CardTitle>
                            <CardDescription>
                                تحديد الحدود والميزات الافتراضية لكل مستوى اشتراك
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                                {tiers.map((tier) => (
                                    <Card
                                        key={tier.tier}
                                        className="cursor-pointer hover:border-primary transition-colors"
                                        onClick={() => {
                                            setSelectedTier(tier)
                                            setEditTier({})
                                        }}
                                    >
                                        <CardHeader className="pb-2">
                                            <div className="flex items-center justify-between">
                                                <Badge className={TIER_COLORS[tier.tier]}>
                                                    {TIER_ICONS[tier.tier]}
                                                    <span className="mr-1 capitalize">{tier.tier}</span>
                                                </Badge>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">رسائل/يوم</span>
                                                <span className="font-medium">
                                                    {tier.messages_per_day ?? "∞"}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">رسائل/شهر</span>
                                                <span className="font-medium">
                                                    {tier.messages_per_month?.toLocaleString() ?? "∞"}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">القنوات</span>
                                                <span className="font-medium">{tier.max_channels}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">المزود</span>
                                                <span className="font-medium capitalize">
                                                    {tier.primary_ai_provider}
                                                </span>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Channel Defaults Tab */}
                <TabsContent value="channels" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>إعدادات قنوات التواصل</CardTitle>
                            <CardDescription>
                                تحديد السلوك الافتراضي للذكاء الاصطناعي في كل قناة
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                                {channels.map((channel) => (
                                    <Card
                                        key={channel.channel_type}
                                        className="cursor-pointer hover:border-primary transition-colors"
                                        onClick={() => {
                                            setSelectedChannel(channel)
                                            setEditChannel({})
                                        }}
                                    >
                                        <CardHeader className="pb-2">
                                            <div className="flex items-center gap-2">
                                                {CHANNEL_ICONS[channel.channel_type]}
                                                <div>
                                                    <CardTitle className="text-base">
                                                        {channel.display_name}
                                                    </CardTitle>
                                                    <CardDescription>
                                                        {channel.display_name_ar}
                                                    </CardDescription>
                                                </div>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">الأسلوب</span>
                                                <span className="font-medium capitalize">
                                                    {channel.response_style}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">الإيموجي</span>
                                                <span className="font-medium">
                                                    {channel.use_emojis ? "نعم" : "لا"}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">AI</span>
                                                <Badge variant={channel.ai_enabled ? "default" : "secondary"}>
                                                    {channel.ai_enabled ? "مفعل" : "معطل"}
                                                </Badge>
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* AI Providers Tab */}
                <TabsContent value="providers" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>مزودي الذكاء الاصطناعي</CardTitle>
                            <CardDescription>
                                عرض مزودي AI المتاحين على المنصة
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4 md:grid-cols-2">
                                {providers.map((provider) => (
                                    <Card key={provider.provider}>
                                        <CardHeader className="pb-3">
                                            <div className="flex items-center justify-between">
                                                <CardTitle className="text-base capitalize">
                                                    {provider.provider}
                                                </CardTitle>
                                                <div className="flex items-center gap-2">
                                                    {provider.isEnabled ? (
                                                        <Badge className="bg-green-100 text-green-800">
                                                            <CheckCircle2 className="h-3 w-3 mr-1" />
                                                            مفعل
                                                        </Badge>
                                                    ) : (
                                                        <Badge variant="secondary">
                                                            <XCircle className="h-3 w-3 mr-1" />
                                                            معطل
                                                        </Badge>
                                                    )}
                                                    {provider.isDefaultFallback && (
                                                        <Badge variant="outline">احتياطي</Badge>
                                                    )}
                                                </div>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">النموذج الافتراضي</span>
                                                <span className="font-medium font-mono text-xs">
                                                    {provider.defaultModel}
                                                </span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">حد التوكن</span>
                                                <span className="font-medium">
                                                    {provider.maxTokensLimit?.toLocaleString() ?? 'N/A'}
                                                </span>
                                            </div>
                                            <div className="flex gap-2 mt-2">
                                                {provider.supportsStreaming && (
                                                    <Badge variant="outline" className="text-xs">Streaming</Badge>
                                                )}
                                                {provider.supportsEmbeddings && (
                                                    <Badge variant="outline" className="text-xs">Embeddings</Badge>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Tier Edit Dialog */}
            <Dialog open={!!selectedTier} onOpenChange={() => setSelectedTier(null)}>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {selectedTier && TIER_ICONS[selectedTier.tier]}
                            تعديل باقة {selectedTier?.tier}
                        </DialogTitle>
                        <DialogDescription>
                            تعديل الحدود والميزات الافتراضية لهذه الباقة
                        </DialogDescription>
                    </DialogHeader>

                    {selectedTier && (
                        <div className="space-y-6 py-4">
                            {/* Quotas */}
                            <div className="space-y-4">
                                <h4 className="font-medium flex items-center gap-2">
                                    <MessageSquare className="h-4 w-4" />
                                    حدود الاستخدام
                                </h4>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label>رسائل يومية</Label>
                                        <Input
                                            type="number"
                                            placeholder="غير محدود"
                                            defaultValue={selectedTier.messages_per_day ?? ""}
                                            onChange={(e) =>
                                                setEditTier((prev) => ({
                                                    ...prev,
                                                    messages_per_day: e.target.value
                                                        ? parseInt(e.target.value)
                                                        : null,
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>رسائل شهرية</Label>
                                        <Input
                                            type="number"
                                            placeholder="غير محدود"
                                            defaultValue={selectedTier.messages_per_month ?? ""}
                                            onChange={(e) =>
                                                setEditTier((prev) => ({
                                                    ...prev,
                                                    messages_per_month: e.target.value
                                                        ? parseInt(e.target.value)
                                                        : null,
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>رسائل في الدقيقة</Label>
                                        <Input
                                            type="number"
                                            defaultValue={selectedTier.messages_per_minute}
                                            onChange={(e) =>
                                                setEditTier((prev) => ({
                                                    ...prev,
                                                    messages_per_minute: parseInt(e.target.value),
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>أقصى عدد قنوات</Label>
                                        <Input
                                            type="number"
                                            defaultValue={selectedTier.max_channels}
                                            onChange={(e) =>
                                                setEditTier((prev) => ({
                                                    ...prev,
                                                    max_channels: parseInt(e.target.value),
                                                }))
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Model Settings */}
                            <div className="space-y-4">
                                <h4 className="font-medium flex items-center gap-2">
                                    <Settings2 className="h-4 w-4" />
                                    إعدادات النموذج
                                </h4>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label>مزود AI الأساسي</Label>
                                        <Select
                                            defaultValue={selectedTier.primary_ai_provider}
                                            onValueChange={(v) =>
                                                setEditTier((prev) => ({
                                                    ...prev,
                                                    primary_ai_provider: v,
                                                }))
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="groq">Groq</SelectItem>
                                                <SelectItem value="gemini">Gemini</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>مستوى تصفية المحتوى</Label>
                                        <Select
                                            defaultValue={selectedTier.content_filter_level}
                                            onValueChange={(v) =>
                                                setEditTier((prev) => ({
                                                    ...prev,
                                                    content_filter_level: v,
                                                }))
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="off">إيقاف</SelectItem>
                                                <SelectItem value="standard">قياسي</SelectItem>
                                                <SelectItem value="strict">صارم</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>

                            {/* Features */}
                            <div className="space-y-4">
                                <h4 className="font-medium flex items-center gap-2">
                                    <Brain className="h-4 w-4" />
                                    الميزات
                                </h4>
                                <div className="grid gap-3 md:grid-cols-2">
                                    {[
                                        { key: "enable_knowledge_base", label: "قاعدة المعرفة" },
                                        { key: "enable_ticket_creation", label: "إنشاء التذاكر" },
                                        { key: "enable_human_handoff", label: "التحويل للبشر" },
                                        { key: "enable_duplicate_detection", label: "كشف التكرار" },
                                        { key: "enable_entity_extraction", label: "استخراج الكيانات" },
                                        { key: "enable_smart_context", label: "السياق الذكي" },
                                        { key: "enable_few_shot_learning", label: "Few-Shot Learning" },
                                        { key: "fallback_enabled", label: "المزود الاحتياطي" },
                                    ].map(({ key, label }) => (
                                        <div
                                            key={key}
                                            className="flex items-center justify-between py-2"
                                        >
                                            <Label className="font-normal">{label}</Label>
                                            <Switch
                                                defaultChecked={
                                                    selectedTier[key as keyof SubscriptionTier] as boolean
                                                }
                                                onCheckedChange={(v) =>
                                                    setEditTier((prev) => ({ ...prev, [key]: v }))
                                                }
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-4 border-t">
                                <Button
                                    variant="outline"
                                    onClick={() => setSelectedTier(null)}
                                >
                                    إلغاء
                                </Button>
                                <Button
                                    onClick={handleSaveTier}
                                    disabled={saving || Object.keys(editTier).length === 0}
                                >
                                    {saving ? (
                                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4 ml-2" />
                                    )}
                                    حفظ التغييرات
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Channel Edit Dialog */}
            <Dialog open={!!selectedChannel} onOpenChange={() => setSelectedChannel(null)}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            {selectedChannel && CHANNEL_ICONS[selectedChannel.channel_type]}
                            تعديل قناة {selectedChannel?.display_name}
                        </DialogTitle>
                        <DialogDescription>
                            تعديل السلوك الافتراضي للذكاء الاصطناعي في هذه القناة
                        </DialogDescription>
                    </DialogHeader>

                    {selectedChannel && (
                        <div className="space-y-6 py-4">
                            {/* Response Settings */}
                            <div className="space-y-4">
                                <h4 className="font-medium">إعدادات الرد</h4>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label>أسلوب الرد</Label>
                                        <Select
                                            defaultValue={selectedChannel.response_style}
                                            onValueChange={(v) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    response_style: v,
                                                }))
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="concise">موجز</SelectItem>
                                                <SelectItem value="detailed">مفصل</SelectItem>
                                                <SelectItem value="adaptive">متكيف</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>تكرار الإيموجي</Label>
                                        <Select
                                            defaultValue={selectedChannel.emoji_frequency}
                                            onValueChange={(v) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    emoji_frequency: v,
                                                }))
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">بدون</SelectItem>
                                                <SelectItem value="minimal">قليل</SelectItem>
                                                <SelectItem value="moderate">متوسط</SelectItem>
                                                <SelectItem value="frequent">كثير</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </div>

                            {/* Greetings */}
                            <div className="space-y-4">
                                <h4 className="font-medium">التحيات الافتراضية</h4>
                                <div className="grid gap-4">
                                    <div className="grid gap-2">
                                        <Label>التحية (English)</Label>
                                        <Textarea
                                            defaultValue={selectedChannel.default_greeting ?? ""}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    default_greeting: e.target.value || null,
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>التحية (العربية)</Label>
                                        <Textarea
                                            defaultValue={selectedChannel.default_greeting_ar ?? ""}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    default_greeting_ar: e.target.value || null,
                                                }))
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Features */}
                            <div className="space-y-4">
                                <h4 className="font-medium flex items-center gap-2">
                                    <Shield className="h-4 w-4" />
                                    الميزات
                                </h4>
                                <div className="grid gap-3 md:grid-cols-2">
                                    {[
                                        { key: "ai_enabled", label: "تفعيل AI" },
                                        { key: "kb_search_enabled", label: "البحث في قاعدة المعرفة" },
                                        { key: "ticket_flow_enabled", label: "تدفق التذاكر" },
                                        { key: "human_handoff_enabled", label: "التحويل للبشر" },
                                        { key: "auto_ticket_creation", label: "إنشاء تذاكر تلقائي" },
                                        { key: "use_emojis", label: "استخدام الإيموجي" },
                                    ].map(({ key, label }) => (
                                        <div
                                            key={key}
                                            className="flex items-center justify-between py-2"
                                        >
                                            <Label className="font-normal">{label}</Label>
                                            <Switch
                                                defaultChecked={
                                                    selectedChannel[key as keyof ChannelDefault] as boolean
                                                }
                                                onCheckedChange={(v) =>
                                                    setEditChannel((prev) => ({ ...prev, [key]: v }))
                                                }
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Timing */}
                            <div className="space-y-4">
                                <h4 className="font-medium">التوقيت</h4>
                                <div className="grid gap-4 md:grid-cols-2">
                                    <div className="grid gap-2">
                                        <Label>مهلة الجلسة (دقائق)</Label>
                                        <Input
                                            type="number"
                                            defaultValue={selectedChannel.session_timeout_minutes}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    session_timeout_minutes: parseInt(e.target.value),
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>تأخير الرد الأدنى (ملي ثانية)</Label>
                                        <Input
                                            type="number"
                                            defaultValue={selectedChannel.response_delay_min_ms}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    response_delay_min_ms: parseInt(e.target.value),
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>تأخير الرد الأقصى (ملي ثانية)</Label>
                                        <Input
                                            type="number"
                                            defaultValue={selectedChannel.response_delay_max_ms}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    response_delay_max_ms: parseInt(e.target.value),
                                                }))
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-4 border-t">
                                <Button
                                    variant="outline"
                                    onClick={() => setSelectedChannel(null)}
                                >
                                    إلغاء
                                </Button>
                                <Button
                                    onClick={handleSaveChannel}
                                    disabled={saving || Object.keys(editChannel).length === 0}
                                >
                                    {saving ? (
                                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                                    ) : (
                                        <Save className="h-4 w-4 ml-2" />
                                    )}
                                    حفظ التغييرات
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
