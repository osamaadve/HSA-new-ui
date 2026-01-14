'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge, StatusBadge, PriorityBadge } from '@/components/ui/badge'
import { LiveMessageList, UserOnlineStatus } from '@/components/realtime'
import { useAuth, useToast } from '@/app/providers'
import api from '@/lib/api'
import { formatDateTime, formatRelativeTime } from '@/lib/utils'
import { EscalationHistory } from '@/components/tickets/escalation-history'
import { SLACountdown } from '@/components/shared/ticket-badges'
import { useBusinessHours } from '@/hooks/use-business-hours'

interface TicketDetails {
  id: string
  ticket_number: string
  subject: string
  description?: string
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
  source: string
  tags: string[]
  metadata?: Record<string, any>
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
    response_time_hours: number
  }
  category?: {
    id: string
    name: string
    description?: string
  }
  assignee?: {
    id: string
    full_name: string
    email: string
    avatar_url?: string
  }
  requester?: {
    id: string
    full_name: string
    email: string
    avatar_url?: string
  }
  team?: {
    id: string
    name: string
  }
}

interface TicketMessage {
  id: string
  ticket_id: string
  sender_id: string
  content: string
  is_internal: boolean
  created_at: string
  sender?: {
    id: string
    full_name: string
    email: string
    avatar_url?: string
    role?: string
  }
  attachments?: any[]
}

