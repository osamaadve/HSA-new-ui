"use client"

import { useState, useEffect, useCallback } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { providerEditSchema, type ProviderEditFormValues } from "@/lib/validations/ai-settings"
import { GlobalCredentialsTab } from "@/components/settings/global-credentials-tab"
import { AIUsageDashboardTab } from "@/components/settings/ai-usage-dashboard-tab"
import { TierManagementSection } from "@/components/settings/tier-management-section"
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
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription,
} from "@/components/ui/form"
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
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Slider } from "@/components/ui/slider"
import { Separator } from "@/components/ui/separator"
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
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
    Server,
    CheckCircle2,
    XCircle,
    ChevronDown,
    HelpCircle,
    Pencil,
    Key,
    Activity,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

// Types
interface SubscriptionTier {
    tier: string
    // Metadata (from subscription_tiers table)
    displayName?: string
    displayNameAr?: string
    description?: string
    descriptionAr?: string
    icon?: string
    color?: string
    sortOrder?: number
    isActive?: boolean
    isDefault?: boolean
    // Quotas
    messages_per_day: number | null
    messages_per_month: number | null
    ai_tokens_per_month: number | null
    // Rate limits
    messages_per_minute: number
    messages_per_hour: number
    cooldown_after_limit_seconds: number
    contact_messages_per_day: number
    // Model settings
    primary_ai_provider: string
    fallback_enabled: boolean
    model_temperature: number
    max_response_tokens: number
    max_input_message_length: number
    // Model names
    gemini_model: string
    groq_model: string
    openai_model: string
    anthropic_model: string
    embedding_model: string
    embedding_provider: string
    fallback_provider_order: string[]
    // System prompt
    base_system_prompt: string | null
    system_prompt_language: string
    // Task temperatures
    classification_temperature: number
    summarization_temperature: number
    analysis_temperature: number
    // Task max tokens
    classification_max_tokens: number
    summarization_max_tokens: number
    analysis_max_tokens: number
    // Retry & Failover
    max_retries: number
    initial_retry_delay_ms: number
    key_cooldown_ms: number
    // Context & History
    max_history_messages: number
    max_context_chars: number
    max_messages_per_session: number
    max_history_chars_per_message: number
    recent_messages_to_keep: number
    chars_per_token: number
    // Smart Context
    max_relevant_older_messages: number
    relevance_threshold: number
    // Cache TTLs
    summary_cache_ttl_ms: number
    category_cache_ttl_ms: number
    entity_cache_ttl_ms: number
    state_cache_ttl_ms: number
    profile_cache_ttl_ms: number
    problem_cache_ttl_ms: number
    intent_cache_ttl_ms: number
    examples_cache_ttl_ms: number
    business_hours_cache_ttl_ms: number
    services_cache_ttl_ms: number
    districts_cache_ttl_ms: number
    products_cache_ttl_ms: number
    multi_problem_cache_ttl_ms: number
    // Features (16 original)
    enable_conversation_state: boolean
    enable_multi_problem_detection: boolean
    enable_problem_refinement: boolean
    enable_entity_extraction: boolean
    enable_intent_classification: boolean
    enable_few_shot_learning: boolean
    enable_smart_context: boolean
    enable_duplicate_detection: boolean
    enable_structured_output: boolean
    enable_services: boolean
    enable_conversation_summary: boolean
    enable_customer_profile: boolean
    enable_business_hours_context: boolean
    enable_knowledge_base: boolean
    enable_ticket_creation: boolean
    enable_human_handoff: boolean
    // Features (4 new context toggles)
    enable_category_context: boolean
    enable_service_context: boolean
    enable_district_context: boolean
    enable_product_context: boolean
    // KB search
    kb_match_count: number
    kb_match_threshold: number
    // Duplicate detection
    duplicate_check_hours_back: number
    duplicate_similarity_threshold: number
    duplicate_block_threshold: number
    duplicate_block_hours: number
    // Context display limits
    max_services_in_context: number
    max_districts_in_context: number
    max_product_categories_in_context: number
    max_products_per_category_in_context: number
    customer_profile_ticket_limit: number
    // Other config
    summary_max_chars: number
    embedding_max_input_chars: number
    multi_problem_confidence_threshold: number
    min_messages_for_ticket_analysis: number
    // Safety
    allowed_channels: string[]
    max_channels: number
    content_filter_level: string
    auto_escalate_after_turns: number | null
    escalate_on_negative_sentiment: boolean
    // Metadata
    created_at: string
    updated_at: string
}

interface AIProvider {
    provider: string
    isEnabled: boolean
    isDefaultFallback: boolean
    apiBaseUrl: string | null
    apiVersion: string | null
    defaultChatModel: string
    defaultEmbeddingModel: string | null
    availableModels: string[]
    requestsPerMinuteLimit: number | null
    requestsPerDayLimit: number | null
    tokensPerMinuteLimit: number | null
    costPer1kInputTokens: number | null
    costPer1kOutputTokens: number | null
}

