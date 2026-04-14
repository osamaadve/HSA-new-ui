// =====================================================
// AUDIT LOGGER UTILITY
// =====================================================
// Single, non-blocking fire-and-forget helper used
// by every mutating route to write to audit_logs.
// =====================================================

import type { NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'

// ─────────────────────────────────────────────────────────────────────────────
// Action codes — grouped by interface / domain
// ─────────────────────────────────────────────────────────────────────────────

export const AuditAction = {
  // Auth
  LOGIN_SUCCESS:               'LOGIN_SUCCESS',
  LOGIN_FAILED:                'LOGIN_FAILED',
  ACCOUNT_LOCKED_ATTEMPT:      'ACCOUNT_LOCKED_ATTEMPT',
  USER_LOGOUT:                 'USER_LOGOUT',
  SYSTEM_ADMIN_LOGIN:          'SYSTEM_ADMIN_LOGIN',
  SYSTEM_ADMIN_LOGOUT:         'SYSTEM_ADMIN_LOGOUT',
  TENANT_LOGIN_FAILED:         'TENANT_LOGIN_FAILED',
  OTP_VERIFICATION_FAILED:     'OTP_VERIFICATION_FAILED',
  PASSWORD_RESET_REQUEST:      'PASSWORD_RESET_REQUEST',
  PASSWORD_RESET_SUCCESS:      'PASSWORD_RESET_SUCCESS',
  EMAIL_VERIFIED:              'EMAIL_VERIFIED',

  // Access control failures
  ACCESS_DENIED:               'ACCESS_DENIED',
  UNAUTHORIZED_ACCESS_ATTEMPT: 'UNAUTHORIZED_ACCESS_ATTEMPT',
  PRIVILEGE_ESCALATION_ATTEMPT:'PRIVILEGE_ESCALATION_ATTEMPT',
  UNAUTHORIZED_OPERATION:      'UNAUTHORIZED_OPERATION',

  // Customer — tickets
  CUSTOMER_TICKET_CREATE:      'CUSTOMER_TICKET_CREATE',
  CUSTOMER_TICKET_UPDATE:      'CUSTOMER_TICKET_UPDATE',
  CUSTOMER_TICKET_REOPEN:      'CUSTOMER_TICKET_REOPEN',
  CUSTOMER_MESSAGE_SEND:       'CUSTOMER_MESSAGE_SEND',

  // Customer — profile
  CUSTOMER_PROFILE_UPDATE:     'CUSTOMER_PROFILE_UPDATE',
  CUSTOMER_AVATAR_UPLOAD:      'CUSTOMER_AVATAR_UPLOAD',

  // Customer — favorites
  CUSTOMER_FAVORITE_ADD:       'CUSTOMER_FAVORITE_ADD',
  CUSTOMER_FAVORITE_REMOVE:    'CUSTOMER_FAVORITE_REMOVE',

  // Agent — tickets
  AGENT_TICKET_CLAIM:          'AGENT_TICKET_CLAIM',
  AGENT_TICKET_RESPOND:        'AGENT_TICKET_RESPOND',
  AGENT_TICKET_STATUS_CHANGE:  'AGENT_TICKET_STATUS_CHANGE',
  AGENT_TICKET_ESCALATE:       'AGENT_TICKET_ESCALATE',
  AGENT_TICKET_REQUEST_REVIEW: 'AGENT_TICKET_REQUEST_REVIEW',
  AGENT_TICKET_TRANSFER:       'AGENT_TICKET_TRANSFER',
  AGENT_MESSAGE_EDIT:          'AGENT_MESSAGE_EDIT',
  AGENT_WHATSAPP_SEND:         'AGENT_WHATSAPP_SEND',
  AGENT_INVALID_OPERATION:     'AGENT_INVALID_OPERATION',

  // Manager — tickets
  MANAGER_TICKET_UPDATE:       'MANAGER_TICKET_UPDATE',
  MANAGER_TICKET_REASSIGN:     'MANAGER_TICKET_REASSIGN',
  MANAGER_SLA_OVERRIDE:        'MANAGER_SLA_OVERRIDE',
  MANAGER_ESCALATION_HANDLE:   'MANAGER_ESCALATION_HANDLE',

  // Manager — customers / team
  MANAGER_CUSTOMER_CREATE:     'MANAGER_CUSTOMER_CREATE',
  MANAGER_CUSTOMER_UPDATE:     'MANAGER_CUSTOMER_UPDATE',
  MANAGER_TEAM_UPDATE:         'MANAGER_TEAM_UPDATE',

  // Manager — catalog / settings
  MANAGER_CATEGORY_UPDATE:     'MANAGER_CATEGORY_UPDATE',
  MANAGER_PRIORITY_UPDATE:     'MANAGER_PRIORITY_UPDATE',
  MANAGER_SERVICE_UPDATE:      'MANAGER_SERVICE_UPDATE',
  MANAGER_KNOWLEDGE_UPDATE:    'MANAGER_KNOWLEDGE_UPDATE',
  MANAGER_TEMPLATE_UPDATE:     'MANAGER_TEMPLATE_UPDATE',
  MANAGER_WHATSAPP_TEMPLATE:   'MANAGER_WHATSAPP_TEMPLATE',
  MANAGER_COMPANY_UPDATE:      'MANAGER_COMPANY_UPDATE',

  // Manager — broadcasts / media / contacts
  MANAGER_BROADCAST_SEND:      'MANAGER_BROADCAST_SEND',
  MANAGER_MEDIA_UPLOAD:        'MANAGER_MEDIA_UPLOAD',
  MANAGER_MEDIA_DELETE:        'MANAGER_MEDIA_DELETE',
  MANAGER_CONTACT_UPDATE:      'MANAGER_CONTACT_UPDATE',

  // Admin — users
  ADMIN_USER_CREATE:           'ADMIN_USER_CREATE',
  ADMIN_USER_UPDATE:           'ADMIN_USER_UPDATE',
  ADMIN_USER_BULK_UPDATE:      'ADMIN_USER_BULK_UPDATE',
  ADMIN_USER_DEACTIVATE:       'ADMIN_USER_DEACTIVATE',
  ADMIN_PASSWORD_RESET:        'ADMIN_PASSWORD_RESET',
  ADMIN_GLOBAL_USER_UPDATE:    'ADMIN_GLOBAL_USER_UPDATE',

  // Admin — tickets
  ADMIN_TICKET_CREATE:         'ADMIN_TICKET_CREATE',
  ADMIN_TICKET_UPDATE:         'ADMIN_TICKET_UPDATE',
  ADMIN_TICKET_BULK_UPDATE:    'ADMIN_TICKET_BULK_UPDATE',
  ADMIN_TICKET_DELETE:         'ADMIN_TICKET_DELETE',
  ADMIN_TICKET_BULK_DELETE:    'ADMIN_TICKET_BULK_DELETE',

  // Admin — tenants
  ADMIN_TENANT_CREATE:         'ADMIN_TENANT_CREATE',
  ADMIN_TENANT_UPDATE:         'ADMIN_TENANT_UPDATE',
  ADMIN_TENANT_DELETE:         'ADMIN_TENANT_DELETE',

  // Admin — system
  ADMIN_SYSADMIN_MANAGE:       'ADMIN_SYSADMIN_MANAGE',
  ADMIN_PERMISSION_UPDATE:     'ADMIN_PERMISSION_UPDATE',
  ADMIN_ROLE_UPDATE:           'ADMIN_ROLE_UPDATE',
  ADMIN_AI_SETTINGS_UPDATE:    'ADMIN_AI_SETTINGS_UPDATE',
  ADMIN_BRANDING_UPDATE:       'ADMIN_BRANDING_UPDATE',
  ADMIN_TEMPLATE_UPDATE:       'ADMIN_TEMPLATE_UPDATE',

  // Uploads
  ATTACHMENT_UPLOAD:           'ATTACHMENT_UPLOAD',
  ATTACHMENT_DELETE:           'ATTACHMENT_DELETE', 
} as const

export type AuditActionType = typeof AuditAction[keyof typeof AuditAction]

export type AuditRole =
  | 'customer'
  | 'support_agent'
  | 'support_manager'
  | 'system_admin'

// ─────────────────────────────────────────────────────────────────────────────
// Parameter types
// ─────────────────────────────────────────────────────────────────────────────

export interface AuditEventParams {
  // Supabase client (already initialised in the route)
  supabase:    SupabaseClient
  tenantId?:   string | null
  userId?:     string | null
  action:      AuditActionType
  tableName?:  string
  recordId?:   string | null
  // Must include { role, status } at minimum; add before/after as needed
  changes:     Record<string, unknown>
  ipAddress?:  string
  userAgent?:  string
  // If provided, ip + ua are extracted automatically
  request?:    NextRequest
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function getIp(request: NextRequest): string {
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    '0.0.0.0'
  )
}

function getUa(request: NextRequest): string {
  return request.headers.get('user-agent') || 'Unknown'
}

// ─────────────────────────────────────────────────────────────────────────────
// Core function
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Write a single row to `audit_logs`.
 * Always non-blocking: errors are swallowed so they never affect the response.
 *
 * Usage (fire-and-forget):
 *   void logAuditEvent({ supabase, tenantId, userId, action: AuditAction.AGENT_TICKET_RESPOND,
 *     tableName: 'ticket_messages', recordId: message?.id,
 *     changes: { role: 'support_agent', status: 'success', is_internal: false },
 *     request })
 */
export async function logAuditEvent(params: AuditEventParams): Promise<void> {
  try {
    const {
      supabase, tenantId, userId, action,
      tableName, recordId, changes, request,
    } = params

    const ip = params.ipAddress ?? (request ? getIp(request) : undefined)
    const ua = params.userAgent ?? (request ? getUa(request) : undefined)

    await supabase.from('audit_logs').insert({
      tenant_id:  tenantId  || null,
      user_id:    userId    || null,
      action,
      table_name: tableName || null,
      record_id:  recordId  || null,
      changes,
      ip_address: ip        || null,
      user_agent: ua        || null,
    })
  } catch (err) {
    console.warn('[audit] Failed to write audit log:', err)
  }
}

/**
 * Convenience wrapper for failed / denied operations.
 * Pre-fills `changes.status = 'failed'`.
 */
export async function logFailedAttempt(
  params: Omit<AuditEventParams, 'changes'> & {
    changes: Omit<Record<string, unknown>, 'status'>
    errorMessage?: string
  }
): Promise<void> {
  return logAuditEvent({
    ...params,
    changes: {
      ...params.changes,
      status: 'failed',
      ...(params.errorMessage ? { error_message: params.errorMessage } : {}),
    },
  })
}
