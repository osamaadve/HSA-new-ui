/**
 * AI Settings Helper
 * Fetch and manage AI settings from database in Edge Functions
 */

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import type { 
  TenantAILimits, 
  ChannelAISettings, 
  QuotaCheckResult,
  ChannelType,
  ContextFeatureToggles,
  toContextToggles 
} from './types.ts'

// Re-export types
export * from './types.ts'

// =============================================================================
// Cache for AI Settings (reduces DB calls)
// =============================================================================

interface CachedSettings<T> {
  data: T
  timestamp: number
}

const LIMITS_CACHE = new Map<string, CachedSettings<TenantAILimits>>()
const CHANNEL_CACHE = new Map<string, CachedSettings<ChannelAISettings>>()
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

function getCacheKey(tenantId: string, channelType?: string): string {
  return channelType ? `${tenantId}:${channelType}` : tenantId
}

function isCacheValid<T>(cached: CachedSettings<T> | undefined): boolean {
  if (!cached) return false
  return Date.now() - cached.timestamp < CACHE_TTL_MS
}

// =============================================================================
// Get Tenant AI Limits
// =============================================================================

export async function getTenantAILimits(
  supabase: SupabaseClient,
  tenantId: string,
  skipCache = false
): Promise<TenantAILimits | null> {
  const cacheKey = getCacheKey(tenantId)
  
  // Check cache
  if (!skipCache) {
    const cached = LIMITS_CACHE.get(cacheKey)
    if (isCacheValid(cached)) {
      return cached!.data
    }
  }
  
  // Fetch from database
  const { data, error } = await supabase.rpc('get_tenant_ai_limits', {
    p_tenant_id: tenantId
  })
  
  if (error) {
    console.error('Error fetching tenant AI limits:', error)
    return null
  }
  
  if (!data) {
    return null
  }
  
  // Cache and return
  const limits = data as TenantAILimits
  LIMITS_CACHE.set(cacheKey, { data: limits, timestamp: Date.now() })
  
  return limits
}

// =============================================================================
// Get Channel AI Settings
// =============================================================================

export async function getChannelAISettings(
  supabase: SupabaseClient,
  tenantId: string,
  channelType: ChannelType,
  skipCache = false
): Promise<ChannelAISettings | null> {
  const cacheKey = getCacheKey(tenantId, channelType)
  
  // Check cache
  if (!skipCache) {
    const cached = CHANNEL_CACHE.get(cacheKey)
    if (isCacheValid(cached)) {
      return cached!.data
    }
  }
  
  // Fetch from database
  const { data, error } = await supabase.rpc('get_ai_channel_settings', {
    p_tenant_id: tenantId,
    p_channel_type: channelType
  })
  
  if (error) {
    console.error('Error fetching channel AI settings:', error)
    return null
  }
  
  if (!data) {
    return null
  }
  
  // Cache and return
  const settings = data as ChannelAISettings
  CHANNEL_CACHE.set(cacheKey, { data: settings, timestamp: Date.now() })
  
  return settings
}

// =============================================================================
// Check AI Quota
// =============================================================================

export async function checkAIQuota(
  supabase: SupabaseClient,
  tenantId: string
): Promise<QuotaCheckResult> {
  const { data, error } = await supabase.rpc('check_ai_quota', {
    p_tenant_id: tenantId
  })
  
  if (error) {
    console.error('Error checking AI quota:', error)
    return { canSend: false, reason: 'Error checking quota' }
  }
  
  return data as QuotaCheckResult
}

// =============================================================================
// Increment AI Usage
// =============================================================================

export async function incrementAIUsage(
  supabase: SupabaseClient,
  tenantId: string,
  options: {
    messages?: number
    tokens?: number
    sessionStarted?: boolean
    ticketCreated?: boolean
    escalated?: boolean
  } = {}
): Promise<boolean> {
  const { data, error } = await supabase.rpc('increment_ai_usage', {
    p_tenant_id: tenantId,
    p_messages: options.messages ?? 1,
    p_tokens: options.tokens ?? 0,
    p_session_started: options.sessionStarted ?? false,
    p_ticket_created: options.ticketCreated ?? false,
    p_escalated: options.escalated ?? false
  })
  
  if (error) {
    console.error('Error incrementing AI usage:', error)
    return false
  }
  
  // Invalidate cache after usage update
  LIMITS_CACHE.delete(getCacheKey(tenantId))
  
  return data?.success ?? false
}

// =============================================================================
// Get Effective Settings for AI Chat
// =============================================================================

export interface EffectiveAISettings {
  limits: TenantAILimits
  channel: ChannelAISettings
  toggles: ContextFeatureToggles
  canSend: boolean
  quotaInfo: QuotaCheckResult
}