interface ChannelDefault {
    channel_type: string
    display_name: string
    display_name_ar: string
    category: string
    max_message_length: number
    preferred_response_style: string
    use_emojis: boolean
    emoji_frequency: string
    supports_rich_text: boolean
    supports_markdown: boolean
    supports_media: boolean
    supports_buttons: boolean
    supports_quick_replies: boolean
    session_timeout_minutes: number
    typing_indicator_enabled: boolean
    response_delay_min_ms: number
    response_delay_max_ms: number
    language_detection_enabled: boolean
    default_language: string
    welcome_flow_enabled: boolean
    max_consecutive_ai_messages: number
    default_greeting: string | null
    default_greeting_ar: string | null
    features: Record<string, unknown>
    // These are shown in UI but not part of ai_channel_defaults table
    // They exist on tenant_ai_channel_settings - kept for UI compatibility
    ai_enabled?: boolean
    kb_search_enabled?: boolean
    ticket_flow_enabled?: boolean
    human_handoff_enabled?: boolean
    auto_ticket_creation?: boolean
    require_name_before_ticket?: boolean
    send_satisfaction_survey?: boolean
    created_at: string
    updated_at: string
}

// Dynamic tier icon resolver (maps DB icon name to Lucide component)
const ICON_MAP: Record<string, React.ReactNode> = {
    gift: <Gift className="h-5 w-5" />,
    star: <Star className="h-5 w-5" />,
    sparkles: <Sparkles className="h-5 w-5" />,
    crown: <Crown className="h-5 w-5" />,
    zap: <Zap className="h-5 w-5" />,
    shield: <Shield className="h-5 w-5" />,
}

// Dynamic tier color resolver (maps DB color name to Tailwind classes)
const COLOR_MAP: Record<string, string> = {
    gray: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    blue: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    purple: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
    green: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    red: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    indigo: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200",
    pink: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200",
    teal: "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200",
    orange: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
}

function getTierIcon(iconName: string): React.ReactNode {
    return ICON_MAP[iconName] || <Star className="h-5 w-5" />
}

