"use client"

import { useState, useEffect, useRef } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
    Send,
    User,
    Clock,
    MessageCircle,
    CheckCheck,
    Check,
    Loader2,
    RefreshCw,
    Phone,
    Mail,
    Ticket,
    AtSign,
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

// =====================================================
// TYPES
// =====================================================

interface TelegramContact {
    id: string
    telegram_chat_id: string
    username: string | null
    first_name: string | null
    last_name: string | null
    display_name: string | null
    auth_status: string
    last_message_at: string | null
    total_messages: number
    user_id: string | null
    user?: {
        email: string
        phone: string | null
    }
}

interface ChatMessage {
    id: string
    session_id: string
    role: "user" | "assistant" | "agent"
    content: string
    delivery_status: string
    created_at: string
    agent_id: string | null
}

interface TelegramConversationPanelProps {
    tenantId: string
    contactId?: string
    onCreateTicket?: (contact: TelegramContact, message: string) => void
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export function TelegramConversationPanel({
    tenantId,
    contactId,
    onCreateTicket,
}: TelegramConversationPanelProps) {
    const [contacts, setContacts] = useState<TelegramContact[]>([])
    const [selectedContact, setSelectedContact] = useState<TelegramContact | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [newMessage, setNewMessage] = useState("")
    const [loading, setLoading] = useState(true)
    const [sending, setSending] = useState(false)
    const [loadingMessages, setLoadingMessages] = useState(false)

    const messagesEndRef = useRef<HTMLDivElement>(null)
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH CONTACTS
    // =====================================================

    useEffect(() => {
        const fetchContacts = async () => {
            try {
                const { data, error } = await supabase.rpc("list_telegram_contacts", {
                    p_tenant_id: tenantId,
                    p_limit: 50,
                })

                if (error) throw error
                setContacts(data || [])

                // Auto-select contact if provided
                if (contactId && data) {
                    const contact = data.find((c: TelegramContact) => c.id === contactId)
                    if (contact) setSelectedContact(contact)
                }
            } catch (err) {
                console.error("Error fetching contacts:", err)
            } finally {
                setLoading(false)
            }
        }

        fetchContacts()
    }, [tenantId, contactId, supabase])

    // =====================================================
    // FETCH MESSAGES
    // =====================================================

    useEffect(() => {
        if (!selectedContact) {
            setMessages([])
            return
        }

        const fetchMessages = async () => {
            setLoadingMessages(true)
            try {
                const { data, error } = await supabase.rpc("get_telegram_conversation", {
                    p_tenant_id: tenantId,
                    p_contact_id: selectedContact.id,
                    p_limit: 100,
                })

                if (error) throw error
                setMessages(data || [])
            } catch (err) {
                console.error("Error fetching messages:", err)
            } finally {
                setLoadingMessages(false)
            }
        }

        fetchMessages()
    }, [selectedContact, tenantId, supabase])

    // Scroll to bottom when messages change
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }, [messages])

    // =====================================================
    // SEND MESSAGE
    // =====================================================

    const handleSendMessage = async () => {
        if (!newMessage.trim() || !selectedContact || sending) return

        setSending(true)
        try {
            const response = await fetch("/api/telegram/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    chat_id: selectedContact.telegram_chat_id,
                    message: newMessage,
                }),
            })

            if (!response.ok) throw new Error("Failed to send message")

            // Add optimistic message
            const optimisticMessage: ChatMessage = {
                id: `temp-${Date.now()}`,
                session_id: "",
                role: "agent",
                content: newMessage,
                delivery_status: "sent",
                created_at: new Date().toISOString(),
                agent_id: null,
            }
            setMessages([...messages, optimisticMessage])
            setNewMessage("")
        } catch (err) {
            console.error("Error sending message:", err)
        } finally {
            setSending(false)
        }
    }

    // =====================================================
    // RENDER HELPERS
    // =====================================================

    const getContactName = (contact: TelegramContact) => {
        if (contact.display_name) return contact.display_name
        if (contact.first_name || contact.last_name) {
            return `${contact.first_name || ""} ${contact.last_name || ""}`.trim()
        }
        if (contact.username) return `@${contact.username}`
        return `مستخدم ${contact.telegram_chat_id.slice(-4)}`
    }

    const getInitials = (name: string) => {
        return name
            .replace("@", "")
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2)
    }

    const getDeliveryIcon = (status: string) => {
        switch (status) {
            case "read":
                return <CheckCheck className="h-3 w-3 text-primary" />
            case "delivered":
                return <CheckCheck className="h-3 w-3 text-muted-foreground" />
            case "sent":
                return <Check className="h-3 w-3 text-muted-foreground" />
            default:
                return <Clock className="h-3 w-3 text-muted-foreground" />
        }
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="flex items-center justify-center h-96">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <div className="flex h-[calc(100vh-200px)] border rounded-lg overflow-hidden">
            {/* Contacts List */}
            <div className="w-80 border-s bg-muted/30">
                <div className="p-4 border-b">
                    <h3 className="font-semibold flex items-center gap-2">
                        <Send className="h-4 w-4 text-primary" />
                        المحادثات
                    </h3>
                </div>
                <ScrollArea className="h-[calc(100%-60px)]">
                    {contacts.length === 0 ? (
                        <div className="p-4 text-center text-muted-foreground">
                            <MessageCircle className="h-8 w-8 mx-auto mb-2" />
                            <p>لا توجد محادثات</p>
                        </div>
                    ) : (
                        contacts.map((contact) => (
                            <div
                                key={contact.id}
                                className={`p-3 cursor-pointer hover:bg-muted/50 transition-colors ${selectedContact?.id === contact.id ? "bg-muted" : ""
                                    }`}
                                onClick={() => setSelectedContact(contact)}
                            >
                                <div className="flex items-center gap-3">
                                    <Avatar>
                                        <AvatarFallback className="bg-primary/10 text-primary">
                                            {getInitials(getContactName(contact))}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium truncate">
                                            {getContactName(contact)}
                                        </p>
                                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                            {contact.username && (
                                                <span className="flex items-center gap-0.5" dir="ltr">
                                                    <AtSign className="h-3 w-3" />
                                                    {contact.username}
                                                </span>
                                            )}
                                            <Badge variant="outline" className="text-xs">
                                                {contact.auth_status === "authenticated" ? "مسجل" : "ضيف"}
                                            </Badge>
                                            {contact.last_message_at && (
                                                <span>
                                                    {formatDistanceToNow(new Date(contact.last_message_at), {
                                                        addSuffix: true,
                                                        locale: ar,
                                                    })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    {contact.total_messages > 0 && (
                                        <Badge variant="secondary" className="text-xs">
                                            {contact.total_messages}
                                        </Badge>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </ScrollArea>
            </div>

            {/* Chat Area */}
            <div className="flex-1 flex flex-col">
                {selectedContact ? (
                    <>
                        {/* Chat Header */}
                        <div className="p-4 border-b flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <Avatar>
                                    <AvatarFallback className="bg-primary/10 text-primary">
                                        {getInitials(getContactName(selectedContact))}
                                    </AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="font-semibold">{getContactName(selectedContact)}</p>
                                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        {selectedContact.username && (
                                            <span className="flex items-center gap-1" dir="ltr">
                                                <AtSign className="h-3 w-3" />
                                                {selectedContact.username}
                                            </span>
                                        )}
                                        {selectedContact.user?.email && (
                                            <span className="flex items-center gap-1">
                                                <Mail className="h-3 w-3" />
                                                {selectedContact.user.email}
                                            </span>
                                        )}
                                        {selectedContact.user?.phone && (
                                            <span className="flex items-center gap-1">
                                                <Phone className="h-3 w-3" />
                                                {selectedContact.user.phone}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onCreateTicket?.(selectedContact, "")}
                                >
                                    <Ticket className="h-4 w-4 me-1" />
                                    إنشاء تذكرة
                                </Button>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setSelectedContact({ ...selectedContact })}
                                >
                                    <RefreshCw className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>

                        {/* Messages */}
                        <ScrollArea className="flex-1 p-4">
                            {loadingMessages ? (
                                <div className="flex items-center justify-center h-full">
                                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                                </div>
                            ) : messages.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                                    <MessageCircle className="h-12 w-12 mb-2" />
                                    <p>لا توجد رسائل</p>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {messages.map((message) => (
                                        <div
                                            key={message.id}
                                            className={`flex ${message.role === "user" ? "justify-start" : "justify-end"
                                                }`}
                                        >
                                            <div
                                                className={`max-w-[70%] rounded-2xl px-4 py-2 ${message.role === "user"
                                                        ? "bg-muted"
                                                        : message.role === "agent"
                                                            ? "bg-primary text-primary-foreground"
                                                            : "bg-primary text-primary-foreground"
                                                    }`}
                                            >
                                                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                                                <div
                                                    className={`flex items-center gap-1 mt-1 text-xs ${message.role === "user"
                                                            ? "text-muted-foreground"
                                                            : "opacity-70"
                                                        }`}
                                                >
                                                    <span>
                                                        {formatDistanceToNow(new Date(message.created_at), {
                                                            addSuffix: true,
                                                            locale: ar,
                                                        })}
                                                    </span>
                                                    {message.role !== "user" && getDeliveryIcon(message.delivery_status)}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    <div ref={messagesEndRef} />
                                </div>
                            )}
                        </ScrollArea>

                        {/* Input */}
                        <div className="p-4 border-t">
                            <div className="flex gap-2">
                                <Input
                                    placeholder="اكتب رسالة..."
                                    value={newMessage}
                                    onChange={(e) => setNewMessage(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                            e.preventDefault()
                                            handleSendMessage()
                                        }
                                    }}
                                    dir="rtl"
                                />
                                <Button onClick={handleSendMessage} disabled={sending || !newMessage.trim()}>
                                    {sending ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <Send className="h-4 w-4" />
                                    )}
                                </Button>
                            </div>
                        </div>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
                        <Send className="h-16 w-16 mb-4 text-primary/20" />
                        <p className="text-lg">اختر محادثة للبدء</p>
                        <p className="text-sm">ستظهر رسائل تليجرام هنا</p>
                    </div>
                )}
            </div>
        </div>
    )
}
