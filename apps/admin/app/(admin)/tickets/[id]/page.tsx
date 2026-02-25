'use client'

/**
 * Admin Ticket Detail Page
 * 
 * System admin view for viewing and managing individual tickets.
 * Uses the shared conversation components for ticket management.
 */

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { ArrowRight, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { TicketStatusBadge, PriorityBadge } from '@/components/shared/ticket-badges'
import { ConversationPanel } from '@/components/shared/conversation'
import { useToast } from '@/app/providers'
import { useAuth } from '@/app/providers'
import api from '@/lib/api'
import { formatRelativeTime } from '@/lib/utils'

interface TicketDetails {
  id: string
  ticket_number: string
  subject: string
  description?: string
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
  source: string
  tags: string[]
  created_at: string
  updated_at: string
  first_response_at?: string
  resolved_at?: string
  closed_at?: string
  sla_deadline?: string
  priority?: {
    id: string
    name: string
    level: number
    color: string
  }
  category?: {
    id: string
    name: string
  }
  assignee?: {
    id: string
    full_name: string
    email: string
  }
  requester?: {
    id: string
    full_name: string
    email: string
  }
  team?: {
    id: string
    name: string
  }
}

interface TicketMessage {
  id: string
  ticket_id: string
  user_id: string
  message: string
  message_type: string
  is_internal: boolean
  created_at: string
  user?: {
    id: string
    full_name: string
    email: string
    avatar_url?: string
  }
}

export default function AdminTicketDetailPage() {
  const router = useRouter()
  const params = useParams()
  const ticketId = params.id as string
  const { user } = useAuth()
  const { showToast } = useToast()

  const [ticket, setTicket] = useState<TicketDetails | null>(null)
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    if (ticketId) {
      loadTicketDetails()
      loadMessages()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId])

  const loadTicketDetails = async () => {
    try {
      setLoading(true)
      const response = await api.tickets.getById(ticketId)
      if (response.data) {
        setTicket(response.data as TicketDetails)
      }
    } catch (error) {
      console.error('Failed to load ticket:', error)
      showToast('Failed to load ticket details', 'error')
    } finally {
      setLoading(false)
    }
  }

  const loadMessages = async () => {
    try {
      const response = await api.tickets.getMessages(ticketId)
      if (response.data) {
        const messagesData = response.data as TicketMessage[]
        const sortedMessages = [...messagesData].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
        setMessages(sortedMessages)
      }
    } catch (error) {
      console.error('Failed to load messages:', error)
    }
  }

  const updateTicketStatus = async (status: string) => {
    if (!ticket) return

    try {
      setUpdating(true)
      const response = await api.tickets.update(ticketId, { status })
      if (response.data) {
        setTicket(response.data as unknown as TicketDetails)
        showToast(`Status updated to ${status.replace('_', ' ')}`, 'success')
      }
    } catch {
      showToast('Failed to update status', 'error')
    } finally {
      setUpdating(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[50vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!ticket) {
    return (
      <div className="flex flex-col items-center justify-center h-[50vh] gap-4">
        <p className="text-muted-foreground">Ticket not found</p>
        <Button variant="outline" onClick={() => router.push('/tickets')}>
          <ArrowRight className="ml-2 h-4 w-4" />
          Back to Tickets
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.push('/tickets')}>
            <ArrowRight className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold">#{ticket.ticket_number}</h1>
            <p className="text-muted-foreground">{ticket.subject}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadTicketDetails} disabled={updating}>
            <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Ticket Description */}
          {ticket.description && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Description</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap">{ticket.description}</p>
              </CardContent>
            </Card>
          )}

          {/* Messages */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Conversation</CardTitle>
            </CardHeader>
            <CardContent>
              <ConversationPanel
                messages={messages.map(m => ({
                  id: m.id,
                  content: m.message,
                  sender: {
                    id: m.user?.id || m.user_id,
                    name: m.user?.full_name || 'Unknown',
                    role: 'support_agent' as const,
                    avatar_url: m.user?.avatar_url
                  },
                  senderEmail: m.user?.email,
                  senderAvatar: m.user?.avatar_url,
                  timestamp: new Date(m.created_at),
                  created_at: m.created_at,
                  isInternal: m.is_internal,
                  isOwn: m.user_id === user?.id,
                }))}
                onSendMessage={async (data) => {
                  try {
                    const response = await api.tickets.addMessage({
                      ticket_id: ticketId,
                      message: data.content,
                      message_type: 'reply',
                      is_internal: data.is_internal,
                      user_id: user?.id
                    })
                    if (response.data) {
                      const newMsg = response.data as unknown as TicketMessage
                      setMessages(prev => [...prev, newMsg])
                      showToast(data.is_internal ? 'Internal note added' : 'Message sent', 'success')
                    }
                  } catch {
                    showToast('Failed to send message', 'error')
                  }
                }}
              />
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Status */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Status</span>
                <TicketStatusBadge status={ticket.status} />
              </div>
              
              {ticket.priority && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Priority</span>
                  <PriorityBadge priority={ticket.priority} />
                </div>
              )}

              {ticket.category && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Category</span>
                  <Badge variant="outline">{ticket.category.name}</Badge>
                </div>
              )}

              {ticket.team && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Team</span>
                  <Badge variant="secondary">{ticket.team.name}</Badge>
                </div>
              )}

              {ticket.assignee && (
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground">Assignee</span>
                  <span className="text-sm">{ticket.assignee.full_name}</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Created</span>
                <span className="text-sm">{formatRelativeTime(ticket.created_at)}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">Source</span>
                <Badge variant="outline">{ticket.source}</Badge>
              </div>
            </CardContent>
          </Card>

          {/* Requester */}
          {ticket.requester && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Requester</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="font-medium">{ticket.requester.full_name}</p>
                <p className="text-sm text-muted-foreground">{ticket.requester.email}</p>
              </CardContent>
            </Card>
          )}

          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {ticket.status !== 'resolved' && ticket.status !== 'closed' && (
                <Button 
                  variant="outline" 
                  className="w-full"
                  onClick={() => updateTicketStatus('resolved')}
                  disabled={updating}
                >
                  Mark as Resolved
                </Button>
              )}
              {ticket.status !== 'closed' && (
                <Button 
                  variant="outline" 
                  className="w-full"
                  onClick={() => updateTicketStatus('closed')}
                  disabled={updating}
                >
                  Close Ticket
                </Button>
              )}
              {ticket.status === 'closed' && (
                <Button 
                  variant="outline" 
                  className="w-full"
                  onClick={() => updateTicketStatus('open')}
                  disabled={updating}
                >
                  Reopen Ticket
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