function getTierColor(colorName: string): string {
    return COLOR_MAP[colorName] || COLOR_MAP.blue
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
    const [selectedProvider, setSelectedProvider] = useState<AIProvider | null>(null)

    const providerForm = useForm<ProviderEditFormValues>({
        resolver: zodResolver(providerEditSchema) as Resolver<ProviderEditFormValues>,
    })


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

    const handleSaveProvider = async (values: ProviderEditFormValues) => {
        if (!selectedProvider) return

        setSaving(true)
        try {
            const response = await fetch(
                `/api/admin/ai-settings/providers`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        provider: selectedProvider.provider,
                        ...values,
                    }),
                }
            )

            if (!response.ok) throw new Error("Failed to save")

            toast({
                title: "تم الحفظ",
                description: `تم حفظ إعدادات مزود ${selectedProvider.provider}`,
            })

            setSelectedProvider(null)
            await fetchData()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في حفظ إعدادات المزود",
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
                    <TabsTrigger value="global-keys" className="gap-2">
                        <Key className="h-4 w-4" />
                        مفاتيح API العامة
                    </TabsTrigger>
                    <TabsTrigger value="usage" className="gap-2">
                        <Activity className="h-4 w-4" />
                        مراقبة الاستخدام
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
                                                <Badge className={getTierColor(tier.color || 'blue')}>
                                                    {getTierIcon(tier.icon || 'star')}
                                                    <span className="mr-1">{tier.displayNameAr || tier.displayName || tier.tier}</span>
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

                    {/* Tier Management */}
                    <TierManagementSection onTiersChanged={fetchData} />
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
                                                    {channel.preferred_response_style}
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

                {/* Global API Keys Tab */}
                <TabsContent value="global-keys" className="space-y-4">
                    <GlobalCredentialsTab />
                </TabsContent>

                {/* Usage Dashboard Tab */}
                <TabsContent value="usage" className="space-y-4">
                    <AIUsageDashboardTab />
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
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8"
                                                        onClick={() => {
                                                            setSelectedProvider(provider)
                                                            providerForm.reset({
                                                                isEnabled: provider.isEnabled,
                                                                isDefaultFallback: provider.isDefaultFallback,
                                                                defaultChatModel: provider.defaultChatModel,
                                                                defaultEmbeddingModel: provider.defaultEmbeddingModel,
                                                                requestsPerMinuteLimit: provider.requestsPerMinuteLimit,
                                                                requestsPerDayLimit: provider.requestsPerDayLimit,
                                                                costPer1kInputTokens: provider.costPer1kInputTokens,
                                                                costPer1kOutputTokens: provider.costPer1kOutputTokens,
                                                            })
                                                        }}
                                                    >
                                                        <Pencil className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </div>
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-sm">
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">نموذج المحادثة</span>
                                                <span className="font-medium font-mono text-xs">
                                                    {provider.defaultChatModel}
                                                </span>
                                            </div>
                                            {provider.defaultEmbeddingModel && (
                                                <div className="flex justify-between">
                                                    <span className="text-muted-foreground">نموذج التضمين</span>
                                                    <span className="font-medium font-mono text-xs">
                                                        {provider.defaultEmbeddingModel}
                                                    </span>
                                                </div>
                                            )}
                                            <div className="flex justify-between">
                                                <span className="text-muted-foreground">حد الطلبات/دقيقة</span>
                                                <span className="font-medium">
                                                    {provider.requestsPerMinuteLimit?.toLocaleString() ?? 'غير محدود'}
                                                </span>
                                            </div>
                                            <div className="flex gap-2 mt-2 flex-wrap">
                                                {provider.availableModels?.map((model: string) => (
                                                    <Badge key={model} variant="outline" className="text-xs font-mono">
                                                        {model}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </CardContent>
                                    </Card>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>

            {/* Tier Edit Sheet */}
            <Sheet open={!!selectedTier} onOpenChange={() => setSelectedTier(null)}>
                <SheetContent side="left" className="w-[600px] sm:w-[700px] p-0">
                    <ScrollArea className="h-full">
                        <div className="p-6">
                            <SheetHeader className="mb-6">
                                <SheetTitle className="flex items-center gap-2">
                                    {selectedTier && getTierIcon(selectedTier.icon || 'star')}
                                    تعديل باقة {selectedTier?.displayNameAr || selectedTier?.tier}
                                </SheetTitle>
                                <SheetDescription>
                                    تعديل الحدود والميزات الافتراضية لهذه الباقة
                                </SheetDescription>
                            </SheetHeader>

                            {selectedTier && (
                                <Tabs defaultValue="quotas" className="space-y-6">
                                    <TabsList className="grid w-full grid-cols-5">
                                        <TabsTrigger value="quotas">الحدود</TabsTrigger>
                                        <TabsTrigger value="model">النموذج</TabsTrigger>
                                        <TabsTrigger value="features">الميزات</TabsTrigger>
                                        <TabsTrigger value="safety">الأمان</TabsTrigger>
                                        <TabsTrigger value="advanced">متقدم</TabsTrigger>
                                    </TabsList>

                                    {/* Quotas Tab */}
                                    <TabsContent value="quotas" className="space-y-4">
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
                                                            messages_per_day: e.target.value ? parseInt(e.target.value) : null,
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
                                                            messages_per_month: e.target.value ? parseInt(e.target.value) : null,
                                                        }))
                                                    }
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label>توكنات شهرية</Label>
                                                <Input
                                                    type="number"
                                                    placeholder="غير محدود"
                                                    defaultValue={selectedTier.ai_tokens_per_month ?? ""}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            ai_tokens_per_month: e.target.value ? parseInt(e.target.value) : null,
                                                        }))
                                                    }
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label>رسائل/دقيقة</Label>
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
                                                <Label>رسائل/ساعة</Label>
                                                <Input
                                                    type="number"
                                                    defaultValue={selectedTier.messages_per_hour}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            messages_per_hour: parseInt(e.target.value),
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
                                            <div className="grid gap-2">
                                                <Label>فترة التهدئة بعد الحد (ثانية)</Label>
                                                <Input
                                                    type="number"
                                                    defaultValue={selectedTier.cooldown_after_limit_seconds}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            cooldown_after_limit_seconds: parseInt(e.target.value),
                                                        }))
                                                    }
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label>رسائل/يوم لكل جهة اتصال</Label>
                                                <Input
                                                    type="number"
                                                    defaultValue={selectedTier.contact_messages_per_day}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            contact_messages_per_day: parseInt(e.target.value),
                                                        }))
                                                    }
                                                />
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Model Tab */}
                                    <TabsContent value="model" className="space-y-4">
                                        <div className="grid gap-4 md:grid-cols-2">
                                            <div className="grid gap-2">
                                                <Label>مزود AI الأساسي</Label>
                                                <Select
                                                    defaultValue={selectedTier.primary_ai_provider}
                                                    onValueChange={(v) =>
                                                        setEditTier((prev) => ({ ...prev, primary_ai_provider: v }))
                                                    }
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="groq">Groq (Llama 3.3)</SelectItem>
                                                        <SelectItem value="gemini">Google Gemini</SelectItem>
                                                        <SelectItem value="openai">OpenAI (GPT-4o)</SelectItem>
                                                        <SelectItem value="anthropic">Anthropic (Claude)</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <Label>تفعيل المزود الاحتياطي</Label>
                                                <Switch
                                                    defaultChecked={selectedTier.fallback_enabled}
                                                    onCheckedChange={(v) =>
                                                        setEditTier((prev) => ({ ...prev, fallback_enabled: v }))
                                                    }
                                                />
                                            </div>
                                        </div>
                                        <Separator />
                                        <div className="space-y-4">
                                            <div className="flex items-center justify-between">
                                                <Label className="flex items-center gap-2">
                                                    درجة الحرارة
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger>
                                                                <HelpCircle className="h-3 w-3 text-muted-foreground" />
                                                            </TooltipTrigger>
                                                            <TooltipContent>0 = حتمي ودقيق، 2 = إبداعي ومتنوع</TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </Label>
                                                <span className="text-sm font-mono text-muted-foreground">
                                                    {editTier.model_temperature ?? selectedTier.model_temperature}
                                                </span>
                                            </div>
                                            <Slider
                                                min={0}
                                                max={2}
                                                step={0.05}
                                                defaultValue={[selectedTier.model_temperature]}
                                                onValueChange={([v]) =>
                                                    setEditTier((prev) => ({ ...prev, model_temperature: v }))
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-4 md:grid-cols-2">
                                            <div className="grid gap-2">
                                                <Label>أقصى توكنات الرد</Label>
                                                <Input
                                                    type="number"
                                                    defaultValue={selectedTier.max_response_tokens}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            max_response_tokens: parseInt(e.target.value),
                                                        }))
                                                    }
                                                />
                                            </div>
                                            <div className="grid gap-2">
                                                <Label>أقصى طول رسالة الإدخال</Label>
                                                <Input
                                                    type="number"
                                                    defaultValue={selectedTier.max_input_message_length}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            max_input_message_length: parseInt(e.target.value),
                                                        }))
                                                    }
                                                />
                                            </div>
                                        </div>
                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span className="flex items-center gap-2">
                                                        <Settings2 className="h-4 w-4" />
                                                        أسماء النماذج
                                                    </span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    <div className="grid gap-2">
                                                        <Label>نموذج Gemini</Label>
                                                        <Input
                                                            className="font-mono text-xs"
                                                            defaultValue={selectedTier.gemini_model}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, gemini_model: e.target.value }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>نموذج Groq</Label>
                                                        <Input
                                                            className="font-mono text-xs"
                                                            defaultValue={selectedTier.groq_model}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, groq_model: e.target.value }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>نموذج OpenAI</Label>
                                                        <Input
                                                            className="font-mono text-xs"
                                                            defaultValue={selectedTier.openai_model}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, openai_model: e.target.value }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>نموذج Anthropic</Label>
                                                        <Input
                                                            className="font-mono text-xs"
                                                            defaultValue={selectedTier.anthropic_model}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, anthropic_model: e.target.value }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>نموذج التضمين</Label>
                                                        <Input
                                                            className="font-mono text-xs"
                                                            defaultValue={selectedTier.embedding_model}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, embedding_model: e.target.value }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>مزود التضمين</Label>
                                                        <Select
                                                            defaultValue={selectedTier.embedding_provider}
                                                            onValueChange={(v) =>
                                                                setEditTier((prev) => ({ ...prev, embedding_provider: v }))
                                                            }
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="gemini">Google Gemini</SelectItem>
                                                                <SelectItem value="openai">OpenAI</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span className="flex items-center gap-2">
                                                        <Settings2 className="h-4 w-4" />
                                                        درجات حرارة المهام
                                                    </span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-3">
                                                    <div className="grid gap-2">
                                                        <Label>التصنيف ({editTier.classification_temperature ?? selectedTier.classification_temperature})</Label>
                                                        <Input
                                                            type="range"
                                                            min={0}
                                                            max={2}
                                                            step={0.05}
                                                            defaultValue={selectedTier.classification_temperature}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, classification_temperature: parseFloat(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>التلخيص ({editTier.summarization_temperature ?? selectedTier.summarization_temperature})</Label>
                                                        <Input
                                                            type="range"
                                                            min={0}
                                                            max={2}
                                                            step={0.05}
                                                            defaultValue={selectedTier.summarization_temperature}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, summarization_temperature: parseFloat(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>التحليل ({editTier.analysis_temperature ?? selectedTier.analysis_temperature})</Label>
                                                        <Input
                                                            type="range"
                                                            min={0}
                                                            max={2}
                                                            step={0.05}
                                                            defaultValue={selectedTier.analysis_temperature}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, analysis_temperature: parseFloat(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                                <div className="grid gap-4 md:grid-cols-3">
                                                    <div className="grid gap-2">
                                                        <Label>توكنات التصنيف</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.classification_max_tokens}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, classification_max_tokens: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>توكنات التلخيص</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.summarization_max_tokens}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, summarization_max_tokens: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>توكنات التحليل</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.analysis_max_tokens}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, analysis_max_tokens: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>
                                    </TabsContent>

                                    {/* Features Tab */}
                                    <TabsContent value="features" className="space-y-4">
                                        <div className="space-y-4">
                                            <h4 className="text-sm font-medium text-muted-foreground">الأساسيات</h4>
                                            <div className="grid gap-3 md:grid-cols-2">
                                                {[
                                                    { key: "enable_knowledge_base", label: "قاعدة المعرفة" },
                                                    { key: "enable_ticket_creation", label: "إنشاء التذاكر" },
                                                    { key: "enable_human_handoff", label: "التحويل للبشر" },
                                                    { key: "enable_duplicate_detection", label: "كشف التكرار" },
                                                ].map(({ key, label }) => (
                                                    <div key={key} className="flex items-center justify-between py-2">
                                                        <Label className="font-normal">{label}</Label>
                                                        <Switch
                                                            defaultChecked={selectedTier[key as keyof SubscriptionTier] as boolean}
                                                            onCheckedChange={(v) => setEditTier((prev) => ({ ...prev, [key]: v }))}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <Separator />
                                        <div className="space-y-4">
                                            <h4 className="text-sm font-medium text-muted-foreground">المعالجة الذكية</h4>
                                            <div className="grid gap-3 md:grid-cols-2">
                                                {[
                                                    { key: "enable_entity_extraction", label: "استخراج الكيانات" },
                                                    { key: "enable_conversation_state", label: "حالة المحادثة" },
                                                    { key: "enable_problem_refinement", label: "تحسين المشكلة" },
                                                    { key: "enable_conversation_summary", label: "ملخص المحادثة" },
                                                    { key: "enable_multi_problem_detection", label: "كشف مشاكل متعددة" },
                                                    { key: "enable_customer_profile", label: "ملف العميل" },
                                                ].map(({ key, label }) => (
                                                    <div key={key} className="flex items-center justify-between py-2">
                                                        <Label className="font-normal">{label}</Label>
                                                        <Switch
                                                            defaultChecked={selectedTier[key as keyof SubscriptionTier] as boolean}
                                                            onCheckedChange={(v) => setEditTier((prev) => ({ ...prev, [key]: v }))}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <Separator />
                                        <div className="space-y-4">
                                            <h4 className="text-sm font-medium text-muted-foreground">السياق</h4>
                                            <div className="grid gap-3 md:grid-cols-2">
                                                {[
                                                    { key: "enable_smart_context", label: "السياق الذكي" },
                                                    { key: "enable_category_context", label: "سياق الفئات" },
                                                    { key: "enable_service_context", label: "سياق الخدمات" },
                                                    { key: "enable_product_context", label: "سياق المنتجات" },
                                                    { key: "enable_district_context", label: "سياق المناطق" },
                                                    { key: "enable_business_hours_context", label: "ساعات العمل" },
                                                ].map(({ key, label }) => (
                                                    <div key={key} className="flex items-center justify-between py-2">
                                                        <Label className="font-normal">{label}</Label>
                                                        <Switch
                                                            defaultChecked={selectedTier[key as keyof SubscriptionTier] as boolean}
                                                            onCheckedChange={(v) => setEditTier((prev) => ({ ...prev, [key]: v }))}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                        <Separator />
                                        <div className="space-y-4">
                                            <h4 className="text-sm font-medium text-muted-foreground">متقدم</h4>
                                            <div className="grid gap-3 md:grid-cols-2">
                                                {[
                                                    { key: "enable_intent_classification", label: "تصنيف النية" },
                                                    { key: "enable_few_shot_learning", label: "Few-Shot Learning" },
                                                    { key: "enable_structured_output", label: "مخرجات منظمة" },
                                                    { key: "enable_services", label: "الخدمات" },
                                                ].map(({ key, label }) => (
                                                    <div key={key} className="flex items-center justify-between py-2">
                                                        <Label className="font-normal">{label}</Label>
                                                        <Switch
                                                            defaultChecked={selectedTier[key as keyof SubscriptionTier] as boolean}
                                                            onCheckedChange={(v) => setEditTier((prev) => ({ ...prev, [key]: v }))}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Safety Tab */}
                                    <TabsContent value="safety" className="space-y-4">
                                        <div className="grid gap-4">
                                            <div className="grid gap-2">
                                                <Label>مستوى تصفية المحتوى</Label>
                                                <Select
                                                    defaultValue={selectedTier.content_filter_level}
                                                    onValueChange={(v) =>
                                                        setEditTier((prev) => ({ ...prev, content_filter_level: v }))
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
                                            <div className="grid gap-2">
                                                <Label>التصعيد التلقائي بعد (دورات)</Label>
                                                <Input
                                                    type="number"
                                                    placeholder="غير مفعل"
                                                    defaultValue={selectedTier.auto_escalate_after_turns ?? ""}
                                                    onChange={(e) =>
                                                        setEditTier((prev) => ({
                                                            ...prev,
                                                            auto_escalate_after_turns: e.target.value ? parseInt(e.target.value) : null,
                                                        }))
                                                    }
                                                />
                                            </div>
                                            <div className="flex items-center justify-between py-2">
                                                <div className="space-y-0.5">
                                                    <Label>التصعيد عند المشاعر السلبية</Label>
                                                    <p className="text-xs text-muted-foreground">تصعيد تلقائي عند اكتشاف غضب</p>
                                                </div>
                                                <Switch
                                                    defaultChecked={selectedTier.escalate_on_negative_sentiment}
                                                    onCheckedChange={(v) =>
                                                        setEditTier((prev) => ({ ...prev, escalate_on_negative_sentiment: v }))
                                                    }
                                                />
                                            </div>
                                        </div>

                                        <Separator className="my-4" />

                                        <div className="space-y-4">
                                            <h4 className="text-sm font-medium text-muted-foreground">القنوات المسموحة</h4>
                                            <div className="grid gap-3 md:grid-cols-3">
                                                {["web", "whatsapp", "messenger", "instagram", "telegram", "tiktok"].map((ch) => (
                                                    <div key={ch} className="flex items-center justify-between py-1">
                                                        <Label className="font-normal capitalize">{ch}</Label>
                                                        <Switch
                                                            defaultChecked={selectedTier.allowed_channels?.includes(ch)}
                                                            onCheckedChange={(checked) => {
                                                                const current = editTier.allowed_channels ?? selectedTier.allowed_channels ?? []
                                                                setEditTier((prev) => ({
                                                                    ...prev,
                                                                    allowed_channels: checked
                                                                        ? [...current.filter(c => c !== ch), ch]
                                                                        : current.filter(c => c !== ch),
                                                                }))
                                                            }}
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        <Separator className="my-4" />

                                        <div className="space-y-4">
                                            <h4 className="text-sm font-medium text-muted-foreground">تخصيص النظام</h4>
                                            <div className="grid gap-4">
                                                <div className="grid gap-2">
                                                    <Label>لغة الاستجابة</Label>
                                                    <Select
                                                        defaultValue={selectedTier.system_prompt_language}
                                                        onValueChange={(v) =>
                                                            setEditTier((prev) => ({ ...prev, system_prompt_language: v }))
                                                        }
                                                    >
                                                        <SelectTrigger>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="auto">تلقائي</SelectItem>
                                                            <SelectItem value="ar">العربية</SelectItem>
                                                            <SelectItem value="en">English</SelectItem>
                                                            <SelectItem value="bilingual">ثنائي اللغة</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </div>
                                                <div className="grid gap-2">
                                                    <Label>System Prompt مخصص</Label>
                                                    <Textarea
                                                        className="min-h-[120px] font-mono text-xs"
                                                        placeholder="اتركه فارغًا لاستخدام الافتراضي..."
                                                        defaultValue={selectedTier.base_system_prompt ?? ""}
                                                        onChange={(e) =>
                                                            setEditTier((prev) => ({
                                                                ...prev,
                                                                base_system_prompt: e.target.value || null,
                                                            }))
                                                        }
                                                    />
                                                    <p className="text-xs text-muted-foreground">
                                                        يستبدل تعليمات النظام الافتراضية بالكامل (اتركه فارغًا للافتراضي)
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </TabsContent>

                                    {/* Advanced Tab */}
                                    <TabsContent value="advanced" className="space-y-4">
                                        <Collapsible defaultOpen>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>السياق والتاريخ</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    {[
                                                        { key: "max_history_messages", label: "أقصى رسائل تاريخ" },
                                                        { key: "max_context_chars", label: "أقصى حروف سياق" },
                                                        { key: "max_messages_per_session", label: "أقصى رسائل/جلسة" },
                                                        { key: "max_history_chars_per_message", label: "أقصى حروف/رسالة" },
                                                        { key: "recent_messages_to_keep", label: "رسائل حديثة للاحتفاظ" },
                                                        { key: "chars_per_token", label: "حروف لكل توكن" },
                                                        { key: "max_relevant_older_messages", label: "رسائل قديمة ذات صلة" },
                                                    ].map(({ key, label }) => (
                                                        <div key={key} className="grid gap-2">
                                                            <Label>{label}</Label>
                                                            <Input
                                                                type="number"
                                                                defaultValue={selectedTier[key as keyof SubscriptionTier] as number}
                                                                onChange={(e) =>
                                                                    setEditTier((prev) => ({ ...prev, [key]: parseInt(e.target.value) }))
                                                                }
                                                            />
                                                        </div>
                                                    ))}
                                                    <div className="grid gap-2">
                                                        <Label>حد التشابه للسياق الذكي</Label>
                                                        <Input
                                                            type="number"
                                                            step="0.05"
                                                            defaultValue={selectedTier.relevance_threshold}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, relevance_threshold: parseFloat(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>كشف التكرار</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    {[
                                                        { key: "duplicate_check_hours_back", label: "ساعات البحث للخلف", step: undefined },
                                                        { key: "duplicate_similarity_threshold", label: "حد التشابه", step: "0.05" },
                                                        { key: "duplicate_block_threshold", label: "حد الحظر", step: "0.05" },
                                                        { key: "duplicate_block_hours", label: "ساعات الحظر", step: undefined },
                                                    ].map(({ key, label, step }) => (
                                                        <div key={key} className="grid gap-2">
                                                            <Label>{label}</Label>
                                                            <Input
                                                                type="number"
                                                                step={step}
                                                                defaultValue={selectedTier[key as keyof SubscriptionTier] as number}
                                                                onChange={(e) =>
                                                                    setEditTier((prev) => ({ ...prev, [key]: step ? parseFloat(e.target.value) : parseInt(e.target.value) }))
                                                                }
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>قاعدة المعرفة</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    <div className="grid gap-2">
                                                        <Label>عدد النتائج</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.kb_match_count}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, kb_match_count: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>حد التطابق</Label>
                                                        <Input
                                                            type="number"
                                                            step="0.05"
                                                            defaultValue={selectedTier.kb_match_threshold}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, kb_match_threshold: parseFloat(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>إعادة المحاولة والتبديل</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-3">
                                                    <div className="grid gap-2">
                                                        <Label>محاولات إعادة</Label>
                                                        <Input
                                                            type="number"
                                                            min={0}
                                                            max={10}
                                                            defaultValue={selectedTier.max_retries}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, max_retries: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>تأخير أولي (ms)</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.initial_retry_delay_ms}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, initial_retry_delay_ms: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>تبريد المفتاح (ms)</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.key_cooldown_ms}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, key_cooldown_ms: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>حدود عرض السياق</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    {[
                                                        { key: "max_services_in_context", label: "خدمات في السياق" },
                                                        { key: "max_districts_in_context", label: "مناطق في السياق" },
                                                        { key: "max_product_categories_in_context", label: "فئات منتجات" },
                                                        { key: "max_products_per_category_in_context", label: "منتجات/فئة" },
                                                        { key: "customer_profile_ticket_limit", label: "تذاكر ملف العميل" },
                                                    ].map(({ key, label }) => (
                                                        <div key={key} className="grid gap-2">
                                                            <Label>{label}</Label>
                                                            <Input
                                                                type="number"
                                                                min={1}
                                                                defaultValue={selectedTier[key as keyof SubscriptionTier] as number}
                                                                onChange={(e) =>
                                                                    setEditTier((prev) => ({ ...prev, [key]: parseInt(e.target.value) }))
                                                                }
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>إعدادات أخرى</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    <div className="grid gap-2">
                                                        <Label>أقصى حروف ملخص</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.summary_max_chars}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, summary_max_chars: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>أقصى حروف إدخال التضمين</Label>
                                                        <Input
                                                            type="number"
                                                            defaultValue={selectedTier.embedding_max_input_chars}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, embedding_max_input_chars: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>حد ثقة المشاكل المتعددة</Label>
                                                        <Input
                                                            type="number"
                                                            step="0.05"
                                                            defaultValue={selectedTier.multi_problem_confidence_threshold}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, multi_problem_confidence_threshold: parseFloat(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                    <div className="grid gap-2">
                                                        <Label>أقل رسائل لتحليل التذاكر</Label>
                                                        <Input
                                                            type="number"
                                                            min={1}
                                                            defaultValue={selectedTier.min_messages_for_ticket_analysis}
                                                            onChange={(e) =>
                                                                setEditTier((prev) => ({ ...prev, min_messages_for_ticket_analysis: parseInt(e.target.value) }))
                                                            }
                                                        />
                                                    </div>
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>

                                        <Collapsible>
                                            <CollapsibleTrigger asChild>
                                                <Button variant="ghost" className="w-full justify-between">
                                                    <span>مدة صلاحية الذاكرة المؤقتة (Cache TTL)</span>
                                                    <ChevronDown className="h-4 w-4" />
                                                </Button>
                                            </CollapsibleTrigger>
                                            <CollapsibleContent className="space-y-4 pt-4">
                                                <p className="text-xs text-muted-foreground">القيم بالمللي ثانية (1000 = ثانية، 60000 = دقيقة، 300000 = 5 دقائق)</p>
                                                <div className="grid gap-4 md:grid-cols-2">
                                                    {[
                                                        { key: "summary_cache_ttl_ms", label: "الملخصات" },
                                                        { key: "category_cache_ttl_ms", label: "الفئات" },
                                                        { key: "entity_cache_ttl_ms", label: "الكيانات" },
                                                        { key: "state_cache_ttl_ms", label: "حالة المحادثة" },
                                                        { key: "profile_cache_ttl_ms", label: "ملف العميل" },
                                                        { key: "problem_cache_ttl_ms", label: "المشاكل" },
                                                        { key: "intent_cache_ttl_ms", label: "النوايا" },
                                                        { key: "examples_cache_ttl_ms", label: "الأمثلة" },
                                                        { key: "business_hours_cache_ttl_ms", label: "ساعات العمل" },
                                                        { key: "services_cache_ttl_ms", label: "الخدمات" },
                                                        { key: "districts_cache_ttl_ms", label: "المناطق" },
                                                        { key: "products_cache_ttl_ms", label: "المنتجات" },
                                                        { key: "multi_problem_cache_ttl_ms", label: "المشاكل المتعددة" },
                                                    ].map(({ key, label }) => (
                                                        <div key={key} className="grid gap-2">
                                                            <Label className="text-xs">{label}</Label>
                                                            <Input
                                                                type="number"
                                                                min={0}
                                                                step={60000}
                                                                className="text-xs"
                                                                defaultValue={selectedTier[key as keyof SubscriptionTier] as number}
                                                                onChange={(e) =>
                                                                    setEditTier((prev) => ({ ...prev, [key]: parseInt(e.target.value) }))
                                                                }
                                                            />
                                                        </div>
                                                    ))}
                                                </div>
                                            </CollapsibleContent>
                                        </Collapsible>
                                    </TabsContent>
                                </Tabs>
                            )}

                            <div className="flex justify-end gap-2 pt-6 border-t mt-6">
                                <Button variant="outline" onClick={() => setSelectedTier(null)}>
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
                    </ScrollArea>
                </SheetContent>
            </Sheet>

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
                                            defaultValue={selectedChannel.preferred_response_style}
                                            onValueChange={(v) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    preferred_response_style: v,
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
                                    <div className="grid gap-2">
                                        <Label>أقصى طول رسالة (حرف)</Label>
                                        <Input
                                            type="number"
                                            defaultValue={selectedChannel.max_message_length}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    max_message_length: parseInt(e.target.value),
                                                }))
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-2">
                                        <Label>اللغة الافتراضية</Label>
                                        <Select
                                            defaultValue={selectedChannel.default_language}
                                            onValueChange={(v) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    default_language: v,
                                                }))
                                            }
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
                                        <Label>أقصى رسائل AI متتالية</Label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={20}
                                            defaultValue={selectedChannel.max_consecutive_ai_messages}
                                            onChange={(e) =>
                                                setEditChannel((prev) => ({
                                                    ...prev,
                                                    max_consecutive_ai_messages: parseInt(e.target.value),
                                                }))
                                            }
                                        />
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

            {/* Provider Edit Dialog */}
            <Dialog open={!!selectedProvider} onOpenChange={() => setSelectedProvider(null)}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Server className="h-5 w-5" />
                            تعديل مزود {selectedProvider?.provider}
                        </DialogTitle>
                        <DialogDescription>
                            تعديل إعدادات مزود الذكاء الاصطناعي
                        </DialogDescription>
                    </DialogHeader>

                    {selectedProvider && (
                        <Form {...providerForm}>
                            <form onSubmit={providerForm.handleSubmit(handleSaveProvider)} className="space-y-4 py-4">
                                <FormField
                                    control={providerForm.control}
                                    name="isEnabled"
                                    render={({ field }) => (
                                        <FormItem className="flex items-center justify-between">
                                            <div className="space-y-0.5">
                                                <FormLabel>تفعيل المزود</FormLabel>
                                                <FormDescription>السماح باستخدام هذا المزود</FormDescription>
                                            </div>
                                            <FormControl>
                                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                                            </FormControl>
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={providerForm.control}
                                    name="isDefaultFallback"
                                    render={({ field }) => (
                                        <FormItem className="flex items-center justify-between">
                                            <div className="space-y-0.5">
                                                <FormLabel>مزود احتياطي افتراضي</FormLabel>
                                                <FormDescription>استخدامه كاحتياطي عند فشل المزود الأساسي</FormDescription>
                                            </div>
                                            <FormControl>
                                                <Switch checked={field.value} onCheckedChange={field.onChange} />
                                            </FormControl>
                                        </FormItem>
                                    )}
                                />

                                <Separator />

                                <FormField
                                    control={providerForm.control}
                                    name="defaultChatModel"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>نموذج المحادثة الافتراضي</FormLabel>
                                            <FormControl>
                                                <Input className="font-mono text-sm" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                {selectedProvider.defaultEmbeddingModel !== null && (
                                    <FormField
                                        control={providerForm.control}
                                        name="defaultEmbeddingModel"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>نموذج التضمين الافتراضي</FormLabel>
                                                <FormControl>
                                                    <Input className="font-mono text-sm" {...field} value={field.value ?? ""} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                )}

                                <Separator />

                                <div className="grid gap-4 md:grid-cols-3">
                                    <FormField
                                        control={providerForm.control}
                                        name="requestsPerMinuteLimit"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>حد الطلبات/دقيقة</FormLabel>
                                                <FormControl>
                                                    <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={providerForm.control}
                                        name="requestsPerDayLimit"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>حد الطلبات/يوم</FormLabel>
                                                <FormControl>
                                                    <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={providerForm.control}
                                        name="tokensPerMinuteLimit"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>حد التوكنات/دقيقة</FormLabel>
                                                <FormControl>
                                                    <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>

                                <Collapsible>
                                    <CollapsibleTrigger asChild>
                                        <Button type="button" variant="ghost" className="w-full justify-between">
                                            <span>إعدادات API المتقدمة</span>
                                            <ChevronDown className="h-4 w-4" />
                                        </Button>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent className="space-y-4 pt-4">
                                        <div className="grid gap-4">
                                            <div className="grid gap-2">
                                                <Label>رابط API الأساسي</Label>
                                                <Input
                                                    className="font-mono text-xs"
                                                    placeholder="https://api.provider.com/v1"
                                                    defaultValue={selectedProvider.apiBaseUrl ?? ""}
                                                    onChange={(e) => providerForm.setValue("apiBaseUrl" as never, (e.target.value || null) as never)}
                                                />
                                                <p className="text-xs text-muted-foreground">اتركه فارغًا لاستخدام الرابط الافتراضي</p>
                                            </div>
                                            <div className="grid gap-2">
                                                <Label>إصدار API</Label>
                                                <Input
                                                    className="font-mono text-xs"
                                                    placeholder="2024-02-01"
                                                    defaultValue={selectedProvider.apiVersion ?? ""}
                                                    onChange={(e) => providerForm.setValue("apiVersion" as never, (e.target.value || null) as never)}
                                                />
                                            </div>
                                        </div>
                                    </CollapsibleContent>
                                </Collapsible>

                                <Collapsible>
                                    <CollapsibleTrigger asChild>
                                        <Button type="button" variant="ghost" className="w-full justify-between">
                                            <span>تكلفة التوكنات</span>
                                            <ChevronDown className="h-4 w-4" />
                                        </Button>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent className="space-y-4 pt-4">
                                        <div className="grid gap-4 md:grid-cols-2">
                                            <FormField
                                                control={providerForm.control}
                                                name="costPer1kInputTokens"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>تكلفة 1K توكن إدخال ($)</FormLabel>
                                                        <FormControl>
                                                            <Input type="number" step="0.0001" placeholder="0.0000" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                            <FormField
                                                control={providerForm.control}
                                                name="costPer1kOutputTokens"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>تكلفة 1K توكن إخراج ($)</FormLabel>
                                                        <FormControl>
                                                            <Input type="number" step="0.0001" placeholder="0.0000" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                        </FormControl>
                                                        <FormMessage />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                    </CollapsibleContent>
                                </Collapsible>

                                <DialogFooter className="pt-4">
                                    <Button type="button" variant="outline" onClick={() => setSelectedProvider(null)}>
                                        إلغاء
                                    </Button>
                                    <Button type="submit" disabled={saving}>
                                        {saving ? (
                                            <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                                        ) : (
                                            <Save className="h-4 w-4 ml-2" />
                                        )}
                                        حفظ التغييرات
                                    </Button>
                                </DialogFooter>
                            </form>
                        </Form>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
