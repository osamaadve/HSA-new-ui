"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Loader2,
    Send,
    RefreshCw,
    MoreVertical,
    MessageSquare,
    Eye,
    EyeOff,
    Ticket,
    CheckCircle,
    Clock,
    Music2,
    Video,
    Heart,
    MessageCircle,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

interface TikTokCommentsPanelProps {
    tenantId: string
}

interface TikTokComment {
    id: string
    comment_id: string
    video_id: string
    parent_comment_id: string | null
    from_open_id: string
    from_username: string | null
    from_display_name: string | null
    message: string
    replied_at: string | null
    reply_message: string | null
    reply_comment_id: string | null
    status: "pending" | "replied" | "ignored" | "hidden"
    ticket_id: string | null
    metadata: Record<string, unknown>
    created_at: string
}

interface TikTokVideo {
    id: string
    video_id: string
    title: string | null
    description: string | null
    cover_image_url: string | null
    comment_count: number
    like_count: number
    view_count: number
}

const STATUS_BADGES: Record<TikTokComment["status"], { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
    pending: { label: "في الانتظار", variant: "outline" },
    replied: { label: "تم الرد", variant: "default" },
    ignored: { label: "تم التجاهل", variant: "secondary" },
    hidden: { label: "مخفي", variant: "destructive" },
}