export async function getEffectiveAISettings(
  supabase: SupabaseClient,
  tenantId: string,
  channelType: ChannelType = 'web'
): Promise<EffectiveAISettings | null> {
  // Fetch all settings in parallel
  const [limits, channel, quotaInfo] = await Promise.all([
    getTenantAILimits(supabase, tenantId),
    getChannelAISettings(supabase, tenantId, channelType),
    checkAIQuota(supabase, tenantId)
  ])
  
  if (!limits || !channel) {
    console.warn(`Could not fetch AI settings for tenant ${tenantId}, channel ${channelType}`)
    return null
  }
  
  // Check if AI is enabled for this tenant AND channel
  const canSend = quotaInfo.canSend && limits.aiEnabled && channel.aiEnabled
  
  // Build context toggles from limits
  const toggles: ContextFeatureToggles = {
    enableConversationState: limits.enableConversationState,
    enableMultiProblemDetection: limits.enableMultiProblemDetection,
    enableProblemRefinement: limits.enableProblemRefinement,
    enableEntityExtraction: limits.enableEntityExtraction,
    enableIntentClassification: limits.enableIntentClassification,
    enableFewShotLearning: limits.enableFewShotLearning,
    enableSmartContext: limits.enableSmartContext,
    enableDuplicateDetection: limits.enableDuplicateDetection,
    enableStructuredOutput: limits.enableStructuredOutput,
    enableCivilServices: limits.enableCivilServices,
    enableConversationSummary: limits.enableConversationSummary,
    enableCustomerProfile: limits.enableCustomerProfile,
    enableBusinessHoursContext: limits.enableBusinessHoursContext,
  }
  
  return {
    limits,
    channel,
    toggles,
    canSend,
    quotaInfo
  }
}

// =============================================================================
// Clear Cache (for testing or forced refresh)
// =============================================================================

export function clearAISettingsCache(tenantId?: string): void {
  if (tenantId) {
    // Clear specific tenant
    for (const key of LIMITS_CACHE.keys()) {
      if (key.startsWith(tenantId)) {
        LIMITS_CACHE.delete(key)
      }
    }
    for (const key of CHANNEL_CACHE.keys()) {
      if (key.startsWith(tenantId)) {
        CHANNEL_CACHE.delete(key)
      }
    }
  } else {
    // Clear all
    LIMITS_CACHE.clear()
    CHANNEL_CACHE.clear()
  }
}

// =============================================================================
// Default Settings (fallback if DB unavailable)
// =============================================================================

export const DEFAULT_AI_LIMITS: TenantAILimits = {
  subscriptionTier: 'basic',
  messagesPerDay: 200,
  messagesPerMonth: 5000,
  aiTokensPerMonth: 500000,
  messagesPerMinute: 5,
  messagesPerHour: 60,
  cooldownAfterLimitSeconds: 60,
  contactMessagesPerDay: 30,
  primaryAiProvider: 'groq',
  fallbackEnabled: true,
  modelTemperature: 0.7,
  maxResponseTokens: 1024,
  maxInputMessageLength: 5000,
  maxHistoryMessages: 20,
  maxContextChars: 32000,
  maxMessagesPerSession: 100,
  enableConversationState: true,
  enableMultiProblemDetection: false,
  enableProblemRefinement: true,
  enableEntityExtraction: true,
  enableIntentClassification: true,
  enableFewShotLearning: false,
  enableSmartContext: false,
  enableDuplicateDetection: true,
  enableStructuredOutput: true,
  enableCivilServices: false,
  enableConversationSummary: true,
  enableCustomerProfile: true,
  enableBusinessHoursContext: true,
  enableKnowledgeBase: true,
  enableTicketCreation: true,
  enableHumanHandoff: true,
  allowedChannels: ['web', 'whatsapp'],
  maxChannels: 2,
  contentFilterLevel: 'standard',
  autoEscalateAfterTurns: 10,
  escalateOnNegativeSentiment: false,
  aiEnabled: true,
  suspendedUntil: null,
  suspensionReason: null,
  usage: {
    messagesToday: 0,
    messagesThisMonth: 0,
    tokensThisMonth: 0,
    lastDailyReset: new Date().toISOString(),
    lastMonthlyReset: new Date().toISOString(),
    totalMessagesAllTime: 0,
    totalTokensAllTime: 0,
    totalSessionsAllTime: 0,
    totalTicketsCreated: 0,
    totalEscalations: 0
  }
}

export const DEFAULT_CHANNEL_SETTINGS: ChannelAISettings = {
  channelType: 'web',
  displayName: 'Web Portal',
  displayNameAr: 'البوابة الإلكترونية',
  category: 'internal',
  maxMessageLength: 10000,
  supportsRichText: true,
  supportsMarkdown: true,
  supportsMedia: true,
  supportsButtons: true,
  supportsQuickReplies: true,
  responseStyle: 'detailed',
  emojiFrequency: 'none',
  useEmojis: false,
  defaultGreeting: 'Hello! How can I help you today?',
  defaultGreetingAr: 'مرحباً! كيف يمكنني مساعدتك اليوم؟',
  customGreeting: null,
  customGreetingAr: null,
  customPromptAddition: null,
  forbiddenTopics: [],
  escalationKeywords: [],
  personalityTraits: {},
  autoTicketCreation: true,
  requireNameBeforeTicket: false,
  sendSatisfactionSurvey: false,
  sessionTimeoutMinutes: 60,
  responseDelayMs: 0,
  rateLimitOverride: null,
  aiEnabled: true,
  kbSearchEnabled: true,
  ticketFlowEnabled: true,
  humanHandoffEnabled: true,
  features: {}
}
