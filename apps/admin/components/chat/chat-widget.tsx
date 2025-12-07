"use client"

import { useState, useRef, useEffect } from "react"
import { Send, Loader2, Bot, X, MessageCircle, ExternalLink } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

interface Source {
  title: string
  article_id: string
  similarity: number
}

interface Message {
  id: string
  role: "user" | "assistant"
  content: string
  sources?: Source[]
  created_at: string
}

interface ChatWidgetProps {
  ticketId?: string
  position?: "bottom-right" | "bottom-left"
}

export function ChatWidget({ ticketId, position = "bottom-right" }: ChatWidgetProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [sessionId, setSessionId] = useState<string>()
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus()
    }
  }, [isOpen])

  const sendMessage = async () => {
    if (!input.trim() || loading) return

    const userMessage = input.trim()
    setInput("")

    // Add user message immediately
    const tempUserMsg: Message = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: userMessage,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, tempUserMsg])
    setLoading(true)

    try {
      const res = await fetch("/api/chat/rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          session_id: sessionId,
          ticket_id: ticketId,
        }),
      })

      const data = await res.json()

      if (!res.ok) throw new Error(data.error)

      // Update session ID
      if (!sessionId && data.session_id) {
        setSessionId(data.session_id)
      }

      // Add assistant response
      const assistantMsg: Message = {
        id: `msg-${Date.now()}`,
        role: "assistant",
        content: data.message,
        sources: data.sources,
        created_at: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, assistantMsg])
    } catch (error: any) {
      // Add error message
      const errorMsg: Message = {
        id: `error-${Date.now()}`,
        role: "assistant",
        content: "Sorry, I encountered an error. Please try again.",
        created_at: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, errorMsg])
    } finally {
      setLoading(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const positionClasses = {
    "bottom-right": "bottom-6 right-6",
    "bottom-left": "bottom-6 left-6",
  }

  return (
    <>
      {/* Chat Window */}
      {isOpen && (
        <div
          className={cn(
            "fixed z-50",
            position === "bottom-right" ? "bottom-24 right-6" : "bottom-24 left-6"
          )}
        >
          <div className="w-[380px] h-[500px] bg-background border rounded-lg shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 border-b bg-primary text-primary-foreground flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                <div>
                  <h3 className="font-semibold text-sm">AI Support</h3>
                  <p className="text-xs opacity-80">Powered by Knowledge Base</p>
                </div>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsOpen(false)}
                className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Messages */}
            <ScrollArea ref={scrollRef} className="flex-1 p-4">
              {messages.length === 0 ? (
                <div className="text-center py-8">
                  <Bot className="h-12 w-12 mx-auto mb-3 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">
                    Hi! How can I help you today?
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn("flex gap-3", msg.role === "user" && "flex-row-reverse")}
                    >
                      {/* Avatar */}
                      <div
                        className={cn(
                          "flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center",
                          msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                        )}
                      >
                        {msg.role === "user" ? (
                          <span className="text-xs font-medium">You</span>
                        ) : (
                          <Bot className="h-4 w-4" />
                        )}
                      </div>

                      {/* Content */}
                      <div className={cn("flex flex-col gap-1 max-w-[80%]", msg.role === "user" && "items-end")}>
                        <div
                          className={cn(
                            "rounded-lg px-3 py-2 text-sm",
                            msg.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"
                          )}
                        >
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>

                        {/* Sources */}
                        {msg.sources && msg.sources.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            <TooltipProvider>
                              {msg.sources.slice(0, 3).map((source, i) => (
                                <Tooltip key={i}>
                                  <TooltipTrigger asChild>
                                    <button className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground bg-muted/50 px-2 py-0.5 rounded">
                                      <ExternalLink className="h-3 w-3" />
                                      <span className="truncate max-w-[100px]">{source.title}</span>
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>{source.title}</p>
                                    <p className="text-xs text-muted-foreground">
                                      {Math.round(source.similarity * 100)}% match
                                    </p>
                                  </TooltipContent>
                                </Tooltip>
                              ))}
                            </TooltipProvider>
                          </div>
                        )}

                        {/* Timestamp */}
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                  {loading && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm">Thinking...</span>
                    </div>
                  )}
                </div>
              )}
            </ScrollArea>

            {/* Input */}
            <div className="p-3 border-t bg-muted/30">
              <div className="flex gap-2">
                <Input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type your message..."
                  disabled={loading}
                  className="flex-1"
                />
                <Button onClick={sendMessage} disabled={!input.trim() || loading} size="icon">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Button */}
      <Button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          "fixed z-50 h-14 w-14 rounded-full shadow-lg",
          "hover:scale-105 transition-transform",
          positionClasses[position],
          isOpen && "bg-destructive hover:bg-destructive/90"
        )}
      >
        {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
      </Button>
    </>
  )
}
