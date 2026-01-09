/**
 * Message Bubble Component - DARK MODE COMPATIBLE
 * 
 * Uses theme-aware colors for proper dark mode support
 */

'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Paperclip } from 'lucide-react'
import { cn } from '@/lib/utils'

interface MessageBubbleProps {
    message: {
        id: string
        content: string
        sender: {
            name: string
            avatar_url?: string
        }
        is_from_customer: boolean
        attachments?: Array<{
            id: string
            file_name: string
            file_path: string
        }>
        created_at: string
    }
}

export function MessageBubble({ message }: MessageBubbleProps) {
    const isFromCustomer = message.is_from_customer

    const formatTime = (date: string) => {
        return new Date(date).toLocaleString('ar-SA', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    return (
        <div
            className={cn(
                'flex gap-3 max-w-[85%]',
                isFromCustomer ? 'flex-row-reverse mr-auto' : 'flex-row ml-auto'
            )}
        >
            {/* Avatar */}
            <Avatar className="h-10 w-10 shrink-0">
                <AvatarImage src={message.sender.avatar_url} />
                <AvatarFallback className={cn(
                    isFromCustomer
                        ? 'bg-primary/10 text-primary'
                        : 'bg-muted text-muted-foreground'
                )}>
                    {message.sender.name.charAt(0)}
                </AvatarFallback>
            </Avatar>

            {/* Message Content */}
            <div className={cn(
                'flex-1 space-y-1',
                isFromCustomer ? 'items-end' : 'items-start'
            )}>
                {/* Bubble */}
                <div
                    className={cn(
                        'inline-block rounded-2xl px-4 py-3 max-w-full',
                        isFromCustomer
                            ? 'bg-primary text-primary-foreground rounded-tr-sm'
                            : 'bg-muted text-foreground rounded-tl-sm'
                    )}
                >
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                        {message.content}
                    </p>

                    {/* Attachments */}
                    {message.attachments && message.attachments.length > 0 && (
                        <div className={cn(
                            'mt-3 space-y-2 pt-3 border-t',
                            isFromCustomer ? 'border-primary-foreground/20' : 'border-border'
                        )}>
                            {message.attachments.map((attachment) => (
                                <a
                                    key={attachment.id}
                                    href={attachment.file_path}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={cn(
                                        'flex items-center gap-2 text-sm hover:underline',
                                        isFromCustomer
                                            ? 'text-primary-foreground/80 hover:text-primary-foreground'
                                            : 'text-primary hover:text-primary/80'
                                    )}
                                >
                                    <Paperclip className="h-4 w-4 shrink-0" />
                                    <span className="truncate">{attachment.file_name}</span>
                                </a>
                            ))}
                        </div>
                    )}
                </div>

                {/* Metadata */}
                <div className={cn(
                    'flex items-center gap-2 text-xs text-muted-foreground px-2',
                    isFromCustomer ? 'flex-row-reverse text-left' : 'flex-row text-right'
                )}>
                    <span className="font-medium">{message.sender.name}</span>
                    <span>•</span>
                    <span>{formatTime(message.created_at)}</span>
                </div>
            </div>
        </div>
    )
}
