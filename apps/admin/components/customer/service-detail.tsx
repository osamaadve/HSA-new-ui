"use client"

import { useState } from "react"
import {
    Clock,
    Coins,
    FileText,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    Heart,
    Share2,
    ExternalLink,
    Play,
    ChevronLeft,
    ChevronRight,
    X,
    Star,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export interface ServiceDetailData {
    id: string
    section_code: string
    section_name_ar: string
    service_name_ar: string
    service_name_en?: string
    description_ar?: string
    description_en?: string
    agency_name_ar?: string
    conditions?: string[]
    required_documents?: string[]
    fees_text?: string
    fees_amount?: number
    duration_text?: string
    duration_hours?: number
    workflow?: { step: number; text: string }[]
    legal_reference?: string
    primary_image_url?: string
    media?: { id: string; file_path?: string; external_url?: string; source_type: string; file_name: string; mime_type: string; usage_type: string; display_order: number }[]
    is_featured?: boolean
}

interface ServiceDetailProps {
    service: ServiceDetailData
    onClose?: () => void
    onFavorite?: (service: ServiceDetailData) => void
    onCreateTicket?: (service: ServiceDetailData) => void
    isFavorite?: boolean
    className?: string
}

export function ServiceDetail({
    service,
    onClose,
    onFavorite,
    onCreateTicket,
    isFavorite = false,
    className,
}: ServiceDetailProps) {
    const [lightboxOpen, setLightboxOpen] = useState(false)
    const [lightboxIndex, setLightboxIndex] = useState(0)

    const getMediaUrl = (item: { source_type: string; external_url?: string; file_path?: string }) => {
        if (item.source_type === 'external_url') return item.external_url || ''
        if (item.file_path) {
            const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
            return `${supabaseUrl}/storage/v1/object/public/tenant-media/${item.file_path}`
        }
        return ''
    }

    const imageMedia = (service.media || []).filter(m => m.usage_type === 'thumbnail' || m.usage_type === 'gallery')
    const videoMedia = (service.media || []).find(m => m.usage_type === 'video')

    const allImages = imageMedia.length > 0
        ? imageMedia.map(m => ({ url: getMediaUrl(m), alt_ar: m.file_name }))
        : service.primary_image_url
        ? [{ url: service.primary_image_url, alt_ar: service.service_name_ar }]
        : []

    const handleShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: service.service_name_ar,
                    text: service.description_ar || "",
                    url: window.location.href,
                })
            } catch (error) {
                // User cancelled or share failed
            }
        }
    }

    const openLightbox = (index: number) => {
        setLightboxIndex(index)
        setLightboxOpen(true)
    }

    const nextImage = () => {
        setLightboxIndex((prev) => (prev + 1) % allImages.length)
    }

    const prevImage = () => {
        setLightboxIndex((prev) => (prev - 1 + allImages.length) % allImages.length)
    }

    return (
        <div className={cn("space-y-6", className)}>
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline">{service.section_name_ar}</Badge>
                        {service.is_featured && (
                            <Badge className="bg-warning">
                                <Star className="h-3 w-3 ms-1 fill-white" />
                                مميز
                            </Badge>
                        )}
                    </div>
                    <h1 className="text-2xl font-bold">{service.service_name_ar}</h1>
                    {service.agency_name_ar && (
                        <p className="text-muted-foreground mt-1">{service.agency_name_ar}</p>
                    )}
                </div>
                <div className="flex gap-2">
                    {onFavorite && (
                        <Button
                            variant="outline"
                            size="icon"
                            onClick={() => onFavorite(service)}
                        >
                            <Heart
                                className={cn(
                                    "h-4 w-4",
                                    isFavorite && "fill-destructive text-destructive"
                                )}
                            />
                        </Button>
                    )}
                    <Button variant="outline" size="icon" onClick={handleShare}>
                        <Share2 className="h-4 w-4" />
                    </Button>
                    {onClose && (
                        <Button variant="ghost" size="icon" onClick={onClose}>
                            <X className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            </div>

            {/* Media Gallery */}
            {allImages.length > 0 && (
                <div className="space-y-2">
                    {/* Main Image */}
                    <div
                        className="relative h-64 rounded-lg overflow-hidden bg-muted cursor-pointer"
                        onClick={() => openLightbox(0)}
                    >
                        <img
                            src={allImages[0].url}
                            alt={allImages[0].alt_ar || service.service_name_ar}
                            className="w-full h-full object-cover"
                        />
                        {videoMedia && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                                <Button
                                    size="lg"
                                    className="rounded-full h-16 w-16"
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        window.open(getMediaUrl(videoMedia), "_blank")
                                    }}
                                >
                                    <Play className="h-8 w-8" />
                                </Button>
                            </div>
                        )}
                    </div>

                    {/* Thumbnails */}
                    {allImages.length > 1 && (
                        <div className="flex gap-2 overflow-x-auto pb-2">
                            {allImages.map((img, index) => (
                                <button
                                    key={index}
                                    className={cn(
                                        "w-20 h-20 rounded-lg overflow-hidden flex-shrink-0 border-2 transition-colors",
                                        index === 0 ? "border-primary" : "border-transparent hover:border-primary/50"
                                    )}
                                    onClick={() => openLightbox(index)}
                                >
                                    <img
                                        src={img.url}
                                        alt={img.alt_ar || ""}
                                        className="w-full h-full object-cover"
                                    />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Quick Info */}
            <div className="grid grid-cols-2 gap-4">
                <Card>
                    <CardContent className="p-4 flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                            <Coins className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <p className="text-sm text-muted-foreground">الرسوم</p>
                            <p className="font-semibold">
                                {service.fees_text || "مجاني"}
                            </p>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4 flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                            <Clock className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <p className="text-sm text-muted-foreground">المدة</p>
                            <p className="font-semibold">
                                {service.duration_text || "غير محدد"}
                            </p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Description */}
            {service.description_ar && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <FileText className="h-5 w-5" />
                            وصف الخدمة
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-muted-foreground whitespace-pre-wrap">
                            {service.description_ar}
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* Conditions */}
            {service.conditions && service.conditions.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <AlertCircle className="h-5 w-5" />
                            الشروط
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-2">
                            {service.conditions.map((condition, index) => (
                                <li key={index} className="flex items-start gap-2">
                                    <CheckCircle2 className="h-5 w-5 text-success mt-0.5 flex-shrink-0" />
                                    <span>{condition}</span>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}

            {/* Required Documents */}
            {service.required_documents && service.required_documents.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <FileText className="h-5 w-5" />
                            المستندات المطلوبة
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="space-y-2">
                            {service.required_documents.map((doc, index) => (
                                <li key={index} className="flex items-start gap-2">
                                    <div className="h-5 w-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                                        <span className="text-xs font-medium text-primary">
                                            {index + 1}
                                        </span>
                                    </div>
                                    <span>{doc}</span>
                                </li>
                            ))}
                        </ul>
                    </CardContent>
                </Card>
            )}

            {/* Workflow */}
            {service.workflow && service.workflow.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2">
                            <ArrowRight className="h-5 w-5" />
                            خطوات التقديم
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {service.workflow
                                .sort((a, b) => a.step - b.step)
                                .map((step, index) => (
                                    <div key={index} className="flex gap-4">
                                        <div className="flex flex-col items-center">
                                            <div className="h-8 w-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-semibold">
                                                {step.step}
                                            </div>
                                            {index < service.workflow!.length - 1 && (
                                                <div className="w-0.5 h-full bg-border mt-2" />
                                            )}
                                        </div>
                                        <div className="flex-1 pb-4">
                                            <p>{step.text}</p>
                                        </div>
                                    </div>
                                ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Legal Reference */}
            {service.legal_reference && (
                <Card>
                    <CardContent className="p-4">
                        <p className="text-sm text-muted-foreground">
                            <span className="font-medium">المرجع القانوني:</span>{" "}
                            {service.legal_reference}
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* CTA */}
            {onCreateTicket && (
                <div className="sticky bottom-4 flex gap-3">
                    <Button
                        className="flex-1"
                        size="lg"
                        onClick={() => onCreateTicket(service)}
                    >
                        <ExternalLink className="h-5 w-5 ms-2" />
                        تقديم طلب
                    </Button>
                </div>
            )}

            {/* Lightbox */}
            <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
                <DialogContent className="max-w-4xl p-0 overflow-hidden">
                    <DialogHeader className="sr-only">
                        <DialogTitle>معرض الصور</DialogTitle>
                    </DialogHeader>
                    <div className="relative">
                        <img
                            src={allImages[lightboxIndex]?.url}
                            alt={allImages[lightboxIndex]?.alt_ar || ""}
                            className="w-full max-h-[80vh] object-contain"
                        />
                        {allImages.length > 1 && (
                            <>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="absolute start-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-primary-foreground"
                                    onClick={prevImage}
                                >
                                    <ChevronLeft className="h-6 w-6" />
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    className="absolute end-2 top-1/2 -translate-y-1/2 bg-black/50 hover:bg-black/70 text-primary-foreground"
                                    onClick={nextImage}
                                >
                                    <ChevronRight className="h-6 w-6" />
                                </Button>
                                <div className="absolute bottom-4 start-1/2 -translate-x-1/2 bg-black/50 px-3 py-1 rounded-full text-primary-foreground text-sm">
                                    {lightboxIndex + 1} / {allImages.length}
                                </div>
                            </>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    )
}
