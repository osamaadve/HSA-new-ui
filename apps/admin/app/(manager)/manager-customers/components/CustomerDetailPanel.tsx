'use client'

import { useState, useEffect } from 'react'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Phone, MessageCircle, Instagram, Send, Music2, Globe,
  MessageSquare, Ticket, Calendar, Mail, User, UserPlus, ListPlus, Bot,
  ShieldCheck, ShieldAlert, Tag, List, Clock,
} from 'lucide-react'
import { type ContactTier } from '@/components/contacts/ContactTierBadge'
import { ContactTierManager } from '@/components/contacts/ContactTierManager'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'
import { useRouter } from 'next/navigation'

interface UnifiedCustomer {
  customer_id: string
  display_name: string | null
  platform: string
  platform_identifier: string | null
  avatar_url: string | null
  tier: ContactTier
  auth_status: string
  contact_id: string | null
  user_id: string | null
  total_messages: number
  total_sessions: number
  total_tickets: number
  last_message_at: string | null
  last_activity_at: string | null
  created_at: string
  recognized_list_name: string | null
  user_email: string | null
  user_role: string | null
}

// Detail data fetched lazily when panel opens
interface DetailData {
  interests: Array<{ reference_name?: string; interest_type?: string }>
  templateStats: {
    total_messages: number
    marketing_messages: number
    delivered_count: number
    failed_count: number
  } | null
  templateHistory: Array<{
    id: string
    template_name: string
    message_type: string
    broadcast_name: string | null
    status: string
    sent_at: string
  }>
  contactLists: Array<{ id: string; name: string; purpose?: string }>
  recentTickets?: Array<{
    id: string
    ticket_number: string
    subject: string
    status: string
    created_at: string
    resolved_at: string | null
  }>
  recentConversations?: Array<{
    session_id: string
    channel: string
    last_message_at: string
    message_count: number
    ended_at: string | null
  }>
}

const PLATFORM_ICONS: Record<string, typeof Phone> = {
  whatsapp: Phone,
  messenger: MessageCircle,
  instagram: Instagram,
  telegram: Send,
  tiktok: Music2,
  portal: Globe,
}

const PLATFORM_LABELS: Record<string, string> = {
  whatsapp: 'واتساب',
  messenger: 'ماسنجر',
  instagram: 'انستغرام',
  telegram: 'تليجرام',
  tiktok: 'تيك توك',
  portal: 'البوابة',
}

interface CustomerDetailPanelProps {
  customer: UnifiedCustomer | null
  open: boolean
  onClose: () => void
  onTierChanged?: () => void
  onConvertClick?: () => void
  onAddToListClick?: () => void
  onRecognizeClick?: () => void
  onUnrecognizeClick?: () => void
}

