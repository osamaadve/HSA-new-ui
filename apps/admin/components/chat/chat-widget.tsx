"use client"

import { useState, useRef, useEffect, useCallback } from "react"
import { Send, Bot, X, MessageCircle, Volume2, VolumeX, UserPlus, Ticket, Loader2, RefreshCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { ChatMessage } from "./chat-message"
import { TypingIndicator } from "./typing-indicator"
import { SuggestionChips } from "./suggestion-chips"
import { CreateTicketDialog } from "./create-ticket-dialog"
import { TicketPreviewCard, TicketSuggestion } from "./ticket-preview-card"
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
  // NEW: Optional ticket suggestion attached to message
  ticketSuggestion?: TicketSuggestion | null
  // P6-02: Optimistic UI - message status
  status?: "sending" | "sent" | "error"
}

interface Suggestion {
  id: string
  question: string
}

interface ChatWidgetProps {
  ticketId?: string
  position?: "bottom-right" | "bottom-left"
}

// Constants for validation
const MAX_MESSAGE_LENGTH = 2000
const SESSION_STORAGE_KEY = "chat-session-id"
const MESSAGES_STORAGE_KEY = "chat-messages"

// P2-06: Rate limiting constants
const MIN_MESSAGE_INTERVAL_MS = 2000 // Minimum 2 seconds between messages
const MAX_MESSAGES_PER_MINUTE = 10

// P6-04: Request deduplication constants
const DEBOUNCE_MS = 300 // Debounce time for send button
const DUPLICATE_WINDOW_MS = 5000 // Window to check for duplicate messages

