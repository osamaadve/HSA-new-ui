"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Megaphone,
    ArrowRight,
    ArrowLeft,
    Users,
    MessageSquare,
    Calendar,
    CheckCircle,
    Loader2,
    Send,
    Clock,
    ShoppingBag,
    Briefcase,
    AlertTriangle,
    Sparkles,
    Wand2,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"
import { validateTemplateCompatibility, type TemplateValidationResult, type TemplateContext } from "@/lib/utils/whatsapp-template-validation"
import WhatsAppTemplatePreview from "@/components/whatsapp/WhatsAppTemplatePreview"

// =====================================================
// TYPES
// =====================================================

interface ContactList {
    id: string
    name: string
    contact_count: number
    list_type: string
    whatsapp_count?: number
    messenger_count?: number
    instagram_count?: number
    telegram_count?: number
    email_count?: number
    phone_count?: number
}

type BroadcastMode = "custom" | "product" | "service"

interface Product {
    id: string
    name_ar: string
    name_en: string | null
    price: number | null
    sale_price: number | null
    currency: string
    thumbnail_url: string | null
    short_description_ar: string | null
    is_featured: boolean
    category_name?: string
}

interface Service {
    id: string
    service_name_ar: string
    section_name_ar: string
    fees_text: string | null
    fees_amount: number | null
    duration_text: string | null
    thumbnail_url: string | null
    is_featured: boolean
}

interface BroadcastDraft {
    name: string
    description: string
    list_id: string | null
    audience_type: "list" | "segment" | "all"
    message_text: string
    subject: string
    channels: string[]
    schedule_type: "immediate" | "scheduled"
    scheduled_at: string
    timezone: string
    messages_per_second: number
    respect_quiet_hours: boolean
    quiet_start_time: string
    quiet_end_time: string
    message_template_id: string
    message_template_params: Record<string, string>
    message_template_language: string
}

const STEPS = [
    { id: "audience", label: "الجمهور", icon: Users, desc: "اختر النوع والجمهور" },
    { id: "message", label: "الرسالة", icon: MessageSquare, desc: "القنوات والمحتوى" },
    { id: "schedule", label: "الجدولة", icon: Calendar, desc: "موعد الإرسال" },
    { id: "review", label: "المراجعة", icon: CheckCircle, desc: "مراجعة وإرسال" },
]

const CHANNELS = [
    { id: "whatsapp", label: "واتساب", color: "bg-green-500" },
    { id: "messenger", label: "ماسنجر", color: "bg-blue-500" },
    { id: "instagram", label: "انستجرام", color: "bg-pink-500" },
    { id: "telegram", label: "تليجرام", color: "bg-sky-500" },
    { id: "email", label: "بريد إلكتروني", color: "bg-gray-500" },
]

