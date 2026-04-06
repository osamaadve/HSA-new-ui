"use client"

import { useEffect, useState } from "react"
import { FileText, Clock, Coins, Loader2, Star } from "lucide-react"
import { cn } from "@/lib/utils"
import type { LandingTranslations } from './sections/i18n'
import { arTranslations } from './sections/i18n'

interface ServiceItem {
    id: string
    service_name_ar: string
    service_name_en?: string
    section_name_ar?: string
    section_code?: string
    description_ar?: string
    fees_text?: string
    fees_amount?: number
    duration_text?: string
    duration_hours?: number
    primary_image_url?: string
    is_featured?: boolean
}

interface DynamicServicesSectionProps {
    tenantSlug: string
    heading?: string
    description?: string
    sectionCode?: string
    featuredOnly?: boolean
    maxItems?: number
    displayStyle?: "grid" | "list" | "carousel"
    colorPrimary?: string
    colorSecondary?: string
    translations?: LandingTranslations
    onServiceClick?: (serviceId: string) => void
}

export function DynamicServicesSection({
    tenantSlug,
    heading,
    description,
    sectionCode,
    featuredOnly = false,
    maxItems = 6,
    displayStyle = "grid",
    colorPrimary,
    colorSecondary,
    translations: t = arTranslations,
    onServiceClick,
}: DynamicServicesSectionProps) {
    const [services, setServices] = useState<ServiceItem[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchServices = async () => {
            try {
                const params = new URLSearchParams({
                    type: "services",
                    limit: String(maxItems),
                })
                if (sectionCode) params.set("section_code", sectionCode)
                if (featuredOnly) params.set("featured_only", "true")

                const res = await fetch(`/api/public/catalog/${tenantSlug}?${params}`)
                if (!res.ok) throw new Error("Failed to load services")
                
                const data = await res.json()
                if (data.success) {
                    setServices(data.data || [])
                } else {
                    throw new Error(data.error || "Failed to load services")
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : "Error loading services")
            } finally {
                setLoading(false)
            }
        }

        if (tenantSlug) {
            fetchServices()
        }
    }, [tenantSlug, sectionCode, featuredOnly, maxItems])

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (error || services.length === 0) {
        return null
    }

    const effectiveHeading = heading || t.servicesTitle
    const effectivePrimary = colorPrimary || 'var(--lp-primary-hex)'
    const effectiveSecondary = colorSecondary || 'var(--lp-secondary-hex)'

    return (
        <div className="text-center">
            <h2 className="lp-section-title lp-heading-gradient lp-title-accent mb-4">
                {effectiveHeading}
            </h2>
            {description && (
                <p className="text-muted-foreground mb-12 max-w-2xl mx-auto">{description}</p>
            )}

            <div
                className={cn(
                    displayStyle === "grid" && "grid md:grid-cols-3 gap-6 lp-stagger-premium",
                    displayStyle === "list" && "space-y-4 max-w-2xl mx-auto",
                    displayStyle === "carousel" && "flex gap-6 overflow-x-auto pb-4 -mx-4 px-4"
                )}
            >
                {services.map((service) => (
                    <ServiceCard
                        key={service.id}
                        service={service}
                        displayStyle={displayStyle}
                        colorPrimary={effectivePrimary}
                        colorSecondary={effectiveSecondary}
                        translations={t}
                        onClick={() => onServiceClick?.(service.id)}
                    />
                ))}
            </div>
        </div>
    )
}

interface ServiceCardProps {
    service: ServiceItem
    displayStyle: "grid" | "list" | "carousel"
    colorPrimary: string
    colorSecondary: string
    translations: LandingTranslations
    onClick?: () => void
}

function ServiceCard({ service, displayStyle, colorPrimary, colorSecondary, translations: t, onClick }: ServiceCardProps) {
    const fees = service.fees_text || (service.fees_amount ? `${service.fees_amount} ${t.currency}` : t.free)
    const duration = service.duration_text || (service.duration_hours ? `${service.duration_hours} ${t.hour}` : null)

    if (displayStyle === "list") {
        return (
            <div
                className="flex items-center gap-4 p-4 rounded-lg bg-background hover:shadow-card-soft transition-shadow cursor-pointer text-end"
                onClick={onClick}
            >
                {service.primary_image_url ? (
                    <img
                        src={service.primary_image_url}
                        alt={service.service_name_ar}
                        className="w-16 h-16 rounded-lg object-cover flex-shrink-0"
                    />
                ) : (
                    <div
                        className="w-16 h-16 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{ backgroundColor: `${colorSecondary}20` }}
                    >
                        <FileText className="h-8 w-8" style={{ color: colorSecondary }} />
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate" style={{ color: colorSecondary }}>
                        {service.service_name_ar}
                    </h3>
                    {service.section_name_ar && (
                        <p className="text-sm text-muted-foreground">{service.section_name_ar}</p>
                    )}
                </div>
                <div className="text-start flex-shrink-0">
                    <p className="font-semibold" style={{ color: colorPrimary }}>{fees}</p>
                    {duration && <p className="text-xs text-muted-foreground">{duration}</p>}
                </div>
            </div>
        )
    }

    return (
        <div
            className={cn(
                "lp-card-premium lp-card-spotlight overflow-hidden p-0 cursor-pointer",
                displayStyle === "carousel" && "flex-shrink-0 w-72"
            )}
            onClick={onClick}
        >
            {service.primary_image_url ? (
                <div className="relative h-40">
                    <img
                        src={service.primary_image_url}
                        alt={service.service_name_ar}
                        className="w-full h-full object-cover"
                    />
                    {service.is_featured && (
                        <span className="absolute top-2 end-2 lp-badge-premium text-xs flex items-center gap-1">
                            <Star className="h-3 w-3 fill-white" />
                            {t.featured}
                        </span>
                    )}
                </div>
            ) : (
                <div
                    className="h-32 flex items-center justify-center relative"
                    style={{ backgroundColor: `${colorSecondary}10` }}
                >
                    <FileText className="h-12 w-12" style={{ color: colorSecondary }} />
                    {service.is_featured && (
                        <span className="absolute top-2 end-2 lp-badge-premium text-xs flex items-center gap-1">
                            <Star className="h-3 w-3 fill-white" />
                            {t.featured}
                        </span>
                    )}
                </div>
            )}

            <div className="p-4 text-end">
                <h3 className="font-semibold mb-1" style={{ color: colorSecondary }}>
                    {service.service_name_ar}
                </h3>
                {service.section_name_ar && (
                    <p className="text-sm text-muted-foreground mb-3">{service.section_name_ar}</p>
                )}
                
                <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1 text-muted-foreground">
                        <Coins className="h-4 w-4" />
                        {fees}
                    </span>
                    {duration && (
                        <span className="flex items-center gap-1 text-muted-foreground">
                            <Clock className="h-4 w-4" />
                            {duration}
                        </span>
                    )}
                </div>

                {/* Action button removed — no detail page system exists (§12.6) */}
            </div>
        </div>
    )
}
