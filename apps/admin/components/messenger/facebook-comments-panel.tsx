'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/components/ui/use-toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  MessageSquare,
  Send,
  Eye,
  EyeOff,
  Ticket,
  MoreVertical,
  RefreshCw,
  MessageCircle,
  Clock,
  User,
  ExternalLink,
  Filter,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'

interface FacebookComment {
  id: string
  comment_id: string
  post_id: string
  page_id: string
  from_user_id: string
  from_user_name: string
  message: string
  parent_comment_id: string | null
  attachment_url: string | null
  permalink_url: string | null
  status: 'pending' | 'replied' | 'ignored' | 'hidden' | 'ticket_created'
  ai_suggested_reply: string | null
  ai_confidence: number | null
  sentiment: string | null
  created_at: string
  post_message: string | null
  post_permalink: string | null
}

interface CommentsStats {
  total_comments: number
  pending_comments: number
  replied_comments: number
  ignored_comments: number
  hidden_comments: number
  tickets_created: number
  avg_response_time_minutes: number | null
}

interface FacebookCommentsPanelProps {
  tenantId: string
}

export function FacebookCommentsPanel({ tenantId }: FacebookCommentsPanelProps) {
  const [comments, setComments] = useState<FacebookComment[]>([])
  const [stats, setStats] = useState<CommentsStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedComment, setSelectedComment] = useState<FacebookComment | null>(null)
  const [replyText, setReplyText] = useState('')
  const [replyDialogOpen, setReplyDialogOpen] = useState(false)
  const [replyMode, setReplyMode] = useState<'public' | 'private'>('public')
  const [ticketDialogOpen, setTicketDialogOpen] = useState(false)
  const [ticketSubject, setTicketSubject] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('pending')

  const { toast } = useToast()
  const supabase = createClient()

  const fetchComments = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase.rpc('get_pending_comments', {
        p_tenant_id: tenantId,
        p_limit: 50,
      } as never)

      if (error) throw error
      setComments(data || [])
    } catch (error) {
      console.error('Error fetching comments:', error)
      toast({
        title: 'خطأ',
        description: 'فشل في تحميل التعليقات',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [tenantId, supabase, toast])

  const fetchStats = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_comments_stats', {
        p_tenant_id: tenantId,
        p_days: 7,
      } as never)

      if (error) throw error
      setStats(data?.[0] || null)
    } catch (error) {
      console.error('Error fetching stats:', error)
    }
  }, [tenantId, supabase])

  useEffect(() => {
    fetchComments()
    fetchStats()
  }, [fetchComments, fetchStats])

  const handleAction = async (
    commentId: string,
    action: 'reply' | 'private_reply' | 'hide' | 'unhide' | 'ignore' | 'create_ticket',
    extraData?: Record<string, unknown>
  ) => {
    setActionLoading(true)
    try {
      const response = await fetch('/api/messenger/comments/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tenant_id: tenantId,
          comment_id: commentId,
          action,
          ...extraData,
        }),
      })

      const result = await response.json()

      if (!result.success) {
        throw new Error(result.error || 'Action failed')
      }

      toast({
        title: 'تم',
        description: getActionSuccessMessage(action),
      })

      // Refresh comments
      fetchComments()
      fetchStats()
    } catch (error) {
      toast({
        title: 'خطأ',
        description: error instanceof Error ? error.message : 'فشل في تنفيذ الإجراء',
        variant: 'destructive',
      })
    } finally {
      setActionLoading(false)
      setReplyDialogOpen(false)
      setTicketDialogOpen(false)
      setReplyText('')
      setTicketSubject('')
      setSelectedComment(null)
    }
  }

  const getActionSuccessMessage = (action: string): string => {
    switch (action) {
      case 'reply':
        return 'تم الرد على التعليق'
      case 'private_reply':
        return 'تم إرسال رسالة خاصة'
      case 'hide':
        return 'تم إخفاء التعليق'
      case 'unhide':
        return 'تم إظهار التعليق'
      case 'ignore':
        return 'تم تجاهل التعليق'
      case 'create_ticket':
        return 'تم إنشاء تذكرة'
      default:
        return 'تم تنفيذ الإجراء'
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20">
          <Clock className="h-3 w-3 mr-1" /> قيد الانتظار
        </Badge>
      case 'replied':
        return <Badge variant="outline" className="bg-success/10 text-success border-success/20">
          <CheckCircle2 className="h-3 w-3 mr-1" /> تم الرد
        </Badge>
      case 'ignored':
        return <Badge variant="outline" className="bg-muted text-muted-foreground border-border">
          <XCircle className="h-3 w-3 mr-1" /> تم التجاهل
        </Badge>
      case 'hidden':
        return <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">
          <EyeOff className="h-3 w-3 mr-1" /> مخفي
        </Badge>
      case 'ticket_created':
        return <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20">
          <Ticket className="h-3 w-3 mr-1" /> تذكرة
        </Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getSentimentIcon = (sentiment: string | null) => {
    switch (sentiment) {
      case 'positive':
        return <span className="text-success">😊</span>
      case 'negative':
        return <span className="text-destructive">😠</span>
      case 'question':
        return <span className="text-primary">❓</span>
      default:
        return null
    }
  }

  const openReplyDialog = (comment: FacebookComment, mode: 'public' | 'private') => {
    setSelectedComment(comment)
    setReplyMode(mode)
    setReplyText(comment.ai_suggested_reply || '')
    setReplyDialogOpen(true)
  }

  const openTicketDialog = (comment: FacebookComment) => {
    setSelectedComment(comment)
    setTicketSubject(`تعليق فيسبوك: ${comment.message.substring(0, 50)}...`)
    setTicketDialogOpen(true)
  }

  return (
    <div className="space-y-4">
      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          <Card>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold">{stats.total_comments}</div>
              <p className="text-xs text-muted-foreground">إجمالي التعليقات</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold text-warning">{stats.pending_comments}</div>
              <p className="text-xs text-muted-foreground">قيد الانتظار</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold text-success">{stats.replied_comments}</div>
              <p className="text-xs text-muted-foreground">تم الرد</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold text-muted-foreground">{stats.ignored_comments}</div>
              <p className="text-xs text-muted-foreground">متجاهل</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold text-primary">{stats.tickets_created}</div>
              <p className="text-xs text-muted-foreground">تذاكر</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-4">
              <div className="text-2xl font-bold">
                {stats.avg_response_time_minutes ? `${Math.round(stats.avg_response_time_minutes)}د` : '-'}
              </div>
              <p className="text-xs text-muted-foreground">متوسط الاستجابة</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5" />
          <h2 className="text-lg font-semibold">تعليقات فيسبوك</h2>
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Filter className="h-4 w-4 mr-2" />
                {statusFilter === 'pending' ? 'قيد الانتظار' : 'الكل'}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => setStatusFilter('pending')}>
                قيد الانتظار
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setStatusFilter('all')}>
                الكل
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={fetchComments} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Comments List */}
      <ScrollArea className="h-[600px]">
        <div className="space-y-3">
          {comments.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">
                <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p>لا توجد تعليقات قيد الانتظار</p>
              </CardContent>
            </Card>
          ) : (
            comments.map((comment) => (
              <Card key={comment.id} className="hover:shadow-card-soft transition-shadow">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    {/* Comment Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{comment.from_user_name}</span>
                        {getSentimentIcon(comment.sentiment)}
                        {getStatusBadge(comment.status)}
                      </div>
                      
                      <p className="text-sm mb-2 whitespace-pre-wrap">{comment.message}</p>
                      
                      {comment.attachment_url && (
                        <div className="mb-2">
                          <img 
                            src={comment.attachment_url} 
                            alt="Attachment" 
                            className="max-h-40 rounded-md"
                          />
                        </div>
                      )}

                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span>
                          {formatDistanceToNow(new Date(comment.created_at), { 
                            addSuffix: true, 
                            locale: ar 
                          })}
                        </span>
                        {comment.permalink_url && (
                          <a 
                            href={comment.permalink_url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-primary hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            عرض على فيسبوك
                          </a>
                        )}
                        {comment.parent_comment_id && (
                          <Badge variant="secondary" className="text-xs">
                            رد على تعليق
                          </Badge>
                        )}
                      </div>

                      {/* AI Suggestion */}
                      {comment.ai_suggested_reply && comment.status === 'pending' && (
                        <div className="mt-3 p-2 bg-primary/5 rounded-md border border-primary/20">
                          <div className="flex items-center gap-1 text-xs text-primary mb-1">
                            <AlertCircle className="h-3 w-3" />
                            اقتراح الذكاء الاصطناعي
                            {comment.ai_confidence && (
                              <span className="text-muted-foreground">
                                ({Math.round(comment.ai_confidence * 100)}%)
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-primary/90">{comment.ai_suggested_reply}</p>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    {comment.status === 'pending' && (
                      <div className="flex flex-col gap-2">
                        <Button 
                          size="sm" 
                          onClick={() => openReplyDialog(comment, 'public')}
                          disabled={actionLoading}
                        >
                          <Send className="h-4 w-4 mr-1" />
                          رد
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openReplyDialog(comment, 'private')}>
                              <MessageCircle className="h-4 w-4 mr-2" />
                              رسالة خاصة
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAction(comment.comment_id, 'hide')}>
                              <EyeOff className="h-4 w-4 mr-2" />
                              إخفاء
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleAction(comment.comment_id, 'ignore')}>
                              <XCircle className="h-4 w-4 mr-2" />
                              تجاهل
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openTicketDialog(comment)}>
                              <Ticket className="h-4 w-4 mr-2" />
                              إنشاء تذكرة
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}

                    {comment.status === 'hidden' && (
                      <Button 
                        variant="outline" 
                        size="sm"
                        onClick={() => handleAction(comment.comment_id, 'unhide')}
                        disabled={actionLoading}
                      >
                        <Eye className="h-4 w-4 mr-1" />
                        إظهار
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </ScrollArea>

      {/* Reply Dialog */}
      <Dialog open={replyDialogOpen} onOpenChange={setReplyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {replyMode === 'public' ? 'الرد على التعليق' : 'إرسال رسالة خاصة'}
            </DialogTitle>
            <DialogDescription>
              {replyMode === 'public' 
                ? 'سيظهر ردك علنياً تحت التعليق'
                : 'سيتم إرسال رسالة خاصة عبر ماسنجر (مرة واحدة فقط لكل تعليق)'
              }
            </DialogDescription>
          </DialogHeader>
          
          {selectedComment && (
            <div className="p-3 bg-muted rounded-md mb-4">
              <div className="text-sm font-medium">{selectedComment.from_user_name}</div>
              <p className="text-sm text-muted-foreground">{selectedComment.message}</p>
            </div>
          )}

          <Textarea
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="اكتب ردك هنا..."
            rows={4}
            dir="rtl"
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setReplyDialogOpen(false)}>
              إلغاء
            </Button>
            <Button 
              onClick={() => handleAction(
                selectedComment!.comment_id,
                replyMode === 'public' ? 'reply' : 'private_reply',
                { message: replyText }
              )}
              disabled={!replyText.trim() || actionLoading}
            >
              {actionLoading ? (
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Send className="h-4 w-4 mr-2" />
              )}
              إرسال
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ticket Dialog */}
      <Dialog open={ticketDialogOpen} onOpenChange={setTicketDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>إنشاء تذكرة من التعليق</DialogTitle>
            <DialogDescription>
              سيتم إنشاء تذكرة دعم مرتبطة بهذا التعليق
            </DialogDescription>
          </DialogHeader>
          
          {selectedComment && (
            <div className="p-3 bg-muted rounded-md mb-4">
              <div className="text-sm font-medium">{selectedComment.from_user_name}</div>
              <p className="text-sm text-muted-foreground">{selectedComment.message}</p>
            </div>
          )}

          <Input
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="عنوان التذكرة"
            dir="rtl"
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setTicketDialogOpen(false)}>
              إلغاء
            </Button>
            <Button 
              onClick={() => handleAction(
                selectedComment!.comment_id,
                'create_ticket',
                { ticket_subject: ticketSubject }
              )}
              disabled={!ticketSubject.trim() || actionLoading}
            >
              {actionLoading ? (
                <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Ticket className="h-4 w-4 mr-2" />
              )}
              إنشاء تذكرة
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
