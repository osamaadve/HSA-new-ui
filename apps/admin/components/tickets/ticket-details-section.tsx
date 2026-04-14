'use client'

import { 
  Calendar, 
  Clock, 
  User, 
  Tag, 
  AlertTriangle, 
  FileText,
  History,
  Users
} from 'lucide-react'
import { CollapsibleSection } from './collapsible-section'

interface TicketDetail {
  id: string
  ticket_number: string
  subject: string
  description: string
  status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'solved' | 'closed'
  priority: { id: string; name: string; color: string; level: number; resolution_time_hours?: number } | null
  category: { id: string; name: string } | null
  requester: { id: string; full_name: string; email: string; avatar_url?: string } | null
  assignee?: { id: string; full_name: string; email?: string } | null
  team_id?: string
  sla_deadline: string | null
  response_due_at?: string | null
  resolution_due_at?: string | null
  first_response_at?: string | null
  resolved_at?: string | null
  is_breached: boolean
  created_at: string
  updated_at: string
  chat_session_id?: string | null
}

interface TicketDetailsSectionProps {
  ticket: TicketDetail
}

export function TicketDetailsSection({ ticket }: TicketDetailsSectionProps) {
  // Helper function to check if a section has content
  const hasBasicInfo = ticket.ticket_number || ticket.created_at || ticket.updated_at || ticket.assignee
  const hasSLAInfo = ticket.sla_deadline || ticket.response_due_at || ticket.resolution_due_at || ticket.priority?.resolution_time_hours
  const hasMetadata = ticket.category || ticket.priority || ticket.team_id
  const hasTimestamps = ticket.first_response_at || ticket.resolved_at

  return (
    <div className="space-y-3">
      {/* Basic Information - Always visible if has content */}
      <CollapsibleSection
        title="معلومات أساسية"
        icon={<FileText className="h-4 w-4" />}
        defaultExpanded={true}
        isEmpty={!hasBasicInfo}
      >
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">رقم التذكرة</span>
            <span className="font-mono">#{ticket.ticket_number}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">تاريخ الإنشاء</span>
            <span>{new Date(ticket.created_at).toLocaleDateString('ar-SA')}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">آخر تحديث</span>
            <span>{new Date(ticket.updated_at).toLocaleDateString('ar-SA')}</span>
          </div>
          {ticket.assignee && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">المُسند إليه</span>
              <span>{ticket.assignee.full_name}</span>
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* SLA Information - Collapsible */}
      <CollapsibleSection
        title="معلومات SLA"
        icon={<Clock className="h-4 w-4" />}
        defaultExpanded={false}
        isEmpty={!hasSLAInfo}
      >
        <div className="space-y-2 text-sm">
          {ticket.priority?.resolution_time_hours && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">وقت الحل المطلوب</span>
              <span>{ticket.priority.resolution_time_hours} ساعة</span>
            </div>
          )}
          {ticket.sla_deadline && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">موعد SLA</span>
              <span className={ticket.is_breached ? 'text-destructive' : ''}>
                {new Date(ticket.sla_deadline).toLocaleString('ar-SA')}
              </span>
            </div>
          )}
          {ticket.response_due_at && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">موعد الرد</span>
              <span>{new Date(ticket.response_due_at).toLocaleString('ar-SA')}</span>
            </div>
          )}
          {ticket.resolution_due_at && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">موعد الحل</span>
              <span>{new Date(ticket.resolution_due_at).toLocaleString('ar-SA')}</span>
            </div>
          )}
          {ticket.is_breached && (
            <div className="flex items-center gap-2 p-2 bg-destructive/10 text-destructive rounded-md">
              <AlertTriangle className="h-4 w-4" />
              <span className="text-xs">تم تجاوز SLA</span>
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* Metadata - Collapsible */}
      <CollapsibleSection
        title="التصنيف والأولوية"
        icon={<Tag className="h-4 w-4" />}
        defaultExpanded={false}
        isEmpty={!hasMetadata}
      >
        <div className="space-y-2 text-sm">
          {ticket.category && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">التصنيف</span>
              <span>{ticket.category.name}</span>
            </div>
          )}
          {ticket.priority && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">الأولوية</span>
              <span 
                className="px-2 py-1 rounded-md text-xs font-medium"
                style={{ 
                  backgroundColor: `${ticket.priority.color}20`,
                  color: ticket.priority.color 
                }}
              >
                {ticket.priority.name}
              </span>
            </div>
          )}
          {ticket.team_id && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">الفريق</span>
              <span>{ticket.team_id}</span>
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* Timeline Information - Collapsible */}
      <CollapsibleSection
        title="الجدول الزمني"
        icon={<History className="h-4 w-4" />}
        defaultExpanded={false}
        isEmpty={!hasTimestamps}
      >
        <div className="space-y-2 text-sm">
          {ticket.first_response_at && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">أول رد</span>
              <span>{new Date(ticket.first_response_at).toLocaleString('ar-SA')}</span>
            </div>
          )}
          {ticket.resolved_at && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">تاريخ الحل</span>
              <span>{new Date(ticket.resolved_at).toLocaleString('ar-SA')}</span>
            </div>
          )}
        </div>
      </CollapsibleSection>
    </div>
  )
}