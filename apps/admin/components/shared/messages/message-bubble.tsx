'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { ar } from 'date-fns/locale'
import { Paperclip, Lock } from 'lucide-react'

export interface MessageBubbleProps {
  message: {
    id: string
    content: string
    type?: 'reply' | 'note'
    is_internal?: boolean
    sender: {
      id: string
      name: string
      role: string
      avatar_url?: string
    }
    attachments?: Array<{
      file_name: string
      file_path: string
      file_type?: string
    }>
    created_at: string
  }
  isOwnMessage?: boolean
  showSender?: boolean
  showTime?: boolean
}

export function MessageBubble({ 
  message, 
  isOwnMessage = false,
  showSender = true,
  showTime = true,
}: MessageBubbleProps) {
  const isInternal = message.is_internal || message.type === 'note'
  const isCustomer = message.sender.role === 'customer'

  return (
    <div className={cn(
      "flex gap-3",
      isOwnMessage ? "flex-row-reverse" : "flex-row"
    )}>
      {/* Avatar */}
      {showSender && (
        <Avatar className="h-8 w-8 shrink-0">
          <AvatarImage src={message.sender.avatar_url} />
          <AvatarFallback className={cn(
            isCustomer ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
          )}>
            {message.sender.name.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
      )}

      {/* Message Content */}
      <div className={cn(
        "flex flex-col max-w-[70%]",
        isOwnMessage ? "items-end" : "items-start"
      )}>
        {/* Sender Name & Time */}
        {showSender && (
          <div className={cn(
            "flex items-center gap-2 mb-1 text-xs text-muted-foreground",
            isOwnMessage && "flex-row-reverse"
          )}>
            <span className="font-medium">{message.sender.name}</span>
            {isInternal && (
              <Badge variant="outline" className="text-xs py-0 gap-1 bg-warning/10 border-warning/20 text-warning dark:text-warning">
                <Lock className="h-2.5 w-2.5" />
                داخلي
              </Badge>
            )}
            {showTime && (
              <span>
                {format(new Date(message.created_at), 'p', { locale: ar })}
              </span>
            )}
          </div>
        )}

        {/* Bubble */}
        <div className={cn(
          "rounded-2xl px-4 py-2.5",
          isInternal && "bg-warning/5 border border-warning/20",
          !isInternal && isOwnMessage && "bg-primary text-primary-foreground",
          !isInternal && !isOwnMessage && isCustomer && "bg-muted",
          !isInternal && !isOwnMessage && !isCustomer && "bg-primary/5 border border-primary/10"
        )}>
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
        </div>

        {/* Attachments */}
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-2">
            {message.attachments.map((attachment, index) => (
              <a
                key={index}
                href={attachment.file_path}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-xs text-primary hover:underline bg-primary/5 px-2 py-1 rounded"
              >
                <Paperclip className="h-3 w-3" />
                {attachment.file_name}
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
