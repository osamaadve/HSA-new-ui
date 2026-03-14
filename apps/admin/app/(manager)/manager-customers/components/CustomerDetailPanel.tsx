'use client'

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Phone, MessageCircle, Instagram, Send, Music2, Globe,
  MessageSquare, Ticket, Calendar, Mail, User,
} from 'lucide-react'
import { type ContactTier } from '@/components/contacts/ContactTierBadge'
import { ContactTierManager } from '@/components/contacts/ContactTierManager'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'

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
}

export function CustomerDetailPanel({ customer, open, onClose, onTierChanged }: CustomerDetailPanelProps) {
  if (!customer) return null

  const PlatformIcon = PLATFORM_ICONS[customer.platform] || MessageSquare

  return (
    <Sheet open={open} onOpenChange={v => !v && onClose()}>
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
                <p className="text-xs text-muted-foreground mt-0.5">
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
              variant="full"
              onTierChanged={onTierChanged ? () => onTierChanged() : undefined}
            />
          </div>

          <Separator />

          {/* Stats */}
          <div>
            <h3 className="text-sm font-semibold mb-3">الإحصائيات</h3>
            <div className="grid grid-cols-2 gap-3">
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
                  <span>{customer.user_email}</span>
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
        </div>
      </SheetContent>
    </Sheet>
  )
}
