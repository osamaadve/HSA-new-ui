"use client"

import { useEffect, useState } from "react"
import { FileText, Clock, Coins, Loader2, Star, ExternalLink } from "lucide-react"
import { cn } from "@/lib/utils"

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
    thumbnail_url?: string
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
    onServiceClick?: (serviceId: string) => void
}

export function DynamicServicesSection({
    tenantSlug,
    heading = "خدماتنا",
    description,
    sectionCode,
    featuredOnly = false,
    maxItems = 6,
    displayStyle = "grid",
    colorPrimary = "#3B82F6",
    colorSecondary = "#1E40AF",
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
                <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
            </div>
        )
    }

    if (error || services.length === 0) {
        return null
    }

    return (
        <div className="text-center">
            <h2 className="text-3xl font-bold mb-4" style={{ color: colorPrimary }}>
                {heading}
            </h2>
            {description && (
                <p className="text-gray-600 mb-12 max-w-2xl mx-auto">{description}</p>
            )}

            <div
                className={cn(
                    displayStyle === "grid" && "grid md:grid-cols-3 gap-6",
                    displayStyle === "list" && "space-y-4 max-w-2xl mx-auto",
                    displayStyle === "carousel" && "flex gap-6 overflow-x-auto pb-4 -mx-4 px-4"
                )}
            >
                {services.map((service) => (
                    <ServiceCard
                        key={service.id}
                        service={service}
                        displayStyle={displayStyle}
                        colorPrimary={colorPrimary}
                        colorSecondary={colorSecondary}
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
    onClick?: () => void
}

function ServiceCard({ service, displayStyle, colorPrimary, colorSecondary, onClick }: ServiceCardProps) {
    const fees = service.fees_text || (service.fees_amount ? `${service.fees_amount} ريال` : "مجاني")
    const duration = service.duration_text || (service.duration_hours ? `${service.duration_hours} ساعة` : null)

    if (displayStyle === "list") {
        return (
            <div
                className="flex items-center gap-4 p-4 rounded-lg bg-gray-50 hover:shadow-md transition-shadow cursor-pointer text-right"
                onClick={onClick}
            >
                {service.thumbnail_url ? (
                    <img
                        src={service.thumbnail_url}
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
                        <p className="text-sm text-gray-500">{service.section_name_ar}</p>
                    )}
                </div>
                <div className="text-left flex-shrink-0">
                    <p className="font-semibold" style={{ color: colorPrimary }}>{fees}</p>
                    {duration && <p className="text-xs text-gray-500">{duration}</p>}
                </div>
            </div>
        )
    }

    return (
        <div
            className={cn(
                "rounded-lg bg-gray-50 overflow-hidden hover:shadow-lg transition-shadow cursor-pointer",
                displayStyle === "carousel" && "flex-shrink-0 w-72"
            )}
            onClick={onClick}
        >
            {service.thumbnail_url ? (
                <div className="relative h-40">
                    <img
                        src={service.thumbnail_url}
                        alt={service.service_name_ar}
                        className="w-full h-full object-cover"
                    />
                    {service.is_featured && (
                        <span
                            className="absolute top-2 right-2 px-2 py-1 rounded text-xs text-white flex items-center gap-1"
                            style={{ backgroundColor: colorPrimary }}
                        >
                            <Star className="h-3 w-3 fill-white" />
                            مميز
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
                        <span
                            className="absolute top-2 right-2 px-2 py-1 rounded text-xs text-white flex items-center gap-1"
                            style={{ backgroundColor: colorPrimary }}
                        >
                            <Star className="h-3 w-3 fill-white" />
                            مميز
                        </span>
                    )}
                </div>
            )}

            <div className="p-4 text-right">
                <h3 className="font-semibold mb-1" style={{ color: colorSecondary }}>
                    {service.service_name_ar}
                </h3>
                {service.section_name_ar && (
                    <p className="text-sm text-gray-500 mb-3">{service.section_name_ar}</p>
                )}
                
                <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1 text-gray-600">
                        <Coins className="h-4 w-4" />
                        {fees}
                    </span>
                    {duration && (
                        <span className="flex items-center gap-1 text-gray-600">
                            <Clock className="h-4 w-4" />
                            {duration}
                        </span>
                    )}
                </div>

                <button
                    className="mt-4 w-full py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
                    style={{
                        backgroundColor: colorPrimary,
                        color: "#FFFFFF",
                    }}
                >
                    <ExternalLink className="h-4 w-4" />
                    عرض التفاصيل
                </button>
            </div>
        </div>
    )
}