export function TikTokCommentsPanel({ tenantId }: TikTokCommentsPanelProps) {
    const [activeTab, setActiveTab] = useState<TikTokComment["status"] | "all">("pending")
    const [comments, setComments] = useState<TikTokComment[]>([])
    const [videos, setVideos] = useState<TikTokVideo[]>([])
    const [selectedVideo, setSelectedVideo] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [sending, setSending] = useState<string | null>(null)
    const [replyText, setReplyText] = useState<Record<string, string>>({})

    const { toast } = useToast()
    const supabase = createSupabaseClient()

    // Fetch comments
    const fetchComments = useCallback(async () => {
        setLoading(true)
        try {
            let query = supabase
                .from("tiktok_comments")
                .select("*")
                .order("created_at", { ascending: false })
                .limit(100)

            if (activeTab !== "all") {
                query = query.eq("status", activeTab)
            }

            if (selectedVideo) {
                query = query.eq("video_id", selectedVideo)
            }

            const { data, error } = await query

            if (error) throw error
            setComments(data || [])
        } catch (err) {
            console.error("Error fetching comments:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل التعليقات",
            })
        } finally {
            setLoading(false)
        }
    }, [supabase, activeTab, selectedVideo, toast])

    // Fetch videos for filter
    const fetchVideos = useCallback(async () => {
        try {
            // Get unique videos from comments
            const { data } = await supabase
                .from("tiktok_comments")
                .select("video_id")
                .limit(50)

            if (data) {
                const uniqueVideoIds = [...new Set(data.map(c => c.video_id))]
                setVideos(uniqueVideoIds.map(id => ({
                    id,
                    video_id: id,
                    title: null,
                    description: null,
                    cover_image_url: null,
                    comment_count: 0,
                    like_count: 0,
                    view_count: 0,
                })))
            }
        } catch (err) {
            console.error("Error fetching videos:", err)
        }
    }, [supabase])

    useEffect(() => {
        fetchComments()
    }, [fetchComments])

    useEffect(() => {
        fetchVideos()
    }, [fetchVideos])

    // Reply to comment
    const handleReply = async (comment: TikTokComment) => {
        const text = replyText[comment.id]?.trim()
        if (!text) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "يرجى كتابة رد",
            })
            return
        }

        setSending(comment.id)
        try {
            const response = await fetch("/api/messenger/tiktok/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    message_type: "comment_reply",
                    video_id: comment.video_id,
                    comment_id: comment.comment_id,
                    message: text,
                }),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "Failed to send reply")
            }

            // Update local state
            setComments(prev =>
                prev.map(c =>
                    c.id === comment.id
                        ? { ...c, status: "replied" as const, reply_message: text, replied_at: new Date().toISOString() }
                        : c
                )
            )

            // Clear reply input
            setReplyText(prev => ({ ...prev, [comment.id]: "" }))

            toast({
                title: "تم الرد",
                description: "تم إرسال الرد بنجاح",
            })
        } catch (err) {
            console.error("Reply error:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إرسال الرد",
            })
        } finally {
            setSending(null)
        }
    }

    // Update comment status
    const updateStatus = async (comment: TikTokComment, newStatus: TikTokComment["status"]) => {
        try {
            const { error } = await supabase
                .from("tiktok_comments")
                .update({ status: newStatus })
                .eq("id", comment.id)

            if (error) throw error

            setComments(prev =>
                prev.map(c => (c.id === comment.id ? { ...c, status: newStatus } : c))
            )

            toast({
                title: "تم التحديث",
                description: `تم تغيير الحالة إلى ${STATUS_BADGES[newStatus].label}`,
            })
        } catch (err) {
            console.error("Update status error:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحديث الحالة",
            })
        }
    }

    // Create ticket from comment
    const createTicket = async (comment: TikTokComment) => {
        try {
            // Call ticket creation API
            const response = await fetch("/api/tickets", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    subject: `تعليق تيك توك: ${comment.message.substring(0, 50)}...`,
                    description: comment.message,
                    channel: "tiktok",
                    metadata: {
                        comment_id: comment.comment_id,
                        video_id: comment.video_id,
                        from_username: comment.from_username,
                        from_display_name: comment.from_display_name,
                    },
                }),
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || "Failed to create ticket")
            }

            // Update comment with ticket reference
            await supabase
                .from("tiktok_comments")
                .update({ ticket_id: data.id })
                .eq("id", comment.id)

            setComments(prev =>
                prev.map(c => (c.id === comment.id ? { ...c, ticket_id: data.id } : c))
            )

            toast({
                title: "تم إنشاء التذكرة",
                description: `رقم التذكرة: ${data.ticket_number}`,
            })
        } catch (err) {
            console.error("Create ticket error:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في إنشاء التذكرة",
            })
        }
    }

    // Get counts by status
    const getCounts = () => {
        const counts: Record<string, number> = { all: comments.length }
        for (const status of ["pending", "replied", "ignored", "hidden"] as const) {
            counts[status] = comments.filter(c => c.status === status).length
        }
        return counts
    }

    const counts = getCounts()

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="flex items-center gap-2">
                    <Music2 className="h-5 w-5" />
                    تعليقات تيك توك
                </CardTitle>
                <Button variant="ghost" size="icon" onClick={fetchComments} disabled={loading}>
                    <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                </Button>
            </CardHeader>

            <CardContent>
                {/* Filter Tabs */}
                <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)}>
                    <TabsList className="grid w-full grid-cols-5 mb-4">
                        <TabsTrigger value="all" className="text-xs">
                            الكل ({counts.all})
                        </TabsTrigger>
                        <TabsTrigger value="pending" className="text-xs">
                            <Clock className="h-3 w-3 ml-1" />
                            انتظار ({counts.pending})
                        </TabsTrigger>
                        <TabsTrigger value="replied" className="text-xs">
                            <CheckCircle className="h-3 w-3 ml-1" />
                            تم الرد ({counts.replied})
                        </TabsTrigger>
                        <TabsTrigger value="ignored" className="text-xs">
                            تجاهل ({counts.ignored})
                        </TabsTrigger>
                        <TabsTrigger value="hidden" className="text-xs">
                            مخفي ({counts.hidden})
                        </TabsTrigger>
                    </TabsList>

                    {/* Video Filter */}
                    {videos.length > 0 && (
                        <div className="flex items-center gap-2 mb-4">
                            <Video className="h-4 w-4 text-muted-foreground" />
                            <select
                                className="text-sm border rounded px-2 py-1 flex-1"
                                value={selectedVideo || ""}
                                onChange={(e) => setSelectedVideo(e.target.value || null)}
                            >
                                <option value="">كل الفيديوهات</option>
                                {videos.map((video) => (
                                    <option key={video.video_id} value={video.video_id}>
                                        {video.title || video.video_id.substring(0, 20)}...
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Comments List */}
                    <ScrollArea className="h-[500px]">
                        {loading ? (
                            <div className="flex justify-center py-8">
                                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : comments.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                <MessageSquare className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                <p>لا توجد تعليقات</p>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {comments.map((comment) => (
                                    <div
                                        key={comment.id}
                                        className="border rounded-lg p-3 space-y-2"
                                    >
                                        {/* Header */}
                                        <div className="flex items-start justify-between">
                                            <div className="flex items-center gap-2">
                                                <Avatar className="h-8 w-8">
                                                    <AvatarFallback>
                                                        {(comment.from_display_name || comment.from_username || "U")[0].toUpperCase()}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="font-medium text-sm">
                                                        {comment.from_display_name || comment.from_username || "مستخدم"}
                                                    </p>
                                                    {comment.from_username && (
                                                        <p className="text-xs text-muted-foreground">
                                                            @{comment.from_username}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Badge variant={STATUS_BADGES[comment.status].variant}>
                                                    {STATUS_BADGES[comment.status].label}
                                                </Badge>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon" className="h-8 w-8">
                                                            <MoreVertical className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => updateStatus(comment, "ignored")}>
                                                            <EyeOff className="h-4 w-4 ml-2" />
                                                            تجاهل
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem onClick={() => updateStatus(comment, "hidden")}>
                                                            <Eye className="h-4 w-4 ml-2" />
                                                            إخفاء
                                                        </DropdownMenuItem>
                                                        {!comment.ticket_id && (
                                                            <DropdownMenuItem onClick={() => createTicket(comment)}>
                                                                <Ticket className="h-4 w-4 ml-2" />
                                                                إنشاء تذكرة
                                                            </DropdownMenuItem>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </div>

                                        {/* Comment Content */}
                                        <p className="text-sm">{comment.message}</p>

                                        {/* Timestamp */}
                                        <p className="text-xs text-muted-foreground">
                                            {formatDistanceToNow(new Date(comment.created_at), {
                                                addSuffix: true,
                                                locale: ar,
                                            })}
                                        </p>

                                        {/* Reply Section */}
                                        {comment.status === "replied" && comment.reply_message ? (
                                            <div className="bg-muted/50 rounded p-2 mt-2">
                                                <p className="text-xs text-muted-foreground mb-1">ردك:</p>
                                                <p className="text-sm">{comment.reply_message}</p>
                                            </div>
                                        ) : comment.status === "pending" ? (
                                            <div className="flex gap-2 mt-2">
                                                <Input
                                                    placeholder="اكتب ردك..."
                                                    value={replyText[comment.id] || ""}
                                                    onChange={(e) =>
                                                        setReplyText((prev) => ({
                                                            ...prev,
                                                            [comment.id]: e.target.value,
                                                        }))
                                                    }
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter" && !e.shiftKey) {
                                                            e.preventDefault()
                                                            handleReply(comment)
                                                        }
                                                    }}
                                                    disabled={sending === comment.id}
                                                    className="flex-1"
                                                />
                                                <Button
                                                    size="icon"
                                                    onClick={() => handleReply(comment)}
                                                    disabled={sending === comment.id || !replyText[comment.id]?.trim()}
                                                >
                                                    {sending === comment.id ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <Send className="h-4 w-4" />
                                                    )}
                                                </Button>
                                            </div>
                                        ) : null}

                                        {/* Ticket Badge */}
                                        {comment.ticket_id && (
                                            <Badge variant="outline" className="mt-2">
                                                <Ticket className="h-3 w-3 ml-1" />
                                                تذكرة مرتبطة
                                            </Badge>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </ScrollArea>
                </Tabs>
            </CardContent>
        </Card>
    )
}
