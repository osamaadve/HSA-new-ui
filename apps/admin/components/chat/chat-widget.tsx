"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { Send, Bot, X, MessageCircle, Volume2, VolumeX, UserPlus, Ticket, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { ChatMessage } from "./chat-message"
import { TypingIndicator } from "./typing-indicator"
import { SuggestionChips } from "./suggestion-chips"
import { CreateTicketDialog } from "./create-ticket-dialog"
import { useToast } from "@/components/ui/use-toast"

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
  feedback?: "positive" | "negative" | null
  created_at: string
}

interface Suggestion {
  id: string
  question: string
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
  const [streaming, setStreaming] = useState(false)
  const [streamingContent, setStreamingContent] = useState("")
  const [sessionId, setSessionId] = useState<string>()
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [showTicketDialog, setShowTicketDialog] = useState(false)
  const [handoffPending, setHandoffPending] = useState(false)
  const [handoffRequested, setHandoffRequested] = useState(false)
  
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  // Load sound preference from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("chat-sound-enabled")
    setSoundEnabled(saved === "true")
  }, [])

  // Fetch suggestions on open
  useEffect(() => {
    if (isOpen && suggestions.length === 0 && messages.length === 0) {
      fetchSuggestions()
    }
  }, [isOpen])

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, streamingContent])

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus()
    }
  }, [isOpen])

  const fetchSuggestions = async () => {
    setSuggestionsLoading(true)
    try {
      const res = await fetch("/api/chat/suggestions")
      const data = await res.json()
      if (data.suggestions) {
        setSuggestions(data.suggestions)
      }
    } catch {
      // Silently fail - suggestions are optional
    } finally {
      setSuggestionsLoading(false)
    }
  }

  const playNotificationSound = useCallback(() => {
    if (soundEnabled) {
      try {
        // Create a simple notification sound using Web Audio API
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()
        
        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)
        
        oscillator.frequency.value = 800
        oscillator.type = 'sine'
        gainNode.gain.value = 0.1
        
        oscillator.start()
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2)
        oscillator.stop(audioContext.currentTime + 0.2)
      } catch {
        // Audio not supported
      }
    }
  }, [soundEnabled])

  const toggleSound = () => {
    const newValue = !soundEnabled
    setSoundEnabled(newValue)
    localStorage.setItem("chat-sound-enabled", String(newValue))
  }

  const handleRequestHandoff = async () => {
    if (!sessionId || handoffRequested) return

    setHandoffPending(true)
    try {
      const res = await fetch("/api/chat/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          summary: messages.length > 0 ? messages[0].content : undefined,
          priority: "normal",
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to request handoff")
      }

      setHandoffRequested(true)
      toast({
        title: "Request sent!",
        description: "An agent will be with you shortly.",
      })

      // Add system message
      const systemMsg: Message = {
        id: `system-${Date.now()}`,
        role: "assistant",
        content: "🙋 Your request to speak with a human agent has been sent. An agent will join this conversation shortly.",
        created_at: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, systemMsg])
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to request handoff",
        variant: "destructive",
      })
    } finally {
      setHandoffPending(false)
    }
  }

  const handleTicketCreated = (ticketId: string) => {
    // Add confirmation message
    const systemMsg: Message = {
      id: `system-${Date.now()}`,
      role: "assistant",
      content: `✅ A support ticket has been created. Our team will follow up with you soon.`,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, systemMsg])
  }

  const handleFeedback = async (messageId: string, feedback: "positive" | "negative") => {
    try {
      const res = await fetch("/api/chat/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message_id: messageId, feedback }),
      })

      if (res.ok) {
        // Update local state
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === messageId ? { ...msg, feedback } : msg
          )
        )
        toast({
          title: feedback === "positive" ? "Thanks for your feedback!" : "Feedback noted",
          description: "Your feedback helps us improve.",
        })
      }
    } catch {
      toast({
        title: "Error",
        description: "Failed to submit feedback",
        variant: "destructive",
      })
    }
  }

  const sendMessage = async (messageText?: string) => {
    const userMessage = (messageText || input).trim()
    if (!userMessage || loading || streaming) return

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
    setStreaming(true)
    setStreamingContent("")

    try {
      // Use streaming endpoint
      const res = await fetch("/api/chat/rag/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          session_id: sessionId,
          ticket_id: ticketId,
        }),
      })

      if (!res.ok) {
        throw new Error("Failed to get response")
      }

      const reader = res.body?.getReader()
      const decoder = new TextDecoder()
      let finalMessage = ""
      let sources: Source[] = []
      let newSessionId = sessionId

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value)
          const lines = chunk.split("\n")

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const data = JSON.parse(line.slice(6))
                
                if (data.error) {
                  throw new Error(data.error)
                }

                if (data.text) {
                  setStreamingContent(data.text)
                  finalMessage = data.text
                }

                if (data.sources) {
                  sources = data.sources
                }

                if (data.session_id) {
                  newSessionId = data.session_id
                }

                if (data.done) {
                  // Streaming complete
                  playNotificationSound()
                }
              } catch {
                // Ignore parse errors for incomplete chunks
              }
            }
          }
        }
      }

      // Update session ID
      if (newSessionId && !sessionId) {
        setSessionId(newSessionId)
      }

      // Add final assistant message
      const assistantMsg: Message = {
        id: `msg-${Date.now()}`,
        role: "assistant",
        content: finalMessage || "Sorry, I could not generate a response.",
        sources,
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
      setStreaming(false)
      setStreamingContent("")
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const handleSuggestionSelect = (question: string) => {
    sendMessage(question)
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
          <div className="w-[400px] h-[550px] bg-background border rounded-lg shadow-2xl flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 border-b bg-primary text-primary-foreground flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                <div>
                  <h3 className="font-semibold text-sm">AI Support</h3>
                  <p className="text-xs opacity-80">Powered by Knowledge Base</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {/* Talk to Human */}
                {sessionId && !handoffRequested && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleRequestHandoff}
                    disabled={handoffPending}
                    className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                    title="Talk to Human"
                  >
                    {handoffPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                  </Button>
                )}
                {/* Create Ticket */}
                {sessionId && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowTicketDialog(true)}
                    className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                    title="Create Ticket"
                  >
                    <Ticket className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={toggleSound}
                  className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsOpen(false)}
                  className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Messages */}
            <ScrollArea ref={scrollRef} className="flex-1 p-4">
              {messages.length === 0 ? (
                <div className="space-y-6">
                  <div className="text-center py-4">
                    <Bot className="h-12 w-12 mx-auto mb-3 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">
                      Hi! How can I help you today?
                    </p>
                  </div>
                  
                  {/* Suggestions in empty state */}
                  <SuggestionChips
                    suggestions={suggestions}
                    onSelect={handleSuggestionSelect}
                    loading={suggestionsLoading}
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  {messages.map((msg) => (
                    <ChatMessage
                      key={msg.id}
                      id={msg.id}
                      role={msg.role}
                      content={msg.content}
                      sources={msg.sources}
                      feedback={msg.feedback}
                      createdAt={msg.created_at}
                      onFeedback={handleFeedback}
                    />
                  ))}
                  
                  {/* Streaming message */}
                  {streaming && streamingContent && (
                    <ChatMessage
                      id="streaming"
                      role="assistant"
                      content={streamingContent}
                      createdAt={new Date().toISOString()}
                      isStreaming={true}
                    />
                  )}
                  
                  {/* Loading indicator */}
                  {loading && !streamingContent && (
                    <div className="flex gap-3">
                      <div className="flex-shrink-0 h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                        <Bot className="h-4 w-4" />
                      </div>
                      <div className="bg-muted rounded-lg px-3 py-2">
                        <TypingIndicator />
                      </div>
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
                  disabled={loading || streaming}
                  className="flex-1"
                />
                <Button 
                  onClick={() => sendMessage()} 
                  disabled={!input.trim() || loading || streaming} 
                  size="icon"
                >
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

      {/* Create Ticket Dialog */}
      {sessionId && (
        <CreateTicketDialog
          open={showTicketDialog}
          onOpenChange={setShowTicketDialog}
          sessionId={sessionId}
          initialSubject={messages.find(m => m.role === "user")?.content?.slice(0, 100)}
          onSuccess={handleTicketCreated}
        />
      )}
    </>
  )
}
