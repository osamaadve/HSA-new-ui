'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, SearchInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge, StatusBadge, PriorityBadge } from '@/components/ui/badge'
import { LiveTicketList } from '@/components/realtime'
import { useAuth, useToast } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'
import { AppShell } from '@/components/layout/app-shell'
import api from '@/lib/api'
import { formatRelativeTime, formatDateTime } from '@/lib/utils'
import { SLACountdown } from '@/components/shared/ticket-badges'
import { useBusinessHours } from '@/hooks/use-business-hours'

interface Ticket {
  id: string
  ticket_number: string
  subject: string
  description?: string
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
  source: string
  tags: string[]
  created_at: string
  updated_at: string
  sla_deadline?: string
  priority_id?: string
  priority_name?: string
  priority_level?: number
  priority_color?: string
  category_id?: string
  category_name?: string
  assignee_id?: string
  assignee_name?: string
  assignee_email?: string
  requester_id: string
  requester_name?: string
  requester_email?: string
  team_id?: string
  team_name?: string
}

export default function TicketsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const { canAccess } = useTenantFeatures()
  const { addToast } = useToast()

  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('')
  const [selectedPriority, setSelectedPriority] = useState<string>('')
  const [selectedAssignee, setSelectedAssignee] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [selectedTickets, setSelectedTickets] = useState<Set<string>>(new Set())
  const { businessHours } = useBusinessHours()

  // Load tickets
  useEffect(() => {
    loadTickets()
  }, [currentPage, searchQuery, selectedStatus, selectedPriority, selectedAssignee])

  const loadTickets = async () => {
    try {
      setLoading(true)
      const response = await api.tickets.list({
        page: currentPage,
        limit: 25,
        search: searchQuery || undefined,
        status: selectedStatus || undefined,
        priority: selectedPriority || undefined,
        assignee: selectedAssignee || undefined,
        sortBy: 'created_at',
        sortOrder: 'desc'
      })

      if (response.data) {
        setTickets(response.data)
        setTotalPages(response.meta?.totalPages || 0)
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'فشل تحميل التذاكر',
        description: 'يرجى المحاولة مرة أخرى لاحقاً'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleBulkAction = async (action: string) => {
    if (selectedTickets.size === 0) {
      addToast({
        type: 'warning',
        title: 'لم يتم تحديد تذاكر',
        description: 'يرجى تحديد التذاكر لتنفيذ إجراءات جماعية'
      })
      return
    }

    try {
      const ticketIds = Array.from(selectedTickets)
      let updates = {}

      switch (action) {
        case 'assign_to_me':
          updates = { assignee_id: user?.id }
          break
        case 'mark_in_progress':
          updates = { status: 'in_progress' }
          break
        case 'mark_resolved':
          updates = { status: 'resolved' }
          break
        default:
          return
      }

      await api.tickets.update('bulk', { ticket_ids: ticketIds, updates })

      addToast({
        type: 'success',
        title: 'تم تنفيذ الإجراء',
        description: `تم تحديث ${ticketIds.length} تذكرة`
      })

      setSelectedTickets(new Set())
      loadTickets()
    } catch (error) {
      addToast({
        type: 'error',
        title: 'فشل الإجراء',
        description: 'يرجى المحاولة مرة أخرى'
      })
    }
  }

  const handleTicketSelect = (ticketId: string, checked: boolean) => {
    const newSelected = new Set(selectedTickets)
    if (checked) {
      newSelected.add(ticketId)
    } else {
      newSelected.delete(ticketId)
    }
    setSelectedTickets(newSelected)
  }

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTickets(new Set(tickets.map(t => t.id)))
    } else {
      setSelectedTickets(new Set())
    }
  }

  if (!canAccess('tickets', user?.role)) {
    return (
      <AppShell
        title="رفض الوصول"
        description="ليس لديك صلاحية الوصول إلى هذا المورد"
        breadcrumbs={[
          { label: "لوحة التحكم", href: "/dashboard" },
          { label: "التذاكر" }
        ]}
        activeHref="/tickets"
      >
        <Card>
          <CardContent className="flex items-center justify-center py-16">
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-2">رفض الوصول</h2>
              <p className="text-muted-foreground">ليس لديك صلاحية الوصول إلى التذاكر.</p>
            </div>
          </CardContent>
        </Card>
      </AppShell>
    )
  }

  return (
    <AppShell
      title="تذاكر الدعم"
      description="إدارة وتتبع طلبات دعم العملاء"
      breadcrumbs={[
        { label: "لوحة التحكم", href: "/dashboard" },
        { label: "التذاكر" }
      ]}
      activeHref="/tickets"
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => loadTickets()}>
            <RefreshCw className="h-4 w-4" />
            تحديث
          </Button>
          <Button size="sm" onClick={() => router.push('/tickets/new')}>
            <Plus className="h-4 w-4" />
            تذكرة جديدة
          </Button>
        </div>
      }
    >
      <div className="space-y-6">

        {/* Filters */}
        <Card>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <SearchInput
                placeholder="البحث في التذاكر..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />

              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="px-3 py-2 border border-input rounded-md"
              >
                <option value="">جميع الحالات</option>
                <option value="open">مفتوحة</option>
                <option value="in_progress">قيد التنفيذ</option>
                <option value="pending">معلقة</option>
                <option value="resolved">تم الحل</option>
                <option value="closed">مغلقة</option>
              </select>

              <select
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
                className="px-3 py-2 border border-input rounded-md"
              >
                <option value="">جميع الأولويات</option>
                <option value="critical">حرج</option>
                <option value="high">عالي</option>
                <option value="medium">متوسط</option>
                <option value="low">منخفض</option>
              </select>

              <select
                value={selectedAssignee}
                onChange={(e) => setSelectedAssignee(e.target.value)}
                className="px-3 py-2 border border-input rounded-md"
              >
                <option value="">جميع المعينين</option>
                <option value="unassigned">غير معين</option>
                <option value={user?.id}>تذاكري</option>
              </select>
            </div>
          </CardContent>
        </Card>

        {/* Bulk Actions */}
        {selectedTickets.size > 0 && (
          <Card className="border-l-4 border-l-blue-500">
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {selectedTickets.size} تذكرة محددة
                </span>

                <div className="flex items-center space-x-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkAction('assign_to_me')}
                  >
                    تعيين لي
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkAction('mark_in_progress')}
                  >
                    تحديد قيد التنفيذ
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleBulkAction('mark_resolved')}
                  >
                    تحديد تم الحل
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedTickets(new Set())}
                  >
                    مسح التحديد
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tickets List */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>التذاكر</CardTitle>
              <div className="flex items-center space-x-4">
                <label className="flex items-center space-x-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selectedTickets.size === tickets.length && tickets.length > 0}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                  <span>تحديد الكل</span>
                </label>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <LiveTicketList
              initialTickets={tickets}
              filter={`status=in.open,in_progress,pending`}
              onTicketChange={setTickets}
            >
              {(liveTickets, isLoading, error) => (
                <>
                  {error && (
                    <div className="p-4 bg-red-50 border-l-4 border-red-500 text-red-700">
                      فشل التحديثات المباشرة: {error}
                    </div>
                  )}

                  {(loading || isLoading) ? (
                    <div className="p-8 text-center text-muted-foreground">
                      جاري تحميل التذاكر...
                    </div>
                  ) : liveTickets.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      لا توجد تذاكر
                    </div>
                  ) : (
                    <div className="divide-y">
                      {liveTickets.map((ticket) => (
                        <div
                          key={ticket.id}
                          className={`p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${selectedTickets.has(ticket.id) ? 'bg-blue-50 dark:bg-blue-950' : ''
                            }`}
                        >
                          <div className="flex items-start space-x-4">
                            <input
                              type="checkbox"
                              checked={selectedTickets.has(ticket.id)}
                              onChange={(e) => handleTicketSelect(ticket.id, e.target.checked)}
                              className="mt-1"
                            />

                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between">
                                <div className="flex-1">
                                  <div className="flex items-center space-x-2 mb-2">
                                    <Badge variant="outline" size="sm">
                                      {ticket.ticket_number}
                                    </Badge>
                                    <StatusBadge status={ticket.status as any} />
                                    <PriorityBadge priority={ticket.priority_name as any} />
                                  </div>

                                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                                    <button
                                      onClick={() => router.push(`/tickets/${ticket.id}`)}
                                      className="hover:text-primary text-left"
                                    >
                                      {ticket.subject}
                                    </button>
                                  </h3>

                                  {ticket.description && (
                                    <p className="text-sm text-gray-600 dark:text-gray-300 mb-3 line-clamp-2">
                                      {ticket.description}
                                    </p>
                                  )}

                                  <div className="flex items-center space-x-4 text-xs text-muted-foreground">
                                    <span>
                                      العميل: {ticket.requester_name}
                                    </span>
                                    <span>•</span>
                                    <span>
                                      تاريخ الإنشاء: {formatRelativeTime(ticket.created_at)}
                                    </span>
                                    {ticket.sla_deadline && (
                                      <>
                                        <span>•</span>
                                        <SLACountdown
                                          deadline={ticket.sla_deadline}
                                          isBreached={new Date(ticket.sla_deadline) < new Date()}
                                          businessHours={businessHours}
                                        />
                                      </>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center space-x-3 ml-4">
                                  {ticket.assignee_id ? (
                                    <div className="flex items-center space-x-2">
                                      <div className="h-6 w-6 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-xs">
                                        {ticket.assignee_name?.charAt(0) || '?'}
                                      </div>
                                      <span className="text-sm font-medium">
                                        {ticket.assignee_name}
                                      </span>
                                    </div>
                                  ) : (
                                    <Badge variant="outline">غير معين</Badge>
                                  )}

                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => router.push(`/tickets/${ticket.id}`)}
                                  >
                                    عرض
                                  </Button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </LiveTicketList>
          </CardContent>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center space-x-2">
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => prev - 1)}
            >
              السابق
            </Button>

            <div className="flex items-center space-x-1">
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const pageNum = i + 1
                return (
                  <Button
                    key={pageNum}
                    variant={currentPage === pageNum ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setCurrentPage(pageNum)}
                  >
                    {pageNum}
                  </Button>
                )
              })}
            </div>

            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage(prev => prev + 1)}
            >
              التالي
            </Button>
          </div>
        )}
      </div>
    </AppShell>
  )
}
