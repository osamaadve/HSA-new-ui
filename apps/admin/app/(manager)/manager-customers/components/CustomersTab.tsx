'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table-primitives'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Users, Search, RefreshCw, ChevronLeft, ChevronRight,
  Phone, MessageCircle, Instagram, Send, Music2, Globe,
  Ticket, MessageSquare, MoreHorizontal, Bot, UserCircle,
  ListPlus, UserPlus, Download, ShieldCheck, ShieldAlert,
  BarChart3, Loader2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/components/ui/use-toast'
import { ContactTierBadge, type ContactTier } from '@/components/contacts/ContactTierBadge'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'
import { useRouter, useSearchParams } from 'next/navigation'
import { CustomerDetailPanel } from './CustomerDetailPanel'
import { AddToListDialog } from './AddToListDialog'
import { ConvertToUserDialog } from './ConvertToUserDialog'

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
  phone?: string | null
  username?: string | null
  email?: string | null
  // Tier counts from full dataset (G32)
  anonymous_count?: number
  recognized_count?: number
  authenticated_count?: number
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

const PLATFORM_LABELS: Record<string, string> = {
  whatsapp: 'واتساب',
  messenger: 'ماسنجر',
  instagram: 'انستغرام',
  telegram: 'تليجرام',
  tiktok: 'تيك توك',
  portal: 'البوابة',
}

function PlatformIcon({ platform }: { platform: string }) {
  const Icon = PLATFORM_ICONS[platform] || MessageSquare
  return <Icon className="h-4 w-4 text-muted-foreground" />
}

// =====================================================
// STATS CARDS
// =====================================================

interface PlatformStats {
  platform: string
  total_contacts: number
  authenticated_contacts: number
  active_last_7_days: number
  active_last_30_days: number
  with_user_account: number
}

