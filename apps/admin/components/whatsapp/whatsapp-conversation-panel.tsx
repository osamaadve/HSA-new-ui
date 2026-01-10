"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import {
    Send,
    Phone,
    User,
    Clock,
    CheckCheck,
    Check,
    AlertCircle,
    MessageSquare,
    RefreshCw,
    Link as LinkIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

// =====================================================
// TYPES
// =====================================================

interface WhatsAppMessage {
    id: string
    session_id: string
    role: "user" | "assistant" | "agent"
    content: string
    agent_id?: string
    agent_name?: string
    delivery_status?: "sent" | "delivered" | "read" | "failed"
    created_at: string
}

interface WhatsAppContact {
    id: string
    phone_number: string
    display_name?: string
    auth_status: "authenticated" | "unauthenticated" | "pending_verification" | "blocked"
    user_id?: string
    customer_name?: string
    last_message_at?: string
    total_messages: number
}

interface WhatsAppConversationPanelProps {
    ticketId: string
    contactId: string
    tenantId: string
    agentId: string
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function getDeliveryStatusIcon(status?: string) {
    switch (status) {
        case "read":
            return <CheckCheck className="h-3 w-3 text-blue-500" />
        case "delivered":
            return <CheckCheck className="h-3 w-3 text-muted-foreground" />
        case "sent":
            return <Check className="h-3 w-3 text-muted-foreground" />
        case "failed":
            return <AlertCircle className="h-3 w-3 text-destructive" />
        default:
            return null
    }
}

function formatTime(dateString: string): string {
    try {
        return formatDistanceToNow(new Date(dateString), {
            addSuffix: true,
            locale: ar
        })
    } catch {
        return ""
    }
}

// =====================================================
// MESSAGE BUBBLE COMPONENT
// =====================================================

function MessageBubble({ message }: { message: WhatsAppMessage }) {
    const isOutgoing = message.role === "assistant" || message.role === "agent"
    const isAgent = message.role === "agent"

    return (
        <div
            className={cn(
                "flex gap-2 max-w-[85%]",
                isOutgoing ? "mr-0 ml-auto flex-row-reverse" : "ml-0 mr-auto"
            )}
        >
            {/* Avatar */}
            <Avatar className="h-8 w-8 flex-shrink-0">
                {isAgent ? (
                    <>
                        <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                            {message.agent_name?.charAt(0) || "A"}
                        </AvatarFallback>
                    </>
                ) : isOutgoing ? (
                    <AvatarFallback className="bg-green-600 text-white text-xs">
                        AI
                    </AvatarFallback>
                ) : (
                    <AvatarFallback className="bg-muted text-xs">
                        <User className="h-4 w-4" />
                    </AvatarFallback>
                )}
            </Avatar>

            {/* Message Content */}
            <div
                className={cn(
                    "rounded-lg px-3 py-2 text-sm",
                    isOutgoing
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted"
                )}
            >
                {/* Agent name if agent message */}
                {isAgent && message.agent_name && (
                    <div className="text-xs font-medium mb-1 opacity-80">
                        {message.agent_name}
                    </div>
                )}

                {/* Message text */}
                <p className="whitespace-pre-wrap break-words">{message.content}</p>

                {/* Timestamp and status */}
                <div className={cn(
                    "flex items-center gap-1 mt-1 text-[10px]",
                    isOutgoing ? "opacity-70 justify-end" : "text-muted-foreground"
                )}>
                    <span>{formatTime(message.created_at)}</span>
                    {isOutgoing && getDeliveryStatusIcon(message.delivery_status)}
                </div>
            </div>
        </div>
    )
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export function WhatsAppConversationPanel({
    ticketId,
    contactId,
    tenantId,
    agentId,
}: WhatsAppConversationPanelProps) {
    const [messages, setMessages] = useState<WhatsAppMessage[]>([])
    const [contact, setContact] = useState<WhatsAppContact | null>(null)
    const [loading, setLoading] = useState(true)
    const [sending, setSending] = useState(false)
    const [inputValue, setInputValue] = useState("")
    const [error, setError] = useState<string | null>(null)

    const scrollRef = useRef<HTMLDivElement>(null)
    const supabase = createClient()

    // =====================================================
    // DATA FETCHING
    // =====================================================

    const fetchConversation = useCallback(async () => {
        try {
            setError(null)

            // Fetch conversation history via RPC
            const { data: messagesData, error: messagesError } = await supabase
                .rpc("get_whatsapp_conversation", {
                    p_tenant_id: tenantId,
                    p_contact_id: contactId,
                    p_limit: 100,
                })

            if (messagesError) throw messagesError

            // Messages come in DESC order, reverse for display
            setMessages((messagesData || []).reverse())

        } catch (err) {
            console.error("Error fetching conversation:", err)
            setError("فشل في تحميل المحادثة")
        }
    }, [supabase, tenantId, contactId])

    const fetchContact = useCallback(async () => {
        try {
            // This would need a new RPC or direct query
            // For now, we'll use the existing resolve function
            const { data, error } = await supabase
                .rpc("resolve_whatsapp_contact", {
                    p_tenant_id: tenantId,
                    p_phone_number: "", // We'd need to fetch by contact_id
                })

            if (error) throw error
            if (data?.[0]) {
                setContact({
                    id: contactId,
                    phone_number: data[0].phone_number || "",
                    display_name: data[0].customer_name,
                    auth_status: data[0].auth_status || "unauthenticated",
                    user_id: data[0].user_id,
                    customer_name: data[0].customer_name,
                    total_messages: 0,
                })
            }
        } catch (err) {
            console.error("Error fetching contact:", err)
        }
    }, [supabase, tenantId, contactId])

    // Initial load
    useEffect(() => {
        const load = async () => {
            setLoading(true)
            await Promise.all([fetchConversation(), fetchContact()])
            setLoading(false)
        }
        load()
    }, [fetchConversation, fetchContact])

    // Auto-scroll to bottom
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
    }, [messages])