const DEFAULT_DRAFT: BroadcastDraft = {
    name: "",
    description: "",
    list_id: null,
    audience_type: "list",
    message_text: "",
    subject: "",
    channels: ["whatsapp"],
    schedule_type: "immediate",
    scheduled_at: "",
    timezone: "Asia/Riyadh",
    messages_per_second: 10,
    respect_quiet_hours: true,
    quiet_start_time: "21:00",
    quiet_end_time: "08:00",
    message_template_id: "",
    message_template_params: {},
    message_template_language: "ar",
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function NewBroadcastPage() {
    const [step, setStep] = useState(0)
    const [draft, setDraft] = useState<BroadcastDraft>(DEFAULT_DRAFT)
    const [contactLists, setContactLists] = useState<ContactList[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)

    // Product/Service broadcast mode
    const [broadcastMode, setBroadcastMode] = useState<BroadcastMode>("custom")
    const [products, setProducts] = useState<Product[]>([])
    const [services, setServices] = useState<Service[]>([])
    const [selectedProductIds, setSelectedProductIds] = useState<string[]>([])
    const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([])
    const [promoText, setPromoText] = useState("")
    const [catalogLoading, setCatalogLoading] = useState(false)

    // Channel configuration status
    const [channelStatus, setChannelStatus] = useState<Record<string, { is_configured: boolean; is_enabled: boolean; provider_type: string | null }>>({})

    // WhatsApp templates state
    const [waTemplates, setWaTemplates] = useState<Array<{ id: string; name: string; language: string; body_text: string | null; header_text: string | null; header_format: string | null; footer_text: string | null; parameter_count: number; status: string; category: string; components: unknown[] | null }>>([])
    const [waTemplatesLoading, setWaTemplatesLoading] = useState(false)

    // AI enhance state
    const [aiLoading, setAiLoading] = useState(false)
    const [aiSuggestions, setAiSuggestions] = useState<string[]>([])
    const [aiVariations, setAiVariations] = useState<string[]>([])
    const [aiInsights, setAiInsights] = useState<string[]>([])

    // Broadcast preview (window state)
    const [previewSummary, setPreviewSummary] = useState<{
        total_recipients: number
        window_open: number
        window_closed: number
        requires_template: number
        free_messages: number
        by_channel: Record<string, { total: number; window_open: number; requires_template: number }>
    } | null>(null)
    const [previewLoading, setPreviewLoading] = useState(false)

    const { toast } = useToast()
    const router = useRouter()

    // =====================================================
    // FETCH DATA
    // =====================================================

    const fetchData = useCallback(async () => {
        try {
            // Fetch contact lists and channel status in parallel
            const [listsRes, channelsRes] = await Promise.all([
                fetch(`/api/contact-lists`),
                fetch(`/api/manager/messaging-channels/status`),
            ])

            if (listsRes.ok) {
                const data = await listsRes.json()
                // Filter out ai_recognized system lists (G27/G54)
                const lists = (data.lists || []).filter((l: { purpose?: string }) => l.purpose !== 'ai_recognized')
                setContactLists(lists)
            }

            if (channelsRes.ok) {
                const data = await channelsRes.json()
                const statusMap: Record<string, { is_configured: boolean; is_enabled: boolean; provider_type: string | null }> = {}
                for (const ch of (data.channels || [])) {
                    statusMap[ch.channel] = {
                        is_configured: ch.is_configured,
                        is_enabled: ch.is_enabled,
                        provider_type: ch.provider_type,
                    }
                }
                setChannelStatus(statusMap)

                // Auto-deselect channels that are not configured or disabled
                setDraft(prev => ({
                    ...prev,
                    channels: prev.channels.filter(c => statusMap[c]?.is_configured && statusMap[c]?.is_enabled)
                }))
            }

        } catch (err) {
            console.error("Error fetching data:", err)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // Fetch products/services when mode changes via API routes (not direct Supabase)
    const fetchCatalog = useCallback(async (mode: BroadcastMode) => {
        if (mode === "custom") return
        setCatalogLoading(true)
        try {
            if (mode === "product") {
                // Use API route that properly routes to tenant schema
                const response = await fetch("/api/manager/products?limit=100")
                if (response.ok) {
                    const result = await response.json()
                    // Map API response to expected Product format
                    const productData = (result.data || []).map((p: Record<string, unknown>) => ({
                        id: p.id,
                        name_ar: p.name_ar,
                        name_en: p.name_en,
                        price: p.price,
                        sale_price: p.sale_price,
                        currency: p.currency || "SAR",
                        thumbnail_url: p.thumbnail_url,
                        short_description_ar: p.short_description_ar,
                        is_featured: p.is_featured || false,
                    }))
                    setProducts(productData)
                } else {
                    console.error("Failed to fetch products:", await response.text())
                    setProducts([])
                }
            } else if (mode === "service") {
                // Use API route that properly routes to tenant schema
                const response = await fetch("/api/manager/services?active_only=true")
                if (response.ok) {
                    const result = await response.json()
                    // Map API response to expected Service format
                    const serviceData = (result.data || []).map((s: Record<string, unknown>) => ({
                        id: s.id,
                        service_name_ar: s.service_name_ar,
                        section_name_ar: s.section_name_ar,
                        fees_text: s.fees_text,
                        fees_amount: s.fees_amount,
                        duration_text: s.duration_text,
                        thumbnail_url: s.thumbnail_url,
                        is_featured: s.is_featured || false,
                    }))
                    setServices(serviceData)
                } else {
                    console.error("Failed to fetch services:", await response.text())
                    setServices([])
                }
            }
        } catch (err) {
            console.error("Error fetching catalog:", err)
        } finally {
            setCatalogLoading(false)
        }
    }, [])

    useEffect(() => {
        if (broadcastMode !== "custom") {
            fetchCatalog(broadcastMode)
        }
        // Reset template + params when mode changes — compatibility rules differ per mode
        setDraft(prev => ({
            ...prev,
            message_template_id: "",
            message_template_params: {},
            message_text: "",
        }))
        setWaTemplates([]) // Force re-fetch with new mode context
    }, [broadcastMode, fetchCatalog])

    // L04: Pre-fetch WhatsApp templates when WhatsApp channel is selected
    useEffect(() => {
        if (draft.channels.includes("whatsapp") && waTemplates.length === 0 && !waTemplatesLoading) {
            setWaTemplatesLoading(true)
            fetch("/api/manager/whatsapp-templates?status=APPROVED&active_only=true")
                .then(r => r.ok ? r.json() : { templates: [] })
                .then(d => setWaTemplates(d.templates || []))
                .catch(() => {})
                .finally(() => setWaTemplatesLoading(false))
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draft.channels.includes("whatsapp")])

    // =====================================================
    // VALIDATION
    // =====================================================

    const validateStep = (stepIndex: number): boolean => {
        switch (stepIndex) {
            case 0: // Audience
                if (broadcastMode === "product" && selectedProductIds.length === 0) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى اختيار منتج واحد على الأقل" })
                    return false
                }
                if (broadcastMode === "service" && selectedServiceIds.length === 0) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى اختيار خدمة واحدة على الأقل" })
                    return false
                }
                if (broadcastMode === "custom" && !draft.name.trim()) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى إدخال اسم الحملة" })
                    return false
                }
                if (selectedList && selectedList.contact_count === 0) {
                    toast({ variant: "destructive", title: "خطأ", description: "القائمة المحددة لا تحتوي على جهات اتصال" })
                    return false
                }
                if (draft.audience_type === "list" && !draft.list_id) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى اختيار قائمة جهات الاتصال" })
                    return false
                }
                return true

            case 1: // Message
                // For product/service modes, message is auto-generated — skip text validation
                if (broadcastMode === "custom" && !draft.message_text.trim()) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى إدخال نص الرسالة" })
                    return false
                }
                if (draft.channels.length === 0) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى اختيار قناة واحدة على الأقل" })
                    return false
                }
                if (draft.channels.includes("email") && !draft.subject.trim()) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى إدخال عنوان البريد الإلكتروني" })
                    return false
                }
                return true

            case 2: // Schedule
                if (draft.schedule_type === "scheduled" && !draft.scheduled_at) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى تحديد موعد الإرسال" })
                    return false
                }
                if (draft.schedule_type === "scheduled" && draft.scheduled_at) {
                    const scheduledDate = new Date(draft.scheduled_at)
                    if (scheduledDate <= new Date()) {
                        toast({ variant: "destructive", title: "خطأ", description: "موعد الإرسال يجب أن يكون في المستقبل" })
                        return false
                    }
                }
                return true

            default:
                return true
        }
    }

    // Fetch broadcast preview (window state summary) when entering review step
    const fetchPreview = useCallback(async () => {
        if (!draft.list_id || draft.channels.length === 0) return
        setPreviewLoading(true)
        try {
            const params = new URLSearchParams({
                list_id: draft.list_id,
                channels: draft.channels.join(","),
            })
            const response = await fetch(`/api/broadcasts/preview-recipients?${params}`)
            if (response.ok) {
                const data = await response.json()
                setPreviewSummary(data.summary || null)
            }
        } catch (err) {
            console.error("Error fetching preview:", err)
        } finally {
            setPreviewLoading(false)
        }
    }, [draft.list_id, draft.channels])

    // Step completion check (for green badges on stepper)
    const isStepComplete = (stepIndex: number): boolean => {
        switch (stepIndex) {
            case 0:
                if (broadcastMode === "product" && selectedProductIds.length === 0) return false
                if (broadcastMode === "service" && selectedServiceIds.length === 0) return false
                if (broadcastMode === "custom" && !draft.name.trim()) return false
                if (draft.audience_type === "list" && !draft.list_id) return false
                return true
            case 1:
                if (draft.channels.length === 0) return false
                if (broadcastMode === "custom" && !draft.message_text.trim()) return false
                return true
            case 2:
                if (draft.schedule_type === "scheduled" && !draft.scheduled_at) return false
                if (draft.schedule_type === "scheduled" && draft.scheduled_at && new Date(draft.scheduled_at) <= new Date()) return false
                return true
            default:
                return false
        }
    }

    // Auto-generate campaign name from selected items
    const autoGenerateName = useCallback(() => {
        if (draft.name.trim()) return // Don't overwrite manual name
        if (broadcastMode === "product" && selectedProductIds.length > 0) {
            const names = products.filter(p => selectedProductIds.includes(p.id)).map(p => p.name_ar)
            const name = names.length === 1 ? `عرض: ${names[0]}` : `عرض منتجات (${names.length})`
            setDraft(prev => ({ ...prev, name }))
        } else if (broadcastMode === "service" && selectedServiceIds.length > 0) {
            const names = services.filter(s => selectedServiceIds.includes(s.id)).map(s => s.service_name_ar)
            const name = names.length === 1 ? `إعلان: ${names[0]}` : `إعلان خدمات (${names.length})`
            setDraft(prev => ({ ...prev, name }))
        }
    }, [broadcastMode, selectedProductIds, selectedServiceIds, products, services, draft.name])

    // Auto-trigger AI generation when entering message step in product/service mode
    const autoGenerateAiMessage = useCallback(() => {
        if (draft.message_text.trim()) return // Don't overwrite existing text
        if (broadcastMode === "product" && selectedProductIds.length > 0) {
            callAiEnhance("generate_product_message", {
                products: products.filter(p => selectedProductIds.includes(p.id)),
                promo_text: promoText,
            })
        } else if (broadcastMode === "service" && selectedServiceIds.length > 0) {
            callAiEnhance("generate_service_message", {
                services: services.filter(s => selectedServiceIds.includes(s.id)),
                promo_text: promoText,
            })
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [broadcastMode, selectedProductIds, selectedServiceIds, products, services, promoText, draft.message_text])

    const handleNext = () => {
        if (validateStep(step)) {
            const nextStep = step + 1

            // Auto-actions on step transition
            if (nextStep === 1 && broadcastMode !== "custom") {
                autoGenerateName()
                // Auto-trigger AI message generation
                setTimeout(() => autoGenerateAiMessage(), 300)
            }
            if (nextStep === 3) {
                fetchPreview()
            }
            setStep(nextStep)
        }
    }

    const handleBack = () => {
        setStep(step - 1)
    }

    // Jump to specific step from review
    const jumpToStep = (targetStep: number) => {
        if (targetStep < step) setStep(targetStep)
    }

    // =====================================================
    // AI ENHANCE
    // =====================================================

    const callAiEnhance = async (action: string, extra: Record<string, unknown> = {}) => {
        setAiLoading(true)
        setAiSuggestions([])
        setAiVariations([])
        setAiInsights([])
        try {
            const response = await fetch("/api/broadcasts/ai-enhance", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    action,
                    message_text: draft.message_text,
                    channels: draft.channels,
                    language: "ar",
                    ...extra,
                }),
            })
            if (response.ok) {
                const data = await response.json()
                if (data.success && data.result) {
                    if (data.result.enhanced_text) {
                        // Always store AI-generated text in draft.message_text
                        // so it gets sent when the broadcast is created
                        setDraft(prev => ({ ...prev, message_text: data.result.enhanced_text }))
                    }
                    if (data.result.suggestions) setAiSuggestions(data.result.suggestions)
                    if (data.result.variations) setAiVariations(data.result.variations)
                    if (data.result.insights) setAiInsights(data.result.insights)
                    toast({ title: "تم التحسين بالذكاء الاصطناعي", description: "تم تحسين محتوى الحملة بنجاح" })
                } else {
                    toast({ variant: "destructive", title: "خطأ", description: data.error || "فشل التحسين" })
                }
            }
        } catch (err) {
            console.error("AI enhance error:", err)
            toast({ variant: "destructive", title: "خطأ", description: "فشل الاتصال بخدمة الذكاء الاصطناعي" })
        } finally {
            setAiLoading(false)
        }
    }

    // =====================================================
    // SUBMIT
    // =====================================================

    const handleSubmit = async (startImmediately: boolean = false) => {
        // C03+M04: Client-side template validation before submit
        if (draft.channels.includes("whatsapp") && draft.message_template_id) {
            const selectedTpl = waTemplates.find(t => t.name === draft.message_template_id)
            if (selectedTpl) {
                const tplContext: TemplateContext = broadcastMode === 'product' ? 'broadcast_product' : broadcastMode === 'service' ? 'broadcast_service' : 'broadcast_custom'
                const v = validateTemplateCompatibility({
                    name: selectedTpl.name, status: selectedTpl.status, category: selectedTpl.category,
                    language: selectedTpl.language, parameter_count: selectedTpl.parameter_count,
                    header_format: selectedTpl.header_format, header_text: selectedTpl.header_text,
                    body_text: selectedTpl.body_text,
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    components: selectedTpl.components as any,
                }, tplContext)
                if (!v.compatible) {
                    toast({ variant: "destructive", title: "القالب غير متوافق", description: v.errors[0]?.message_ar || "القالب المحدد غير متوافق مع هذا النوع من الرسائل الجماعية" })
                    return
                }
                // Check all params are mapped
                if (selectedTpl.parameter_count > 0) {
                    for (let i = 1; i <= selectedTpl.parameter_count; i++) {
                        const val = draft.message_template_params[String(i)]
                        if (!val || val === '__empty__') {
                            toast({ variant: "destructive", title: "متغيرات ناقصة", description: `المتغير {{${i}}} في القالب غير مربوط بمصدر بيانات. ارجع لخطوة الرسالة وأكمل ربط المتغيرات.` })
                            return
                        }
                    }
                }
                // U04: Marketing template confirmation
                if (selectedTpl.category === 'MARKETING' && previewSummary && previewSummary.requires_template > 10) {
                    const confirmed = window.confirm(
                        `تأكيد إرسال قالب تسويقي (MARKETING) إلى ${previewSummary.requires_template} مستلم خارج النافذة.\n\n` +
                        `⚠ Meta يحد عدد الرسائل التسويقية لكل مستلم — قد لا تُسلَّم لبعض المستلمين.\n` +
                        `💰 التكلفة التقديرية: ~${(previewSummary.requires_template * 0.082).toFixed(2)} ر.س\n\n` +
                        `هل تريد المتابعة؟`
                    )
                    if (!confirmed) return
                }
            }
        }

        setSubmitting(true)

        try {
            let response: Response

            // If AI generated a message (stored in draft.message_text), use the standard
            // broadcast API so the AI text is sent. Otherwise use product/service API
            // which auto-generates message from catalog data.
            const hasAiMessage = draft.message_text.trim().length > 0

            // Convert scheduled_at from datetime-local format to proper ISO with timezone.
            // datetime-local gives "2026-03-12T06:37" (no timezone) — we need to interpret
            // it as the user's local time and convert to UTC ISO string for the server.
            const scheduledAtUtc = draft.scheduled_at
                ? new Date(draft.scheduled_at).toISOString()
                : null

            if (broadcastMode === "product" && selectedProductIds.length > 0 && !hasAiMessage) {
                // No AI message — let RPC auto-generate from product catalog
                response = await fetch("/api/broadcasts/product-broadcast", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        product_ids: selectedProductIds,
                        list_id: draft.list_id,
                        channels: draft.channels,
                        schedule_type: draft.schedule_type,
                        scheduled_at: scheduledAtUtc,
                        include_prices: true,
                        promo_text: promoText || null,
                        message_template_id: draft.message_template_id || null,
                        message_template_params: draft.message_template_params || {},
                        message_template_language: draft.message_template_language || null,
                        respect_quiet_hours: draft.respect_quiet_hours,
                        quiet_start_time: draft.quiet_start_time,
                        quiet_end_time: draft.quiet_end_time,
                        messages_per_second: draft.messages_per_second,
                    }),
                })
            } else if (broadcastMode === "service" && selectedServiceIds.length > 0 && !hasAiMessage) {
                // No AI message — let RPC auto-generate from service catalog
                response = await fetch("/api/broadcasts/service-broadcast", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        service_ids: selectedServiceIds,
                        list_id: draft.list_id,
                        channels: draft.channels,
                        schedule_type: draft.schedule_type,
                        scheduled_at: scheduledAtUtc,
                        include_fees: true,
                        announcement_text: promoText || null,
                        message_template_id: draft.message_template_id || null,
                        message_template_params: draft.message_template_params || {},
                        message_template_language: draft.message_template_language || null,
                        respect_quiet_hours: draft.respect_quiet_hours,
                        quiet_start_time: draft.quiet_start_time,
                        quiet_end_time: draft.quiet_end_time,
                        messages_per_second: draft.messages_per_second,
                    }),
                })
            } else {
                // Standard broadcast with custom/AI-enhanced message
                const name = draft.name.trim() || (
                    broadcastMode === "product" ? `عرض منتجات (${selectedProductIds.length} منتج)`
                    : broadcastMode === "service" ? `إعلان خدمات (${selectedServiceIds.length} خدمة)`
                    : "حملة جديدة"
                )
                response = await fetch("/api/broadcasts", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        ...draft,
                        name,
                        scheduled_at: scheduledAtUtc,
                        description: draft.description || (
                            broadcastMode !== "custom" ? `تم إنشاء الرسالة بواسطة الذكاء الاصطناعي — ${broadcastMode === "product" ? "بث منتجات" : "إعلان خدمات"}` : undefined
                        ),
                    }),
                })
            }

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            // Start immediately if requested — but only for immediate broadcasts.
            // Scheduled broadcasts stay in 'scheduled' status and are auto-started
            // by broadcast-sender when scheduled_at arrives.
            const isScheduled = draft.schedule_type === "scheduled" && draft.scheduled_at
            if (startImmediately && data.broadcast_id && !isScheduled) {
                const startResponse = await fetch(`/api/broadcasts/${data.broadcast_id}/start`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({}),
                })

                if (!startResponse.ok) {
                    const startData = await startResponse.json()
                    throw new Error(startData.error)
                }

                toast({
                    title: "تم البدء",
                    description: "تم إنشاء الحملة وبدء الإرسال",
                })
            } else if (isScheduled) {
                toast({
                    title: "تم الجدولة",
                    description: `تم جدولة الحملة وسيبدأ الإرسال تلقائياً في الموعد المحدد`,
                })
            } else {
                toast({
                    title: "تم الإنشاء",
                    description: "تم إنشاء الحملة كمسودة",
                })
            }

            router.push("/manager-broadcasts")

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إنشاء الحملة",
            })
        } finally {
            setSubmitting(false)
        }
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[600px] w-full" />
            </div>
        )
    }

    const selectedList = contactLists.find(l => l.id === draft.list_id)

    return (
        <div className="container mx-auto py-6 space-y-6 max-w-4xl">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    <Megaphone className="h-6 w-6 text-primary" />
                    حملة جديدة
                </h1>
                <p className="text-muted-foreground">
                    إنشاء حملة رسائل جماعية جديدة
                </p>
            </div>

            {/* Progress Steps — Enhanced with completion badges and descriptions */}
            <div className="grid grid-cols-4 gap-2">
                {STEPS.map((s, i) => {
                    const Icon = s.icon
                    const complete = i < step && isStepComplete(i)
                    const active = i === step
                    const future = i > step
                    return (
                        <button
                            key={s.id}
                            onClick={() => i < step && setStep(i)}
                            disabled={future}
                            className={cn(
                                "relative flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all text-center",
                                active && "border-primary bg-primary/5 shadow-sm",
                                complete && !active && "border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/20 cursor-pointer hover:shadow-sm",
                                !complete && !active && !future && "border-muted cursor-pointer hover:border-muted-foreground",
                                future && "border-muted/50 opacity-50 cursor-not-allowed"
                            )}
                        >
                            <div className={cn(
                                "w-9 h-9 rounded-full flex items-center justify-center transition-colors",
                                active && "bg-primary text-primary-foreground",
                                complete && !active && "bg-emerald-500 text-white",
                                !complete && !active && !future && "bg-muted text-muted-foreground",
                                future && "bg-muted/50 text-muted-foreground/50"
                            )}>
                                {complete && !active ? <CheckCircle className="h-4.5 w-4.5" /> : <Icon className="h-4.5 w-4.5" />}
                            </div>
                            <span className={cn(
                                "text-xs font-semibold",
                                active && "text-primary",
                                complete && !active && "text-emerald-700 dark:text-emerald-400",
                                future && "text-muted-foreground/50"
                            )}>
                                {s.label}
                            </span>
                            <span className="text-[10px] text-muted-foreground hidden sm:block">{s.desc}</span>
                            {/* Step number badge */}
                            <span className={cn(
                                "absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center",
                                active && "bg-primary text-primary-foreground",
                                complete && !active && "bg-emerald-500 text-white",
                                !complete && !active && "bg-muted text-muted-foreground",
                                future && "bg-muted/50 text-muted-foreground/50"
                            )}>
                                {complete && !active ? "✓" : i + 1}
                            </span>
                        </button>
                    )
                })}
            </div>

            {/* Step Content */}
            <Card>
                <CardContent className="pt-6">
                    {/* Step 0: Audience */}
                    {step === 0 && (
                        <div className="space-y-6">
                            {/* Broadcast Mode Selector */}
                            <div className="space-y-2">
                                <Label>نوع الحملة</Label>
                                <div className="grid grid-cols-3 gap-3">
                                    <label
                                        className={cn(
                                            "flex flex-col items-center gap-2 p-4 rounded-lg border cursor-pointer transition-colors text-center",
                                            broadcastMode === "custom"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input type="radio" name="broadcast_mode" className="sr-only"
                                            checked={broadcastMode === "custom"}
                                            onChange={() => setBroadcastMode("custom")}
                                        />
                                        <MessageSquare className="h-6 w-6" />
                                        <div>
                                            <p className="font-medium text-sm">رسالة مخصصة</p>
                                            <p className="text-xs text-muted-foreground">اكتب رسالتك بنفسك</p>
                                        </div>
                                    </label>

                                    <label
                                        className={cn(
                                            "flex flex-col items-center gap-2 p-4 rounded-lg border cursor-pointer transition-colors text-center",
                                            broadcastMode === "product"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input type="radio" name="broadcast_mode" className="sr-only"
                                            checked={broadcastMode === "product"}
                                            onChange={() => setBroadcastMode("product")}
                                        />
                                        <ShoppingBag className="h-6 w-6" />
                                        <div>
                                            <p className="font-medium text-sm">بث منتجات</p>
                                            <p className="text-xs text-muted-foreground">اختر منتجات من الكتالوج</p>
                                        </div>
                                    </label>

                                    <label
                                        className={cn(
                                            "flex flex-col items-center gap-2 p-4 rounded-lg border cursor-pointer transition-colors text-center",
                                            broadcastMode === "service"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input type="radio" name="broadcast_mode" className="sr-only"
                                            checked={broadcastMode === "service"}
                                            onChange={() => setBroadcastMode("service")}
                                        />
                                        <Briefcase className="h-6 w-6" />
                                        <div>
                                            <p className="font-medium text-sm">إعلان خدمات</p>
                                            <p className="text-xs text-muted-foreground">اختر خدمات من الكتالوج</p>
                                        </div>
                                    </label>
                                </div>
                            </div>

                            {/* Product Picker */}
                            {broadcastMode === "product" && (
                                <div className="space-y-3">
                                    <Label>اختر المنتجات *</Label>
                                    {catalogLoading ? (
                                        <div className="flex items-center justify-center py-8">
                                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                                        </div>
                                    ) : products.length === 0 ? (
                                        <p className="text-sm text-muted-foreground py-4 text-center">لا توجد منتجات نشطة</p>
                                    ) : (
                                        <div className="max-h-[280px] overflow-y-auto space-y-2 border rounded-lg p-3">
                                            {products.map((product) => (
                                                <label
                                                    key={product.id}
                                                    className={cn(
                                                        "flex items-center gap-3 p-3 rounded-md cursor-pointer transition-colors",
                                                        selectedProductIds.includes(product.id)
                                                            ? "bg-primary/5 border border-primary"
                                                            : "hover:bg-muted/50 border border-transparent"
                                                    )}
                                                >
                                                    <Checkbox
                                                        checked={selectedProductIds.includes(product.id)}
                                                        onCheckedChange={(checked) => {
                                                            if (checked) {
                                                                setSelectedProductIds([...selectedProductIds, product.id])
                                                            } else {
                                                                setSelectedProductIds(selectedProductIds.filter(id => id !== product.id))
                                                            }
                                                        }}
                                                    />
                                                    {product.thumbnail_url && (
                                                        <img src={product.thumbnail_url} alt="" className="w-10 h-10 rounded object-cover" />
                                                    )}
                                                    <div className="flex-1 min-w-0">
                                                        <p className="font-medium text-sm truncate">{product.name_ar}</p>
                                                        {product.price && (
                                                            <p className="text-xs text-muted-foreground">
                                                                {product.sale_price && product.sale_price < product.price ? (
                                                                    <>
                                                                        <span className="line-through">{product.price}</span>{" "}
                                                                        <span className="text-green-600 font-medium">{product.sale_price}</span>
                                                                    </>
                                                                ) : (
                                                                    <span>{product.price}</span>
                                                                )}{" "}
                                                                {product.currency || "SAR"}
                                                            </p>
                                                        )}
                                                    </div>
                                                    {product.is_featured && (
                                                        <Badge variant="secondary" className="text-xs">مميز</Badge>
                                                    )}
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                    {selectedProductIds.length > 0 && (
                                        <p className="text-sm text-muted-foreground">
                                            تم اختيار {selectedProductIds.length} منتج
                                        </p>
                                    )}

                                    <div className="space-y-2">
                                        <Label>نص ترويجي إضافي (اختياري)</Label>
                                        <Textarea
                                            placeholder="مثال: عروض حصرية لفترة محدودة! 🔥"
                                            value={promoText}
                                            onChange={(e) => setPromoText(e.target.value)}
                                            rows={2}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Service Picker */}
                            {broadcastMode === "service" && (
                                <div className="space-y-3">
                                    <Label>اختر الخدمات *</Label>
                                    {catalogLoading ? (
                                        <div className="flex items-center justify-center py-8">
                                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                                        </div>
                                    ) : services.length === 0 ? (
                                        <p className="text-sm text-muted-foreground py-4 text-center">لا توجد خدمات نشطة</p>
                                    ) : (
                                        <div className="max-h-[280px] overflow-y-auto space-y-2 border rounded-lg p-3">
                                            {services.map((service) => (
                                                <label
                                                    key={service.id}
                                                    className={cn(
                                                        "flex items-center gap-3 p-3 rounded-md cursor-pointer transition-colors",
                                                        selectedServiceIds.includes(service.id)
                                                            ? "bg-primary/5 border border-primary"
                                                            : "hover:bg-muted/50 border border-transparent"
                                                    )}
                                                >
                                                    <Checkbox
                                                        checked={selectedServiceIds.includes(service.id)}
                                                        onCheckedChange={(checked) => {
                                                            if (checked) {
                                                                setSelectedServiceIds([...selectedServiceIds, service.id])
                                                            } else {
                                                                setSelectedServiceIds(selectedServiceIds.filter(id => id !== service.id))
                                                            }
                                                        }}
                                                    />
                                                    <div className="flex-1 min-w-0">
                                                        <p className="font-medium text-sm truncate">{service.service_name_ar}</p>
                                                        <p className="text-xs text-muted-foreground">
                                                            {service.section_name_ar}
                                                            {service.fees_text && ` • ${service.fees_text}`}
                                                            {!service.fees_text && service.fees_amount && ` • ${service.fees_amount} SAR`}
                                                        </p>
                                                    </div>
                                                    {service.is_featured && (
                                                        <Badge variant="secondary" className="text-xs">مميزة</Badge>
                                                    )}
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                    {selectedServiceIds.length > 0 && (
                                        <p className="text-sm text-muted-foreground">
                                            تم اختيار {selectedServiceIds.length} خدمة
                                        </p>
                                    )}

                                    <div className="space-y-2">
                                        <Label>نص الإعلان الإضافي (اختياري)</Label>
                                        <Textarea
                                            placeholder="مثال: خدمات جديدة متاحة الآن! 📋"
                                            value={promoText}
                                            onChange={(e) => setPromoText(e.target.value)}
                                            rows={2}
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="space-y-2">
                                <Label>اسم الحملة *</Label>
                                <Input
                                    placeholder="مثال: حملة رمضان 2026"
                                    value={draft.name}
                                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>الوصف (اختياري)</Label>
                                <Textarea
                                    placeholder="وصف مختصر للحملة..."
                                    value={draft.description}
                                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                                    rows={2}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>قائمة جهات الاتصال *</Label>
                                <Select
                                    value={draft.list_id || ""}
                                    onValueChange={(value) => setDraft({ ...draft, list_id: value })}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="اختر قائمة..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {contactLists.length === 0 ? (
                                            <div className="p-4 text-center text-muted-foreground">
                                                <p>لا توجد قوائم</p>
                                                <Button
                                                    variant="link"
                                                    size="sm"
                                                    onClick={() => router.push("/manager-customers?tab=contact-lists")}
                                                >
                                                    إنشاء قائمة جديدة
                                                </Button>
                                            </div>
                                        ) : (
                                            contactLists.map((list) => (
                                                <SelectItem key={list.id} value={list.id}>
                                                    <div className="flex items-center justify-between w-full">
                                                        <span>{list.name}</span>
                                                        <Badge variant="secondary" className="mr-2">
                                                            {list.contact_count} جهة اتصال
                                                        </Badge>
                                                    </div>
                                                </SelectItem>
                                            ))
                                        )}
                                    </SelectContent>
                                </Select>
                                {selectedList && (
                                    <div className="space-y-1">
                                        <p className="text-sm text-muted-foreground">
                                            سيتم الإرسال إلى {selectedList.contact_count} جهة اتصال
                                        </p>
                                        {/* Channel availability breakdown */}
                                        {(selectedList.whatsapp_count !== undefined) && (
                                            <div className="flex flex-wrap gap-2 text-[10px]">
                                                {selectedList.whatsapp_count !== undefined && (
                                                    <span className="text-muted-foreground">واتساب: {selectedList.whatsapp_count}</span>
                                                )}
                                                {selectedList.messenger_count !== undefined && selectedList.messenger_count > 0 && (
                                                    <span className="text-muted-foreground">ماسنجر: {selectedList.messenger_count}</span>
                                                )}
                                                {selectedList.instagram_count !== undefined && selectedList.instagram_count > 0 && (
                                                    <span className="text-muted-foreground">انستجرام: {selectedList.instagram_count}</span>
                                                )}
                                                {selectedList.telegram_count !== undefined && selectedList.telegram_count > 0 && (
                                                    <span className="text-muted-foreground">تليجرام: {selectedList.telegram_count}</span>
                                                )}
                                                {selectedList.email_count !== undefined && selectedList.email_count > 0 && (
                                                    <span className="text-muted-foreground">بريد: {selectedList.email_count}</span>
                                                )}
                                            </div>
                                        )}
                                        {/* Warn if selected channels have 0 matching contacts */}
                                        {draft.channels.length > 0 && (() => {
                                            const channelCountMap: Record<string, number | undefined> = {
                                                whatsapp: selectedList.whatsapp_count,
                                                messenger: selectedList.messenger_count,
                                                instagram: selectedList.instagram_count,
                                                telegram: selectedList.telegram_count,
                                                email: selectedList.email_count,
                                            }
                                            const CHANNEL_NAMES: Record<string, string> = {
                                                whatsapp: "واتساب", messenger: "ماسنجر", instagram: "انستجرام",
                                                telegram: "تليجرام", email: "بريد إلكتروني",
                                            }
                                            const emptyChannels = draft.channels.filter(
                                                ch => channelCountMap[ch] !== undefined && channelCountMap[ch] === 0
                                            )
                                            if (emptyChannels.length > 0) {
                                                return (
                                                    <p className="text-xs text-amber-600 flex items-center gap-1">
                                                        <AlertTriangle className="h-3 w-3 shrink-0" />
                                                        القائمة لا تحتوي على جهات اتصال لـ: {emptyChannels.map(ch => CHANNEL_NAMES[ch] || ch).join("، ")}
                                                    </p>
                                                )
                                            }
                                            return null
                                        })()}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Step 1: Message */}
                    {step === 1 && (
                        <div className="space-y-6">
                            <div className="space-y-2">
                                <Label>القنوات *</Label>
                                <div className="flex flex-wrap gap-3">
                                    {CHANNELS.map((channel) => {
                                        const status = channelStatus[channel.id]
                                        const isUnconfigured = status && !status.is_configured
                                        const isDisabled = status && status.is_configured && !status.is_enabled
                                        const isUnavailable = isUnconfigured || isDisabled

                                        return (
                                            <label
                                                key={channel.id}
                                                className={cn(
                                                    "flex items-center gap-2 px-4 py-2 rounded-lg border transition-colors",
                                                    isUnavailable
                                                        ? "opacity-50 cursor-not-allowed border-muted bg-muted/30"
                                                        : draft.channels.includes(channel.id)
                                                            ? "border-primary bg-primary/5 cursor-pointer"
                                                            : "border-muted hover:border-muted-foreground cursor-pointer"
                                                )}
                                            >
                                                <Checkbox
                                                    checked={draft.channels.includes(channel.id)}
                                                    disabled={isUnavailable}
                                                    onCheckedChange={(checked) => {
                                                        if (isUnavailable) return
                                                        if (checked) {
                                                            setDraft({ ...draft, channels: [...draft.channels, channel.id] })
                                                        } else {
                                                            setDraft({ ...draft, channels: draft.channels.filter(c => c !== channel.id) })
                                                        }
                                                    }}
                                                />
                                                <div className={cn("w-3 h-3 rounded-full", channel.color)} />
                                                <span>{channel.label}</span>
                                                {isUnconfigured && (
                                                    <Badge variant="destructive" className="text-[9px] px-1.5 py-0 h-4">غير مُهيأ</Badge>
                                                )}
                                                {isDisabled && (
                                                    <Badge variant="outline" className="text-[9px] px-1.5 py-0 h-4">معطل</Badge>
                                                )}
                                            </label>
                                        )
                                    })}
                                </div>
                                {Object.keys(channelStatus).length > 0 && draft.channels.length === 0 && (
                                    <p className="text-xs text-destructive flex items-center gap-1">
                                        <AlertTriangle className="h-3 w-3" />
                                        يرجى اختيار قناة واحدة مُهيأة ومفعلة على الأقل
                                    </p>
                                )}
                            </div>

                            {/* WhatsApp Template Configuration — shown when WhatsApp is selected */}
                            {draft.channels.includes("whatsapp") && (
                                <div className="space-y-2 p-3 rounded-lg border border-green-200 bg-green-50/50 dark:bg-green-950/10">
                                    <div className="flex items-center gap-2">
                                        <AlertTriangle className="h-3.5 w-3.5 text-green-700" />
                                        <Label className="text-xs font-medium text-green-700">قالب واتساب (للمستلمين خارج النافذة)</Label>
                                    </div>
                                    <div className="text-[10px] text-green-600 space-y-1">
                                        <p>
                                            <strong>كيف يعمل الإرسال:</strong> المستلمون الذين تواصلوا معك خلال 24 ساعة يتلقون {broadcastMode === "product"
                                                ? <strong>رسالة المنتجات المُنشأة من الكتالوج</strong>
                                                : broadcastMode === "service"
                                                    ? <strong>رسالة الخدمات المُنشأة من الكتالوج</strong>
                                                    : <strong>نص الرسالة أعلاه</strong>
                                            } مجاناً.
                                        </p>
                                        <p>
                                            المستلمون خارج النافذة (لم يتواصلوا خلال 24 ساعة) يتلقون <strong>محتوى القالب المعتمد من Meta</strong> (رسالة مدفوعة).
                                            بدون قالب، سيتم تخطي هؤلاء المستلمين.
                                        </p>
                                        <p className="text-green-700 font-medium">
                                            {broadcastMode === "product"
                                                ? <>نصيحة: أنشئ قالب <strong dir="ltr">product_offer_v1</strong> في Meta — استخدم {`{{1}}`} لاسم العميل و{`{{2}}`} لتفاصيل المنتجات.</>
                                                : broadcastMode === "service"
                                                    ? <>نصيحة: أنشئ قالب <strong dir="ltr">service_announcement_v1</strong> في Meta — استخدم {`{{1}}`} لاسم العميل و{`{{2}}`} لتفاصيل الخدمات.</>
                                                    : <>نصيحة: صمم القالب في Meta ليحتوي نفس الرسالة الترويجية أعلاه مع استخدام المتغيرات {`{{1}}`} {`{{2}}`} للتخصيص.</>
                                            }
                                        </p>
                                    </div>
                                    <Select
                                        value={draft.message_template_id || "__none__"}
                                        onValueChange={(val) => {
                                            const name = val === "__none__" ? "" : val
                                            const selectedTpl = waTemplates.find(t => t.name === name)
                                            setDraft({
                                                ...draft,
                                                message_template_id: name,
                                                message_template_params: {},
                                                message_template_language: selectedTpl?.language || "ar",
                                            })
                                        }}
                                        onOpenChange={(open) => {
                                            if (open && waTemplates.length === 0 && !waTemplatesLoading) {
                                                setWaTemplatesLoading(true)
                                                fetch("/api/manager/whatsapp-templates?status=APPROVED&active_only=true")
                                                    .then(r => r.ok ? r.json() : { templates: [] })
                                                    .then(d => setWaTemplates(d.templates || []))
                                                    .catch(() => {})
                                                    .finally(() => setWaTemplatesLoading(false))
                                            }
                                        }}
                                    >
                                        <SelectTrigger className="text-sm border-green-200" dir="ltr">
                                            <SelectValue placeholder="اختر قالب واتساب معتمد..." />
                                        </SelectTrigger>
                                        <SelectContent dir="ltr">
                                            <SelectItem value="__none__">بدون قالب</SelectItem>
                                            {waTemplatesLoading && (
                                                <SelectItem value="__loading__" disabled>جارِ التحميل...</SelectItem>
                                            )}
                                            {/* U06: Group templates by category */}
                                            {['UTILITY', 'MARKETING'].map(cat => {
                                                const catTemplates = waTemplates.filter(t => t.category === cat)
                                                if (catTemplates.length === 0) return null
                                                return [
                                                    <SelectItem key={`__cat_${cat}__`} value={`__cat_${cat}__`} disabled className="text-[10px] font-bold text-muted-foreground bg-muted/50 py-1">
                                                        {cat === 'UTILITY' ? '🔧 خدمي (UTILITY)' : '📢 تسويقي (MARKETING)'}
                                                    </SelectItem>,
                                                    ...catTemplates.map(tpl => {
                                                const tplContext: TemplateContext = broadcastMode === 'product' ? 'broadcast_product' : broadcastMode === 'service' ? 'broadcast_service' : 'broadcast_custom'
                                                const v = validateTemplateCompatibility({
                                                    name: tpl.name, status: tpl.status, category: tpl.category,
                                                    language: tpl.language, parameter_count: tpl.parameter_count,
                                                    header_format: tpl.header_format, header_text: tpl.header_text,
                                                    body_text: tpl.body_text,
                                                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                    components: tpl.components as any,
                                                }, tplContext)
                                                const hasError = !v.compatible
                                                return (
                                                    <SelectItem key={tpl.id} value={tpl.name} disabled={hasError}>
                                                        <span className={cn("font-mono text-xs", hasError && "line-through opacity-50")}>{tpl.name}</span>
                                                        <span className="text-[10px] text-muted-foreground mr-2">
                                                            [{tpl.language.toUpperCase()}]
                                                            {tpl.parameter_count > 0 && ` · ${tpl.parameter_count} متغير`}
                                                        </span>
                                                        {hasError && <span className="text-[9px] text-red-500 mr-1">غير متوافق</span>}
                                                    </SelectItem>
                                                )
                                            }),
                                                ]
                                            })}
                                            {/* Templates with other categories (AUTHENTICATION, etc.) */}
                                            {waTemplates.filter(t => !['UTILITY', 'MARKETING'].includes(t.category)).map(tpl => {
                                                const tplContext: TemplateContext = broadcastMode === 'product' ? 'broadcast_product' : broadcastMode === 'service' ? 'broadcast_service' : 'broadcast_custom'
                                                const v = validateTemplateCompatibility({
                                                    name: tpl.name, status: tpl.status, category: tpl.category,
                                                    language: tpl.language, parameter_count: tpl.parameter_count,
                                                    header_format: tpl.header_format, header_text: tpl.header_text,
                                                    body_text: tpl.body_text,
                                                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                    components: tpl.components as any,
                                                }, tplContext)
                                                return (
                                                    <SelectItem key={tpl.id} value={tpl.name} disabled={!v.compatible}>
                                                        <span className={cn("font-mono text-xs", !v.compatible && "line-through opacity-50")}>{tpl.name}</span>
                                                        <span className="text-[10px] text-muted-foreground mr-2">[{tpl.language.toUpperCase()}] {tpl.category}</span>
                                                    </SelectItem>
                                                )
                                            })}
                                        </SelectContent>
                                    </Select>
                                    {draft.message_template_id && (() => {
                                        const selected = waTemplates.find(t => t.name === draft.message_template_id)
                                        const tplContext: TemplateContext = broadcastMode === 'product' ? 'broadcast_product' : broadcastMode === 'service' ? 'broadcast_service' : 'broadcast_custom'
                                        const validation: TemplateValidationResult | null = selected
                                            ? validateTemplateCompatibility({
                                                name: selected.name,
                                                status: selected.status,
                                                category: selected.category,
                                                language: selected.language,
                                                parameter_count: selected.parameter_count,
                                                header_format: selected.header_format,
                                                header_text: selected.header_text,
                                                body_text: selected.body_text,
                                                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                components: selected.components as any,
                                            }, tplContext)
                                            : null
                                        return (
                                            <div className="space-y-2">
                                                {validation && !validation.compatible ? (
                                                    <p className="text-[10px] text-red-600 flex items-center gap-1">
                                                        <AlertTriangle className="h-3 w-3" />
                                                        القالب غير متوافق مع الرسائل الجماعية — {validation.errors[0]?.message_ar}
                                                    </p>
                                                ) : (
                                                    <p className="text-[10px] text-emerald-600 flex items-center gap-1">
                                                        <CheckCircle className="h-3 w-3" />
                                                        سيتم استخدام القالب &quot;{draft.message_template_id}&quot; للمستلمين خارج النافذة
                                                    </p>
                                                )}
                                                {validation && validation.warnings.length > 0 && (
                                                    <div className="space-y-1">
                                                        {validation.warnings.map((w, i) => (
                                                            <p key={i} className={cn(
                                                                "text-[10px] flex items-start gap-1 rounded px-2 py-1",
                                                                w.severity === 'warning' ? "text-amber-700 bg-amber-50 dark:bg-amber-950/20" : "text-blue-600 bg-blue-50 dark:bg-blue-950/20"
                                                            )}>
                                                                <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                                                                {w.message_ar}
                                                            </p>
                                                        ))}
                                                    </div>
                                                )}
                                                {/* Marketing template per-user limits warning */}
                                                {selected?.category === 'MARKETING' && (
                                                    <div className="rounded-lg border border-amber-300 bg-amber-50/70 dark:bg-amber-950/20 p-2.5 space-y-1">
                                                        <p className="text-[10px] font-semibold text-amber-700 flex items-center gap-1">
                                                            <AlertTriangle className="h-3 w-3" />
                                                            قيود قوالب التسويق (Marketing)
                                                        </p>
                                                        <p className="text-[10px] text-amber-600/90">
                                                            واتساب يحدد عدد الرسائل التسويقية التي يمكن لكل مستخدم استلامها. إذا وصل المستلم للحد الأقصى، ستُقبل الرسالة من Meta لكن <strong>لن تُسلَّم</strong> للمستلم.
                                                            هذا القيد خارج سيطرتنا ولا يمكن معرفته مسبقاً.
                                                        </p>
                                                        <p className="text-[10px] text-amber-600/70">
                                                            💡 للرسائل المهمة، استخدم قوالب <strong>Utility (خدمية)</strong> التي لا تخضع لهذا القيد.
                                                        </p>
                                                    </div>
                                                )}
                                                {selected?.body_text && (() => {
                                                    // Live preview using shared WhatsAppTemplatePreview
                                                    const sourceLabels: Record<string, string> = {
                                                        '__auto_customer_name__': 'اسم العميل',
                                                        '__auto_catalog_text__': broadcastMode === 'product' ? 'تفاصيل المنتجات' : 'تفاصيل الخدمات',
                                                        '__auto_broadcast_text__': 'نص الرسالة',
                                                    }
                                                    let preview = selected.body_text || ''
                                                    for (let i = 1; i <= selected.parameter_count; i++) {
                                                        const val = draft.message_template_params[String(i)]
                                                        const isAutoSource = val && sourceLabels[val]
                                                        const displayVal = isAutoSource ? `[${sourceLabels[val]}]` : val || `{{${i}}}`
                                                        preview = preview.replace(`{{${i}}}`, displayVal)
                                                    }
                                                    // Extract buttons from components
                                                    const btnComp = (selected.components as Array<{ type: string; buttons?: Array<{ type: string; text: string; url?: string }> }> | null)?.find(c => c.type === 'BUTTONS')
                                                    return (
                                                        <div className="space-y-1">
                                                            <p className="text-[9px] text-green-700 font-medium">معاينة ما سيراه العميل:</p>
                                                            <WhatsAppTemplatePreview
                                                                templateName={selected.name}
                                                                headerText={selected.header_text}
                                                                headerFormat={selected.header_format}
                                                                bodyText={preview}
                                                                footerText={selected.footer_text}
                                                                buttons={btnComp?.buttons || null}
                                                                language={selected.language}
                                                                category={selected.category}
                                                                compact
                                                            />
                                                        </div>
                                                    )
                                                })()}
                                                {/* Parameter mapping — source selector per param */}
                                                {selected && selected.parameter_count > 0 && (() => {
                                                    // Available auto-fill sources based on broadcast mode
                                                    const autoSources: Array<{ value: string; label: string }> = [
                                                        { value: '__auto_customer_name__', label: '🧑 اسم العميل (تلقائي لكل مستلم)' },
                                                        ...(broadcastMode === 'product' ? [
                                                            { value: '__auto_catalog_text__', label: '🛍️ تفاصيل المنتجات (من الكتالوج)' },
                                                        ] : broadcastMode === 'service' ? [
                                                            { value: '__auto_catalog_text__', label: '📋 تفاصيل الخدمات (من الكتالوج)' },
                                                        ] : [
                                                            { value: '__auto_broadcast_text__', label: '📝 نص الرسالة' },
                                                        ]),
                                                    ]

                                                    return (
                                                        <div className="space-y-2 pt-1 border-t border-green-200">
                                                            <p className="text-[10px] font-medium text-green-700">
                                                                ربط المتغيرات بالبيانات ({selected.parameter_count}):
                                                            </p>
                                                            {Array.from({ length: selected.parameter_count }, (_, i) => {
                                                                const paramKey = String(i + 1)
                                                                const currentValue = draft.message_template_params[paramKey] || ""
                                                                const isAutoSource = currentValue.startsWith('__auto_')
                                                                const isCustom = currentValue.length > 0 && !isAutoSource
                                                                const selectedSource = isAutoSource ? currentValue : isCustom ? '__custom__' : ''

                                                                // Default suggestion: {{1}} → customer name, {{2}} → catalog/broadcast text
                                                                const defaultSuggestion = i === 0 ? '__auto_customer_name__'
                                                                    : i === 1 ? (broadcastMode === 'product' || broadcastMode === 'service' ? '__auto_catalog_text__' : '__auto_broadcast_text__')
                                                                    : ''

                                                                return (
                                                                    <div key={paramKey} className="space-y-1">
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="shrink-0 text-[10px] font-mono bg-green-100 text-green-700 px-1.5 py-0.5 rounded w-10 text-center">
                                                                                {`{{${paramKey}}}`}
                                                                            </span>
                                                                            <Select
                                                                                value={selectedSource || '__empty__'}
                                                                                onValueChange={(val) => {
                                                                                    if (val === '__empty__') {
                                                                                        // Clear
                                                                                        const updated = { ...draft.message_template_params }
                                                                                        delete updated[paramKey]
                                                                                        setDraft({ ...draft, message_template_params: updated })
                                                                                    } else if (val === '__custom__') {
                                                                                        // Switch to custom — clear marker, user will type
                                                                                        setDraft({
                                                                                            ...draft,
                                                                                            message_template_params: { ...draft.message_template_params, [paramKey]: '' },
                                                                                        })
                                                                                    } else {
                                                                                        // Auto source marker
                                                                                        setDraft({
                                                                                            ...draft,
                                                                                            message_template_params: { ...draft.message_template_params, [paramKey]: val },
                                                                                        })
                                                                                    }
                                                                                }}
                                                                            >
                                                                                <SelectTrigger className="text-xs h-7 border-green-200 flex-1">
                                                                                    <SelectValue placeholder="اختر مصدر البيانات..." />
                                                                                </SelectTrigger>
                                                                                <SelectContent>
                                                                                    <SelectItem value="__empty__">
                                                                                        <span className="text-muted-foreground">— اختر مصدر البيانات —</span>
                                                                                    </SelectItem>
                                                                                    {autoSources.map(src => (
                                                                                        <SelectItem key={src.value} value={src.value}>
                                                                                            {src.label}
                                                                                        </SelectItem>
                                                                                    ))}
                                                                                    <SelectItem value="__custom__">✏️ قيمة مخصصة (نص ثابت)</SelectItem>
                                                                                </SelectContent>
                                                                            </Select>
                                                                        </div>
                                                                        {/* Custom value input — shown when custom is selected */}
                                                                        {selectedSource === '__custom__' && (
                                                                            <div className="mr-12 space-y-1">
                                                                                <Input
                                                                                    placeholder="اكتب القيمة الثابتة التي ستُرسل لجميع المستلمين..."
                                                                                    value={currentValue}
                                                                                    onChange={(e) => {
                                                                                        setDraft({
                                                                                            ...draft,
                                                                                            message_template_params: {
                                                                                                ...draft.message_template_params,
                                                                                                [paramKey]: e.target.value,
                                                                                            },
                                                                                        })
                                                                                    }}
                                                                                    className="text-xs h-7 border-green-200"
                                                                                    dir="auto"
                                                                                    maxLength={1024}
                                                                                />
                                                                                <p className={cn("text-[9px]", currentValue.length > 900 ? "text-amber-600" : "text-muted-foreground")}>
                                                                                    {currentValue.length}/1024 حرف
                                                                                    {currentValue.length > 900 && " ⚠ قارب الحد الأقصى"}
                                                                                </p>
                                                                            </div>
                                                                        )}
                                                                        {/* M05: Warning for auto-broadcast-text exceeding 1024 chars */}
                                                                        {selectedSource === '__auto_broadcast_text__' && draft.message_text.length > 1024 && (
                                                                            <p className="text-[9px] text-amber-600 mr-12">
                                                                                ⚠ نص الرسالة ({draft.message_text.length} حرف) يتجاوز حد 1024 حرف — سيتم اقتطاعه تلقائياً عند الإرسال
                                                                            </p>
                                                                        )}
                                                                        {selectedSource === '__auto_catalog_text__' && draft.message_text.length > 1024 && (
                                                                            <p className="text-[9px] text-amber-600 mr-12">
                                                                                ⚠ نص الكتالوج ({draft.message_text.length} حرف) قد يتجاوز حد 1024 حرف — سيتم اقتطاعه تلقائياً
                                                                            </p>
                                                                        )}
                                                                        {/* Show suggestion hint if param is empty */}
                                                                        {!selectedSource || selectedSource === '__empty__' ? (
                                                                            <p className="text-[9px] text-amber-600 mr-12">
                                                                                ⚠ لم يتم اختيار مصدر — {defaultSuggestion
                                                                                    ? <button
                                                                                        className="underline hover:no-underline"
                                                                                        onClick={() => setDraft({
                                                                                            ...draft,
                                                                                            message_template_params: { ...draft.message_template_params, [paramKey]: defaultSuggestion },
                                                                                        })}
                                                                                      >
                                                                                        استخدم الاقتراح
                                                                                      </button>
                                                                                    : 'اختر مصدر بيانات أو اكتب قيمة مخصصة'
                                                                                }
                                                                            </p>
                                                                        ) : null}
                                                                    </div>
                                                                )
                                                            })}
                                                            <p className="text-[9px] text-green-600/70 bg-green-50 rounded px-2 py-1">
                                                                يمكنك اختيار أي مصدر بيانات لأي متغير — مثلاً ضع اسم العميل في {"{{2}}"} وتفاصيل المنتجات في {"{{1}}"} حسب تصميم القالب في Meta
                                                            </p>
                                                        </div>
                                                    )
                                                })()}
                                            </div>
                                        )
                                    })()}
                                    {!draft.message_template_id && (
                                        <p className="text-[10px] text-amber-600 flex items-center gap-1">
                                            <AlertTriangle className="h-3 w-3" />
                                            بدون قالب: سيتم تخطي المستلمين خارج نافذة 24 ساعة
                                        </p>
                                    )}
                                </div>
                            )}

                            {draft.channels.includes("email") && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label>عنوان البريد الإلكتروني *</Label>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 h-7 text-xs"
                                            disabled={aiLoading}
                                            onClick={() => callAiEnhance("suggest_subject", {
                                                subject_context: draft.message_text || draft.name || promoText
                                            })}
                                        >
                                            {aiLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                                            اقتراح عناوين
                                        </Button>
                                    </div>
                                    <Input
                                        placeholder="عنوان الرسالة..."
                                        value={draft.subject}
                                        onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                                    />
                                    {aiSuggestions.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {aiSuggestions.map((s, i) => (
                                                <button
                                                    key={i}
                                                    className="px-2 py-1 rounded-md bg-violet-50 border border-violet-200 text-xs text-violet-700 hover:bg-violet-100 transition-colors"
                                                    onClick={() => setDraft(prev => ({ ...prev, subject: s }))}
                                                >
                                                    {s}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {broadcastMode !== "custom" ? (
                                <div className="space-y-3">
                                    {/* Mode label */}
                                    <Label className="text-sm font-medium">
                                        {broadcastMode === "product" ? "محتوى رسالة المنتجات" : "محتوى رسالة الخدمات"}
                                    </Label>

                                    {/* Show AI-generated message if available, otherwise show auto-generate info */}
                                    {draft.message_text.trim() ? (
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <Label className="flex items-center gap-1.5 text-xs">
                                                    <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                                                    رسالة تسويقية (أنشأها الذكاء الاصطناعي)
                                                </Label>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-7 text-xs text-muted-foreground"
                                                    onClick={() => setDraft(prev => ({ ...prev, message_text: "" }))}
                                                >
                                                    مسح واستخدام النص التلقائي
                                                </Button>
                                            </div>
                                            <Textarea
                                                value={draft.message_text}
                                                onChange={(e) => setDraft({ ...draft, message_text: e.target.value })}
                                                rows={6}
                                                dir="rtl"
                                                className="border-violet-200"
                                            />
                                            <p className="text-xs text-muted-foreground">
                                                {draft.message_text.length} حرف — يمكنك تعديل النص يدوياً
                                            </p>
                                            <p className="text-[10px] text-violet-600 bg-violet-50 dark:bg-violet-950/20 rounded px-2 py-1.5">
                                                💡 بما أنك أنشأت رسالة مخصصة، ستُرسل هذه الرسالة لجميع المستلمين بدلاً من النص التلقائي. لاستخدام النص التلقائي من الكتالوج اضغط &quot;مسح واستخدام النص التلقائي&quot;.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="p-4 rounded-lg border-2 border-dashed border-primary/30 bg-primary/5 space-y-2">
                                            <div className="flex items-center gap-2 text-sm font-medium">
                                                {broadcastMode === "product" ? (
                                                    <><ShoppingBag className="h-4 w-4 text-primary" /> الوضع الافتراضي: رسالة تلقائية من الكتالوج</>
                                                ) : (
                                                    <><Briefcase className="h-4 w-4 text-primary" /> الوضع الافتراضي: رسالة تلقائية من الكتالوج</>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                {broadcastMode === "product"
                                                    ? `سيتم إنشاء رسالة تحتوي على ${selectedProductIds.length} منتج مع الأسماء والأسعار والوصف — تُنشأ لحظة الإرسال من بيانات الكتالوج.`
                                                    : `سيتم إنشاء رسالة تحتوي على ${selectedServiceIds.length} خدمة مع الأسماء والرسوم والمدة — تُنشأ لحظة الإرسال من بيانات الكتالوج.`
                                                }
                                                {promoText && <><br />✚ النص الترويجي الإضافي: &quot;{promoText}&quot;</>}
                                            </p>
                                        </div>
                                    )}

                                    {/* AI Enhance separator */}
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1 h-px bg-border" />
                                        <span className="text-[10px] text-muted-foreground">أو</span>
                                        <div className="flex-1 h-px bg-border" />
                                    </div>

                                    {/* AI Enhance for product/service mode */}
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 w-full"
                                        disabled={aiLoading}
                                        onClick={() => callAiEnhance(
                                            broadcastMode === "product" ? "generate_product_message" : "generate_service_message",
                                            broadcastMode === "product"
                                                ? { products: products.filter(p => selectedProductIds.includes(p.id)), promo_text: promoText }
                                                : { services: services.filter(s => selectedServiceIds.includes(s.id)), promo_text: promoText }
                                        )}
                                    >
                                        {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                        {draft.message_text.trim() ? "إعادة إنشاء رسالة تسويقية بالذكاء الاصطناعي" : "إنشاء رسالة تسويقية بالذكاء الاصطناعي بدلاً من النص التلقائي"}
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label>نص الرسالة *</Label>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50"
                                            disabled={aiLoading || !draft.message_text.trim()}
                                            onClick={() => callAiEnhance("enhance_message")}
                                        >
                                            {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                                            تحسين بالذكاء الاصطناعي
                                        </Button>
                                    </div>
                                    <Textarea
                                        placeholder="اكتب رسالتك هنا..."
                                        value={draft.message_text}
                                        onChange={(e) => setDraft({ ...draft, message_text: e.target.value })}
                                        rows={6}
                                        dir="rtl"
                                    />
                                    <p className="text-sm text-muted-foreground">
                                        {draft.message_text.length} حرف
                                    </p>
                                </div>
                            )}

                            {/* AI Suggestions / Variations / Insights */}
                            {(aiVariations.length > 0 || aiSuggestions.length > 0 || aiInsights.length > 0) && (
                                <div className="space-y-3 p-4 rounded-lg border border-violet-200 bg-violet-50/50 dark:bg-violet-950/10">
                                    <p className="text-xs font-semibold text-violet-700 flex items-center gap-1.5">
                                        <Sparkles className="h-3.5 w-3.5" />
                                        اقتراحات الذكاء الاصطناعي
                                    </p>
                                    {aiVariations.length > 0 && (
                                        <div className="space-y-1.5">
                                            <p className="text-[10px] font-medium text-violet-600">نسخ بديلة:</p>
                                            {aiVariations.map((v, i) => (
                                                <button
                                                    key={i}
                                                    className="w-full text-right p-2 rounded-md bg-white dark:bg-gray-900 border border-violet-100 text-xs hover:border-violet-300 transition-colors"
                                                    onClick={() => {
                                                        setDraft(prev => ({ ...prev, message_text: v }))
                                                        toast({ title: "تم التطبيق", description: "تم استخدام النسخة البديلة" })
                                                    }}
                                                >
                                                    <span className="line-clamp-2">{v}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    {aiSuggestions.length > 0 && (
                                        <div className="space-y-1">
                                            <p className="text-[10px] font-medium text-violet-600">اقتراحات:</p>
                                            {aiSuggestions.map((s, i) => (
                                                <p key={i} className="text-xs text-violet-700">• {s}</p>
                                            ))}
                                        </div>
                                    )}
                                    {aiInsights.length > 0 && (
                                        <div className="space-y-1">
                                            <p className="text-[10px] font-medium text-violet-600">رؤى وتحليلات:</p>
                                            {aiInsights.map((ins, i) => (
                                                <p key={i} className="text-xs text-violet-700">💡 {ins}</p>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Step 2: Schedule */}
                    {step === 2 && (
                        <div className="space-y-6">
                            <div className="space-y-4">
                                <Label>موعد الإرسال</Label>
                                <div className="grid grid-cols-2 gap-4">
                                    <label
                                        className={cn(
                                            "flex items-center gap-3 p-4 rounded-lg border cursor-pointer transition-colors",
                                            draft.schedule_type === "immediate"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="schedule_type"
                                            checked={draft.schedule_type === "immediate"}
                                            onChange={() => setDraft({ ...draft, schedule_type: "immediate" })}
                                            className="sr-only"
                                        />
                                        <Send className="h-5 w-5" />
                                        <div>
                                            <p className="font-medium">إرسال فوري</p>
                                            <p className="text-sm text-muted-foreground">البدء فور الإنشاء</p>
                                        </div>
                                    </label>

                                    <label
                                        className={cn(
                                            "flex items-center gap-3 p-4 rounded-lg border cursor-pointer transition-colors",
                                            draft.schedule_type === "scheduled"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="schedule_type"
                                            checked={draft.schedule_type === "scheduled"}
                                            onChange={() => setDraft({ ...draft, schedule_type: "scheduled" })}
                                            className="sr-only"
                                        />
                                        <Clock className="h-5 w-5" />
                                        <div>
                                            <p className="font-medium">جدولة</p>
                                            <p className="text-sm text-muted-foreground">تحديد موعد لاحق</p>
                                        </div>
                                    </label>
                                </div>
                            </div>

                            {draft.schedule_type === "scheduled" && (
                                <div className="space-y-2">
                                    <Label>تاريخ ووقت الإرسال</Label>
                                    <Input
                                        type="datetime-local"
                                        value={draft.scheduled_at}
                                        onChange={(e) => setDraft({ ...draft, scheduled_at: e.target.value })}
                                        dir="ltr"
                                    />
                                </div>
                            )}

                            <div className="space-y-4 pt-4 border-t">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label>احترام ساعات الهدوء</Label>
                                        <p className="text-sm text-muted-foreground">
                                            إيقاف الإرسال خلال ساعات الليل
                                        </p>
                                    </div>
                                    <Switch
                                        checked={draft.respect_quiet_hours}
                                        onCheckedChange={(checked) =>
                                            setDraft({ ...draft, respect_quiet_hours: checked })
                                        }
                                    />
                                </div>

                                {draft.respect_quiet_hours && (
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label>بداية الهدوء</Label>
                                            <Input
                                                type="time"
                                                value={draft.quiet_start_time}
                                                onChange={(e) => setDraft({ ...draft, quiet_start_time: e.target.value })}
                                                dir="ltr"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>نهاية الهدوء</Label>
                                            <Input
                                                type="time"
                                                value={draft.quiet_end_time}
                                                onChange={(e) => setDraft({ ...draft, quiet_end_time: e.target.value })}
                                                dir="ltr"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label>سرعة الإرسال (رسالة/ثانية)</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={50}
                                        value={draft.messages_per_second}
                                        onChange={(e) => setDraft({ ...draft, messages_per_second: parseInt(e.target.value) || 10 })}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Step 3: Review */}
                    {step === 3 && (
                        <div className="space-y-6">
                            <div className="grid gap-3">
                                {/* Campaign type + name — click to go to step 0 */}
                                <button
                                    onClick={() => jumpToStep(0)}
                                    className="p-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors text-right group"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">تعديل ←</span>
                                        <p className="text-xs text-muted-foreground">نوع الحملة</p>
                                    </div>
                                    <div className="flex items-center gap-2 font-medium">
                                        {broadcastMode === "product" && <><ShoppingBag className="h-4 w-4" /> بث منتجات ({selectedProductIds.length} منتج)</>}
                                        {broadcastMode === "service" && <><Briefcase className="h-4 w-4" /> إعلان خدمات ({selectedServiceIds.length} خدمة)</>}
                                        {broadcastMode === "custom" && <><MessageSquare className="h-4 w-4" /> رسالة مخصصة</>}
                                    </div>
                                    {draft.name && <p className="text-sm mt-1">{draft.name}</p>}
                                    {broadcastMode === "product" && selectedProductIds.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mt-2">
                                            {products.filter(p => selectedProductIds.includes(p.id)).map(p => (
                                                <Badge key={p.id} variant="secondary" className="text-[10px]">
                                                    {p.name_ar}
                                                    {p.price != null && <span className="mr-1 text-muted-foreground">{p.sale_price && p.sale_price < p.price ? p.sale_price : p.price} {p.currency || "SAR"}</span>}
                                                </Badge>
                                            ))}
                                        </div>
                                    )}
                                    {broadcastMode === "service" && selectedServiceIds.length > 0 && (
                                        <div className="flex flex-wrap gap-1 mt-2">
                                            {services.filter(s => selectedServiceIds.includes(s.id)).map(s => (
                                                <Badge key={s.id} variant="secondary" className="text-[10px]">
                                                    {s.service_name_ar}
                                                    {s.fees_text && <span className="mr-1 text-muted-foreground">{s.fees_text}</span>}
                                                </Badge>
                                            ))}
                                        </div>
                                    )}
                                    {promoText && broadcastMode !== "custom" && (
                                        <p className="text-xs text-muted-foreground mt-1.5 italic">نص إضافي: {promoText}</p>
                                    )}
                                </button>

                                {/* Audience — click to go to step 0 */}
                                <button
                                    onClick={() => jumpToStep(0)}
                                    className="p-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors text-right group"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">تعديل ←</span>
                                        <p className="text-xs text-muted-foreground">الجمهور</p>
                                    </div>
                                    <p className="font-medium">
                                        {selectedList?.name || "غير محدد"} ({selectedList?.contact_count || 0} جهة اتصال)
                                    </p>
                                </button>

                                {/* Channels + Message — click to go to step 1 */}
                                <button
                                    onClick={() => jumpToStep(1)}
                                    className="p-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors text-right group"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">تعديل ←</span>
                                        <p className="text-xs text-muted-foreground">القنوات</p>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 mt-1">
                                        {draft.channels.map((channel) => {
                                            const ch = CHANNELS.find(c => c.id === channel)
                                            return (
                                                <Badge key={channel} variant="secondary" className="text-xs">
                                                    {ch?.label || channel}
                                                </Badge>
                                            )
                                        })}
                                    </div>
                                </button>

                                <button
                                    onClick={() => jumpToStep(1)}
                                    className="p-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors text-right group"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">تعديل ←</span>
                                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                                            الرسالة
                                            {draft.message_text.trim() && broadcastMode !== "custom" && (
                                                <Badge variant="secondary" className="text-[9px] px-1 py-0 bg-violet-100 text-violet-700 border-0">AI</Badge>
                                            )}
                                        </p>
                                    </div>
                                    {draft.message_text.trim() ? (
                                        <p className="font-medium whitespace-pre-wrap line-clamp-3 text-sm">{draft.message_text}</p>
                                    ) : (
                                        <p className="text-sm text-muted-foreground italic">
                                            {broadcastMode === "product"
                                                ? `سيتم إنشاء الرسالة تلقائياً (${selectedProductIds.length} منتج)`
                                                : broadcastMode === "service"
                                                    ? `سيتم إنشاء الرسالة تلقائياً (${selectedServiceIds.length} خدمة)`
                                                    : "لا يوجد نص"}
                                        </p>
                                    )}
                                </button>

                                {/* WhatsApp Template — warning when NO template selected but needed */}
                                {draft.channels.includes("whatsapp") && !draft.message_template_id && previewSummary && previewSummary.requires_template > 0 && (
                                    <div className="p-4 rounded-lg bg-red-50/70 dark:bg-red-950/20 border border-red-300 text-right space-y-2">
                                        <div className="flex items-center gap-2">
                                            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                                            <p className="text-xs font-bold text-red-700">تنبيه: لم يتم اختيار قالب واتساب</p>
                                        </div>
                                        <p className="text-xs text-red-600">
                                            {previewSummary.requires_template} مستلم خارج نافذة 24 ساعة <strong>سيتم تخطيهم</strong> لأنه لا يوجد قالب معتمد.
                                            لتغطية جميع المستلمين، ارجع لخطوة الرسالة واختر قالب واتساب.
                                        </p>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="text-xs border-red-300 text-red-700 hover:bg-red-100"
                                            onClick={() => jumpToStep(1)}
                                        >
                                            اختيار قالب واتساب ←
                                        </Button>
                                    </div>
                                )}

                                {/* M08+U02: Template cost estimate */}
                                {draft.channels.includes("whatsapp") && draft.message_template_id && previewSummary && previewSummary.requires_template > 0 && (() => {
                                    const selectedTpl = waTemplates.find(t => t.name === draft.message_template_id)
                                    const isMarketing = selectedTpl?.category === 'MARKETING'
                                    const costPerMsg = isMarketing ? 0.082 : 0.035
                                    const totalCost = previewSummary.requires_template * costPerMsg
                                    return (
                                        <div className="p-3 rounded-lg bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 text-right space-y-1">
                                            <p className="text-xs font-medium text-blue-700 flex items-center gap-1.5">
                                                💰 تقدير تكلفة القوالب
                                            </p>
                                            <div className="grid grid-cols-3 gap-2 text-center">
                                                <div>
                                                    <p className="text-lg font-bold text-blue-700">{previewSummary.requires_template}</p>
                                                    <p className="text-[9px] text-blue-600">رسالة مدفوعة</p>
                                                </div>
                                                <div>
                                                    <p className="text-lg font-bold text-blue-700">~{costPerMsg.toFixed(3)}</p>
                                                    <p className="text-[9px] text-blue-600">ر.س/رسالة ({isMarketing ? 'تسويقي' : 'خدمي'})</p>
                                                </div>
                                                <div>
                                                    <p className="text-lg font-bold text-blue-700">~{totalCost.toFixed(2)}</p>
                                                    <p className="text-[9px] text-blue-600">ر.س تقدير إجمالي</p>
                                                </div>
                                            </div>
                                            <p className="text-[9px] text-blue-500">
                                                * التكلفة تقديرية وتختلف حسب المنطقة الجغرافية للمستلم. المستلمون داخل النافذة ({previewSummary.free_messages || 0}) يتلقون الرسالة مجاناً.
                                            </p>
                                        </div>
                                    )
                                })()}

                                {/* WhatsApp Template — shown when template is selected */}
                                {draft.channels.includes("whatsapp") && draft.message_template_id && (
                                    <button
                                        onClick={() => jumpToStep(1)}
                                        className="p-4 rounded-lg bg-green-50/50 dark:bg-green-950/10 border border-green-200 hover:bg-green-50 transition-colors text-right group"
                                    >
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">تعديل ←</span>
                                            <p className="text-xs text-green-700 font-medium">قالب واتساب</p>
                                        </div>
                                        <p className="font-mono text-sm font-semibold text-green-800" dir="ltr">{draft.message_template_id}</p>
                                        {Object.keys(draft.message_template_params).length > 0 && (() => {
                                            const reviewSourceLabels: Record<string, string> = {
                                                '__auto_customer_name__': '🧑 اسم العميل',
                                                '__auto_catalog_text__': broadcastMode === 'product' ? '🛍️ تفاصيل المنتجات' : '📋 تفاصيل الخدمات',
                                                '__auto_broadcast_text__': '📝 نص الرسالة',
                                            }
                                            return (
                                                <div className="flex flex-wrap gap-1 mt-1.5">
                                                    {Object.entries(draft.message_template_params).map(([k, v]) => (
                                                        v && <Badge key={k} variant="secondary" className="text-[10px] font-mono">
                                                            {`{{${k}}}`} = {reviewSourceLabels[v] || v}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            )
                                        })()}
                                        <p className="text-[10px] text-green-600 mt-1">
                                            سيُستخدم للمستلمين خارج نافذة 24 ساعة (رسالة مدفوعة)
                                        </p>
                                    </button>
                                )}

                                {/* Schedule — click to go to step 2 */}
                                <button
                                    onClick={() => jumpToStep(2)}
                                    className="p-4 rounded-lg bg-muted/50 hover:bg-muted/80 transition-colors text-right group"
                                >
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity">تعديل ←</span>
                                        <p className="text-xs text-muted-foreground">الجدولة</p>
                                    </div>
                                    <p className="font-medium flex items-center gap-2">
                                        {draft.schedule_type === "immediate" ? (
                                            <><Send className="h-3.5 w-3.5" /> إرسال فوري</>
                                        ) : (
                                            <><Clock className="h-3.5 w-3.5" /> مجدول: {draft.scheduled_at ? new Date(draft.scheduled_at).toLocaleString("ar-SA", { dateStyle: "medium", timeStyle: "short" }) : "غير محدد"}</>
                                        )}
                                    </p>
                                    {draft.respect_quiet_hours && (
                                        <p className="text-xs text-muted-foreground mt-1">
                                            ساعات الهدوء: {draft.quiet_start_time} - {draft.quiet_end_time} • السرعة: {draft.messages_per_second} رسالة/ثانية
                                        </p>
                                    )}
                                </button>

                                {/* Window State / Template Preview */}
                                {previewLoading ? (
                                    <div className="p-4 rounded-lg border border-dashed flex items-center justify-center gap-2">
                                        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                                        <span className="text-sm text-muted-foreground">جاري تحليل حالة نوافذ الرسائل...</span>
                                    </div>
                                ) : previewSummary ? (
                                    <div className="p-4 rounded-lg border space-y-3">
                                        <p className="text-sm font-medium flex items-center gap-2">
                                            <Users className="h-4 w-4" />
                                            تحليل المستلمين ونوافذ الرسائل
                                        </p>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="p-3 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-center">
                                                <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">{previewSummary.free_messages}</p>
                                                <p className="text-xs text-emerald-600 dark:text-emerald-500">رسائل مجانية (نافذة مفتوحة)</p>
                                            </div>
                                            <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-center">
                                                <p className="text-2xl font-bold text-amber-700 dark:text-amber-400">{previewSummary.requires_template}</p>
                                                <p className="text-xs text-amber-600 dark:text-amber-500">تتطلب قالب مدفوع (نافذة منتهية)</p>
                                            </div>
                                        </div>
                                        {previewSummary.requires_template > 0 && draft.message_template_id && (
                                            <div className="p-3 rounded-md bg-blue-50 dark:bg-blue-950/20 border border-blue-200 space-y-1">
                                                <p className="text-xs font-medium text-blue-700 flex items-center gap-1.5">
                                                    💰 تقدير التكلفة
                                                </p>
                                                <p className="text-sm font-bold text-blue-800">
                                                    ~{(previewSummary.requires_template * 0.14).toFixed(2)} ريال
                                                </p>
                                                <p className="text-[10px] text-blue-600">
                                                    {previewSummary.requires_template} رسالة قالب × ~0.14 ريال/رسالة (تسويقي، السعودية)
                                                </p>
                                                <p className="text-[9px] text-blue-500/70">
                                                    التكلفة الفعلية تعتمد على فئة القالب والبلد. القوالب الخدمية أرخص (~0.07 ريال).
                                                </p>
                                            </div>
                                        )}
                                        {previewSummary.requires_template > 0 && (
                                            <div className="flex items-start gap-2 p-3 rounded-md bg-amber-50 dark:bg-amber-950/20 border border-amber-200">
                                                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                                <div className="text-xs text-amber-700 dark:text-amber-400">
                                                    <p className="font-medium">تنبيه: {previewSummary.requires_template} مستلم خارج نافذة الرسائل المجانية</p>
                                                    <ul className="mt-1 space-y-0.5 list-disc list-inside">
                                                        {previewSummary.by_channel.whatsapp?.requires_template > 0 && (
                                                            <li>واتساب: {previewSummary.by_channel.whatsapp.requires_template} مستلم — سيتم استخدام قالب مدفوع (يتطلب إعداد قالب معتمد)</li>
                                                        )}
                                                        {previewSummary.by_channel.messenger?.requires_template > 0 && (
                                                            <li>ماسنجر: {previewSummary.by_channel.messenger.requires_template} مستلم — سيتم تخطيهم (لا يسمح ماسنجر بالرسائل الترويجية خارج النافذة)</li>
                                                        )}
                                                        {previewSummary.by_channel.instagram?.requires_template > 0 && (
                                                            <li>انستغرام: {previewSummary.by_channel.instagram.requires_template} مستلم — سيتم تخطيهم (لا يسمح انستغرام بالرسائل الترويجية خارج النافذة)</li>
                                                        )}
                                                    </ul>
                                                </div>
                                            </div>
                                        )}
                                        {/* Per-channel breakdown */}
                                        {Object.keys(previewSummary.by_channel).length > 1 && (
                                            <div className="space-y-1.5">
                                                <p className="text-xs font-medium text-muted-foreground">تفصيل حسب القناة:</p>
                                                {Object.entries(previewSummary.by_channel).map(([ch, stats]) => {
                                                    const chLabel = CHANNELS.find(c => c.id === ch)?.label || ch
                                                    return (
                                                        <div key={ch} className="flex items-center justify-between text-xs px-2 py-1 rounded bg-muted/50">
                                                            <span>{chLabel}</span>
                                                            <span>
                                                                <span className="text-emerald-600">{stats.total - stats.requires_template} مجاني</span>
                                                                {stats.requires_template > 0 && (
                                                                    <span className="text-amber-600 mr-2"> • {stats.requires_template} قالب</span>
                                                                )}
                                                            </span>
                                                        </div>
                                                    )
                                                })}
                                            </div>
                                        )}
                                    </div>
                                ) : null}

                                {/* AI Audience Analysis */}
                                {previewSummary && (
                                    <div className="space-y-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50 w-full"
                                            disabled={aiLoading}
                                            onClick={() => callAiEnhance("analyze_audience", {
                                                audience_stats: {
                                                    total: previewSummary.total_recipients,
                                                    by_channel: Object.fromEntries(
                                                        Object.entries(previewSummary.by_channel).map(([ch, s]) => [ch, s.total])
                                                    ),
                                                    window_open: previewSummary.window_open,
                                                    window_closed: previewSummary.window_closed,
                                                },
                                            })}
                                        >
                                            {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                            تحليل الجمهور بالذكاء الاصطناعي
                                        </Button>
                                        {aiInsights.length > 0 && (
                                            <div className="p-3 rounded-lg border border-violet-200 bg-violet-50/50 dark:bg-violet-950/10 space-y-1.5">
                                                <p className="text-xs font-semibold text-violet-700 flex items-center gap-1">
                                                    <Sparkles className="h-3 w-3" /> رؤى الذكاء الاصطناعي
                                                </p>
                                                {aiInsights.map((ins, i) => (
                                                    <p key={i} className="text-xs text-violet-700">💡 {ins}</p>
                                                ))}
                                                {aiSuggestions.length > 0 && (
                                                    <>
                                                        <p className="text-xs font-semibold text-violet-700 mt-2">توصيات:</p>
                                                        {aiSuggestions.map((s, i) => (
                                                            <p key={i} className="text-xs text-violet-700">• {s}</p>
                                                        ))}
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Navigation */}
            <div className="flex justify-between">
                <Button
                    variant="outline"
                    onClick={handleBack}
                    disabled={step === 0}
                >
                    <ArrowRight className="h-4 w-4 ml-2" />
                    السابق
                </Button>

                {step < STEPS.length - 1 ? (
                    <Button onClick={handleNext}>
                        التالي
                        <ArrowLeft className="h-4 w-4 mr-2" />
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            onClick={() => handleSubmit(false)}
                            disabled={submitting}
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            حفظ كمسودة
                        </Button>
                        <Button
                            onClick={() => handleSubmit(true)}
                            disabled={submitting}
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            {draft.schedule_type === "scheduled" && draft.scheduled_at ? (
                                <><Clock className="h-4 w-4 ml-2" />جدولة الحملة</>
                            ) : (
                                <><Send className="h-4 w-4 ml-2" />إنشاء وبدء الإرسال</>
                            )}
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}
