/**
 * Unified AI Context System
 * Platform-specific context interfaces for AI chat
 * 
 * @module ai-context
 * @version 1.0.0
 */

import { 
  ChannelType, 
  AuthStatus, 
  getChannelConfig 
} from './channel-types.ts'

// ============================================================
// CUSTOMER INFO (Common across platforms)
// ============================================================

export interface CustomerInfo {
  id?: string
  name?: string
  email?: string
  phone?: string
  preferredLanguage?: 'ar' | 'en'
}

export interface RecentTicket {
  ticketId: string
  ticketNumber: string
  subject: string
  status: string
  categoryName?: string
  createdAt: string
}

// ============================================================
// BASE AI CONTEXT (Common to all platforms)
// ============================================================

export interface BaseAIContext {
  // Channel identification
  channel: ChannelType
  isInternal: boolean
  
  // Session info
  sessionId: string
  isNewSession: boolean
  sessionStartedAt?: string
  
  // Authentication
  authStatus: AuthStatus
  
  // Customer info (if available)
  customer?: CustomerInfo
  
  // Conversation context
  messageCount: number
  lastActivityAt?: string
  
  // Tenant customization
  greeting?: string
  businessName?: string
  
  // Recent activity
  recentTickets?: RecentTicket[]
}

// ============================================================
// PLATFORM-SPECIFIC CONTEXT EXTENSIONS
// ============================================================

/**
 * Web Portal Context
 * For internal admin/customer portal users
 */
export interface WebContext extends BaseAIContext {
  channel: 'web'
  userRole?: 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
  currentTicketId?: string
  viewingKnowledgeBase?: boolean
  browserInfo?: {
    userAgent?: string
    language?: string
  }
}

/**
 * WhatsApp Context
 * For WhatsApp Business API users
 */
export interface WhatsAppContext extends BaseAIContext {
  channel: 'whatsapp'
  phoneNumber: string
  rawChatId?: string  // For NOWEB @lid format
  contactId: string
  providerType?: 'waha' | 'meta_cloud' | 'twilio'
}

/**
 * Messenger Context
 * For Facebook Messenger users
 */
export interface MessengerContext extends BaseAIContext {
  channel: 'messenger'
  psid: string  // Page-Scoped User ID
  pageId: string
  contactId: string
  sourceType?: 'dm' | 'comment' | 'postback'
  pageName?: string
}

/**
 * Instagram Context
 * For Instagram DM users
 */
export interface InstagramContext extends BaseAIContext {
  channel: 'instagram'
  igsid: string  // Instagram-Scoped User ID
  accountId: string
  contactId: string
  sourceType?: 'dm' | 'story_reply' | 'story_mention' | 'comment'
  useHumanAgentTag?: boolean  // For 7-day messaging window
  username?: string
}

/**
 * Telegram Context
 * For Telegram Bot users
 */
export interface TelegramContext extends BaseAIContext {
  channel: 'telegram'
  chatId: string
  username?: string
  contactId: string
  sourceType?: 'message' | 'command' | 'callback_query'
  chatType?: 'private' | 'group' | 'supergroup'
}

/**
 * TikTok Context
 * For TikTok Business users
 */
export interface TikTokContext extends BaseAIContext {
  channel: 'tiktok'
  openId: string
  unionId?: string
  username?: string
  contactId: string
  sourceType?: 'comment' | 'dm'
  videoId?: string  // If responding to video comment
}

// ============================================================
// UNION TYPE - Use this for function parameters
// ============================================================

export type AIContext = 
  | WebContext 
  | WhatsAppContext 
  | MessengerContext 
  | InstagramContext 
  | TelegramContext 
  | TikTokContext

// ============================================================
// CONTEXT BUILDER FUNCTIONS
// ============================================================

/**
 * Create base context with defaults
 */
export function createBaseContext(
  channel: ChannelType,
  sessionId: string,
  authStatus: AuthStatus
): BaseAIContext {
  const config = getChannelConfig(channel)
  
  return {
    channel,
    isInternal: config.category === 'internal',
    sessionId,
    isNewSession: false,
    authStatus,
    messageCount: 0
  }
}

/**
 * Create Web context
 */
export function createWebContext(
  sessionId: string,
  authStatus: AuthStatus,
  options?: Partial<Omit<WebContext, 'channel'>>
): WebContext {
  const base = createBaseContext('web', sessionId, authStatus)
  
  return {
    ...base,
    channel: 'web',
    ...options
  }
}

/**
 * Create WhatsApp context
 */
