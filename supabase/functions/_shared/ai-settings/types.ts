/**
 * AI Settings Types
 * Shared types for AI platform customization and limitations
 * 
 * Note: Some types (ChannelType, ResponseStyle, EmojiFrequency) are duplicated
 * from channel-types.ts for isolation. They must be kept in sync.
 */

// =============================================================================
// Subscription Tier Types
// =============================================================================

export type SubscriptionTier = string

export type AIProvider = 'gemini' | 'groq'

export type ContentFilterLevel = 'off' | 'standard' | 'strict'

export type ResponseStyle = 'concise' | 'detailed' | 'adaptive'

export type EmojiFrequency = 'none' | 'minimal' | 'moderate' | 'frequent'

export type ChannelType = 'web' | 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'tiktok'

// =============================================================================
// Tenant AI Limits (Global per-tenant settings)
// =============================================================================

export interface TenantAILimits {
  // Subscription info
  subscriptionTier: SubscriptionTier
  
  // Usage Quotas (null = unlimited)
  messagesPerDay: number | null
  messagesPerMonth: number | null
  aiTokensPerMonth: number | null
  
  // Rate Limiting
  messagesPerMinute: number
  messagesPerHour: number
  cooldownAfterLimitSeconds: number
  contactMessagesPerDay: number
  
  // AI Model Settings
  primaryAiProvider: AIProvider
  fallbackEnabled: boolean
  modelTemperature: number
  maxResponseTokens: number
  maxInputMessageLength: number
  
  // Context & History
  maxHistoryMessages: number
  maxContextChars: number
  maxMessagesPerSession: number
  
  // Feature Toggles
  enableConversationState: boolean
  enableMultiProblemDetection: boolean
  enableProblemRefinement: boolean
  enableEntityExtraction: boolean
  enableIntentClassification: boolean
  enableFewShotLearning: boolean
  enableSmartContext: boolean
  enableDuplicateDetection: boolean
  enableStructuredOutput: boolean
  enableServices: boolean
  enableConversationSummary: boolean
  enableCustomerProfile: boolean
  enableBusinessHoursContext: boolean
  enableKnowledgeBase: boolean
  enableTicketCreation: boolean
  enableHumanHandoff: boolean
  
  // Channels
  allowedChannels: ChannelType[]
  maxChannels: number
  
  // Safety
  contentFilterLevel: ContentFilterLevel
  autoEscalateAfterTurns: number | null
  escalateOnNegativeSentiment: boolean
  
  // Status
  aiEnabled: boolean
  suspendedUntil: string | null
  suspensionReason: string | null
  
  // Usage Tracking
  usage: TenantAIUsage
  
  // Override metadata (UI-only, indicates which fields are tenant overrides vs tier defaults)
  _overrides?: Record<string, boolean>
}

export interface TenantAIUsage {
  messagesToday: number
  messagesThisMonth: number
  tokensThisMonth: number
  lastDailyReset: string
  lastMonthlyReset: string
  totalMessagesAllTime: number
  totalTokensAllTime: number
  totalSessionsAllTime: number
  totalTicketsCreated: number
  totalEscalations: number
}

// =============================================================================
// Channel AI Settings (Per-channel customization)
// =============================================================================

export interface ChannelAISettings {
  // Channel identification
  channelType: ChannelType
  displayName: string
  displayNameAr: string
  category: 'internal' | 'social_media'
  
  // Platform capabilities
  maxMessageLength: number
  supportsRichText: boolean
  supportsMarkdown: boolean
  supportsMedia: boolean
  supportsButtons: boolean
  supportsQuickReplies: boolean
  
  // Response settings (merged with tenant overrides)
  responseStyle: ResponseStyle
  emojiFrequency: EmojiFrequency
  useEmojis: boolean
  
  // Greetings
  defaultGreeting: string | null
  defaultGreetingAr: string | null
  customGreeting: string | null
  customGreetingAr: string | null
  
  // AI customization
  customPromptAddition: string | null
  forbiddenTopics: string[]
  escalationKeywords: string[]
  personalityTraits: Record<string, unknown>
  
  // Automation
  autoTicketCreation: boolean
  requireNameBeforeTicket: boolean
  sendSatisfactionSurvey: boolean
  sessionTimeoutMinutes: number
  responseDelayMs: number
  
  // Rate limiting override
  rateLimitOverride: {
    messagesPerMinute?: number
    messagesPerHour?: number
  } | null
  
  // Feature toggles
  aiEnabled: boolean
  kbSearchEnabled: boolean
  ticketFlowEnabled: boolean
  humanHandoffEnabled: boolean
  
  // Platform features
  features: Record<string, unknown>
}

// =============================================================================
// Quota Check Result
// =============================================================================

export interface QuotaCheckResult {
  canSend: boolean
  reason?: string
  dailyRemaining?: number | null
  monthlyRemaining?: number | null
  limit?: number
  used?: number
  suspendedUntil?: string
}

// =============================================================================
// Context Feature Toggles (for ai-chat-rag)
// =============================================================================

export interface ContextFeatureToggles {
  enableConversationState: boolean
  enableMultiProblemDetection: boolean
  enableProblemRefinement: boolean
  enableEntityExtraction: boolean
  enableIntentClassification: boolean
  enableFewShotLearning: boolean
  enableSmartContext: boolean
  enableDuplicateDetection: boolean
  enableStructuredOutput: boolean
  enableServices: boolean
  enableConversationSummary: boolean
  enableCustomerProfile: boolean
  enableBusinessHoursContext: boolean
}

// =============================================================================
// Helper to convert TenantAILimits to ContextFeatureToggles
// =============================================================================

export function toContextToggles(limits: TenantAILimits): ContextFeatureToggles {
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
    enableServices: limits.enableServices,
    enableConversationSummary: limits.enableConversationSummary,
    enableCustomerProfile: limits.enableCustomerProfile,
    enableBusinessHoursContext: limits.enableBusinessHoursContext,
  }
}
