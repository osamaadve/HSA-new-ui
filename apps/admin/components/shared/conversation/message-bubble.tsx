"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { formatDistanceToNow, format, isToday, isYesterday } from "date-fns"
import { ar } from "date-fns/locale"
import { Paperclip, Lock, Check, CheckCheck, Download, Image as ImageIcon } from "lucide-react"
import { useState } from "react"

export interface MessageAttachment {
    file_name: string
    file_path: string
    file_type?: string
    file_size?: number
}

export interface ConversationMessage {
    id: string
    content: string
    type?: "reply" | "note" | "system"
    is_internal?: boolean
    sender: {
        id: string
        name: string
        role: "customer" | "support_agent" | "support_manager" | "system"
        avatar_url?: string
    }
    attachments?: MessageAttachment[]
    created_at: string
    status?: "sending" | "sent" | "delivered" | "read"
}

interface MessageBubbleProps {
    message: ConversationMessage
    isOwnMessage?: boolean
    showSender?: boolean
    showAvatar?: boolean
    isGrouped?: boolean
    onImageClick?: (src: string) => void
}

export function MessageBubble({
    message,
    isOwnMessage = false,
    showSender = true,
    showAvatar = true,
    isGrouped = false,
    onImageClick
}: MessageBubbleProps) {
    const [imageError, setImageError] = useState<Record<string, boolean>>({})

    const isInternal = message.is_internal || message.type === "note"
    const isCustomer = message.sender.role === "customer"
    const isSystem = message.type === "system"

    // Smart time formatting
    const getTimeDisplay = (date: Date) => {
        if (isToday(date)) {
            return format(date, "p", { locale: ar })
        }
        if (isYesterday(date)) {
            return `أمس ${format(date, "p", { locale: ar })}`
        }
        return format(date, "dd/MM p", { locale: ar })
    }

    const messageDate = new Date(message.created_at)
    const timeDisplay = getTimeDisplay(messageDate)

    // Check if attachment is an image
    const isImageAttachment = (attachment: MessageAttachment) => {
        const imageTypes = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"]
        if (attachment.file_type && imageTypes.includes(attachment.file_type)) {
            return true
        }
        const imageExtensions = [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"]
        return imageExtensions.some(ext =>
            attachment.file_name.toLowerCase().endsWith(ext)
        )
    }

    // Get initials from name
    const getInitials = (name: string) => {
        return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2)
    }

    // System message
    if (isSystem) {
        return (
            <div className="flex justify-center my-3">
                <span className="text-xs text-muted-foreground bg-muted/50 px-3 py-1 rounded-full">
                    {message.content}
                </span>
            </div>
        )
    }

    // Separate image and file attachments
    const imageAttachments = message.attachments?.filter(isImageAttachment) || []
    const fileAttachments = message.attachments?.filter(a => !isImageAttachment(a)) || []

    return (
        <div
            className={cn(
                "flex gap-2.5 max-w-[85%]",
                isOwnMessage ? "flex-row-reverse ml-auto" : "flex-row mr-auto",
                isGrouped && "mt-0.5"
            )}
        >
            {/* Avatar */}
            {showAvatar && !isGrouped ? (
                <Avatar className="h-8 w-8 shrink-0 mt-0.5">
                    <AvatarImage src={message.sender.avatar_url} />
                    <AvatarFallback
                        className={cn(
                            "text-xs font-medium",
                            isCustomer
                                ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                                : "bg-primary/10 text-primary"
                        )}
                    >
                        {getInitials(message.sender.name)}
                    </AvatarFallback>
                </Avatar>
            ) : showAvatar ? (
                <div className="w-8 shrink-0" />
            ) : null}

            {/* Message Content */}
            <div
                className={cn(
                    "flex flex-col",
                    isOwnMessage ? "items-end" : "items-start"
                )}
            >
                {/* Sender Name & Internal Badge */}
                {showSender && !isGrouped && (
                    <div
                        className={cn(
                            "flex items-center gap-1.5 mb-1 text-xs",
                            isOwnMessage && "flex-row-reverse"
                        )}
                    >
                        <span className="font-medium text-foreground/80">
                            {message.sender.name}
                        </span>
                        {isInternal && (
                            <Badge
                                variant="outline"
                                className="text-[10px] py-0 h-4 gap-0.5 bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/30 dark:border-amber-700 dark:text-amber-400"
                            >
                                <Lock className="h-2.5 w-2.5" />
                                داخلي
                            </Badge>
                        )}
                    </div>
                )}

                {/* Image Attachments - Displayed before bubble */}
                {imageAttachments.length > 0 && (
                    <div
                        className={cn(
                            "grid gap-1 mb-1",
                            imageAttachments.length === 1 ? "grid-cols-1" : "grid-cols-2",
                            imageAttachments.length > 2 && "grid-cols-2"
                        )}
                    >
                        {imageAttachments.map((attachment, index) => (
                            <div
                                key={index}
                                className={cn(
                                    "relative rounded-xl overflow-hidden bg-muted cursor-pointer group",
                                    imageAttachments.length === 1 ? "max-w-xs" : "max-w-[150px]"
                                )}
                                onClick={() => onImageClick?.(attachment.file_path)}
                            >
                                {!imageError[attachment.file_path] ? (
                                    <img
                                        src={attachment.file_path}
                                        alt={attachment.file_name}
                                        className="w-full h-auto object-cover transition-transform group-hover:scale-105"
                                        onError={() => setImageError(prev => ({
                                            ...prev,
                                            [attachment.file_path]: true
                                        }))}
                                    />
                                ) : (
                                    <div className="flex items-center justify-center h-24 bg-muted">
                                        <ImageIcon className="h-8 w-8 text-muted-foreground" />
                                    </div>
                                )}
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors" />
                            </div>
                        ))}
                    </div>
                )}

                {/* Message Bubble */}
                {message.content && (
                    <div
                        className={cn(
                            "relative px-3.5 py-2 rounded-2xl max-w-prose",
                            // Bubble tail styles
                            !isGrouped && (isOwnMessage
                                ? "rounded-tr-md"
                                : "rounded-tl-md"),
                            // Color schemes
                            isInternal && "bg-amber-50 border border-amber-200 dark:bg-amber-900/30 dark:border-amber-700",
                            !isInternal && isOwnMessage && "bg-primary text-primary-foreground",
                            !isInternal && !isOwnMessage && isCustomer && "bg-muted dark:bg-muted/50",
                            !isInternal && !isOwnMessage && !isCustomer && "bg-blue-50 border border-blue-100 dark:bg-blue-900/30 dark:border-blue-800"
                        )}
                    >
                        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                            {message.content}
                        </p>
                    </div>
                )}

                {/* File Attachments - Below bubble */}
                {fileAttachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {fileAttachments.map((attachment, index) => (
                            <a
                                key={index}
                                href={attachment.file_path}
                                target="_blank"
                                rel="noopener noreferrer"
                                download
                                className={cn(
                                    "flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg transition-colors",
                                    "bg-background border hover:bg-muted",
                                    isOwnMessage && "bg-primary/10 border-primary/20 hover:bg-primary/20"
                                )}
                            >
                                <Paperclip className="h-3 w-3 shrink-0" />
                                <span className="max-w-[120px] truncate">{attachment.file_name}</span>
                                <Download className="h-3 w-3 shrink-0 opacity-50" />
                            </a>
                        ))}
                    </div>
                )}

                {/* Time & Status */}
                <div
                    className={cn(
                        "flex items-center gap-1 mt-1 text-[10px] text-muted-foreground",
                        isOwnMessage && "flex-row-reverse"
                    )}
                >
                    <span>{timeDisplay}</span>
                    {isOwnMessage && message.status && (
                        <span className="ml-0.5">
                            {message.status === "read" ? (
                                <CheckCheck className="h-3 w-3 text-blue-500" />
                            ) : message.status === "delivered" ? (
                                <CheckCheck className="h-3 w-3" />
                            ) : message.status === "sent" ? (
                                <Check className="h-3 w-3" />
                            ) : null}
                        </span>
                    )}
                </div>
            </div>
        </div>
    )
}