// Helper: Sanitize user input to prevent XSS and injection
function sanitizeInput(input: string): string {
  return input
    .trim()
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/&(?!amp;|lt;|gt;|quot;|#)/g, "&amp;")
    .slice(0, MAX_MESSAGE_LENGTH)
}

// Helper: Validate message before sending
function validateMessage(message: string): { valid: boolean; error?: string } {
  if (!message.trim()) {
    return { valid: false, error: "الرسالة فارغة" }
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { valid: false, error: `الحد الأقصى ${MAX_MESSAGE_LENGTH} حرف` }
  }
  return { valid: true }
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
  // NEW: Track current ticket suggestion from AI
  const [pendingTicketSuggestion, setPendingTicketSuggestion] = useState<TicketSuggestion | null>(null)
  // P2-03: Network status tracking
  const [isOnline, setIsOnline] = useState(true)
  const [retryCount, setRetryCount] = useState(0)
  const MAX_CLIENT_RETRIES = 2
  // P2-06: Rate limiting state
  const [lastMessageTime, setLastMessageTime] = useState(0)
  const [messageTimestamps, setMessageTimestamps] = useState<number[]>([])
  // P4-12: Unread message count
  const [unreadCount, setUnreadCount] = useState(0)
  // P6-04: Request deduplication state
  const [pendingRequestId, setPendingRequestId] = useState<string | null>(null)
  const [lastSentMessage, setLastSentMessage] = useState<{ content: string; timestamp: number } | null>(null)
  const sendTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  
  const scrollRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null) // Scroll anchor
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const { toast } = useToast()
  
  // P2-03: Track online/offline status
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      toast({
        title: "اتصال مستعاد",
        description: "تم استعادة الاتصال بالإنترنت",
      })
    }
    const handleOffline = () => {
      setIsOnline(false)
      toast({
        title: "غير متصل",
        description: "تحقق من اتصالك بالإنترنت",
        variant: "destructive",
      })
    }
    
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    setIsOnline(navigator.onLine)
    
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Load sound preference and session from localStorage
  useEffect(() => {
    const savedSound = localStorage.getItem("chat-sound-enabled")
    setSoundEnabled(savedSound === "true")
    
    // P1-04: Load persisted session
    const savedSessionId = localStorage.getItem(SESSION_STORAGE_KEY)
    if (savedSessionId) {
      setSessionId(savedSessionId)
    }
    
    // Load persisted messages (optional - for conversation continuity)
    const savedMessages = localStorage.getItem(MESSAGES_STORAGE_KEY)
    if (savedMessages && savedSessionId) {
      try {
        const parsed = JSON.parse(savedMessages) as Message[]
        // Only restore recent messages (last 24 hours)
        const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
        const recentMessages = parsed.filter(m => m.created_at > oneDayAgo)
        if (recentMessages.length > 0) {
          setMessages(recentMessages)
        }
      } catch {
        // Invalid stored messages, clear them
        localStorage.removeItem(MESSAGES_STORAGE_KEY)
      }
    }
  }, [])
  
  // P1-04: Persist session ID when it changes
  useEffect(() => {
    if (sessionId) {
      localStorage.setItem(SESSION_STORAGE_KEY, sessionId)
    }
  }, [sessionId])
  
  // P1-04: Persist messages when they change (debounced)
  useEffect(() => {
    if (messages.length > 0 && sessionId) {
      // Only store last 20 messages to avoid localStorage limits
      const messagesToStore = messages.slice(-20)
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messagesToStore))
    }
  }, [messages, sessionId])

  // Fetch suggestions on open
  useEffect(() => {
    if (isOpen && suggestions.length === 0 && messages.length === 0) {
      fetchSuggestions()
    }
  }, [isOpen])

  // Auto-scroll to bottom when new messages arrive
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [])
  
  useEffect(() => {
    // Small delay to ensure DOM is updated
    const timer = setTimeout(scrollToBottom, 100)
    return () => clearTimeout(timer)
  }, [messages, streamingContent, loading, scrollToBottom])

  // Focus input on open & clear unread
  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus()
      // P4-12: Clear unread count when chat is opened
      setUnreadCount(0)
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
        const audioContext = new (window.AudioContext || (window as unknown as Record<string, unknown>).webkitAudioContext as typeof AudioContext)()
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
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to request handoff",
        variant: "destructive",
      })
    } finally {
      setHandoffPending(false)
    }
  }

  const handleTicketCreated = (ticketId: string, ticketNumber?: string) => {
    // Add confirmation message in Arabic with ticket number
    const systemMsg: Message = {
      id: `system-${Date.now()}`,
      role: "assistant",
      content: `✅ تم إنشاء تذكرة الدعم بنجاح${ticketNumber ? ` (رقم التذكرة: ${ticketNumber})` : ''}. سيتواصل معك فريقنا في أقرب وقت.\n\n🔄 لضمان معالجة كل مشكلة بشكل منفصل، تم بدء محادثة جديدة. يمكنك الآن طرح أي استفسار آخر.`,
      created_at: new Date().toISOString(),
    }
    
    // Reset session for new conversation (clean slate for new issues)
    // This ensures any new ticket created will only include relevant conversation
    setSessionId(undefined)
    setMessages([systemMsg]) // Start with just the confirmation message
    setPendingTicketSuggestion(null)
    setHandoffRequested(false)
    localStorage.removeItem(SESSION_STORAGE_KEY)
    localStorage.removeItem(MESSAGES_STORAGE_KEY)
  }

  // NEW: Handle creating ticket from AI suggestion
  const handleCreateTicketFromSuggestion = async (suggestion: TicketSuggestion) => {
    if (!sessionId) {
      throw new Error("No active session")
    }

    try {
      const res = await fetch("/api/chat/create-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          subject: suggestion.subject,
          description: suggestion.description,
          priority_id: suggestion.priority_id,
          category_id: suggestion.subcategory_id, // Use subcategory as category_id
          additional_context: `\n\n---\n**AI Analysis:**\n- Category: ${suggestion.category_name} > ${suggestion.subcategory_name}\n- Problem Summary: ${suggestion.problem_summary}\n- Confidence: ${Math.round(suggestion.confidence * 100)}%`,
          // Include AI analysis metadata
          ai_analysis: {
            confidence: suggestion.confidence,
            reasoning: suggestion.reasoning,
            category_path: `${suggestion.category_name} > ${suggestion.subcategory_name}`,
          },
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to create ticket")
      }

      // Clear pending suggestion
      setPendingTicketSuggestion(null)

      // Show success toast
      const ticketNumber = data.ticket?.ticket_number || data.ticket?.id?.slice(0, 8)
      toast({
        title: "تم إنشاء التذكرة بنجاح!",
        description: `رقم التذكرة: ${ticketNumber}`,
      })

      // Add confirmation message and start new session
      // This prevents mixing different issues in the same conversation
      handleTicketCreated(data.ticket?.id, ticketNumber)
    } catch (error: unknown) {
      throw error instanceof Error ? error : new Error("Failed to create ticket")
    }
  }

  // NEW: Handle canceling ticket suggestion
  const handleCancelTicketSuggestion = () => {
    setPendingTicketSuggestion(null)
    // Add message acknowledging cancellation
    const systemMsg: Message = {
      id: `system-${Date.now()}`,
      role: "assistant",
      content: "تم إلغاء إنشاء التذكرة. يمكنني مساعدتك في أي شيء آخر؟",
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, systemMsg])
  }

  // P1-04: Start new conversation (clear session)
  const handleNewConversation = () => {
    setSessionId(undefined)
    setMessages([])
    setPendingTicketSuggestion(null)
    setHandoffRequested(false)
    localStorage.removeItem(SESSION_STORAGE_KEY)
    localStorage.removeItem(MESSAGES_STORAGE_KEY)
    fetchSuggestions()
    toast({
      title: "محادثة جديدة",
      description: "تم بدء محادثة جديدة",
    })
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

  const sendMessage = async (messageText?: string, isRetry = false) => {
    const rawMessage = messageText || input
    const now = Date.now()
    
    // P2-06: Rate limiting check (skip for retries)
    if (!isRetry) {
      // Check minimum interval between messages
      if (now - lastMessageTime < MIN_MESSAGE_INTERVAL_MS) {
        toast({
          title: "انتظر لحظة",
          description: "يرجى الانتظار قليلاً قبل إرسال رسالة أخرى",
        })
        return
      }
      
      // Check messages per minute limit
      const oneMinuteAgo = now - 60000
      const recentMessages = messageTimestamps.filter(t => t > oneMinuteAgo)
      if (recentMessages.length >= MAX_MESSAGES_PER_MINUTE) {
        toast({
          title: "تم تجاوز الحد",
          description: "لقد أرسلت الكثير من الرسائل. حاول مرة أخرى بعد دقيقة.",
          variant: "destructive",
        })
        return
      }
    }
    
    // P2-03: Check online status
    if (!navigator.onLine) {
      toast({
        title: "غير متصل",
        description: "تحقق من اتصالك بالإنترنت وحاول مرة أخرى",
        variant: "destructive",
      })
      return
    }
    
    // P6-04: Check for duplicate message (skip for retries)
    if (!isRetry) {
      const normalizedMessage = rawMessage.trim().toLowerCase()
      if (lastSentMessage && 
          lastSentMessage.content.toLowerCase() === normalizedMessage &&
          (now - lastSentMessage.timestamp) < DUPLICATE_WINDOW_MS) {
        console.log('P6-04: Duplicate message blocked')
        toast({
          title: "رسالة مكررة",
          description: "لقد أرسلت هذه الرسالة للتو",
        })
        return
      }
    }
    
    // P6-04: Check if request is already pending
    if (pendingRequestId && !isRetry) {
      console.log('P6-04: Request already pending, ignoring')
      return
    }
    
    // P1-03: Validate input
    const validation = validateMessage(rawMessage)
    if (!validation.valid) {
      if (validation.error) {
        toast({
          title: "خطأ",
          description: validation.error,
          variant: "destructive",
        })
      }
      return
    }
    
    if (loading || streaming) return
    
    // P1-03: Sanitize input
    const userMessage = sanitizeInput(rawMessage)
    
    // Reset retry count on new message
    if (!isRetry) {
      setRetryCount(0)
      // P2-06: Update rate limiting timestamps
      setLastMessageTime(now)
      setMessageTimestamps(prev => [...prev.filter(t => t > now - 60000), now])
    }
    
    setInput("")
    // Reset textarea height after sending
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
    }
    
    // P6-04: Track this request and last sent message
    const requestId = `req-${Date.now()}`
    setPendingRequestId(requestId)
    setLastSentMessage({ content: userMessage, timestamp: now })

    // P6-02: Add user message immediately with "sending" status (optimistic UI)
    const tempMsgId = `temp-${Date.now()}`
    const tempUserMsg: Message = {
      id: tempMsgId,
      role: "user",
      content: userMessage,
      created_at: new Date().toISOString(),
      status: "sending", // P6-02: Show sending indicator
    }
    setMessages((prev) => [...prev, tempUserMsg])
    setLoading(true)
    setStreaming(true)
    setStreamingContent("")

    try {
      // Clear any pending ticket suggestion before new message
      setPendingTicketSuggestion(null)

      // Use streaming endpoint with ticket analysis enabled
      const res = await fetch("/api/chat/rag/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          session_id: sessionId,
          ticket_id: ticketId,
          analyze_for_ticket: true, // Enable AI ticket analysis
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
      let ticketSuggestion: TicketSuggestion | null = null

      // Track any API error from the stream
      let streamError: string | null = null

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
                
                // Capture error from stream but don't throw - let it render as a message
                if (data.error) {
                  streamError = data.error
                  console.log('Stream error received:', streamError)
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

                // NEW: Handle ticket suggestion from AI
                if (data.ticket_suggestion) {
                  ticketSuggestion = data.ticket_suggestion
                }

                if (data.done) {
                  // Streaming complete
                  playNotificationSound()
                }
              } catch {
                // Ignore JSON parse errors for incomplete chunks
              }
            }
          }
        }
      }

      // If there was a stream error and no message, use the error as the message
      if (streamError && !finalMessage) {
        finalMessage = streamError
      }

      // Update session ID
      if (newSessionId && !sessionId) {
        setSessionId(newSessionId)
      }

      // Check if we should show ticket suggestion (confidence > 0.5)
      console.log('Ticket suggestion received:', ticketSuggestion)
      const shouldShowSuggestion = ticketSuggestion?.should_create_ticket && 
        ticketSuggestion.confidence >= 0.5 // Lowered from 0.6
      console.log('Should show suggestion:', shouldShowSuggestion, 'should_create:', ticketSuggestion?.should_create_ticket, 'confidence:', ticketSuggestion?.confidence)

      // P6-02: Update user message status to "sent"
      setMessages((prev) => prev.map(msg => 
        msg.id === tempMsgId ? { ...msg, status: "sent" as const } : msg
      ))

      // Add final assistant message with ticket suggestion if applicable
      const assistantMsg: Message = {
        id: `msg-${Date.now()}`,
        role: "assistant",
        content: finalMessage || "Sorry, I could not generate a response.",
        sources,
        created_at: new Date().toISOString(),
        ticketSuggestion: shouldShowSuggestion ? ticketSuggestion : null,
        status: "sent", // P6-02: Assistant messages are always "sent"
      }
      setMessages((prev) => [...prev, assistantMsg])
      
      // P4-12: Increment unread count if chat is minimized
      if (!isOpen) {
        setUnreadCount(prev => prev + 1)
      }

      // Store ticket suggestion for preview card
      if (shouldShowSuggestion) {
        setPendingTicketSuggestion(ticketSuggestion)
      }

    } catch (error: unknown) {
      // P2-03: Enhanced error handling with retry
      const errorMessage = error instanceof Error ? error.message : ''
      const isNetworkError = !navigator.onLine || 
        errorMessage.includes('fetch') || 
        errorMessage.includes('network')
      
      // Retry logic for transient errors
      if (retryCount < MAX_CLIENT_RETRIES && isNetworkError) {
        setRetryCount(prev => prev + 1)
        toast({
          title: "جاري إعادة المحاولة...",
          description: `المحاولة ${retryCount + 2} من ${MAX_CLIENT_RETRIES + 1}`,
        })
        // P6-02: Keep message but show retrying status
        setMessages(prev => prev.map(msg => 
          msg.id === tempMsgId ? { ...msg, status: "sending" as const } : msg
        ))
        setLoading(false)
        setStreaming(false)
        // Retry after a short delay
        setTimeout(() => sendMessage(userMessage, true), 1500)
        return
      }
      
      // P6-02: Mark user message as error (allows retry)
      setMessages(prev => prev.map(msg => 
        msg.id === tempMsgId ? { ...msg, status: "error" as const } : msg
      ))
      
      // Show appropriate error message
      const errorContent = isNetworkError 
        ? "عذراً، حدث خطأ في الاتصال. تحقق من اتصالك بالإنترنت وحاول مرة أخرى."
        : "عذراً، حدث خطأ. يرجى المحاولة مرة أخرى."
      
      const errorMsg: Message = {
        id: `error-${Date.now()}`,
        role: "assistant",
        content: errorContent,
        created_at: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, errorMsg])
      setRetryCount(0)
    } finally {
      setLoading(false)
      setStreaming(false)
      setStreamingContent("")
      // P6-04: Clear pending request
      setPendingRequestId(null)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      debouncedSend()
    }
  }
  
  // P6-04: Debounced send to prevent rapid clicks
  const debouncedSend = useCallback(() => {
    // Clear any pending debounce
    if (sendTimeoutRef.current) {
      clearTimeout(sendTimeoutRef.current)
    }
    // Execute immediately but prevent rapid subsequent calls
    sendMessage()
    sendTimeoutRef.current = setTimeout(() => {
      sendTimeoutRef.current = null
    }, DEBOUNCE_MS)
  }, [input, sessionId, loading, streaming])
  
  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (sendTimeoutRef.current) {
        clearTimeout(sendTimeoutRef.current)
      }
    }
  }, [])
  
  // P4-03: Global keyboard shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      // Escape to close chat
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false)
      }
      // Ctrl/Cmd + Shift + C to toggle chat
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === "C") {
        e.preventDefault()
        setIsOpen(prev => !prev)
      }
    }
    
    window.addEventListener("keydown", handleGlobalKeyDown)
    return () => window.removeEventListener("keydown", handleGlobalKeyDown)
  }, [isOpen])

  const handleSuggestionSelect = (question: string) => {
    sendMessage(question)
  }

  const positionClasses = {
    "bottom-right": "bottom-6 right-6",
    "bottom-left": "bottom-6 left-6",
  }

  return (
    <>
      {/* Chat Window - P4-01: Animations, P4-02: Mobile responsive */}
      {isOpen && (
        <div
          className={cn(
            "fixed z-50 animate-in fade-in-0 slide-in-from-bottom-4 duration-300",
            // P4-02: Mobile full-screen, desktop positioned
            "inset-0 sm:inset-auto",
            position === "bottom-right" ? "sm:bottom-24 sm:right-6" : "sm:bottom-24 sm:left-6"
          )}
        >
          <div className={cn(
            "bg-background border shadow-2xl flex flex-col overflow-hidden",
            // P4-02: Mobile full-screen, desktop fixed size
            "w-full h-full sm:w-[400px] sm:h-[550px] sm:max-h-[80vh] sm:rounded-lg"
          )}>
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
                {/* P1-04: New Conversation button */}
                {messages.length > 0 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleNewConversation}
                    className="h-8 w-8 text-primary-foreground hover:bg-primary-foreground/20"
                    title="محادثة جديدة"
                  >
                    <RefreshCcw className="h-4 w-4" />
                  </Button>
                )}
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
                      // P6-02: Pass status and retry handler for optimistic UI
                      status={msg.status}
                      onRetry={msg.status === "error" ? () => sendMessage(msg.content, true) : undefined}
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
                  
                  {/* Enhanced Loading indicator - P1-05 */}
                  {loading && !streamingContent && (
                    <div className="flex gap-3">
                      <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Bot className="h-4 w-4 text-primary" />
                      </div>
                      <div className="bg-muted rounded-lg px-4 py-3">
                        <div className="flex items-center gap-3">
                          <TypingIndicator />
                          <span className="text-xs text-muted-foreground animate-pulse">
                            جاري التحليل...
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* AI Ticket Suggestion Preview */}
                  {pendingTicketSuggestion && sessionId && !loading && !streaming && (
                    <TicketPreviewCard
                      suggestion={pendingTicketSuggestion}
                      sessionId={sessionId}
                      onCreateTicket={handleCreateTicketFromSuggestion}
                      onCancel={handleCancelTicketSuggestion}
                      onSuggestionUpdated={(updated) => setPendingTicketSuggestion(updated)}
                      className="mt-4"
                    />
                  )}
                  
                  {/* Scroll anchor - always scroll here */}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </ScrollArea>

            {/* Input - P1-05: Enhanced with character counter, multi-line support */}
            <div className="p-3 border-t bg-muted/30">
              <div className="flex gap-2 items-end">
                <div className="flex-1 relative">
                  <Textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value.slice(0, MAX_MESSAGE_LENGTH))
                      // Auto-resize textarea
                      e.target.style.height = 'auto'
                      e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder="اكتب رسالتك... (Shift+Enter لسطر جديد)"
                    disabled={loading || streaming}
                    className="min-h-[40px] max-h-[120px] resize-none pr-16 py-2"
                    rows={1}
                  />
                  {/* Character counter */}
                  {input.length > 0 && (
                    <span 
                      className={cn(
                        "absolute left-2 bottom-2 text-xs",
                        input.length > MAX_MESSAGE_LENGTH * 0.9 
                          ? "text-destructive" 
                          : "text-muted-foreground"
                      )}
                    >
                      {input.length}/{MAX_MESSAGE_LENGTH}
                    </span>
                  )}
                </div>
                <Button 
                  onClick={debouncedSend} 
                  disabled={!input.trim() || loading || streaming || !!pendingRequestId} 
                  size="icon"
                  className="shrink-0 h-10"
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Button - P4-12: With unread badge */}
      <div className={cn("fixed z-50", positionClasses[position])}>
        <Button
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            "h-14 w-14 rounded-full shadow-lg relative",
            "hover:scale-105 transition-transform",
            isOpen && "bg-destructive hover:bg-destructive/90"
          )}
        >
          {isOpen ? <X className="h-6 w-6" /> : <MessageCircle className="h-6 w-6" />}
        </Button>
        {/* P4-12: Unread count badge */}
        {!isOpen && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground text-xs font-bold animate-in zoom-in-50 duration-200">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </div>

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