export default function TicketDetailPage() {
  const params = useParams()
  const router = useRouter()
  const { user } = useAuth()
  const { addToast } = useToast()

  const [ticket, setTicket] = useState<TicketDetails | null>(null)
  const [messages, setMessages] = useState<TicketMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [newMessage, setNewMessage] = useState('')
  const [messageType, setMessageType] = useState<'note' | 'reply'>('reply')
  const [isInternal, setIsInternal] = useState(false)
  const { businessHours } = useBusinessHours()

  const ticketId = params.id as string

  useEffect(() => {
    loadTicketDetails()
    loadMessages()
  }, [ticketId])

  const loadTicketDetails = async () => {
    try {
      // Use API route instead of direct Supabase call for tenant context
      const response = await fetch(`/api/manager/tickets/${ticketId}`)
      const result = await response.json()
      
      if (response.ok && result.data) {
        setTicket(result.data)
      } else {
        addToast({
          type: 'error',
          title: 'Ticket not found',
          description: result.error || 'The ticket you are looking for does not exist or you do not have access to it.'
        })
        router.push('/tickets')
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to load ticket',
        description: 'Please try again later'
      })
      router.push('/tickets')
    } finally {
      setLoading(false)
    }
  }

  const loadMessages = async () => {
    try {
      const response = await api.tickets.getMessages(ticketId)
      if (response.data) {
        // Sort messages chronologically (oldest first) to ensure correct display order
        const sortedMessages = [...response.data].sort(
          (a: TicketMessage, b: TicketMessage) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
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
      const updates: any = { status }

      // Set timestamps based on status
      if (status === 'in_progress' && !ticket.first_response_at) {
        updates.first_response_at = new Date().toISOString()
      }
      if (status === 'resolved' && !ticket.resolved_at) {
        updates.resolved_at = new Date().toISOString()
      }
      if (status === 'closed' && !ticket.closed_at) {
        updates.closed_at = new Date().toISOString()
      }

      const response = await api.tickets.update(ticketId, updates)
      if (response.data) {
        setTicket(response.data)
        addToast({
          type: 'success',
          title: 'Status updated',
          description: `Ticket status changed to ${status.replace('_', ' ')}`
        })
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to update status',
        description: 'Please try again'
      })
    } finally {
      setUpdating(false)
    }
  }

  const assignTicket = async (assigneeId?: string) => {
    if (!ticket) return

    try {
      setUpdating(true)
      const updates = {
        assignee_id: assigneeId || user?.id,
        status: ticket.status === 'open' ? 'in_progress' : ticket.status
      }

      const response = await api.tickets.update(ticketId, updates)
      if (response.data) {
        setTicket(response.data)
        addToast({
          type: 'success',
          title: 'Ticket assigned',
          description: assigneeId ? 'Ticket has been assigned' : 'Ticket assigned to you'
        })
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to assign ticket',
        description: 'Please try again'
      })
    } finally {
      setUpdating(false)
    }
  }

  const sendMessage = async () => {
    if (!newMessage.trim() || !ticket) return

    try {
      const messageData = {
        ticket_id: ticketId,
        message: newMessage.trim(),
        message_type: messageType,
        is_internal: isInternal,
        user_id: user?.id
      }

      const response = await api.tickets.addMessage(messageData)
      if (response.data) {
        // Add new message at the end (chronological order)
        setMessages(prev => [...prev, response.data])
        setNewMessage('')
        
        // Update first response time if this is the first agent response
        if (!ticket.first_response_at && user?.role !== 'customer' && !isInternal) {
          await api.tickets.update(ticketId, {
            first_response_at: new Date().toISOString()
          })
        }

        addToast({
          type: 'success',
          title: 'Message sent',
          description: isInternal ? 'Internal note added' : 'Response sent to customer'
        })
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to send message',
        description: 'Please try again'
      })
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto py-8">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p>Loading ticket details...</p>
        </div>
      </div>
    )
  }

  if (!ticket) {
    return (
      <div className="container mx-auto py-8">
        <Card>
          <CardContent className="flex items-center justify-center py-16">
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-2">Ticket Not Found</h2>
              <p className="text-muted-foreground mb-4">The ticket you are looking for does not exist.</p>
              <Button onClick={() => router.push('/tickets')}>
                Back to Tickets
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const canUpdateTicket = user?.role !== 'customer'
  const canAssign = ['system_admin', 'support_manager'].includes(user?.role || '')

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Button
            variant="ghost"
            onClick={() => router.push('/tickets')}
            className="flex items-center space-x-2"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            <span>Back to Tickets</span>
          </Button>
          
          <div>
            <h1 className="text-2xl font-bold">{ticket.ticket_number}</h1>
            <p className="text-muted-foreground">{ticket.subject}</p>
          </div>
        </div>

        {canUpdateTicket && (
          <div className="flex items-center space-x-2">
            {!ticket.assignee && (
              <Button
                onClick={() => assignTicket()}
                disabled={updating}
                variant="outline"
              >
                Assign to Me
              </Button>
            )}
            
            <select
              value={ticket.status}
              onChange={(e) => updateTicketStatus(e.target.value)}
              disabled={updating}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="pending">Pending</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Ticket Details */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Ticket Details</CardTitle>
                <div className="flex items-center space-x-2">
                  <StatusBadge status={ticket.status as any} />
                  <PriorityBadge priority={ticket.priority?.name as any} />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-lg mb-2">{ticket.subject}</h3>
                  {ticket.description && (
                    <div className="prose max-w-none">
                      <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                        {ticket.description}
                      </p>
                    </div>
                  )}
                </div>

                {ticket.tags && ticket.tags.length > 0 && (
                  <div>
                    <label className="text-sm font-medium text-muted-foreground">Tags</label>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {ticket.tags.map((tag) => (
                        <Badge key={tag} variant="outline" size="sm">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Messages */}
          <Card>
            <CardHeader>
              <CardTitle>Conversation</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <LiveMessageList
                ticketId={ticketId}
                initialMessages={messages}
                onNewMessage={(message) => {
                  // Play notification sound for new messages
                  if (message.user.id !== user?.id) {
                    try {
                      const audio = new Audio('/sounds/message.mp3')
                      audio.volume = 0.3
                      audio.play().catch(() => {})
                    } catch (error) {}
                  }
                }}
              >
                {(liveMessages, isLoading, error) => (
                  <div className="space-y-0 max-h-96 overflow-y-auto">
                    {error && (
                      <div className="p-4 bg-red-50 text-red-700 text-sm">
                        Real-time updates failed: {error}
                      </div>
                    )}
                    
                    {liveMessages.length === 0 ? (
                      <div className="p-8 text-center text-muted-foreground">
                        No messages yet. Be the first to respond!
                      </div>
                    ) : (
                      liveMessages.map((message) => (
                        <div
                          key={message.id}
                          className={`p-4 border-b ${
                            message.is_internal ? 'bg-yellow-50 dark:bg-yellow-950/10' : 'bg-white dark:bg-gray-900'
                          }`}
                        >
                          <div className="flex items-start space-x-3">
                            {message.user.avatar_url ? (
                              <img
                                src={message.user.avatar_url}
                                alt={message.user.name}
                                className="h-8 w-8 rounded-full"
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm">
                                {message.user.name.charAt(0)}
                              </div>
                            )}
                            
                            <div className="flex-1">
                              <div className="flex items-center space-x-2 mb-2">
                                <span className="font-medium">{message.user.name}</span>
                                <Badge variant="outline" size="sm">
                                  {message.user.role.replace('_', ' ')}
                                </Badge>
                                {message.is_internal && (
                                  <Badge variant="warning" size="sm">Internal</Badge>
                                )}
                                <UserOnlineStatus userId={message.user.id} />
                                <span className="text-xs text-muted-foreground">
                                  {formatRelativeTime(message.created_at)}
                                </span>
                              </div>
                              
                              <div className="prose max-w-none">
                                <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap">
                                  {message.message}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </LiveMessageList>
            </CardContent>
          </Card>

          {/* Message Composer */}
          {canUpdateTicket && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Add Response</CardTitle>
                  <div className="flex items-center space-x-4">
                    <label className="flex items-center space-x-2 text-sm">
                      <input
                        type="checkbox"
                        checked={isInternal}
                        onChange={(e) => setIsInternal(e.target.checked)}
                      />
                      <span>Internal Note</span>
                    </label>
                    
                    <select
                      value={messageType}
                      onChange={(e) => setMessageType(e.target.value as 'note' | 'reply')}
                      className="px-2 py-1 border border-input rounded text-sm"
                    >
                      <option value="reply">Reply</option>
                      <option value="note">Note</option>
                    </select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <textarea
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder={isInternal ? "Add an internal note..." : "Type your response..."}
                    className="w-full min-h-24 px-3 py-2 border border-input rounded-md resize-none"
                    rows={4}
                  />
                  
                  <div className="flex items-center justify-end space-x-2">
                    <Button
                      variant="outline"
                      onClick={() => setNewMessage('')}
                      disabled={!newMessage.trim()}
                    >
                      Clear
                    </Button>
                    <Button
                      onClick={sendMessage}
                      disabled={!newMessage.trim()}
                    >
                      {isInternal ? 'Add Note' : 'Send Response'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Customer Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Requester</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center space-x-3">
                {ticket.requester?.avatar_url ? (
                  <img
                    src={ticket.requester.avatar_url}
                    alt={ticket.requester.full_name}
                    className="h-10 w-10 rounded-full"
                  />
                ) : (
                  <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground">
                    {ticket.requester?.full_name?.charAt(0) || '?'}
                  </div>
                )}
                <div>
                  <p className="font-medium">{ticket.requester?.full_name}</p>
                  <p className="text-sm text-muted-foreground">{ticket.requester?.email}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Assignment */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Assignment</CardTitle>
            </CardHeader>
            <CardContent>
              {ticket.assignee ? (
                <div className="flex items-center space-x-3">
                  {ticket.assignee.avatar_url ? (
                    <img
                      src={ticket.assignee.avatar_url}
                      alt={ticket.assignee.full_name}
                      className="h-8 w-8 rounded-full"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground text-sm">
                      {ticket.assignee.full_name?.charAt(0) || '?'}
                    </div>
                  )}
                  <div>
                    <p className="font-medium">{ticket.assignee.full_name}</p>
                    <div className="flex items-center space-x-2">
                      <UserOnlineStatus userId={ticket.assignee.id} showLastSeen />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-center py-4">
                  <p className="text-muted-foreground mb-2">Unassigned</p>
                  {canAssign && (
                    <Button size="sm" onClick={() => assignTicket()}>
                      Assign to Me
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Ticket Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Information</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Priority:</span>
                  <PriorityBadge priority={ticket.priority?.name as any} />
                </div>
                
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Category:</span>
                  <Badge variant="outline" size="sm">
                    {ticket.category?.name || 'Uncategorized'}
                  </Badge>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Source:</span>
                  <Badge variant="secondary" size="sm">
                    {ticket.source}
                  </Badge>
                </div>
                
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Created:</span>
                  <span>{formatDateTime(ticket.created_at)}</span>
                </div>
                
                {ticket.sla_deadline && (
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground">SLA:</span>
                    <SLACountdown
                      deadline={ticket.sla_deadline}
                      isBreached={new Date(ticket.sla_deadline) < new Date()}
                      businessHours={businessHours}
                    />
                  </div>
                )}

                {ticket.sla_status && (
                  <div className="p-3 rounded-md bg-gray-50 dark:bg-gray-800">
                    <div className="flex justify-between items-center">
                      <span className="text-muted-foreground">SLA Status:</span>
                      <Badge 
                        variant={ticket.sla_status.is_breached ? 'destructive' : 'success'}
                        size="sm"
                      >
                        {ticket.sla_status.status}
                      </Badge>
                    </div>
                    {!ticket.sla_status.is_breached && (
                      <p className="text-xs text-muted-foreground mt-1">
                        {Math.floor(ticket.sla_status.time_remaining_minutes / 60)}h {ticket.sla_status.time_remaining_minutes % 60}m remaining
                      </p>
                    )}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Escalation History */}
          <EscalationHistory ticketId={ticketId} />
        </div>
      </div>
    </div>
  )
}
