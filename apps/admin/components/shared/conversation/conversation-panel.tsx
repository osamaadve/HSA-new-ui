"use client"

import { useRef, useEffect, useState } from "react"
import { MessageBubble, ConversationMessage } from "./message-bubble"
import { MessageInput } from "./message-input"
import { DateDivider, shouldShowDateDivider } from "./date-divider"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ChevronDown, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface ConversationPanelProps {
    messages: ConversationMessage[]
    currentUserId?: string
    onSendMessage: (data: {
        content: string
        is_internal: boolean
        attachments?: File[]
    }) => Promise<void>
    loading?: boolean
    title?: string
    showInternalToggle?: boolean
    showCannedResponses?: boolean
    cannedResponses?: Array<{ id: string; title: string; content: string }>
    disabled?: boolean
    disabledMessage?: string
    className?: string
    initialMessage?: {
        content: string
        sender: ConversationMessage["sender"]
        created_at: string
    }
}

export function ConversationPanel({
    messages,
    currentUserId,
    onSendMessage,
    loading = false,
    title = "المحادثة",
    showInternalToggle = false,
    showCannedResponses = false,
    cannedResponses = [],
    disabled = false,
    disabledMessage,
    className,
    initialMessage
}: ConversationPanelProps) {
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const [showScrollButton, setShowScrollButton] = useState(false)
    const [isNearBottom, setIsNearBottom] = useState(true)
    const [lightboxImage, setLightboxImage] = useState<string | null>(null)

    // Auto-scroll to bottom when new messages arrive
    useEffect(() => {
        if (isNearBottom) {
            scrollToBottom()
        }
    }, [messages])

    const scrollToBottom = () => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight
        }
    }

    const handleScroll = () => {
        if (!scrollContainerRef.current) return

        const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight

        setIsNearBottom(distanceFromBottom < 100)
        setShowScrollButton(distanceFromBottom > 200)
    }

    // Group consecutive messages from same sender
    const isGroupedWithPrevious = (index: number) => {
        if (index === 0) return false
        const current = messages[index]
        const previous = messages[index - 1]

        // Different senders
        if (current.sender.id !== previous.sender.id) return false

        // Different internal status
        if (current.is_internal !== previous.is_internal) return false

        // More than 2 minutes apart
        const timeDiff = new Date(current.created_at).getTime() - new Date(previous.created_at).getTime()
        return timeDiff < 2 * 60 * 1000
    }

    return (
        <Card className={cn("flex flex-col h-full", className)}>
            <CardHeader className="py-3 px-4 border-b shrink-0">
                <CardTitle className="text-base">{title}</CardTitle>
            </CardHeader>

            {/* Messages Container */}
            <CardContent
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto p-4 space-y-1 relative"
            >
                {loading ? (
                    <div className="flex items-center justify-center h-full">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : (
                    <>
                        {/* Initial Message (ticket description) */}
                        {initialMessage && (
                            <>
                                <DateDivider date={initialMessage.created_at} />
                                <MessageBubble
                                    message={{
                                        id: "initial",
                                        content: initialMessage.content,
                                        sender: initialMessage.sender,
                                        created_at: initialMessage.created_at
                                    }}
                                    isOwnMessage={initialMessage.sender.id === currentUserId}
                                    showSender={true}
                                    showAvatar={true}
                                    onImageClick={setLightboxImage}
                                />
                            </>
                        )}

                        {/* Messages List */}
                        {messages.map((message, index) => {
                            const showDateDivider = shouldShowDateDivider(
                                message.created_at,
                                index > 0 ? messages[index - 1].created_at : initialMessage?.created_at
                            )
                            const isGrouped = isGroupedWithPrevious(index)
                            const isOwn = message.sender.id === currentUserId

                            return (
                                <div key={message.id}>
                                    {showDateDivider && (
                                        <DateDivider date={message.created_at} />
                                    )}
                                    <MessageBubble
                                        message={message}
                                        isOwnMessage={isOwn}
                                        showSender={!isGrouped}
                                        showAvatar={!isGrouped}
                                        isGrouped={isGrouped}
                                        onImageClick={setLightboxImage}
                                    />
                                </div>
                            )
                        })}

                        {/* Empty State */}
                        {messages.length === 0 && !initialMessage && (
                            <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground">
                                <p>لا توجد رسائل بعد</p>
                                <p className="text-sm">ابدأ المحادثة بإرسال رسالة</p>
                            </div>
                        )}
                    </>
                )}

                {/* Scroll to Bottom Button */}
                {showScrollButton && (
                    <Button
                        size="sm"
                        variant="secondary"
                        className="absolute bottom-4 left-1/2 -translate-x-1/2 shadow-lg"
                        onClick={scrollToBottom}
                    >
                        <ChevronDown className="h-4 w-4 ml-1" />
                        رسائل جديدة
                    </Button>
                )}
            </CardContent>

            {/* Input Area */}
            <div className="p-4 border-t shrink-0">
                {disabled && disabledMessage && (
                    <p className="text-sm text-muted-foreground mb-2 text-center">
                        {disabledMessage}
                    </p>
                )}
                <MessageInput
                    onSubmit={onSendMessage}
                    placeholder="اكتب ردك هنا..."
                    showInternalToggle={showInternalToggle}
                    showCannedResponses={showCannedResponses}
                    cannedResponses={cannedResponses}
                    disabled={disabled}
                />
            </div>

            {/* Image Lightbox */}
            {lightboxImage && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setLightboxImage(null)}
                >
                    <img
                        src={lightboxImage}
                        alt="Preview"
                        className="max-w-full max-h-full object-contain rounded-lg"
                    />
                </div>
            )}
        </Card>
    )
}
