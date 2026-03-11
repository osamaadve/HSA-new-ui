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

// =====================================================
// TYPES
// =====================================================

interface ContactList {
    id: string
    name: string
    contact_count: number
    list_type: string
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
            // Fetch contact lists (tenant context handled by API route)
            const response = await fetch(`/api/contact-lists`)
            if (response.ok) {
                const data = await response.json()
                setContactLists(data.lists || [])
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
    }, [broadcastMode, fetchCatalog])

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
                if (draft.audience_type === "list" && !draft.list_id) return false
                return true
            case 1:
                if (draft.channels.length === 0) return false
                if (broadcastMode === "custom" && !draft.message_text.trim()) return false
                return true
            case 2:
                if (draft.schedule_type === "scheduled" && !draft.scheduled_at) return false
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
        setSubmitting(true)

        try {
            let response: Response

            // If AI generated a message (stored in draft.message_text), use the standard
            // broadcast API so the AI text is sent. Otherwise use product/service API
            // which auto-generates message from catalog data.
            const hasAiMessage = draft.message_text.trim().length > 0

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
                        scheduled_at: draft.scheduled_at || null,
                        include_prices: true,
                        promo_text: promoText || null,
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
                        scheduled_at: draft.scheduled_at || null,
                        include_fees: true,
                        announcement_text: promoText || null,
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
                        description: draft.description || (
                            broadcastMode !== "custom" ? `تم إنشاء الرسالة بواسطة الذكاء الاصطناعي — ${broadcastMode === "product" ? "بث منتجات" : "إعلان خدمات"}` : undefined
                        ),
                    }),
                })
            }

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            // Start immediately if requested
            if (startImmediately && data.broadcast_id) {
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
            } else {
                toast({
                    title: "تم الإنشاء",
                    description: "تم إنشاء الحملة بنجاح",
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
                                                    onClick={() => router.push("/manager-contact-lists")}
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
                                    <p className="text-sm text-muted-foreground">
                                        سيتم الإرسال إلى {selectedList.contact_count} جهة اتصال
                                    </p>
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
                                    {CHANNELS.map((channel) => (
                                        <label
                                            key={channel.id}
                                            className={cn(
                                                "flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer transition-colors",
                                                draft.channels.includes(channel.id)
                                                    ? "border-primary bg-primary/5"
                                                    : "border-muted hover:border-muted-foreground"
                                            )}
                                        >
                                            <Checkbox
                                                checked={draft.channels.includes(channel.id)}
                                                onCheckedChange={(checked) => {
                                                    if (checked) {
                                                        setDraft({ ...draft, channels: [...draft.channels, channel.id] })
                                                    } else {
                                                        setDraft({ ...draft, channels: draft.channels.filter(c => c !== channel.id) })
                                                    }
                                                }}
                                            />
                                            <div className={cn("w-3 h-3 rounded-full", channel.color)} />
                                            <span>{channel.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* WhatsApp Template Configuration — shown when WhatsApp is selected */}
                            {draft.channels.includes("whatsapp") && (
                                <div className="space-y-2 p-3 rounded-lg border border-green-200 bg-green-50/50 dark:bg-green-950/10">
                                    <div className="flex items-center gap-2">
                                        <AlertTriangle className="h-3.5 w-3.5 text-green-700" />
                                        <Label className="text-xs font-medium text-green-700">قالب واتساب (للمستلمين خارج النافذة)</Label>
                                    </div>
                                    <p className="text-[10px] text-green-600">
                                        المستلمون الذين لم يرسلوا رسالة خلال 24 ساعة يتطلبون قالب رسالة معتمد من Meta.
                                        بدون قالب، سيتم تخطي هؤلاء المستلمين.
                                    </p>
                                    <Input
                                        placeholder="اسم القالب المعتمد من Meta (مثال: broadcast_promo_v1)"
                                        value={draft.message_template_id}
                                        onChange={(e) => setDraft({ ...draft, message_template_id: e.target.value })}
                                        className="text-sm border-green-200"
                                        dir="ltr"
                                    />
                                    {draft.message_template_id && (
                                        <p className="text-[10px] text-emerald-600 flex items-center gap-1">
                                            <CheckCircle className="h-3 w-3" />
                                            سيتم استخدام القالب &quot;{draft.message_template_id}&quot; للمستلمين خارج النافذة
                                        </p>
                                    )}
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
                                    {/* Show AI-generated message if available, otherwise show auto-generate info */}
                                    {draft.message_text.trim() ? (
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <Label className="flex items-center gap-1.5">
                                                    <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                                                    رسالة تسويقية (أنشأها الذكاء الاصطناعي)
                                                </Label>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-7 text-xs text-muted-foreground"
                                                    onClick={() => setDraft(prev => ({ ...prev, message_text: "" }))}
                                                >
                                                    مسح وإعادة إنشاء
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
                                        </div>
                                    ) : (
                                        <div className="p-4 rounded-lg border border-dashed bg-muted/30 space-y-2">
                                            <div className="flex items-center gap-2 text-sm font-medium">
                                                {broadcastMode === "product" ? (
                                                    <><ShoppingBag className="h-4 w-4" /> الرسالة ستُنشأ تلقائياً من بيانات المنتجات</>
                                                ) : (
                                                    <><Briefcase className="h-4 w-4" /> الرسالة ستُنشأ تلقائياً من بيانات الخدمات</>
                                                )}
                                            </div>
                                            <p className="text-xs text-muted-foreground">
                                                {broadcastMode === "product"
                                                    ? `سيتم إنشاء رسالة تحتوي على ${selectedProductIds.length} منتج مع الأسعار والوصف`
                                                    : `سيتم إنشاء رسالة تحتوي على ${selectedServiceIds.length} خدمة مع الرسوم والمتطلبات`
                                                }
                                                {promoText && " + النص الترويجي الإضافي"}
                                            </p>
                                            <p className="text-xs text-violet-600 font-medium">💡 أو استخدم الذكاء الاصطناعي لإنشاء رسالة تسويقية احترافية</p>
                                        </div>
                                    )}
                                    {/* AI Enhance for product/service mode */}
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        className="gap-1.5 border-violet-200 text-violet-700 hover:bg-violet-50"
                                        disabled={aiLoading}
                                        onClick={() => callAiEnhance(
                                            broadcastMode === "product" ? "generate_product_message" : "generate_service_message",
                                            broadcastMode === "product"
                                                ? { products: products.filter(p => selectedProductIds.includes(p.id)), promo_text: promoText }
                                                : { services: services.filter(s => selectedServiceIds.includes(s.id)), promo_text: promoText }
                                        )}
                                    >
                                        {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                                        إنشاء رسالة تسويقية بالذكاء الاصطناعي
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
                                            <><Clock className="h-3.5 w-3.5" /> مجدول: {draft.scheduled_at}</>
                                        )}
                                    </p>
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
                            <Send className="h-4 w-4 ml-2" />
                            إنشاء وبدء الإرسال
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}
