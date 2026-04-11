"use client"

import { useState, useEffect } from "react"
import { MessageSquare, Loader2 } from "lucide-react"
import { ChatMessage } from "@/components/chat/chat-message"
import { ScrollArea } from "@/components/ui/scroll-area"

interface Message {
  message_id: string
  role: "user" | "assistant"
  content: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sources?: any
  feedback?: "positive" | "negative" | null
  created_at: string
}

interface ChatHistoryTabProps {
  ticketId: string
}

export function ChatHistoryTab({ ticketId }: ChatHistoryTabProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchChatHistory()
  }, [ticketId])

  const fetchChatHistory = async () => {
    setLoading(true)
    setError(null)

    try {
      const res = await fetch(`/api/tickets/${ticketId}/chat-history`)
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch chat history")
      }

      // Sort messages chronologically (oldest first) to ensure correct display order
      const sortedMessages = (data.messages || []).sort(
        (a: Message, b: Message) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
      setMessages(sortedMessages)
    } catch (err: unknown) {
       setError(err instanceof Error ? err.message : 'Failed to fetch chat history')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p>Error loading chat history: {error}</p>
      </div>
    )
  }

  if (messages.length === 0) {
    return (
      <div className="text-center py-12">
        <MessageSquare className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
        <p className="text-muted-foreground">No chat history for this ticket</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <MessageSquare className="h-4 w-4" />
        <span>{messages.length} messages in AI chat session</span>
      </div>

      <ScrollArea className="h-[400px] pe-4">
        <div className="space-y-4">
          {messages.map((msg) => (
            <ChatMessage
              key={msg.message_id}
              id={msg.message_id}
              role={msg.role}
              content={msg.content}
              sources={msg.sources}
              feedback={msg.feedback}
              createdAt={msg.created_at}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}