    // =====================================================
    // REAL-TIME SUBSCRIPTION
    // =====================================================

    useEffect(() => {
        // Subscribe to new messages
        const channel = supabase
            .channel(`whatsapp-${contactId}`)
            .on(
                "postgres_changes",
                {
                    event: "INSERT",
                    schema: "*",
                    table: "chat_messages",
                    filter: `session_id=eq.${contact?.id}`,
                },
                (payload) => {
                    const newMessage = payload.new as WhatsAppMessage
                    setMessages((prev) => [...prev, newMessage])
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [supabase, contactId, contact?.id])

    // =====================================================
    // SEND MESSAGE
    // =====================================================

    const handleSend = async () => {
        if (!inputValue.trim() || sending) return

        const messageText = inputValue.trim()
        setInputValue("")
        setSending(true)
        setError(null)

        try {
            // Call whatsapp-send edge function
            const response = await fetch("/api/agent/whatsapp/send", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    contact_id: contactId,
                    ticket_id: ticketId,
                    agent_id: agentId,
                    message: messageText,
                    store_message: true,
                }),
            })

            if (!response.ok) {
                const errorData = await response.json()
                throw new Error(errorData.error || "فشل في إرسال الرسالة")
            }

            // Optimistically add message
            const optimisticMessage: WhatsAppMessage = {
                id: `temp-${Date.now()}`,
                session_id: contact?.id || "",
                role: "agent",
                content: messageText,
                agent_id: agentId,
                delivery_status: "sent",
                created_at: new Date().toISOString(),
            }

            setMessages((prev) => [...prev, optimisticMessage])

            // Refresh to get actual message
            await fetchConversation()

        } catch (err) {
            console.error("Error sending message:", err)
            setError(err instanceof Error ? err.message : "فشل في إرسال الرسالة")
        } finally {
            setSending(false)
        }
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <Card className="h-full flex flex-col">
                <CardHeader className="flex-shrink-0 pb-3">
                    <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-3 w-24" />
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="flex-1 space-y-4">
                    <Skeleton className="h-12 w-3/4" />
                    <Skeleton className="h-12 w-1/2 ml-auto" />
                    <Skeleton className="h-12 w-2/3" />
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className="h-full flex flex-col">
            {/* Header */}
            <CardHeader className="flex-shrink-0 pb-3 border-b">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Avatar className="h-10 w-10">
                            <AvatarFallback className="bg-green-600 text-white">
                                <MessageSquare className="h-5 w-5" />
                            </AvatarFallback>
                        </Avatar>

                        <div>
                            <CardTitle className="text-base flex items-center gap-2">
                                {contact?.display_name || contact?.customer_name || "عميل واتساب"}
                                <Badge
                                    variant={contact?.auth_status === "authenticated" ? "default" : "secondary"}
                                    className="text-[10px]"
                                >
                                    {contact?.auth_status === "authenticated" ? (
                                        <>
                                            <LinkIcon className="h-3 w-3 mr-1" />
                                            مرتبط
                                        </>
                                    ) : (
                                        "غير مرتبط"
                                    )}
                                </Badge>
                            </CardTitle>

                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                <Phone className="h-3 w-3" />
                                <span dir="ltr">{contact?.phone_number}</span>
                            </div>
                        </div>
                    </div>

                    <TooltipProvider>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={fetchConversation}
                                >
                                    <RefreshCw className="h-4 w-4" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>تحديث</TooltipContent>
                        </Tooltip>
                    </TooltipProvider>
                </div>
            </CardHeader>

            {/* Messages Area */}
            <ScrollArea
                ref={scrollRef}
                className="flex-1 px-4"
            >
                <div className="py-4 space-y-3">
                    {messages.length === 0 ? (
                        <div className="text-center text-muted-foreground py-8">
                            <MessageSquare className="h-10 w-10 mx-auto mb-2 opacity-50" />
                            <p>لا توجد رسائل</p>
                        </div>
                    ) : (
                        messages.map((msg) => (
                            <MessageBubble key={msg.id} message={msg} />
                        ))
                    )}
                </div>
            </ScrollArea>

            {/* Error Display */}
            {error && (
                <div className="px-4 py-2 bg-destructive/10 text-destructive text-sm">
                    {error}
                </div>
            )}

            {/* Input Area */}
            <div className="flex-shrink-0 p-4 border-t">
                <div className="flex gap-2">
                    <Input
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault()
                                handleSend()
                            }
                        }}
                        placeholder="اكتب رسالتك..."
                        disabled={sending}
                        dir="rtl"
                        className="flex-1"
                    />

                    <Button
                        onClick={handleSend}
                        disabled={sending || !inputValue.trim()}
                        size="icon"
                    >
                        <Send className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </Card>
    )
}

export default WhatsAppConversationPanel
