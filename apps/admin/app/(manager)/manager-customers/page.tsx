'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table-primitives'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Users, Search, RefreshCw, ChevronLeft, ChevronRight,
  Phone, MessageCircle, Instagram, Send, Music2, Globe,
  Ticket, MessageSquare, MoreHorizontal, Bot, UserCircle,
} from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { ContactTierBadge, type ContactTier } from '@/components/contacts/ContactTierBadge'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'
import { useRouter } from 'next/navigation'

// =====================================================
// TYPES
// =====================================================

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
  total_count: number
}

interface Pagination {
  page: number
  limit: number
  total_count: number
  total_pages: number
  has_next: boolean
  has_prev: boolean
}

// =====================================================
// PLATFORM ICONS
// =====================================================

const PLATFORM_ICONS: Record<string, typeof Phone> = {
  whatsapp: Phone,
  messenger: MessageCircle,
  instagram: Instagram,
  telegram: Send,
  tiktok: Music2,
  portal: Globe,
}

function PlatformIcon({ platform }: { platform: string }) {
  const Icon = PLATFORM_ICONS[platform] || MessageSquare
  return <Icon className="h-4 w-4 text-muted-foreground" />
}

// =====================================================
// STATS CARDS
// =====================================================

function CustomerStats({ customers, totalCount }: { customers: UnifiedCustomer[]; totalCount: number }) {
  const tiers = { anonymous: 0, recognized: 0, authenticated: 0 }
  customers.forEach(c => { tiers[c.tier as keyof typeof tiers]++ })

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">إجمالي العملاء</span>
          </div>
          <p className="text-2xl font-bold mt-1">{totalCount}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <ContactTierBadge tier="anonymous" showLabel={false} />
            <span className="text-sm text-muted-foreground">زوار</span>
          </div>
          <p className="text-2xl font-bold mt-1">{tiers.anonymous}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <ContactTierBadge tier="recognized" showLabel={false} />
            <span className="text-sm text-muted-foreground">معتمدون</span>
          </div>
          <p className="text-2xl font-bold mt-1">{tiers.recognized}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <ContactTierBadge tier="authenticated" showLabel={false} />
            <span className="text-sm text-muted-foreground">مستخدمون</span>
          </div>
          <p className="text-2xl font-bold mt-1">{tiers.authenticated}</p>
        </CardContent>
      </Card>
    </div>
  )
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function ManagerCustomersPage() {
  const { toast } = useToast()
  const router = useRouter()
  const [customers, setCustomers] = useState<UnifiedCustomer[]>([])
  const [pagination, setPagination] = useState<Pagination>({
    page: 1, limit: 50, total_count: 0, total_pages: 0, has_next: false, has_prev: false,
  })
  const [isLoading, setIsLoading] = useState(true)

  // Filters
  const [search, setSearch] = useState('')
  const [tierFilter, setTierFilter] = useState<string>('all')
  const [platformFilter, setPlatformFilter] = useState<string>('all')
  const [page, setPage] = useState(1)

  const fetchCustomers = useCallback(async () => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams()
      if (tierFilter !== 'all') params.set('tier', tierFilter)
      if (platformFilter !== 'all') params.set('platform', platformFilter)
      if (search.trim()) params.set('search', search.trim())
      params.set('page', page.toString())
      params.set('limit', '50')

      const res = await fetch(`/api/manager/customers?${params}`)
      if (!res.ok) throw new Error('Failed to fetch customers')

      const data = await res.json()
      setCustomers(data.customers || [])
      setPagination(data.pagination)
    } catch {
      toast({ title: 'خطأ', description: 'فشل في تحميل العملاء', variant: 'destructive' })
    } finally {
      setIsLoading(false)
    }
  }, [search, tierFilter, platformFilter, page, toast])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  // Debounced search
  const [searchTimeout, setSearchTimeout] = useState<NodeJS.Timeout | null>(null)
  const handleSearch = (value: string) => {
    setSearch(value)
    if (searchTimeout) clearTimeout(searchTimeout)
    setSearchTimeout(setTimeout(() => { setPage(1) }, 500))
  }

  return (
    <div className="space-y-6 p-6" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Users className="h-6 w-6" />
            العملاء 
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            عرض شامل لجميع العملاء من كل المنصات ومستويات الخدمة
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={fetchCustomers} disabled={isLoading}>
          <RefreshCw className={`h-4 w-4 ml-2 ${isLoading ? 'animate-spin' : ''}`} />
          تحديث
        </Button>
      </div>

      {/* Stats */}
      <CustomerStats customers={customers} totalCount={pagination.total_count} />

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-4 items-center">
            <div className="flex-1 min-w-[200px]">
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="بحث بالاسم أو الرقم أو البريد..."
                  value={search}
                  onChange={e => handleSearch(e.target.value)}
                  className="pr-10"
                />
              </div>
            </div>
            <Select value={tierFilter} onValueChange={v => { setTierFilter(v); setPage(1) }}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="المستوى" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع المستويات</SelectItem>
                <SelectItem value="anonymous">زائر</SelectItem>
                <SelectItem value="recognized">معتمد</SelectItem>
                <SelectItem value="authenticated">مستخدم</SelectItem>
              </SelectContent>
            </Select>
            <Select value={platformFilter} onValueChange={v => { setPlatformFilter(v); setPage(1) }}>
              <SelectTrigger className="w-[150px]">
                <SelectValue placeholder="المنصة" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">جميع المنصات</SelectItem>
                <SelectItem value="whatsapp">واتساب</SelectItem>
                <SelectItem value="messenger">ماسنجر</SelectItem>
                <SelectItem value="instagram">انستغرام</SelectItem>
                <SelectItem value="telegram">تليجرام</SelectItem>
                <SelectItem value="tiktok">تيك توك</SelectItem>
                <SelectItem value="portal">البوابة</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : customers.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              <Users className="h-12 w-12 mx-auto mb-4 opacity-30" />
              <p>لا يوجد عملاء مطابقون للفلاتر المحددة</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[250px]">العميل</TableHead>
                  <TableHead>المنصة</TableHead>
                  <TableHead>المستوى</TableHead>
                  <TableHead>الرسائل</TableHead>
                  <TableHead>التذاكر</TableHead>
                  <TableHead>آخر نشاط</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map(customer => (
                  <TableRow key={customer.customer_id} className="cursor-pointer hover:bg-muted/50">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8">
                          <AvatarImage src={customer.avatar_url || undefined} />
                          <AvatarFallback className="text-xs">
                            {(customer.display_name || '?').charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {customer.display_name || customer.platform_identifier || 'مجهول'}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {customer.user_email || customer.platform_identifier}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <PlatformIcon platform={customer.platform} />
                        <span className="text-xs text-muted-foreground capitalize">{customer.platform}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <ContactTierBadge tier={customer.tier} />
                    </TableCell>
                    <TableCell>
                      <span className="text-sm">{customer.total_messages}</span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Ticket className="h-3 w-3 text-muted-foreground" />
                        <span className="text-sm">{customer.total_tickets}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {customer.last_activity_at ? (
                        <span className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(customer.last_activity_at), {
                            addSuffix: true,
                            locale: ar,
                          })}
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={e => e.stopPropagation()}>
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {customer.total_tickets > 0 && (
                            <DropdownMenuItem onClick={() => {
                              const searchTerm = customer.display_name || customer.user_email || customer.platform_identifier || ''
                              router.push(`/manager-tickets?search=${encodeURIComponent(searchTerm)}`)
                            }}>
                              <Ticket className="h-4 w-4 ml-2" />
                              عرض التذاكر ({customer.total_tickets})
                            </DropdownMenuItem>
                          )}
                          {customer.platform !== 'portal' && (
                            <>
                              <DropdownMenuItem onClick={() => {
                                const searchTerm = customer.platform_identifier || customer.display_name || ''
                                router.push(`/manager-ai-conversations?search=${encodeURIComponent(searchTerm)}`)
                              }}>
                                <Bot className="h-4 w-4 ml-2" />
                                عرض محادثات AI
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => {
                                const searchTerm = customer.platform_identifier || customer.display_name || ''
                                router.push(`/manager-social-contacts?search=${encodeURIComponent(searchTerm)}`)
                              }}>
                                <UserCircle className="h-4 w-4 ml-2" />
                                بيانات الاتصال
                              </DropdownMenuItem>
                            </>
                          )}
                          {customer.platform === 'portal' && (
                            <DropdownMenuItem onClick={() => {
                              router.push('/manager-tickets?tab=conversations')
                            }}>
                              <MessageSquare className="h-4 w-4 ml-2" />
                              المحادثات الداخلية
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>

        {/* Pagination */}
        {pagination.total_pages > 1 && (
          <div className="flex items-center justify-between p-4 border-t">
            <span className="text-sm text-muted-foreground">
              صفحة {pagination.page} من {pagination.total_pages} ({pagination.total_count} عميل)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline" size="sm"
                disabled={!pagination.has_prev}
                onClick={() => setPage(p => p - 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                variant="outline" size="sm"
                disabled={!pagination.has_next}
                onClick={() => setPage(p => p + 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
