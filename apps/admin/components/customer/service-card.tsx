"use client"

import { Heart, Clock, Coins, Eye, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export interface ServiceCardData {
    id: string
    service_name_ar: string
    service_name_en?: string
    section_name_ar: string
    section_code: string
    description_ar?: string
    fees_text?: string
    fees_amount?: number
    duration_text?: string
    primary_image_url?: string
    is_featured?: boolean
    icon?: string
}

interface ServiceCardProps {
    service: ServiceCardData
    onView?: (service: ServiceCardData) => void
    onFavorite?: (service: ServiceCardData) => void
    isFavorite?: boolean
    className?: string
    variant?: "default" | "compact" | "horizontal"
}

export function ServiceCard({
    service,
    onView,
    onFavorite,
    isFavorite = false,
    className,
    variant = "default",
}: ServiceCardProps) {
    if (variant === "compact") {
        return (
            <div
                className={cn(
                    "rounded-lg border p-3 hover:shadow-card-soft transition-shadow cursor-pointer bg-card",
                    className
                )}
                onClick={() => onView?.(service)}
            >
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                        {service.primary_image_url ? (
                            <img
                                src={service.primary_image_url}
                                alt={service.service_name_ar}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span className="text-2xl">{service.icon || "📋"}</span>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-sm truncate text-end">
                            {service.service_name_ar}
                        </h3>
                        <p className="text-xs text-muted-foreground text-end">
                            {service.section_name_ar}
                        </p>
                    </div>
                    {service.is_featured && (
                        <Star className="h-4 w-4 text-warning fill-warning flex-shrink-0" />
                    )}
                </div>
            </div>
        )
    }

    if (variant === "horizontal") {
        return (
            <div
                className={cn(
                    "rounded-lg border p-4 hover:shadow-card-soft transition-shadow bg-card",
                    className
                )}
            >
                <div className="flex gap-4">
                    <div className="w-24 h-24 rounded-lg overflow-hidden bg-muted flex items-center justify-center flex-shrink-0">
                        {service.primary_image_url ? (
                            <img
                                src={service.primary_image_url}
                                alt={service.service_name_ar}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span className="text-4xl">{service.icon || "📋"}</span>
                        )}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                            <Badge variant="outline" className="text-xs">
                                {service.section_name_ar}
                            </Badge>
                            {service.is_featured && (
                                <Star className="h-4 w-4 text-warning fill-warning" />
                            )}
                        </div>
                        <h3 className="font-semibold mt-2 text-end">
                            {service.service_name_ar}
                        </h3>
                        {service.description_ar && (
                            <p className="text-sm text-muted-foreground mt-1 line-clamp-2 text-end">
                                {service.description_ar}
                            </p>
                        )}
                        <div className="flex items-center justify-between mt-3">
                            <div className="flex items-center gap-4 text-sm">
                                {service.fees_text && (
                                    <span className="flex items-center gap-1 text-primary font-medium">
                                        <Coins className="h-3.5 w-3.5" />
                                        {service.fees_text}
                                    </span>
                                )}
                                {service.duration_text && (
                                    <span className="flex items-center gap-1 text-muted-foreground">
                                        <Clock className="h-3.5 w-3.5" />
                                        {service.duration_text}
                                    </span>
                                )}
                            </div>
                            <div className="flex gap-2">
                                <Button size="sm" onClick={() => onView?.(service)}>
                                    <Eye className="h-4 w-4 ms-1" />
                                    عرض
                                </Button>
                                {onFavorite && (
                                    <Button
                                        size="sm"
                                        variant="ghost"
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
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    // Default card variant
    return (
        <div
            className={cn(
                "rounded-lg border p-4 hover:shadow-card-soft transition-shadow bg-card",
                className
            )}
        >
            {/* Thumbnail */}
            <div className="relative h-36 mb-3 rounded-lg overflow-hidden bg-muted">
                {service.primary_image_url ? (
                    <img
                        src={service.primary_image_url}
                        alt={service.service_name_ar}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div className="flex items-center justify-center h-full text-5xl">
                        {service.icon || "📋"}
                    </div>
                )}
                {service.is_featured && (
                    <Badge className="absolute top-2 end-2 bg-warning">
                        <Star className="h-3 w-3 ms-1 fill-white" />
                        مميز
                    </Badge>
                )}
                {onFavorite && (
                    <Button
                        size="icon"
                        variant="ghost"
                        className="absolute top-2 start-2 bg-card text-card-foreground/80 hover:bg-card text-card-foreground h-8 w-8"
                        onClick={(e) => {
                            e.stopPropagation()
                            onFavorite(service)
                        }}
                    >
                        <Heart
                            className={cn(
                                "h-4 w-4",
                                isFavorite && "fill-destructive text-destructive"
                            )}
                        />
                    </Button>
                )}
            </div>

            {/* Content */}
            <Badge variant="outline" className="mb-2 text-xs">
                {service.section_name_ar}
            </Badge>
            <h3 className="font-semibold text-end line-clamp-2 min-h-[3rem]">
                {service.service_name_ar}
            </h3>

            {/* Footer */}
            <div className="flex justify-between items-center mt-3 text-sm">
                {service.fees_text ? (
                    <span className="flex items-center gap-1 text-primary font-medium">
                        <Coins className="h-3.5 w-3.5" />
                        {service.fees_text}
                    </span>
                ) : (
                    <span className="text-muted-foreground">مجاني</span>
                )}
                {service.duration_text && (
                    <span className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {service.duration_text}
                    </span>
                )}
            </div>

            {/* Actions */}
            <Button className="w-full mt-3" onClick={() => onView?.(service)}>
                <Eye className="h-4 w-4 ms-2" />
                عرض التفاصيل
            </Button>
        </div>
    )
}