export function CustomerDetailPanel({ customer, open, onClose, onTierChanged, onConvertClick, onAddToListClick, onRecognizeClick, onUnrecognizeClick }: CustomerDetailPanelProps) {
  const router = useRouter()
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailData, setDetailData] = useState<DetailData | null>(null)

  // Lazy-load detail data via single get_customer_detail RPC (G33)
  useEffect(() => {
    if (!open || !customer?.contact_id || customer.platform === 'portal') {
      setDetailData(null)
      return
    }

    let cancelled = false
    setDetailLoading(true)

    const fetchDetail = async () => {
      try {
        const res = await fetch(
          `/api/manager/customers/detail?platform=${customer.platform}&contact_id=${customer.contact_id}`
        )
        if (res.ok) {
          const { data } = await res.json()
          if (data && !cancelled) {
            setDetailData({
              interests: data.interests || [],
              templateStats: data.template_total > 0 ? {
                total_messages: data.template_total,
                marketing_messages: data.template_marketing,
                delivered_count: data.template_delivered,
                failed_count: data.template_failed,
              } : null,
              templateHistory: [], // Recent history not in this RPC — kept for future use
              contactLists: data.list_memberships || [],
              recentTickets: data.recent_tickets || [],
              recentConversations: data.recent_conversations || [],
            })
          }
        }
      } catch { /* non-critical */ }
      if (!cancelled) setDetailLoading(false)
    }

    fetchDetail()
    return () => { cancelled = true }
  }, [open, customer?.contact_id, customer?.platform])

  if (!customer) return null

  const PlatformIcon = PLATFORM_ICONS[customer.platform] || MessageSquare

  return (
    <Sheet open={open} onOpenChange={(v: boolean) => !v && onClose()}>
      <SheetContent side="left" className="w-[400px] sm:w-[440px] overflow-y-auto" dir="rtl">
        <SheetHeader>
          <SheetTitle>تفاصيل العميل</SheetTitle>
        </SheetHeader>

        <div className="space-y-6 mt-6">
          {/* Profile header */}
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={customer.avatar_url || undefined} />
              <AvatarFallback className="text-lg">
                {(customer.display_name || '?').charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-lg font-semibold">
                {customer.display_name || customer.platform_identifier || 'مجهول'}
              </h2>
              <div className="flex items-center gap-2 mt-1">
                <PlatformIcon className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">
                  {PLATFORM_LABELS[customer.platform] || customer.platform}
                </span>
              </div>
              {customer.platform_identifier && (
                <p className="text-xs text-muted-foreground mt-0.5" dir="ltr">
                  {customer.platform_identifier}
                </p>
              )}
            </div>
          </div>

          <Separator />

          {/* Tier Manager */}
          <div>
            <h3 className="text-sm font-semibold mb-3">مستوى الخدمة</h3>
            <ContactTierManager
              contact={{
                contact_id: customer.contact_id || '',
                platform: customer.platform,
                display_name: customer.display_name,
                platform_identifier: customer.platform_identifier,
              }}
              authStatus={customer.auth_status === 'authenticated' ? 'authenticated' : 'unauthenticated'}
              linkedUserId={customer.user_id}
              linkedUserName={customer.display_name}
              linkedUserEmail={customer.user_email}
              isRecognized={customer.tier === 'recognized'}
              recognizedListName={customer.recognized_list_name}
              variant="card"
              onTierChanged={onTierChanged ? () => onTierChanged() : undefined}
            />
          </div>

          <Separator />

          {/* Stats */}
          <div>
            <h3 className="text-sm font-semibold mb-3">الإحصائيات</h3>
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <MessageSquare className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                <p className="text-xl font-bold">{customer.total_messages}</p>
                <p className="text-xs text-muted-foreground">رسالة</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <Ticket className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                <p className="text-xl font-bold">{customer.total_tickets}</p>
                <p className="text-xs text-muted-foreground">تذكرة</p>
              </div>
              <div className="bg-muted/50 rounded-lg p-3 text-center">
                <Clock className="h-4 w-4 mx-auto text-muted-foreground mb-1" />
                <p className="text-xl font-bold">{customer.total_sessions}</p>
                <p className="text-xs text-muted-foreground">جلسة</p>
              </div>
            </div>
          </div>

          <Separator />

          {/* Details */}
          <div>
            <h3 className="text-sm font-semibold mb-3">معلومات إضافية</h3>
            <div className="space-y-2 text-sm">
              {customer.user_email && (
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span dir="ltr">{customer.user_email}</span>
                </div>
              )}
              {customer.user_role && (
                <div className="flex items-center gap-2">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <Badge variant="outline" className="text-xs">{customer.user_role}</Badge>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">
                  انضم {formatDistanceToNow(new Date(customer.created_at), { addSuffix: true, locale: ar })}
                </span>
              </div>
              {customer.last_activity_at && (
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    آخر نشاط {formatDistanceToNow(new Date(customer.last_activity_at), { addSuffix: true, locale: ar })}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Contact Interests (G14) */}
          {detailLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : detailData?.interests && detailData.interests.length > 0 ? (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Tag className="h-4 w-4" />
                  الاهتمامات
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {detailData.interests.map((interest, i) => (
                    <Badge key={i} variant="outline" className="text-xs">
                      {interest.reference_name || interest.interest_type || '—'}
                    </Badge>
                  ))}
                </div>
              </div>
            </>
          ) : null}

          {/* Template Message History (G13) */}
          {detailLoading ? (
            <Skeleton className="h-24 w-full" />
          ) : detailData?.templateStats && detailData.templateStats.total_messages > 0 ? (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Send className="h-4 w-4" />
                  رسائل القوالب
                </h3>
                <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                  <div className="p-2 rounded bg-muted/50 text-center">
                    <p className="font-bold text-base">{detailData.templateStats.total_messages}</p>
                    <p className="text-muted-foreground">إجمالي</p>
                  </div>
                  <div className="p-2 rounded bg-green-50 dark:bg-green-950/30 text-center">
                    <p className="font-bold text-base text-green-600">{detailData.templateStats.delivered_count}</p>
                    <p className="text-muted-foreground">مُسلّم</p>
                  </div>
                  <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-center">
                    <p className="font-bold text-base text-amber-600">{detailData.templateStats.marketing_messages}</p>
                    <p className="text-muted-foreground">تسويقي</p>
                  </div>
                </div>
                {detailData.templateHistory.length > 0 && (
                  <div className="space-y-1.5 max-h-32 overflow-y-auto">
                    {detailData.templateHistory.map((msg) => (
                      <div key={msg.id} className="flex items-center justify-between p-1.5 rounded bg-muted/30 text-xs">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium truncate">{msg.template_name}</p>
                          <p className="text-muted-foreground">
                            {msg.message_type === 'broadcast' ? `بث: ${msg.broadcast_name || '—'}` : 'إرسال يدوي'}
                          </p>
                        </div>
                        <div className="text-left mr-2 shrink-0">
                          <Badge
                            variant={msg.status === 'delivered' || msg.status === 'read' ? 'default' : msg.status === 'sent' ? 'secondary' : 'destructive'}
                            className="text-[10px]"
                          >
                            {msg.status === 'delivered' ? 'مُسلّم' : msg.status === 'read' ? 'مقروء' : msg.status === 'sent' ? 'مُرسل' : 'فشل'}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}

          {/* Contact List Membership (G15) */}
          {customer.recognized_list_name && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <List className="h-4 w-4" />
                  القوائم
                </h3>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between p-2 rounded bg-blue-50 dark:bg-blue-950/20 text-sm">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                      <span>{customer.recognized_list_name}</span>
                    </div>
                    <Badge variant="outline" className="text-[10px] text-blue-600 border-blue-300">معتمد</Badge>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Recent Tickets (G17) */}
          {detailData?.recentTickets && detailData.recentTickets.length > 0 && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Ticket className="h-4 w-4" />
                  التذاكر الأخيرة
                </h3>
                <div className="space-y-1.5">
                  {detailData.recentTickets.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between p-2 rounded bg-muted/30 text-xs cursor-pointer hover:bg-muted/50"
                      onClick={() => router.push(`/manager-tickets?ticket=${t.id}`)}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium truncate">{t.subject}</p>
                        <p className="text-muted-foreground">{t.ticket_number}</p>
                      </div>
                      <Badge
                        variant={t.status === 'resolved' || t.status === 'closed' ? 'default' : t.status === 'open' ? 'destructive' : 'secondary'}
                        className="text-[10px] mr-2"
                      >
                        {t.status === 'open' ? 'مفتوحة' : t.status === 'resolved' ? 'محلولة' : t.status === 'closed' ? 'مغلقة' : t.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Recent Conversations (G18) */}
          {detailData?.recentConversations && detailData.recentConversations.length > 0 && (
            <>
              <Separator />
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <Bot className="h-4 w-4" />
                  المحادثات الأخيرة
                </h3>
                <div className="space-y-1.5">
                  {detailData.recentConversations.map((c) => {
                    const ConvIcon = PLATFORM_ICONS[c.channel] || MessageSquare
                    return (
                      <div
                        key={c.session_id}
                        className="flex items-center justify-between p-2 rounded bg-muted/30 text-xs cursor-pointer hover:bg-muted/50"
                        onClick={() => router.push(`/manager-ai-conversations?session=${c.session_id}`)}
                      >
                        <div className="flex items-center gap-2">
                          <ConvIcon className="h-3.5 w-3.5 text-muted-foreground" />
                          <div>
                            <p className="font-medium">{c.message_count} رسالة</p>
                            <p className="text-muted-foreground">
                              {c.last_message_at ? formatDistanceToNow(new Date(c.last_message_at), { addSuffix: true, locale: ar }) : '—'}
                            </p>
                          </div>
                        </div>
                        <Badge variant={c.ended_at ? 'secondary' : 'default'} className="text-[10px]">
                          {c.ended_at ? 'منتهية' : 'نشطة'}
                        </Badge>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )}

          <Separator />

          {/* Quick Actions */}
          <div>
            <h3 className="text-sm font-semibold mb-3">إجراءات سريعة</h3>
            <div className="grid grid-cols-2 gap-2">
              {customer.tier === 'anonymous' && customer.contact_id && customer.platform !== 'portal' && onRecognizeClick && (
                <Button size="sm" variant="outline" onClick={onRecognizeClick} className="justify-start">
                  <ShieldCheck className="h-4 w-4 ml-2" />
                  اعتماد العميل
                </Button>
              )}
              {customer.tier === 'recognized' && customer.contact_id && onUnrecognizeClick && (
                <Button size="sm" variant="outline" onClick={onUnrecognizeClick} className="justify-start">
                  <ShieldAlert className="h-4 w-4 ml-2" />
                  إلغاء الاعتماد
                </Button>
              )}
              {!customer.user_id && customer.tier !== 'authenticated' && onConvertClick && (
                <Button size="sm" variant="outline" onClick={onConvertClick} className="justify-start">
                  <UserPlus className="h-4 w-4 ml-2" />
                  تحويل لمستخدم
                </Button>
              )}
              {onAddToListClick && (
                <Button size="sm" variant="outline" onClick={onAddToListClick} className="justify-start">
                  <ListPlus className="h-4 w-4 ml-2" />
                  إضافة لقائمة
                </Button>
              )}
              {customer.platform !== 'portal' && (
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={() => {
                    const searchTerm = customer.platform_identifier || customer.display_name || ''
                    router.push(`/manager-ai-conversations?search=${encodeURIComponent(searchTerm)}`)
                  }}
                  className="justify-start"
                >
                  <Bot className="h-4 w-4 ml-2" />
                  محادثات AI
                </Button>
              )}
              {customer.total_tickets > 0 && (
                <Button 
                  size="sm" 
                  variant="outline" 
                  onClick={() => {
                    const searchTerm = customer.display_name || customer.user_email || customer.platform_identifier || ''
                    router.push(`/manager-tickets?search=${encodeURIComponent(searchTerm)}`)
                  }}
                  className="justify-start"
                >
                  <Ticket className="h-4 w-4 ml-2" />
                  التذاكر ({customer.total_tickets})
                </Button>
              )}
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
