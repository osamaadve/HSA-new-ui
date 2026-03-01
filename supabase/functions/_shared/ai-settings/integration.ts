/**
 * AI Settings Integration for ai-chat-rag
 * Provides middleware-like functions to integrate AI settings into chat flow
 */

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  TenantAILimits,
  ChannelAISettings,
  ChannelType,
  ContextFeatureToggles,
  QuotaCheckResult,
  getEffectiveAISettings,
  incrementAIUsage,
  DEFAULT_AI_LIMITS,
  DEFAULT_CHANNEL_SETTINGS
} from './index.ts'

// =============================================================================
// Pre-Request Validation
// =============================================================================

export interface PreRequestValidation {
  valid: boolean
  error?: string
  statusCode?: number
  retryAfter?: number
  settings?: {
    limits: TenantAILimits
    channel: ChannelAISettings
    toggles: ContextFeatureToggles
  }
}

/**
 * Validate request before processing
 * Checks quotas, limits, and returns effective settings
 */
export async function validateAIRequest(
  supabase: SupabaseClient,
  tenantId: string,
  channelType: ChannelType = 'web',
  messageLength: number
): Promise<PreRequestValidation> {
  try {
    // Get effective settings
    const effective = await getEffectiveAISettings(supabase, tenantId, channelType)
    
    if (!effective) {
      // Fallback to defaults if settings not found
      console.warn(`AI settings not found for tenant ${tenantId}, using defaults`)
      return {
        valid: true,
        settings: {
          limits: DEFAULT_AI_LIMITS,
          channel: DEFAULT_CHANNEL_SETTINGS,
          toggles: buildToggles(DEFAULT_AI_LIMITS)
        }
      }
    }
    
    const { limits, channel, toggles, canSend, quotaInfo } = effective
    
    // Check if AI is enabled
    if (!limits.aiEnabled) {
      return {
        valid: false,
        error: 'AI is disabled for this tenant',
        statusCode: 403
      }
    }
    
    if (!channel.aiEnabled) {
      return {
        valid: false,
        error: `AI is disabled for ${channel.displayName} channel`,
        statusCode: 403
      }
    }
    
    // Check suspension
    if (limits.suspendedUntil) {
      const suspendedUntil = new Date(limits.suspendedUntil)
      if (suspendedUntil > new Date()) {
        return {
          valid: false,
          error: limits.suspensionReason || 'AI access is suspended',
          statusCode: 403
        }
      }
    }
    
    // Check quota
    if (!canSend) {
      const retryAfter = quotaInfo.reason?.includes('Daily') 
        ? getSecondsUntilMidnight() 
        : 3600 // 1 hour for monthly
      
      return {
        valid: false,
        error: quotaInfo.reason || 'Quota exceeded',
        statusCode: 429,
        retryAfter
      }
    }
    
    // Check message length
    const maxLength = Math.min(limits.maxInputMessageLength, channel.maxMessageLength)
    if (messageLength > maxLength) {
      return {
        valid: false,
        error: `Message too long (max ${maxLength} characters)`,
        statusCode: 400
      }
    }
    
    // Check if channel is allowed
    if (!limits.allowedChannels.includes(channelType)) {
      return {
        valid: false,
        error: `Channel ${channelType} is not enabled for your subscription`,
        statusCode: 403
      }
    }
    
    return {
      valid: true,
      settings: { limits, channel, toggles }
    }
    
  } catch (error) {
    console.error('Error validating AI request:', error)
    // On error, allow with defaults (fail-open for better UX)
    return {
      valid: true,
      settings: {
        limits: DEFAULT_AI_LIMITS,
        channel: DEFAULT_CHANNEL_SETTINGS,
        toggles: buildToggles(DEFAULT_AI_LIMITS)
      }
    }
  }
}

// =============================================================================
// Post-Request Usage Tracking
// =============================================================================

export interface UsageTrackingOptions {
  tokensUsed?: number
  isNewSession?: boolean
  ticketCreated?: boolean
  escalated?: boolean
}

/**
 * Track usage after successful AI response
 */
export async function trackAIUsage(
  supabase: SupabaseClient,
  tenantId: string,
  options: UsageTrackingOptions = {}
): Promise<void> {
  try {
    await incrementAIUsage(supabase, tenantId, {
      messages: 1,
      tokens: options.tokensUsed ?? 0,
      sessionStarted: options.isNewSession ?? false,
      ticketCreated: options.ticketCreated ?? false,
      escalated: options.escalated ?? false
    })
  } catch (error) {
    // Non-blocking - log but don't fail the request
    console.error('Error tracking AI usage:', error)
  }
}

// =============================================================================
// Settings Application Helpers
// =============================================================================

/**
 * Build context toggles from limits
 */
function buildToggles(limits: TenantAILimits): ContextFeatureToggles {
  return {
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
}

/**
 * Get AI provider config from settings
 */
export function getProviderConfig(limits: TenantAILimits): {
  primaryProvider: 'gemini' | 'groq'
  fallbackEnabled: boolean
  temperature: number
  maxTokens: number
} {
  return {
    primaryProvider: limits.primaryAiProvider,
    fallbackEnabled: limits.fallbackEnabled,
    temperature: limits.modelTemperature,
    maxTokens: limits.maxResponseTokens
  }
}

/**
 * Get channel-specific prompt additions
 */
export function getPromptCustomization(channel: ChannelAISettings): {
  customPromptAddition: string | null
  forbiddenTopics: string[]
  escalationKeywords: string[]
  responseStyle: string
  greeting: string | null
  greetingAr: string | null
} {
  return {
    customPromptAddition: channel.customPromptAddition,
    forbiddenTopics: channel.forbiddenTopics || [],
    escalationKeywords: channel.escalationKeywords || [],
    responseStyle: channel.responseStyle,
    greeting: channel.customGreeting || channel.defaultGreeting,
    greetingAr: channel.customGreetingAr || channel.defaultGreetingAr
  }
}

/**
 * Check if message contains escalation keywords
 */
export function checkEscalationKeywords(
  message: string,
  keywords: string[]
): boolean {
  if (!keywords.length) return false
  
  const lowerMessage = message.toLowerCase()
  return keywords.some(keyword => 
    lowerMessage.includes(keyword.toLowerCase())
  )
}

/**
 * Check if message touches forbidden topics
 */
export function checkForbiddenTopics(
  message: string,
  topics: string[]
): boolean {
  if (!topics.length) return false
  
  const lowerMessage = message.toLowerCase()
  return topics.some(topic => 
    lowerMessage.includes(topic.toLowerCase())
  )
}

// =============================================================================
// Utility Functions
// =============================================================================

function getSecondsUntilMidnight(): number {
  const now = new Date()
  const midnight = new Date(now)
  midnight.setHours(24, 0, 0, 0)
  return Math.floor((midnight.getTime() - now.getTime()) / 1000)
}

/**
 * Apply response delay if configured
 */
export async function applyResponseDelay(delayMs: number): Promise<void> {
  if (delayMs > 0 && delayMs <= 5000) {
    await new Promise(resolve => setTimeout(resolve, delayMs))
  }
}

/**
 * Get effective history limit from settings
 */
export function getHistoryLimit(limits: TenantAILimits): number {
  return limits.maxHistoryMessages
}

/**
 * Get effective context char limit from settings
 */
export function getContextCharLimit(limits: TenantAILimits): number {
  return limits.maxContextChars
}
