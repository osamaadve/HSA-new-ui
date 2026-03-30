"use client"

import { useMemo } from "react"
import dynamic from "next/dynamic"
import remarkGfm from "remark-gfm"
import { cn } from "@/lib/utils"

// Lazy load heavy markdown component
const ReactMarkdown = dynamic(() => import("react-markdown"), { ssr: false })
import { Clock } from "lucide-react"
import { RichCard, RichCardCarousel } from "./rich-card"
import type { RichCardData } from "@/lib/chat/formatters"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"

function getRelativeTime(dateString: string): string {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffSecs = Math.floor(diffMs / 1000)
    const diffMins = Math.floor(diffSecs / 60)
    const diffHours = Math.floor(diffMins / 60)
    const diffDays = Math.floor(diffHours / 24)

    if (diffSecs < 60) return "الآن"
    if (diffMins < 60) return `منذ ${diffMins} د`
    if (diffHours < 24) return `منذ ${diffHours} س`
    if (diffDays === 1) return "أمس"
    if (diffDays < 7) return `منذ ${diffDays} أيام`

    return date.toLocaleDateString("ar", { month: "short", day: "numeric" })
}

interface EnhancedChatMessageProps {
    id: string
    role: "user" | "assistant"
    content: string
    createdAt: string
    // Rich content
    richCards?: RichCardData[]
    onCardAction?: (action: string) => void
    // Streaming
    isStreaming?: boolean
}

/**
 * Enhanced chat message component with support for rich cards
 * Used for displaying AI responses with embedded service/product cards
 */
export function EnhancedChatMessage({
    id,
    role,
    content,
    createdAt,
    richCards,
    onCardAction,
    isStreaming = false,
}: EnhancedChatMessageProps) {
    const relativeTime = useMemo(() => getRelativeTime(createdAt), [createdAt])

    // Parse content to separate text from card placeholders
    const { textContent, inlineCardIds } = useMemo(() => {
        // Look for inline card references like {{card:id}}
        const cardPattern = /\{\{card:([a-f0-9-]+)\}\}/gi
        const ids: string[] = []
        let match: RegExpExecArray | null
        while ((match = cardPattern.exec(content)) !== null) {
            ids.push(match[1])
        }
        // Remove card placeholders from text
        const text = content.replace(cardPattern, '').trim()
        return { textContent: text, inlineCardIds: ids }
    }, [content])

    // Get inline cards from richCards array
    const inlineCards = useMemo(() => {
        if (!richCards || inlineCardIds.length === 0) return []
        return inlineCardIds
            .map(id => richCards.find(c => c.id === id))
            .filter(Boolean) as RichCardData[]
    }, [richCards, inlineCardIds])

    // Cards not referenced inline (show at bottom)
    const bottomCards = useMemo(() => {
        if (!richCards) return []
        return richCards.filter(c => !inlineCardIds.includes(c.id))
    }, [richCards, inlineCardIds])

    return (
        <div className={cn("flex gap-3", role === "user" && "flex-row-reverse")}>
            {/* Avatar */}
            <div
                className={cn(
                    "flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center text-xs font-medium",
                    role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                )}
            >
                {role === "user" ? "أنت" : "AI"}
            </div>

            {/* Content */}
            <div
                className={cn(
                    "flex flex-col gap-2 max-w-[85%]",
                    role === "user" && "items-end"
                )}
            >
                {/* Text bubble */}
                {textContent && (
                    <div
                        className={cn(
                            "rounded-lg px-3 py-2 text-sm",
                            role === "user"
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted"
                        )}
                    >
                        {role === "user" ? (
                            <p className="whitespace-pre-wrap">{textContent}</p>
                        ) : (
                            <div className="prose prose-sm dark:prose-invert max-w-none">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                    {textContent}
                                </ReactMarkdown>
                                {isStreaming && (
                                    <span className="inline-block w-1.5 h-4 bg-foreground animate-pulse ms-0.5" />
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Inline cards (referenced in text) */}
                {inlineCards.length > 0 && (
                    <div className="space-y-2">
                        {inlineCards.map(card => (
                            <RichCard
                                key={card.id}
                                card={card}
                                onAction={onCardAction}
                                className="max-w-sm"
                            />
                        ))}
                    </div>
                )}

                {/* Bottom cards carousel */}
                {bottomCards.length > 0 && (
                    <div className="w-full">
                        {bottomCards.length === 1 ? (
                            <RichCard
                                card={bottomCards[0]}
                                onAction={onCardAction}
                                className="max-w-sm"
                            />
                        ) : (
                            <RichCardCarousel
                                cards={bottomCards}
                                onAction={onCardAction}
                                title={
                                    bottomCards[0].type === "service"
                                        ? "الخدمات ذات الصلة"
                                        : "المنتجات ذات الصلة"
                                }
                            />
                        )}
                    </div>
                )}

                {/* Timestamp */}
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span className="text-[10px] text-muted-foreground cursor-default flex items-center gap-1">
                                <Clock className="h-2.5 w-2.5" />
                                {relativeTime}
                            </span>
                        </TooltipTrigger>
                        <TooltipContent side="top">
                            <p className="text-xs">
                                {new Date(createdAt).toLocaleString("ar", {
                                    dateStyle: "short",
                                    timeStyle: "short",
                                })}
                            </p>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </div>
        </div>
    )
}
