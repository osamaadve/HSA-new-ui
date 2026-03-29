"use client"

import { useState } from "react"
import { 
    FileText, 
    Package, 
    Clock, 
    Coins, 
    ExternalLink, 
    ShoppingCart,
    Star,
    ChevronDown,
    ChevronUp,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { RichCardData } from "@/lib/chat/formatters"

interface RichCardProps {
    card: RichCardData
    onAction?: (action: string) => void
    className?: string
    compact?: boolean
}

export function RichCard({ card, onAction, className, compact = false }: RichCardProps) {
    const [expanded, setExpanded] = useState(false)
    const Icon = card.type === "service" ? FileText : Package

    if (compact) {
        return (
            <div
                className={cn(
                    "flex items-center gap-3 p-2 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer",
                    className
                )}
                onClick={() => onAction?.(card.actions?.[0]?.action || `view_${card.type}:${card.id}`)}
            >
                {card.imageUrl ? (
                    <img
                        src={card.imageUrl}
                        alt={card.title}
                        className="w-10 h-10 rounded object-cover"
                    />
                ) : (
                    <div className="w-10 h-10 rounded bg-muted flex items-center justify-center">
                        <Icon className="h-5 w-5 text-muted-foreground" />
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{card.title}</p>
                    {card.price && (
                        <p className="text-xs text-primary font-medium">{card.price}</p>
                    )}
                </div>
                {card.badges && card.badges.length > 0 && (
                    <Badge variant="secondary" className="text-xs">
                        {card.badges[0]}
                    </Badge>
                )}
            </div>
        )
    }

    return (
        <div className={cn("rounded-lg border bg-card overflow-hidden", className)}>
            {/* Image */}
            {card.imageUrl && (
                <div className="relative h-32 bg-muted">
                    <img
                        src={card.imageUrl}
                        alt={card.title}
                        className="w-full h-full object-cover"
                    />
                    {/* Badges overlay */}
                    {card.badges && card.badges.length > 0 && (
                        <div className="absolute top-2 end-2 flex flex-wrap gap-1">
                            {card.badges.map((badge, i) => (
                                <Badge
                                    key={i}
                                    className={cn(
                                        "text-xs",
                                        badge === "مميز" && "bg-warning",
                                        badge.includes("خصم") && "bg-destructive",
                                        badge === "نفذ" && "bg-muted-foreground/40"
                                    )}
                                >
                                    {badge === "مميز" && <Star className="h-3 w-3 ms-1 fill-white" />}
                                    {badge}
                                </Badge>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Content */}
            <div className="p-3">
                {/* Header */}
                <div className="flex items-start gap-2">
                    {!card.imageUrl && (
                        <div className="w-10 h-10 rounded bg-muted flex items-center justify-center flex-shrink-0">
                            <Icon className="h-5 w-5 text-muted-foreground" />
                        </div>
                    )}
                    <div className="flex-1 min-w-0">
                        <h4 className="font-semibold text-sm">{card.title}</h4>
                        {card.subtitle && (
                            <p className="text-xs text-muted-foreground">{card.subtitle}</p>
                        )}
                    </div>
                </div>

                {/* Price */}
                {card.price && (
                    <div className="flex items-baseline gap-2 mt-2">
                        <span className="text-lg font-bold text-primary">{card.price}</span>
                        {card.metadata?.original_price && (
                            <span className="text-sm text-muted-foreground line-through">
                                {card.metadata.original_price}
                            </span>
                        )}
                    </div>
                )}

                {/* Metadata */}
                {card.type === "service" && (card.metadata?.duration || card.metadata?.conditions_count !== "0") && (
                    <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                        {card.metadata?.duration && (
                            <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {card.metadata.duration}
                            </span>
                        )}
                        {card.metadata?.conditions_count && card.metadata.conditions_count !== "0" && (
                            <span>{card.metadata.conditions_count} شروط</span>
                        )}
                        {card.metadata?.documents_count && card.metadata.documents_count !== "0" && (
                            <span>{card.metadata.documents_count} مستندات</span>
                        )}
                    </div>
                )}

                {/* Description (expandable) */}
                {card.description && (
                    <div className="mt-2">
                        <p className={cn(
                            "text-xs text-muted-foreground",
                            !expanded && "line-clamp-2"
                        )}>
                            {card.description}
                        </p>
                        {card.description.length > 100 && (
                            <button
                                className="text-xs text-primary flex items-center gap-1 mt-1"
                                onClick={() => setExpanded(!expanded)}
                            >
                                {expanded ? (
                                    <>
                                        <ChevronUp className="h-3 w-3" />
                                        عرض أقل
                                    </>
                                ) : (
                                    <>
                                        <ChevronDown className="h-3 w-3" />
                                        عرض المزيد
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                )}

                {/* Actions */}
                {card.actions && card.actions.length > 0 && (
                    <div className="flex gap-2 mt-3">
                        {card.actions.map((action, i) => (
                            <Button
                                key={i}
                                size="sm"
                                variant={action.primary ? "default" : "outline"}
                                className="flex-1 text-xs"
                                onClick={() => onAction?.(action.action)}
                            >
                                {action.action.startsWith("view_") && (
                                    <ExternalLink className="h-3 w-3 ms-1" />
                                )}
                                {action.action.startsWith("add_to_cart") && (
                                    <ShoppingCart className="h-3 w-3 ms-1" />
                                )}
                                {action.label}
                            </Button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

/**
 * Carousel of rich cards for displaying multiple items
 */
interface RichCardCarouselProps {
    cards: RichCardData[]
    onAction?: (action: string) => void
    title?: string
    className?: string
}

export function RichCardCarousel({ cards, onAction, title, className }: RichCardCarouselProps) {
    if (cards.length === 0) return null

    return (
        <div className={cn("space-y-2", className)}>
            {title && (
                <h4 className="text-sm font-medium text-muted-foreground">{title}</h4>
            )}
            <div className="flex gap-3 overflow-x-auto pb-2 -mx-2 px-2 scrollbar-thin">
                {cards.map((card) => (
                    <RichCard
                        key={card.id}
                        card={card}
                        onAction={onAction}
                        className="flex-shrink-0 w-64"
                    />
                ))}
            </div>
        </div>
    )
}

/**
 * Inline rich card for single item mentions in chat
 */
interface InlineRichCardProps {
    card: RichCardData
    onAction?: (action: string) => void
}

export function InlineRichCard({ card, onAction }: InlineRichCardProps) {
    return (
        <RichCard card={card} onAction={onAction} compact className="my-2 max-w-sm" />
    )
}
