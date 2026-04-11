'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { MessageCircle, Bot, Headphones, X, Send, Volume2, VolumeX, RefreshCcw, Loader2 } from 'lucide-react'
import type { LandingPageConfig, WebChatSettings } from '@/lib/types/landing-page'
import { WEB_CHAT_SETTINGS_DEFAULTS } from '@/lib/types/landing-page'
import type { LandingTheme } from './types'

// ─────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────
const MAX_MESSAGE_LENGTH = 2000
const VISITOR_ID_KEY = 'web-chat-visitor-id'
const SESSION_ID_KEY = 'web-chat-session-id'
const MIN_MESSAGE_INTERVAL_MS = 2000
const MAX_MESSAGES_PER_MINUTE = 10

// ─────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────
interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    created_at: string
    status?: 'sending' | 'sent' | 'error'
}

interface LandingChatWidgetProps {
    config: LandingPageConfig
    theme: LandingTheme
    tenantSlug: string
}

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────
function getVisitorId(): string {
    if (typeof window === 'undefined') return ''
    let id = localStorage.getItem(VISITOR_ID_KEY)
    if (!id) {
        id = crypto.randomUUID()
        localStorage.setItem(VISITOR_ID_KEY, id)
    }
    return id
}

function sanitizeInput(input: string): string {
    return input
        .trim()
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/&(?!amp;|lt;|gt;|quot;|#)/g, '&amp;')
        .slice(0, MAX_MESSAGE_LENGTH)
}

// ─────────────────────────────────────────────────────────────
// Border radius map
// ─────────────────────────────────────────────────────────────
const RADIUS_MAP: Record<string, string> = {
    none: '0',
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    full: '1.5rem',
}

// ─────────────────────────────────────────────────────────────
// Icon size map
// ─────────────────────────────────────────────────────────────
const ICON_SIZE_MAP: Record<string, { button: string; icon: number }> = {
    sm: { button: '48px', icon: 20 },
    md: { button: '56px', icon: 24 },
    lg: { button: '64px', icon: 28 },
}

// ─────────────────────────────────────────────────────────────
// Window height map
// ─────────────────────────────────────────────────────────────
const HEIGHT_MAP: Record<string, string> = {
    compact: '400px',
    default: '520px',
    tall: '640px',
}

// ─────────────────────────────────────────────────────────────
// Icon component by style
// ─────────────────────────────────────────────────────────────
function ChatIcon({ style, size }: { style: string; size: number }) {
    switch (style) {
        case 'bot': return <Bot size={size} />
        case 'headset': return <Headphones size={size} />
        case 'chat':
        default: return <MessageCircle size={size} />
    }
}

// ─────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────
export function LandingChatWidget({ config, theme, tenantSlug }: LandingChatWidgetProps) {
    const settings: WebChatSettings = { ...WEB_CHAT_SETTINGS_DEFAULTS, ...config.web_chat_settings }

    // Don't render if not enabled
    if (!settings.enabled) return null

    return <ChatWidgetInner settings={settings} config={config} theme={theme} tenantSlug={tenantSlug} />
}

function ChatWidgetInner({
    settings,
    config,
    theme,
    tenantSlug,
}: {
    settings: WebChatSettings
    config: LandingPageConfig
    theme: LandingTheme
    tenantSlug: string
}) {
    const [isOpen, setIsOpen] = useState(false)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [loading, setLoading] = useState(false)
    const [streaming, setStreaming] = useState(false)
    const [streamingContent, setStreamingContent] = useState('')
    const [sessionId, setSessionId] = useState<string | undefined>(undefined)
    const [soundEnabled, setSoundEnabled] = useState(false)
    const [lastMessageTime, setLastMessageTime] = useState(0)
    const [messageTimestamps, setMessageTimestamps] = useState<number[]>([])
    const [visitorId] = useState(() => getVisitorId())

    const messagesEndRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLTextAreaElement>(null)

    // Style values
    const primaryColor = settings.primary_color || theme.primary
    const radius = RADIUS_MAP[settings.border_radius || 'lg'] || '1rem'
    const iconConfig = ICON_SIZE_MAP[settings.icon_size || 'md']
    const windowHeight = HEIGHT_MAP[settings.window_height || 'default']
    const isRight = settings.position !== 'bottom-left'

    // Load session from localStorage
    useEffect(() => {
        const stored = localStorage.getItem(`${SESSION_ID_KEY}-${tenantSlug}`)
        if (stored) setSessionId(stored)
    }, [tenantSlug])

    // Save session to localStorage
    useEffect(() => {
        if (sessionId) {
            localStorage.setItem(`${SESSION_ID_KEY}-${tenantSlug}`, sessionId)
        }
    }, [sessionId, tenantSlug])

    // Auto-open after delay
    useEffect(() => {
        if (settings.auto_open_delay_seconds != null && settings.auto_open_delay_seconds > 0) {
            const timer = setTimeout(() => setIsOpen(true), settings.auto_open_delay_seconds * 1000)
            return () => clearTimeout(timer)
        }
    }, [settings.auto_open_delay_seconds])

    // Auto-scroll
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, streamingContent])

    // Focus input when opened
    useEffect(() => {
        if (isOpen) {
            setTimeout(() => inputRef.current?.focus(), 300)
        }
    }, [isOpen])

    // Rate limiting check
    const checkRateLimit = useCallback((): boolean => {
        const now = Date.now()
        if (now - lastMessageTime < MIN_MESSAGE_INTERVAL_MS) return false
        const recentMessages = messageTimestamps.filter(t => now - t < 60000)
        if (recentMessages.length >= MAX_MESSAGES_PER_MINUTE) return false
        return true
    }, [lastMessageTime, messageTimestamps])

    // Send message
    const handleSend = useCallback(async () => {
        const trimmed = input.trim()
        if (!trimmed || loading || streaming) return
        if (!checkRateLimit()) return

        const sanitized = sanitizeInput(trimmed)
        const now = Date.now()
        setLastMessageTime(now)
        setMessageTimestamps(prev => [...prev.filter(t => now - t < 60000), now])

        const userMsg: ChatMessage = {
            id: `user-${now}`,
            role: 'user',
            content: sanitized,
            created_at: new Date().toISOString(),
            status: 'sending',
        }

        setMessages(prev => [...prev, userMsg])
        setInput('')
        setLoading(true)
        setStreamingContent('')

        try {
            const res = await fetch('/api/public/chat/stream', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    tenant_id: config.tenant_id,
                    visitor_id: visitorId,
                    message: sanitized,
                    session_id: sessionId,
                }),
            })

            if (!res.ok) {
                throw new Error(`HTTP ${res.status}`)
            }

            // Mark user message as sent
            setMessages(prev => prev.map(m => m.id === userMsg.id ? { ...m, status: 'sent' } : m))
            setLoading(false)
            setStreaming(true)

            const reader = res.body?.getReader()
            const decoder = new TextDecoder()
            let fullText = ''
            let newSessionId: string | undefined
            let ticketWasCreated = false

            if (reader) {
                while (true) {
                    const { done, value } = await reader.read()
                    if (done) break

                    const chunk = decoder.decode(value, { stream: true })
                    const lines = chunk.split('\n')

                    for (const line of lines) {
                        if (!line.startsWith('data: ')) continue
                        try {
                            const data = JSON.parse(line.slice(6))
                            if (data.error) {
                                fullText = data.error
                                break
                            }
                            if (data.text) {
                                fullText = data.text
                                setStreamingContent(data.text)
                            }
                            if (data.session_id) {
                                newSessionId = data.session_id
                            }
                            // Track if a ticket was created server-side
                            if (data.ticket_created) {
                                ticketWasCreated = true
                            }
                        } catch {
                            // Skip malformed JSON
                        }
                    }
                }
            }

            // Update session if needed
            if (newSessionId && newSessionId !== sessionId) {
                setSessionId(newSessionId)
            }

            // If a ticket was created, reset session so next conversation starts fresh
            if (ticketWasCreated) {
                setTimeout(() => {
                    setSessionId(undefined)
                    localStorage.removeItem(`${SESSION_ID_KEY}-${tenantSlug}`)
                }, 2000)
            }

            // Add assistant message
            if (fullText) {
                setMessages(prev => [
                    ...prev,
                    {
                        id: `assistant-${Date.now()}`,
                        role: 'assistant',
                        content: fullText,
                        created_at: new Date().toISOString(),
                    },
                ])
                // Play sound
                if (soundEnabled) {
                    try {
                        const audio = new Audio('/sounds/notification.mp3')
                        audio.volume = 0.3
                        audio.play().catch(() => {})
                    } catch { /* ignore */ }
                }
            }
        } catch (err) {
            console.error('Chat send error:', err)
            setMessages(prev =>
                prev.map(m => m.id === userMsg.id ? { ...m, status: 'error' } : m)
            )
        } finally {
            setLoading(false)
            setStreaming(false)
            setStreamingContent('')
        }
    }, [input, loading, streaming, checkRateLimit, config.tenant_id, visitorId, sessionId, soundEnabled, tenantSlug])

    // Handle Enter key
    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            handleSend()
        }
    }

    // New conversation
    const handleNewConversation = () => {
        setMessages([])
        setSessionId(undefined)
        localStorage.removeItem(`${SESSION_ID_KEY}-${tenantSlug}`)
    }

    // Animation class
    const animationClass = settings.animation === 'fade'
        ? 'lp-chat-fade'
        : settings.animation === 'scale'
            ? 'lp-chat-scale'
            : settings.animation === 'none'
                ? ''
                : 'lp-chat-slide-up'

    return (
        <>
            {/* Animation styles */}
            <style>{`
                @keyframes lp-chat-slide-up-in {
                    from { opacity: 0; transform: translateY(20px); }
                    to { opacity: 1; transform: translateY(0); }
                }
                @keyframes lp-chat-fade-in {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes lp-chat-scale-in {
                    from { opacity: 0; transform: scale(0.9); }
                    to { opacity: 1; transform: scale(1); }
                }
                .lp-chat-slide-up { animation: lp-chat-slide-up-in 0.3s ease-out; }
                .lp-chat-fade { animation: lp-chat-fade-in 0.3s ease-out; }
                .lp-chat-scale { animation: lp-chat-scale-in 0.3s ease-out; }
                .lp-chat-widget-scrollbar::-webkit-scrollbar { width: 4px; }
                .lp-chat-widget-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .lp-chat-widget-scrollbar::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.15); border-radius: 2px; }
            `}</style>

            {/* Chat Window */}
            {isOpen && (
                <div
                    className={`fixed z-[9999] ${animationClass}`}
                    style={{
                        [isRight ? 'right' : 'left']: '24px',
                        bottom: `${parseInt(iconConfig.button) + 40}px`,
                        width: 'min(380px, calc(100vw - 48px))',
                        height: windowHeight,
                        maxHeight: 'calc(100vh - 140px)',
                        borderRadius: radius,
                        overflow: 'hidden',
                        boxShadow: '0 20px 60px rgba(0,0,0,0.15), 0 0 0 1px rgba(0,0,0,0.05)',
                        display: 'flex',
                        flexDirection: 'column',
                        fontFamily: 'inherit',
                    }}
                    dir="rtl"
                >
                    {/* Header */}
                    <div
                        style={{
                            background: `linear-gradient(135deg, ${primaryColor}, ${primaryColor}dd)`,
                            color: '#fff',
                            padding: '16px 20px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexShrink: 0,
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <ChatIcon style={settings.icon_style || 'chat'} size={22} />
                            <div>
                                <div style={{ fontWeight: 600, fontSize: '15px' }}>
                                    {settings.header_title || 'المساعد الذكي'}
                                </div>
                                <div style={{ fontSize: '12px', opacity: 0.85 }}>
                                    {settings.header_subtitle || 'مدعوم بالذكاء الاصطناعي'}
                                </div>
                            </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {settings.show_sound_toggle && (
                                <button
                                    onClick={() => setSoundEnabled(!soundEnabled)}
                                    style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '50%', padding: '6px', cursor: 'pointer', color: '#fff', display: 'flex' }}
                                    title={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
                                >
                                    {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                                </button>
                            )}
                            {settings.show_new_conversation_button && messages.length > 0 && (
                                <button
                                    onClick={handleNewConversation}
                                    style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '50%', padding: '6px', cursor: 'pointer', color: '#fff', display: 'flex' }}
                                    title="محادثة جديدة"
                                >
                                    <RefreshCcw size={16} />
                                </button>
                            )}
                            <button
                                onClick={() => setIsOpen(false)}
                                style={{ background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '50%', padding: '6px', cursor: 'pointer', color: '#fff', display: 'flex' }}
                                title="إغلاق"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Messages Area */}
                    <div
                        className="lp-chat-widget-scrollbar"
                        style={{
                            flex: 1,
                            overflowY: 'auto',
                            padding: '16px',
                            background: 'var(--lp-bg, #f9fafb)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px',
                        }}
                    >
                        {/* Welcome message */}
                        {messages.length === 0 && !streaming && (
                            <div style={{
                                textAlign: 'center',
                                padding: '32px 16px',
                                color: 'var(--lp-text-secondary, #6b7280)',
                            }}>
                                <ChatIcon style={settings.icon_style || 'chat'} size={40} />
                                <p style={{ marginTop: '12px', fontSize: '15px', fontWeight: 500, color: 'var(--lp-text, #111)' }}>
                                    {settings.welcome_message || 'مرحباً! كيف يمكنني مساعدتك؟'}
                                </p>
                            </div>
                        )}

                        {/* Chat messages */}
                        {messages.map((msg) => (
                            <div
                                key={msg.id}
                                style={{
                                    display: 'flex',
                                    justifyContent: msg.role === 'user' ? 'flex-start' : 'flex-end',
                                }}
                            >
                                <div
                                    style={{
                                        maxWidth: '85%',
                                        padding: '10px 14px',
                                        borderRadius: msg.role === 'user' ? `${radius} 4px ${radius} ${radius}` : `4px ${radius} ${radius} ${radius}`,
                                        background: msg.role === 'user' ? primaryColor : 'var(--lp-card-bg, #fff)',
                                        color: msg.role === 'user' ? '#fff' : 'var(--lp-text, #111)',
                                        fontSize: '14px',
                                        lineHeight: '1.6',
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                                        opacity: msg.status === 'sending' ? 0.7 : 1,
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-word',
                                    }}
                                >
                                    {msg.content}
                                    {msg.status === 'error' && (
                                        <div style={{ fontSize: '11px', color: '#ef4444', marginTop: '4px' }}>
                                            فشل في الإرسال
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}

                        {/* Streaming content */}
                        {streaming && streamingContent && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <div
                                    style={{
                                        maxWidth: '85%',
                                        padding: '10px 14px',
                                        borderRadius: `4px ${radius} ${radius} ${radius}`,
                                        background: 'var(--lp-card-bg, #fff)',
                                        color: 'var(--lp-text, #111)',
                                        fontSize: '14px',
                                        lineHeight: '1.6',
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                                        whiteSpace: 'pre-wrap',
                                        wordBreak: 'break-word',
                                    }}
                                >
                                    {streamingContent}
                                    <span style={{ display: 'inline-block', width: '6px', height: '14px', background: primaryColor, marginRight: '2px', animation: 'lp-chat-fade-in 0.5s ease-in-out infinite alternate' }} />
                                </div>
                            </div>
                        )}

                        {/* Loading indicator */}
                        {loading && !streaming && (
                            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                <div
                                    style={{
                                        padding: '10px 18px',
                                        borderRadius: `4px ${radius} ${radius} ${radius}`,
                                        background: 'var(--lp-card-bg, #fff)',
                                        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                                        display: 'flex',
                                        gap: '4px',
                                        alignItems: 'center',
                                    }}
                                >
                                    <Loader2 size={16} style={{ animation: 'spin 1s linear infinite', color: primaryColor }} />
                                    <span style={{ fontSize: '13px', color: 'var(--lp-text-secondary, #6b7280)' }}>جارٍ الكتابة...</span>
                                </div>
                            </div>
                        )}

                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Area */}
                    <div
                        style={{
                            padding: '12px 16px',
                            borderTop: '1px solid var(--lp-border, #e5e7eb)',
                            background: 'var(--lp-card-bg, #fff)',
                            flexShrink: 0,
                        }}
                    >
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                            <textarea
                                ref={inputRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
                                onKeyDown={handleKeyDown}
                                placeholder={settings.placeholder_text || 'اكتب رسالتك هنا...'}
                                disabled={loading || streaming}
                                rows={1}
                                style={{
                                    flex: 1,
                                    resize: 'none',
                                    border: '1px solid var(--lp-border, #e5e7eb)',
                                    borderRadius: `calc(${radius} * 0.6)`,
                                    padding: '10px 14px',
                                    fontSize: '14px',
                                    lineHeight: '1.5',
                                    outline: 'none',
                                    background: 'var(--lp-bg, #f9fafb)',
                                    color: 'var(--lp-text, #111)',
                                    fontFamily: 'inherit',
                                    maxHeight: '100px',
                                    overflowY: 'auto',
                                }}
                                onFocus={(e) => {
                                    e.target.style.borderColor = primaryColor
                                    e.target.style.boxShadow = `0 0 0 2px ${primaryColor}30`
                                }}
                                onBlur={(e) => {
                                    e.target.style.borderColor = 'var(--lp-border, #e5e7eb)'
                                    e.target.style.boxShadow = 'none'
                                }}
                            />
                            <button
                                onClick={handleSend}
                                disabled={!input.trim() || loading || streaming}
                                style={{
                                    width: '40px',
                                    height: '40px',
                                    borderRadius: '50%',
                                    border: 'none',
                                    background: (!input.trim() || loading || streaming) ? '#d1d5db' : primaryColor,
                                    color: '#fff',
                                    cursor: (!input.trim() || loading || streaming) ? 'not-allowed' : 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                    transition: 'background 0.2s',
                                }}
                                title="إرسال"
                            >
                                <Send size={18} style={{ transform: 'scaleX(-1)' }} />
                            </button>
                        </div>
                        {settings.show_branding && (
                            <div style={{ textAlign: 'center', marginTop: '8px', fontSize: '11px', color: 'var(--lp-text-secondary, #9ca3af)' }}>
                                مدعوم بالذكاء الاصطناعي
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Toggle Button */}
            <button
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    position: 'fixed',
                    [isRight ? 'right' : 'left']: '24px',
                    bottom: '24px',
                    zIndex: 9999,
                    width: iconConfig.button,
                    height: iconConfig.button,
                    borderRadius: '50%',
                    border: 'none',
                    background: `linear-gradient(135deg, ${primaryColor}, ${primaryColor}cc)`,
                    color: '#fff',
                    cursor: 'pointer',
                    boxShadow: `0 4px 20px ${primaryColor}40`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'transform 0.2s, box-shadow 0.2s',
                }}
                onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'scale(1.08)'
                    e.currentTarget.style.boxShadow = `0 6px 28px ${primaryColor}60`
                }}
                onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'scale(1)'
                    e.currentTarget.style.boxShadow = `0 4px 20px ${primaryColor}40`
                }}
                title={isOpen ? 'إغلاق المحادثة' : 'فتح المحادثة'}
            >
                {isOpen ? <X size={iconConfig.icon} /> : <ChatIcon style={settings.icon_style || 'chat'} size={iconConfig.icon} />}
            </button>
        </>
    )
}