function CustomerStats({ totalCount, platformStats, tierCounts }: { 
  totalCount: number; platformStats: PlatformStats[];
  tierCounts: { anonymous: number; recognized: number; authenticated: number }
}) {
  const totalActive7d = platformStats.reduce((sum, s) => sum + s.active_last_7_days, 0)

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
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
          <p className="text-2xl font-bold mt-1">{tierCounts.anonymous}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <ContactTierBadge tier="recognized" showLabel={false} />
            <span className="text-sm text-muted-foreground">معتمدون</span>
          </div>
          <p className="text-2xl font-bold mt-1">{tierCounts.recognized}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2">
            <ContactTierBadge tier="authenticated" showLabel={false} />
            <span className="text-sm text-muted-foreground">مستخدمون</span>
          </div>
          <p className="text-2xl font-bold mt-1">{tierCounts.authenticated}</p>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-sm text-muted-foreground">نشطون (7 أيام)</span>
              <p className="text-2xl font-bold mt-1">{totalActive7d}</p>
            </div>
            <BarChart3 className="h-6 w-6 text-muted-foreground/30" />
          </div>
          {platformStats.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {platformStats.map(s => {
                const Icon = PLATFORM_ICONS[s.platform] || MessageSquare
                return (
                  <div key={s.platform} className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Icon className="h-3 w-3" />
                    <span>{s.total_contacts}</span>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export function CustomersTab() {
  const { toast } = useToast()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [customers, setCustomers] = useState<UnifiedCustomer[]>([])
  const [pagination, setPagination] = useState<Pagination>({
    page: 1, limit: 50, total_count: 0, total_pages: 0, has_next: false, has_prev: false,
  })
  const [isLoading, setIsLoading] = useState(true)
  const [platformStats, setPlatformStats] = useState<PlatformStats[]>([])
  const [recognizeLoading, setRecognizeLoading] = useState<string | null>(null)

  // Filters — initialize from URL searchParams for external link support (G47)
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [tierFilter, setTierFilter] = useState<string>(searchParams.get('tier') || 'all')
  const [platformFilter, setPlatformFilter] = useState<string>(searchParams.get('platform') || 'all')
  const [activityFilter, setActivityFilter] = useState<string>('all')
  const [ticketsFilter, setTicketsFilter] = useState<string>('all')
  const [page, setPage] = useState(1)

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Detail panel
  const [selectedCustomer, setSelectedCustomer] = useState<UnifiedCustomer | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)

  // Dialogs
  const [addToListOpen, setAddToListOpen] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  const [convertCustomer, setConvertCustomer] = useState<UnifiedCustomer | null>(null)

  // Fetch platform stats
  const fetchPlatformStats = useCallback(async () => {
    try {
      const res = await fetch('/api/manager/social-contacts/stats')
      if (res.ok) {
        const data = await res.json()
        setPlatformStats(data.data || [])
      }
    } catch { /* non-critical */ }
  }, [])

  useEffect(() => { fetchPlatformStats() }, [fetchPlatformStats])

  // Recognize / Unrecognize handler
  const handleRecognize = async (customer: UnifiedCustomer, action: 'recognize' | 'unrecognize') => {
    if (!customer.contact_id || customer.platform === 'portal') return
    setRecognizeLoading(customer.customer_id)
    try {
      const res = await fetch('/api/manager/social-contacts/recognize', {
        method: action === 'recognize' ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contact_id: customer.contact_id,
          platform: customer.platform,
        }),
      })
      const data = await res.json()
      if (!data.success) throw new Error(data.error)
      toast({
        title: action === 'recognize' ? 'تم الاعتماد' : 'تم إلغاء الاعتماد',
        description: action === 'recognize'
          ? `تم اعتماد ${customer.display_name || 'العميل'} كعميل معتمد`
          : `تم إلغاء اعتماد ${customer.display_name || 'العميل'}`,
      })
      fetchCustomers()
      fetchPlatformStats()
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في تحديث حالة العميل',
      })
    } finally {
      setRecognizeLoading(null)
    }
  }

  // Bulk recognize handler
  const handleBulkRecognize = async () => {
    const eligibleCustomers = getSelectedCustomers().filter(
      c => c.tier === 'anonymous' && c.contact_id && c.platform !== 'portal'
    )
    if (eligibleCustomers.length === 0) {
      toast({ title: 'تنبيه', description: 'لا يوجد عملاء مؤهلون للاعتماد في التحديد الحالي' })
      return
    }
    setRecognizeLoading('bulk')
    let successCount = 0
    for (const customer of eligibleCustomers) {
      try {
        const res = await fetch('/api/manager/social-contacts/recognize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contact_id: customer.contact_id, platform: customer.platform }),
        })
        const data = await res.json()
        if (data.success) successCount++
      } catch { /* continue */ }
    }
    toast({
      title: 'تم الاعتماد',
      description: `تم اعتماد ${successCount} من ${eligibleCustomers.length} عميل`,
    })
    setSelectedIds(new Set())
    setRecognizeLoading(null)
    fetchCustomers()
  }

  const fetchCustomers = useCallback(async () => {
    setIsLoading(true)
    try {
      const params = new URLSearchParams()
      if (tierFilter !== 'all') params.set('tier', tierFilter)
      if (platformFilter !== 'all') params.set('platform', platformFilter)
      if (search.trim()) params.set('search', search.trim())
      if (activityFilter !== 'all') params.set('active_days', activityFilter)
      if (ticketsFilter !== 'all') params.set('has_tickets', ticketsFilter)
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
  }, [search, tierFilter, platformFilter, activityFilter, ticketsFilter, page, toast])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  // Debounced search
  const [searchTimeout, setSearchTimeout] = useState<NodeJS.Timeout | null>(null)
  const handleSearch = (value: string) => {
    setSearch(value)
    if (searchTimeout) clearTimeout(searchTimeout)
    setSearchTimeout(setTimeout(() => { setPage(1) }, 500))
  }

  // Selection handlers
  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === customers.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(customers.map(c => c.customer_id)))
    }
  }

  const openCustomerDetail = (customer: UnifiedCustomer) => {
    setSelectedCustomer(customer)
    setDetailOpen(true)
  }

  const openConvertDialog = (customer: UnifiedCustomer) => {
    setConvertCustomer(customer)
    setConvertOpen(true)
  }

  // Get selected customers for bulk actions
  const getSelectedCustomers = () => {
    return customers.filter(c => selectedIds.has(c.customer_id))
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <CustomerStats
        totalCount={pagination.total_count}
        platformStats={platformStats}
        tierCounts={{
          anonymous: customers[0]?.anonymous_count ?? 0,
          recognized: customers[0]?.recognized_count ?? 0,
          authenticated: customers[0]?.authenticated_count ?? 0,
        }}
      />

      {/* Filters & Actions */}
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
            <Select value={activityFilter} onValueChange={v => { setActivityFilter(v); setPage(1) }}>
              <SelectTrigger className="w-[140px]">
                <SelectValue placeholder="النشاط" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل النشاط</SelectItem>
                <SelectItem value="7">نشط (7 أيام)</SelectItem>
                <SelectItem value="30">نشط (30 يوم)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={ticketsFilter} onValueChange={v => { setTicketsFilter(v); setPage(1) }}>
              <SelectTrigger className="w-[130px]">
                <SelectValue placeholder="التذاكر" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">الكل</SelectItem>
                <SelectItem value="true">له تذاكر</SelectItem>
                <SelectItem value="false">بدون تذاكر</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={fetchCustomers} disabled={isLoading}>
              <RefreshCw className={`h-4 w-4 ml-2 ${isLoading ? 'animate-spin' : ''}`} />
              تحديث
            </Button>
          </div>

          {/* Bulk Actions */}
          {selectedIds.size > 0 && (
            <div className="flex items-center gap-2 mt-4 pt-4 border-t">
              <Badge variant="secondary">{selectedIds.size} محدد</Badge>
              <Button size="sm" variant="outline" onClick={() => setAddToListOpen(true)}>
                <ListPlus className="h-4 w-4 ml-1" />
                إضافة للقائمة
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleBulkRecognize}
                disabled={recognizeLoading === 'bulk'}
              >
                {recognizeLoading === 'bulk' ? (
                  <Loader2 className="h-4 w-4 ml-1 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4 ml-1" />
                )}
                اعتماد المحددين
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const params = new URLSearchParams()
                  if (platformFilter !== 'all') params.set('platform', platformFilter)
                  if (tierFilter !== 'all') params.set('tier', tierFilter)
                  window.open(`/api/manager/social-contacts/export?${params}`, '_blank')
                }}
              >
                <Download className="h-4 w-4 ml-1" />
                تصدير
              </Button>
            </div>
          )}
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
                  <TableHead className="w-[40px]">
                    <Checkbox
                      checked={customers.length > 0 && selectedIds.size === customers.length}
                      onCheckedChange={toggleSelectAll}
                    />
                  </TableHead>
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
                  <TableRow 
                    key={customer.customer_id} 
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => openCustomerDetail(customer)}
                  >
                    <TableCell onClick={e => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedIds.has(customer.customer_id)}
                        onCheckedChange={() => toggleSelect(customer.customer_id)}
                      />
                    </TableCell>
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
                        <span className="text-xs text-muted-foreground">
                          {PLATFORM_LABELS[customer.platform] || customer.platform}
                        </span>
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
                    <TableCell onClick={e => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openCustomerDetail(customer)}>
                            <UserCircle className="h-4 w-4 ml-2" />
                            عرض التفاصيل
                          </DropdownMenuItem>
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
                            <DropdownMenuItem onClick={() => {
                              const searchTerm = customer.platform_identifier || customer.display_name || ''
                              router.push(`/manager-ai-conversations?search=${encodeURIComponent(searchTerm)}`)
                            }}>
                              <Bot className="h-4 w-4 ml-2" />
                              عرض محادثات AI
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          {customer.tier === 'anonymous' && customer.contact_id && customer.platform !== 'portal' && (
                            <DropdownMenuItem
                              onClick={() => handleRecognize(customer, 'recognize')}
                              disabled={recognizeLoading === customer.customer_id}
                            >
                              <ShieldCheck className="h-4 w-4 ml-2" />
                              {recognizeLoading === customer.customer_id ? 'جاري...' : 'اعتماد العميل'}
                            </DropdownMenuItem>
                          )}
                          {customer.tier === 'recognized' && customer.contact_id && (
                            <DropdownMenuItem
                              onClick={() => handleRecognize(customer, 'unrecognize')}
                              disabled={recognizeLoading === customer.customer_id}
                            >
                              <ShieldAlert className="h-4 w-4 ml-2" />
                              {recognizeLoading === customer.customer_id ? 'جاري...' : 'إلغاء الاعتماد'}
                            </DropdownMenuItem>
                          )}
                          {!customer.user_id && customer.tier !== 'authenticated' && (
                            <DropdownMenuItem onClick={() => openConvertDialog(customer)}>
                              <UserPlus className="h-4 w-4 ml-2" />
                              تحويل لمستخدم
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem onClick={() => {
                            setSelectedIds(new Set([customer.customer_id]))
                            setAddToListOpen(true)
                          }}>
                            <ListPlus className="h-4 w-4 ml-2" />
                            إضافة لقائمة
                          </DropdownMenuItem>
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

      {/* Detail Panel */}
      <CustomerDetailPanel
        customer={selectedCustomer}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onTierChanged={() => fetchCustomers()}
        onConvertClick={() => {
          if (selectedCustomer) {
            setDetailOpen(false)
            openConvertDialog(selectedCustomer)
          }
        }}
        onAddToListClick={() => {
          if (selectedCustomer) {
            setSelectedIds(new Set([selectedCustomer.customer_id]))
            setAddToListOpen(true)
          }
        }}
        onRecognizeClick={() => {
          if (selectedCustomer) {
            handleRecognize(selectedCustomer, 'recognize')
            setDetailOpen(false)
          }
        }}
        onUnrecognizeClick={() => {
          if (selectedCustomer) {
            handleRecognize(selectedCustomer, 'unrecognize')
            setDetailOpen(false)
          }
        }}
      />

      {/* Add to List Dialog */}
      <AddToListDialog
        open={addToListOpen}
        onOpenChange={setAddToListOpen}
        selectedCustomers={getSelectedCustomers()}
        onSuccess={() => {
          setSelectedIds(new Set())
          fetchCustomers()
        }}
      />

      {/* Convert to User Dialog */}
      <ConvertToUserDialog
        open={convertOpen}
        onOpenChange={setConvertOpen}
        customer={convertCustomer}
        onSuccess={() => {
          setConvertCustomer(null)
          fetchCustomers()
        }}
      />
    </div>
  )
}