export function createWhatsAppContext(
  sessionId: string,
  authStatus: AuthStatus,
  phoneNumber: string,
  contactId: string,
  options?: Partial<Omit<WhatsAppContext, 'channel' | 'phoneNumber' | 'contactId'>>
): WhatsAppContext {
  const base = createBaseContext('whatsapp', sessionId, authStatus)
  
  return {
    ...base,
    channel: 'whatsapp',
    phoneNumber,
    contactId,
    ...options
  }
}

/**
 * Create Messenger context
 */
export function createMessengerContext(
  sessionId: string,
  authStatus: AuthStatus,
  psid: string,
  pageId: string,
  contactId: string,
  options?: Partial<Omit<MessengerContext, 'channel' | 'psid' | 'pageId' | 'contactId'>>
): MessengerContext {
  const base = createBaseContext('messenger', sessionId, authStatus)
  
  return {
    ...base,
    channel: 'messenger',
    psid,
    pageId,
    contactId,
    ...options
  }
}

/**
 * Create Instagram context
 */
export function createInstagramContext(
  sessionId: string,
  authStatus: AuthStatus,
  igsid: string,
  accountId: string,
  contactId: string,
  options?: Partial<Omit<InstagramContext, 'channel' | 'igsid' | 'accountId' | 'contactId'>>
): InstagramContext {
  const base = createBaseContext('instagram', sessionId, authStatus)
  
  return {
    ...base,
    channel: 'instagram',
    igsid,
    accountId,
    contactId,
    ...options
  }
}

/**
 * Create Telegram context
 */
export function createTelegramContext(
  sessionId: string,
  authStatus: AuthStatus,
  chatId: string,
  contactId: string,
  options?: Partial<Omit<TelegramContext, 'channel' | 'chatId' | 'contactId'>>
): TelegramContext {
  const base = createBaseContext('telegram', sessionId, authStatus)
  
  return {
    ...base,
    channel: 'telegram',
    chatId,
    contactId,
    ...options
  }
}

/**
 * Create TikTok context
 */
export function createTikTokContext(
  sessionId: string,
  authStatus: AuthStatus,
  openId: string,
  contactId: string,
  options?: Partial<Omit<TikTokContext, 'channel' | 'openId' | 'contactId'>>
): TikTokContext {
  const base = createBaseContext('tiktok', sessionId, authStatus)
  
  return {
    ...base,
    channel: 'tiktok',
    openId,
    contactId,
    ...options
  }
}

// ============================================================
// TYPE GUARDS
// ============================================================

export function isWebContext(ctx: AIContext): ctx is WebContext {
  return ctx.channel === 'web'
}

export function isWhatsAppContext(ctx: AIContext): ctx is WhatsAppContext {
  return ctx.channel === 'whatsapp'
}

export function isMessengerContext(ctx: AIContext): ctx is MessengerContext {
  return ctx.channel === 'messenger'
}

export function isInstagramContext(ctx: AIContext): ctx is InstagramContext {
  return ctx.channel === 'instagram'
}

export function isTelegramContext(ctx: AIContext): ctx is TelegramContext {
  return ctx.channel === 'telegram'
}

export function isTikTokContext(ctx: AIContext): ctx is TikTokContext {
  return ctx.channel === 'tiktok'
}

// ============================================================
// CONTEXT UTILITIES
// ============================================================

/**
 * Get customer identifier based on platform
 */
export function getCustomerIdentifier(ctx: AIContext): string {
  switch (ctx.channel) {
    case 'web':
      return ctx.customer?.id || ctx.sessionId
    case 'whatsapp':
      return ctx.phoneNumber
    case 'messenger':
      return ctx.psid
    case 'instagram':
      return ctx.igsid
    case 'telegram':
      return ctx.chatId
    case 'tiktok':
      return ctx.openId
  }
  // Exhaustive check - should never reach here
  const _exhaustiveCheck: never = ctx
  return _exhaustiveCheck
}

/**
 * Get contact ID for database operations
 */
export function getContactId(ctx: AIContext): string | undefined {
  if ('contactId' in ctx) {
    return ctx.contactId
  }
  return undefined
}

/**
 * Check if context is from social media platform
 */
export function isSocialMediaContext(ctx: AIContext): boolean {
  return !ctx.isInternal
}

/**
 * Get display name for context (for logging/debugging)
 */
export function getContextDisplayName(ctx: AIContext): string {
  const channel = ctx.channel.toUpperCase()
  const auth = ctx.authStatus
  const customer = ctx.customer?.name || 'Unknown'
  return `[${channel}] ${customer} (${auth})`
}
