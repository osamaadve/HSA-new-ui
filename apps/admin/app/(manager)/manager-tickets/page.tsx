'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { RefreshCw, Search, Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge, StatusBadge, PriorityBadge } from '@/components/ui/badge'
import { formatRelativeTime } from '@/lib/utils'
import api from '@/lib/api'

interface Ticket {
  id: string
  ticket_number: string
  subject: string
  description?: string
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
  source: string
  created_at: string
  updated_at: string
  sla_deadline?: string
  priority_name?: string
  priority_level?: number
  priority_color?: string
  category_name?: string
  assignee_id?: string
  assignee_name?: string
  requester_name?: string
  team_name?: string
}

export default function ManagerTicketsPage() {
  const router = useRouter()
  const [tickets, setTickets] = useState<Ticket[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('')
  const [selectedPriority, setSelectedPriority] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)

  useEffect(() => {
    loadTickets()
  }, [currentPage, searchQuery, selectedStatus, selectedPriority])

  const loadTickets = async () => {
    try {
      setLoading(true)
      const response = await api.tickets.list({
        page: currentPage,
        limit: 25,
        search: searchQuery || undefined,
        status: selectedStatus || undefined,
        priority: selectedPriority || undefined,
        sortBy: 'created_at',
        sortOrder: 'desc'
      })

      if (response.data) {
        setTickets(response.data)
        setTotalPages(response.meta?.totalPages || 0)
      }
    } catch (error) {
      console.error('Error loading tickets:', error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'bg-blue-100 text-blue-800'
      case 'in_progress': return 'bg-yellow-100 text-yellow-800'
      case 'pending': return 'bg-orange-100 text-orange-800'
      case 'resolved': return 'bg-green-100 text-green-800'
      case 'closed': return 'bg-gray-100 text-gray-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'open': return 'مفتوحة'
      case 'in_progress': return 'قيد المعالجة'
      case 'pending': return 'معلقة'
      case 'resolved': return 'محلولة'
      case 'closed': return 'مغلقة'
      default: return status
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">التذاكر</h1>
          <p className="text-muted-foreground">إدارة ومتابعة تذاكر الدعم</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => loadTickets()}>
          <RefreshCw className="h-4 w-4 ml-2" />
          تحديث
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="بحث..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pr-10"
              />
            </div>
            
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="">كل الحالات</option>
              <option value="open">مفتوحة</option>
              <option value="in_progress">قيد المعالجة</option>
              <option value="pending">معلقة</option>
              <option value="resolved">محلولة</option>
              <option value="closed">مغلقة</option>
            </select>

            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="">كل الأولويات</option>
              <option value="critical">حرجة</option>
              <option value="high">عالية</option>
              <option value="medium">متوسطة</option>
              <option value="low">منخفضة</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Tickets List */}
      <Card>
        <CardHeader>
          <CardTitle>قائمة التذاكر</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground">
              جاري التحميل...
            </div>
          ) : tickets.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              لا توجد تذاكر
            </div>
          ) : (
            <div className="divide-y">
              {tickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className="p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                  onClick={() => router.push(`/tickets/${ticket.id}`)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <Badge variant="outline" className="text-xs">
                          {ticket.ticket_number}
                        </Badge>
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(ticket.status)}`}>
                          {getStatusLabel(ticket.status)}
                        </span>
                        {ticket.priority_name && (
                          <PriorityBadge priority={ticket.priority_name as any} />
                        )}
                      </div>
                      
                      <h3 className="text-lg font-semibold mb-2">
                        {ticket.subject}
                      </h3>
                      
                      {ticket.description && (
                        <p className="text-sm text-muted-foreground mb-3 line-clamp-2">
                          {ticket.description}
                        </p>
                      )}
                      
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        {ticket.requester_name && (
                          <span>العميل: {ticket.requester_name}</span>
                        )}
                        <span>•</span>
                        <span>{formatRelativeTime(ticket.created_at)}</span>
                        {ticket.assignee_name && (
                          <>
                            <span>•</span>
                            <span>المسؤول: {ticket.assignee_name}</span>
                          </>
                        )}
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 mr-4">
                      {ticket.assignee_id ? (
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm">
                            {ticket.assignee_name?.charAt(0) || '?'}
                          </div>
                        </div>
                      ) : (
                        <Badge variant="outline" className="text-orange-600 border-orange-300">
                          غير مسند
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => prev - 1)}
          >
            السابق
          </Button>
          
          <span className="text-sm text-muted-foreground">
            صفحة {currentPage} من {totalPages}
          </span>
          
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
  )
}
