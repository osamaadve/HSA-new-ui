/**
 * AI Settings Loader
 * 
 * Loads tenant AI settings from database and provides a unified configuration
 * for the ai-chat-rag Edge Function.
 * 
 * Uses RPC functions from migration 20260228_add_channel_type_enum.sql:
 * - get_tenant_ai_limits(tenant_id)
 * - get_ai_channel_settings(tenant_id, channel_type)
 * - check_ai_quota(tenant_id)
 * - increment_ai_usage(...)
 * - get_tenant_api_key(tenant_id, provider, model)
 * - mark_credential_failed(credential_id, cooldown_ms)
 */

// ============================================================
// Type Definitions
// ============================================================

export interface TenantAILimits {
  subscriptionTier: string
  
  // Quotas (null = unlimited)
  messagesPerDay: number | null
  messagesPerMonth: number | null
  aiTokensPerMonth: number | null
  
  // Rate limits
  messagesPerMinute: number
  messagesPerHour: number
  cooldownAfterLimitSeconds: number
  contactMessagesPerDay: number
  
  // Model settings
  primaryAiProvider: 'groq' | 'gemini' | 'openai' | 'anthropic'
  fallbackEnabled: boolean
  modelTemperature: number
  maxResponseTokens: number
  maxInputMessageLength: number
  
  // Model names
  geminiModel: string
  groqModel: string
  openaiModel: string
  anthropicModel: string
  embeddingModel: string
  embeddingProvider: 'gemini' | 'openai'
  fallbackProviderOrder: string[]
  
  // System prompt
  baseSystemPrompt: string | null
  systemPromptLanguage: 'auto' | 'en' | 'ar' | 'bilingual'
  
  // Temperature settings per task
  classificationTemperature: number
  summarizationTemperature: number
  analysisTemperature: number
  
  // Token limits per task
  classificationMaxTokens: number
  summarizationMaxTokens: number
  analysisMaxTokens: number
  
  // Retry & Failover
  maxRetries: number
  initialRetryDelayMs: number
  keyCooldownMs: number
  
  // Context & History
  maxHistoryMessages: number
  maxContextChars: number
  maxMessagesPerSession: number
  maxHistoryCharsPerMessage: number
  recentMessagesToKeep: number
  charsPerToken: number
  
  // Smart Context
  maxRelevantOlderMessages: number
  relevanceThreshold: number
  
  // Cache TTLs (milliseconds)
  summaryCacheTtlMs: number
  categoryCacheTtlMs: number
  entityCacheTtlMs: number
  stateCacheTtlMs: number
  profileCacheTtlMs: number
  problemCacheTtlMs: number
  intentCacheTtlMs: number
  examplesCacheTtlMs: number
  businessHoursCacheTtlMs: number
  servicesCacheTtlMs: number
  districtsCacheTtlMs: number
  productsCacheTtlMs: number
  multiProblemCacheTtlMs: number
  
  // Feature toggles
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
  // Context feature toggles (Phase 1)
  enableCategoryContext: boolean
  enableServiceContext: boolean
  enableDistrictContext: boolean
  enableProductContext: boolean
  
  // Knowledge Base search params
  kbMatchCount: number
  kbMatchThreshold: number
  
  // Duplicate detection params
  duplicateCheckHoursBack: number
  duplicateSimilarityThreshold: number
  duplicateBlockThreshold: number
  duplicateBlockHours: number
  
  // Context display limits
  maxServicesInContext: number
  maxDistrictsInContext: number
  maxProductCategoriesInContext: number
  maxProductsPerCategoryInContext: number
  customerProfileTicketLimit: number
  
  // Other config
  summaryMaxChars: number
  embeddingMaxInputChars: number
  multiProblemConfidenceThreshold: number
  minMessagesForTicketAnalysis: number
  
  // Safety
  contentFilterLevel: 'off' | 'standard' | 'strict'
  autoEscalateAfterTurns: number | null
  escalateOnNegativeSentiment: boolean
  
  // Channels
  allowedChannels: string[]
  maxChannels: number
  
  // Status
  aiEnabled: boolean
  suspendedUntil: string | null
  suspensionReason: string | null
  useOwnApiKeys: boolean
  
  // Usage
  usage: {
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
  
  // Override metadata (UI-only, indicates which fields are tenant overrides vs tier defaults)
  _overrides?: Record<string, boolean>
}

export interface ChannelSettings {
  channelType: string
  displayName: string
  displayNameAr: string
  category: 'internal' | 'social_media'
  
  // Response formatting
  responseStyle: 'concise' | 'detailed' | 'adaptive'
  useEmojis: boolean
  emojiFrequency: 'none' | 'minimal' | 'moderate' | 'frequent'
  maxMessageLength: number
  
  // Platform capabilities
  supportsRichText: boolean
  supportsMarkdown: boolean
  supportsMedia: boolean
  supportsButtons: boolean
  supportsQuickReplies: boolean
  
  // Timing
  typingIndicatorEnabled: boolean
  responseDelayMinMs: number
  responseDelayMaxMs: number
  sessionTimeoutMinutes: number
  
  // Language
  languageDetectionEnabled: boolean
  language: 'en' | 'ar'
  
  // Conversation flow
  welcomeFlowEnabled: boolean
  maxConsecutiveAiMessages: number
  
  // Greetings
  defaultGreeting: string | null
  defaultGreetingAr: string | null
  customGreeting: string | null
  customGreetingAr: string | null
  
  // Customization
  customPromptAddition: string | null
  forbiddenTopics: string[]
  escalationKeywords: string[]
  personalityTraits: Record<string, any>
  
  // Automation
  autoTicketCreation: boolean
  requireNameBeforeTicket: boolean
  sendSatisfactionSurvey: boolean
  
  // Rate limit override
  rateLimitOverride: Record<string, any> | null
  
  // Feature toggles (channel-level)
  aiEnabled: boolean
  kbSearchEnabled: boolean
  ticketFlowEnabled: boolean
  humanHandoffEnabled: boolean
  
  // Platform features
  features: Record<string, any>
}

export interface QuotaCheckResult {
  canSend: boolean
  reason?: string
  limit?: number
  used?: number
  dailyRemaining?: number | null
  monthlyRemaining?: number | null
  tokensRemaining?: number | null
  suspendedUntil?: string
}

export interface ApiKeyResult {
  useGlobalKeys: boolean
  apiKey?: string
  credentialId?: string
  reason?: string
}

// ============================================================
// Structured Error Response (Task 4.4)
// ============================================================

export type ErrorCode =
  | 'NO_KEYS_AVAILABLE'
  | 'AI_COMPLETION_FAILED' // providers reachable but no assistant text (or mixed/non-credential errors)
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'PROVIDER_DISABLED'
  | 'AI_DISABLED'
  | 'TENANT_SUSPENDED'
  | 'CHANNEL_DISABLED'
  | 'CHANNEL_NOT_ALLOWED'
  | 'VALIDATION_ERROR'
  | 'CONFIG_UNAVAILABLE'
  | 'INTERNAL_ERROR'

export interface ErrorResponseBody {
  error: {
    code: ErrorCode
    message: string
    details?: Record<string, unknown>
  }
}

/**
 * Build a structured error response body.
 * Use with: new Response(JSON.stringify(buildErrorResponse(...)), { status, headers })
 */
export function buildErrorResponse(
  code: ErrorCode,
  message: string,
  details?: Record<string, unknown>
): ErrorResponseBody {
  return {
    error: {
      code,
      message,
      ...(details && Object.keys(details).length > 0 ? { details } : {}),
    },
  }
}

export interface FeatureToggles {
  conversationState: boolean
  multiProblemDetection: boolean
  problemRefinement: boolean
  entityExtraction: boolean
  intentClassification: boolean
  fewShotLearning: boolean
  smartContext: boolean
  duplicateDetection: boolean
  structuredOutput: boolean
  services: boolean
  conversationSummary: boolean
  customerProfile: boolean
  businessHoursContext: boolean
  knowledgeBase: boolean
  ticketCreation: boolean
  humanHandoff: boolean
  categoryContext: boolean
  serviceContext: boolean
  districtContext: boolean
  productContext: boolean
}

export interface AIConfig {
  limits: TenantAILimits
  channel: ChannelSettings
  provider: string
  model: string
  temperature: number
  maxTokens: number
  features: FeatureToggles
}

// ============================================================
// Settings Cache (in-memory, per-instance)
// ============================================================

interface CachedSettings {
  limits: TenantAILimits
  timestamp: number
}

interface CachedChannelSettings {
  settings: ChannelSettings
  timestamp: number
}

export interface GlobalProviderConfig {
  provider: string
  isEnabled: boolean
  isDefaultFallback: boolean
  apiBaseUrl: string | null
  apiVersion: string | null
  defaultChatModel: string
  defaultEmbeddingModel: string | null
  availableModels: string[]
}

interface CachedGlobalProviders {
  providers: GlobalProviderConfig[]
  timestamp: number
}

const SETTINGS_CACHE = new Map<string, CachedSettings>()
const CHANNEL_SETTINGS_CACHE = new Map<string, CachedChannelSettings>()
let GLOBAL_PROVIDERS_CACHE: CachedGlobalProviders | null = null
const SETTINGS_CACHE_TTL_MS = 60 * 1000 // 1 minute cache
const GLOBAL_PROVIDERS_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes (rarely changes)

// ============================================================
// Main Functions
// ============================================================

/**
 * Load global AI provider settings (with caching).
 * Returns platform-wide provider configuration including enabled status and available models.
 */
export async function loadGlobalProviders(
  supabase: any
): Promise<GlobalProviderConfig[]> {
  const now = Date.now()
  if (GLOBAL_PROVIDERS_CACHE && (now - GLOBAL_PROVIDERS_CACHE.timestamp) < GLOBAL_PROVIDERS_CACHE_TTL_MS) {
    return GLOBAL_PROVIDERS_CACHE.providers
  }

  try {
    const { data, error } = await supabase.rpc('get_global_ai_providers')
    if (error || !data) {
      console.warn('Failed to load global AI providers:', error?.message)
      return GLOBAL_PROVIDERS_CACHE?.providers ?? []
    }

    const providers: GlobalProviderConfig[] = (Array.isArray(data) ? data : []).map((p: any) => ({
      provider: p.provider,
      isEnabled: p.isEnabled ?? true,
      isDefaultFallback: p.isDefaultFallback ?? false,
      apiBaseUrl: p.apiBaseUrl ?? null,
      apiVersion: p.apiVersion ?? null,
      defaultChatModel: p.defaultChatModel,
      defaultEmbeddingModel: p.defaultEmbeddingModel ?? null,
      availableModels: p.availableModels ?? [],
    }))

    GLOBAL_PROVIDERS_CACHE = { providers, timestamp: now }
    return providers
  } catch (err) {
    console.error('Error loading global AI providers:', err)
    return GLOBAL_PROVIDERS_CACHE?.providers ?? []
  }
}

/**
 * Check if a provider is globally enabled
 */
export function isProviderEnabled(providers: GlobalProviderConfig[], providerName: string): boolean {
  const p = providers.find(g => g.provider === providerName)
  return p?.isEnabled ?? true // default to enabled if not found
}

/**
 * Check if a model is in the global available models list for its provider
 */
export function isModelAvailable(providers: GlobalProviderConfig[], providerName: string, modelName: string): boolean {
  const p = providers.find(g => g.provider === providerName)
  if (!p || p.availableModels.length === 0) return true // no restrictions
  return p.availableModels.includes(modelName)
}

/**
 * Get API base URL from global settings (overrides hardcoded URLs)
 */
export function getProviderBaseUrl(providers: GlobalProviderConfig[], providerName: string): string | null {
  const p = providers.find(g => g.provider === providerName)
  return p?.apiBaseUrl ?? null
}

/**
 * Load tenant AI limits (with caching)
 */
export async function loadTenantAILimits(
  supabase: any,
  tenantId: string,
  forceRefresh: boolean = false
): Promise<TenantAILimits | null> {
  const cacheKey = tenantId
  const now = Date.now()
  
  // Check cache
  if (!forceRefresh) {
    const cached = SETTINGS_CACHE.get(cacheKey)
    if (cached && (now - cached.timestamp) < SETTINGS_CACHE_TTL_MS) {
      return cached.limits
    }
  }
  
  try {
    const { data, error } = await supabase.rpc('get_tenant_ai_limits', {
      p_tenant_id: tenantId
    })
    
    if (error) {
      console.error('Failed to load tenant AI limits:', error.message)
      return null
    }
    
    if (!data) {
      console.warn(`No AI limits found for tenant ${tenantId}`)
      return null
    }
    
    // Parse the response
    const limits: TenantAILimits = {
      subscriptionTier: data.subscriptionTier,
      
      // Quotas
      messagesPerDay: data.messagesPerDay,
      messagesPerMonth: data.messagesPerMonth,
      aiTokensPerMonth: data.aiTokensPerMonth,
      
      // Rate limits
      messagesPerMinute: data.messagesPerMinute,
      messagesPerHour: data.messagesPerHour,
      cooldownAfterLimitSeconds: data.cooldownAfterLimitSeconds,
      contactMessagesPerDay: data.contactMessagesPerDay,
      
      // Model settings
      primaryAiProvider: data.primaryAiProvider,
      fallbackEnabled: data.fallbackEnabled,
      modelTemperature: parseFloat(data.modelTemperature) || 0.7,
      maxResponseTokens: data.maxResponseTokens,
      maxInputMessageLength: data.maxInputMessageLength,
      
      // Model names
      geminiModel: data.geminiModel,
      groqModel: data.groqModel,
      openaiModel: data.openaiModel,
      anthropicModel: data.anthropicModel,
      embeddingModel: data.embeddingModel,
      embeddingProvider: data.embeddingProvider,
      fallbackProviderOrder: data.fallbackProviderOrder || ['groq', 'gemini'],
      
      // System prompt
      baseSystemPrompt: data.baseSystemPrompt,
      systemPromptLanguage: data.systemPromptLanguage,
      
      // Temperature settings per task
      classificationTemperature: parseFloat(data.classificationTemperature) || 0.1,
      summarizationTemperature: parseFloat(data.summarizationTemperature) || 0.3,
      analysisTemperature: parseFloat(data.analysisTemperature) || 0.2,
      
      // Token limits per task
      classificationMaxTokens: data.classificationMaxTokens || 100,
      summarizationMaxTokens: data.summarizationMaxTokens || 200,
      analysisMaxTokens: data.analysisMaxTokens || 1000,
      
      // Retry & Failover
      maxRetries: data.maxRetries || 3,
      initialRetryDelayMs: data.initialRetryDelayMs || 1000,
      keyCooldownMs: data.keyCooldownMs || 300000,
      
      // Context & History
      maxHistoryMessages: data.maxHistoryMessages,
      maxContextChars: data.maxContextChars,
      maxMessagesPerSession: data.maxMessagesPerSession,
      maxHistoryCharsPerMessage: data.maxHistoryCharsPerMessage || 1500,
      recentMessagesToKeep: data.recentMessagesToKeep || 6,
      charsPerToken: data.charsPerToken || 4,
      
      // Smart Context
      maxRelevantOlderMessages: data.maxRelevantOlderMessages || 4,
      relevanceThreshold: parseFloat(data.relevanceThreshold) || 0.3,
      
      // Cache TTLs
      summaryCacheTtlMs: data.summaryCacheTtlMs || 300000,
      categoryCacheTtlMs: data.categoryCacheTtlMs || 900000,
      entityCacheTtlMs: data.entityCacheTtlMs || 1800000,
      stateCacheTtlMs: data.stateCacheTtlMs || 1800000,
      profileCacheTtlMs: data.profileCacheTtlMs || 600000,
      problemCacheTtlMs: data.problemCacheTtlMs || 1800000,
      intentCacheTtlMs: data.intentCacheTtlMs || 300000,
      examplesCacheTtlMs: data.examplesCacheTtlMs || 900000,
      businessHoursCacheTtlMs: data.businessHoursCacheTtlMs || 900000,
      servicesCacheTtlMs: data.servicesCacheTtlMs || 900000,
      districtsCacheTtlMs: data.districtsCacheTtlMs || 1800000,
      productsCacheTtlMs: data.productsCacheTtlMs || 900000,
      multiProblemCacheTtlMs: data.multiProblemCacheTtlMs || 1800000,
      
      // Feature toggles
      enableConversationState: data.enableConversationState ?? true,
      enableMultiProblemDetection: data.enableMultiProblemDetection ?? false,
      enableProblemRefinement: data.enableProblemRefinement ?? true,
      enableEntityExtraction: data.enableEntityExtraction ?? true,
      enableIntentClassification: data.enableIntentClassification ?? true,
      enableFewShotLearning: data.enableFewShotLearning ?? false,
      enableSmartContext: data.enableSmartContext ?? false,
      enableDuplicateDetection: data.enableDuplicateDetection ?? true,
      enableStructuredOutput: data.enableStructuredOutput ?? true,
      enableServices: data.enableServices ?? false,
      enableConversationSummary: data.enableConversationSummary ?? true,
      enableCustomerProfile: data.enableCustomerProfile ?? true,
      enableBusinessHoursContext: data.enableBusinessHoursContext ?? true,
      enableKnowledgeBase: data.enableKnowledgeBase ?? true,
      enableTicketCreation: data.enableTicketCreation ?? true,
      enableHumanHandoff: data.enableHumanHandoff ?? true,
      // Context feature toggles (Phase 1)
      enableCategoryContext: data.enableCategoryContext ?? true,
      enableServiceContext: data.enableServiceContext ?? true,
      enableDistrictContext: data.enableDistrictContext ?? false,
      enableProductContext: data.enableProductContext ?? true,
      
      // KB search params
      kbMatchCount: data.kbMatchCount || 5,
      kbMatchThreshold: parseFloat(data.kbMatchThreshold) || 0.70,
      
      // Duplicate detection params
      duplicateCheckHoursBack: data.duplicateCheckHoursBack || 24,
      duplicateSimilarityThreshold: parseFloat(data.duplicateSimilarityThreshold) || 0.40,
      duplicateBlockThreshold: parseFloat(data.duplicateBlockThreshold) || 0.60,
      duplicateBlockHours: data.duplicateBlockHours || 2,
      
      // Context display limits
      maxServicesInContext: data.maxServicesInContext || 15,
      maxDistrictsInContext: data.maxDistrictsInContext || 20,
      maxProductCategoriesInContext: data.maxProductCategoriesInContext || 10,
      maxProductsPerCategoryInContext: data.maxProductsPerCategoryInContext || 8,
      customerProfileTicketLimit: data.customerProfileTicketLimit || 5,
      
      // Other config
      summaryMaxChars: data.summaryMaxChars || 500,
      embeddingMaxInputChars: data.embeddingMaxInputChars || 2000,
      multiProblemConfidenceThreshold: parseFloat(data.multiProblemConfidenceThreshold) || 0.30,
      minMessagesForTicketAnalysis: data.minMessagesForTicketAnalysis || 3,
      
      // Safety
      contentFilterLevel: data.contentFilterLevel || 'standard',
      autoEscalateAfterTurns: data.autoEscalateAfterTurns,
      escalateOnNegativeSentiment: data.escalateOnNegativeSentiment ?? false,
      
      // Channels
      allowedChannels: data.allowedChannels || ['web'],
      maxChannels: data.maxChannels || 1,
      
      // Status
      aiEnabled: data.aiEnabled ?? true,
      suspendedUntil: data.suspendedUntil,
      suspensionReason: data.suspensionReason,
      useOwnApiKeys: data.useOwnApiKeys ?? false,
      
      // Usage
      usage: {
        messagesToday: data.usage?.messagesToday || 0,
        messagesThisMonth: data.usage?.messagesThisMonth || 0,
        tokensThisMonth: data.usage?.tokensThisMonth || 0,
        lastDailyReset: data.usage?.lastDailyReset,
        lastMonthlyReset: data.usage?.lastMonthlyReset,
        totalMessagesAllTime: data.usage?.totalMessagesAllTime || 0,
        totalTokensAllTime: data.usage?.totalTokensAllTime || 0,
        totalSessionsAllTime: data.usage?.totalSessionsAllTime || 0,
        totalTicketsCreated: data.usage?.totalTicketsCreated || 0,
        totalEscalations: data.usage?.totalEscalations || 0,
      }
    }
    
    // Cache the result
    SETTINGS_CACHE.set(cacheKey, { limits, timestamp: now })
    
    return limits
    
  } catch (err) {
    console.error('Error loading tenant AI limits:', err)
    return null
  }
}

/**
 * Load channel settings (with caching)
 */
export async function loadChannelSettings(
  supabase: any,
  tenantId: string,
  channelType: string = 'web',
  forceRefresh: boolean = false
): Promise<ChannelSettings | null> {
  const cacheKey = `${tenantId}:${channelType}`
  const now = Date.now()
  
  // Check cache
  if (!forceRefresh) {
    const cached = CHANNEL_SETTINGS_CACHE.get(cacheKey)
    if (cached && (now - cached.timestamp) < SETTINGS_CACHE_TTL_MS) {
      return cached.settings
    }
  }
  
  try {
    const { data, error } = await supabase.rpc('get_ai_channel_settings', {
      p_tenant_id: tenantId,
      p_channel_type: channelType
    })
    
    if (error) {
      console.error('Failed to load channel settings:', error.message)
      return null
    }
    
    if (!data) {
      console.warn(`No channel settings found for ${tenantId}/${channelType}`)
      return null
    }
    
    const settings: ChannelSettings = {
      channelType: data.channelType,
      displayName: data.displayName,
      displayNameAr: data.displayNameAr,
      category: data.category,
      
      // Response formatting
      responseStyle: data.responseStyle || data.preferredResponseStyle || 'adaptive',
      useEmojis: data.useEmojis ?? false,
      emojiFrequency: data.emojiFrequency || 'none',
      maxMessageLength: data.maxMessageLength || 4096,
      
      // Platform capabilities
      supportsRichText: data.supportsRichText ?? false,
      supportsMarkdown: data.supportsMarkdown ?? false,
      supportsMedia: data.supportsMedia ?? true,
      supportsButtons: data.supportsButtons ?? false,
      supportsQuickReplies: data.supportsQuickReplies ?? false,
      
      // Timing
      typingIndicatorEnabled: data.typingIndicatorEnabled ?? true,
      responseDelayMinMs: data.responseDelayMinMs || 500,
      responseDelayMaxMs: data.responseDelayMaxMs || 2000,
      sessionTimeoutMinutes: data.sessionTimeoutMinutes || 30,
      
      // Language
      languageDetectionEnabled: data.languageDetectionEnabled ?? true,
      language: data.language || data.defaultLanguage || 'ar',
      
      // Conversation flow
      welcomeFlowEnabled: data.welcomeFlowEnabled ?? true,
      maxConsecutiveAiMessages: data.maxConsecutiveAiMessages || 3,
      
      // Greetings
      defaultGreeting: data.defaultGreeting,
      defaultGreetingAr: data.defaultGreetingAr,
      customGreeting: data.customGreeting,
      customGreetingAr: data.customGreetingAr,
      
      // Customization
      customPromptAddition: data.customPromptAddition,
      forbiddenTopics: data.forbiddenTopics || [],
      escalationKeywords: data.escalationKeywords || [],
      personalityTraits: data.personalityTraits || {},
      
      // Automation
      autoTicketCreation: data.autoTicketCreation ?? true,
      requireNameBeforeTicket: data.requireNameBeforeTicket ?? false,
      sendSatisfactionSurvey: data.sendSatisfactionSurvey ?? false,
      
      // Rate limit override
      rateLimitOverride: data.rateLimitOverride,
      
      // Feature toggles (channel-level)
      aiEnabled: data.aiEnabled ?? true,
      kbSearchEnabled: data.kbSearchEnabled ?? true,
      ticketFlowEnabled: data.ticketFlowEnabled ?? true,
      humanHandoffEnabled: data.humanHandoffEnabled ?? true,
      
      // Platform features
      features: data.features || {},
    }
    
    // Cache the result
    CHANNEL_SETTINGS_CACHE.set(cacheKey, { settings, timestamp: now })
    
    return settings
    
  } catch (err) {
    console.error('Error loading channel settings:', err)
    return null
  }
}

/**
 * Check if tenant can send messages (quota check)
 */
export async function checkQuota(
  supabase: any,
  tenantId: string
): Promise<QuotaCheckResult> {
  try {
    const { data, error } = await supabase.rpc('check_ai_quota', {
      p_tenant_id: tenantId
    })
    
    if (error) {
      // M10 fix: Fail-open on transient DB errors to preserve availability
      // Quota enforcement still works on subsequent successful checks
      console.warn(`⚠️ Quota check DB error (fail-open): ${error.message}`)
      return { canSend: true, reason: 'Quota check unavailable — allowing request' }
    }
    
    return {
      canSend: data?.canSend ?? false,
      reason: data?.reason,
      limit: data?.limit,
      used: data?.used,
      dailyRemaining: data?.dailyRemaining,
      monthlyRemaining: data?.monthlyRemaining,
      tokensRemaining: data?.tokensRemaining,
      suspendedUntil: data?.suspendedUntil,
    }
    
  } catch (err) {
    console.error('Error checking quota:', err)
    return { canSend: false, reason: 'Quota check error' }
  }
}

/**
 * Increment usage counters after processing a message
 */
export async function incrementUsage(
  supabase: any,
  tenantId: string,
  options: {
    messages?: number
    tokens?: number
    sessionStarted?: boolean
    ticketCreated?: boolean
    escalated?: boolean
  } = {}
): Promise<boolean> {
  try {
    const { error } = await supabase.rpc('increment_ai_usage', {
      p_tenant_id: tenantId,
      p_messages: options.messages ?? 1,
      p_tokens: options.tokens ?? 0,
      p_session_started: options.sessionStarted ?? false,
      p_ticket_created: options.ticketCreated ?? false,
      p_escalated: options.escalated ?? false,
    })
    
    if (error) {
      console.error('Failed to increment usage:', error.message)
      return false
    }
    
    // Invalidate cache since usage changed
    SETTINGS_CACHE.delete(tenantId)
    
    return true
    
  } catch (err) {
    console.error('Error incrementing usage:', err)
    return false
  }
}

/**
 * Get API key for a provider (tenant's own or global)
 */
export async function getApiKey(
  supabase: any,
  tenantId: string,
  provider: string,
  model?: string
): Promise<ApiKeyResult> {
  try {
    const { data, error } = await supabase.rpc('get_tenant_api_key', {
      p_tenant_id: tenantId,
      p_provider: provider,
      p_model: model || null,
    })
    
    if (error) {
      console.error('Failed to get API key:', error.message)
      return { useGlobalKeys: true, reason: 'API key fetch failed' }
    }
    
    return {
      useGlobalKeys: data?.useGlobalKeys ?? true,
      apiKey: data?.apiKey,
      credentialId: data?.credentialId,
      reason: data?.reason,
    }
    
  } catch (err) {
    console.error('Error getting API key:', err)
    return { useGlobalKeys: true, reason: 'API key fetch error' }
  }
}

/**
 * Mark a credential as failed (for cooldown)
 */
export async function markCredentialFailed(
  supabase: any,
  credentialId: string,
  cooldownMs: number = 300000
): Promise<void> {
  try {
    await supabase.rpc('mark_credential_failed', {
      p_credential_id: credentialId,
      p_cooldown_ms: cooldownMs
    })
  } catch (err) {
    console.error('Error marking credential failed:', err)
  }
}

/**
 * Get global (platform-wide) API key for a provider.
 * Used when tenant does not have their own keys.
 */
export async function getGlobalApiKey(
  supabase: any,
  provider: string,
  model?: string
): Promise<ApiKeyResult> {
  try {
    const { data, error } = await supabase.rpc('get_global_api_key', {
      p_provider: provider,
      p_model: model || null,
    })

    if (error) {
      console.error('Failed to get global API key:', error.message)
      return { useGlobalKeys: true, reason: 'Global API key fetch failed' }
    }

    if (!data?.apiKey) {
      return { useGlobalKeys: true, reason: data?.reason || 'No global key available' }
    }

    return {
      useGlobalKeys: false,
      apiKey: data.apiKey,
      credentialId: data.credentialId,
      reason: 'global',
    }

  } catch (err) {
    console.error('Error getting global API key:', err)
    return { useGlobalKeys: true, reason: 'Global API key fetch error' }
  }
}

/**
 * Mark a global credential as failed (for cooldown)
 */
export async function markGlobalCredentialFailed(
  supabase: any,
  credentialId: string,
  cooldownMs: number = 300000
): Promise<void> {
  try {
    await supabase.rpc('mark_global_credential_failed', {
      p_credential_id: credentialId,
      p_cooldown_ms: cooldownMs
    })
  } catch (err) {
    console.error('Error marking global credential failed:', err)
  }
}

/**
 * Increment per-credential token usage (for monthly_token_limit enforcement)
 */
export async function incrementCredentialTokenUsage(
  supabase: any,
  credentialId: string,
  tokens: number,
  isGlobal: boolean = false
): Promise<void> {
  if (tokens <= 0) return
  try {
    await supabase.rpc('increment_credential_token_usage', {
      p_credential_id: credentialId,
      p_tokens: tokens,
      p_is_global: isGlobal,
    })
  } catch (err) {
    console.error('Error incrementing credential token usage:', err)
  }
}

/**
 * Load complete AI configuration for a tenant+channel
 */
export async function loadAIConfig(
  supabase: any,
  tenantId: string,
  channelType: string = 'web'
): Promise<AIConfig | null> {
  // Load limits and channel settings in parallel
  const [limits, channel] = await Promise.all([
    loadTenantAILimits(supabase, tenantId),
    loadChannelSettings(supabase, tenantId, channelType)
  ])
  
  if (!limits) {
    console.error(`Failed to load AI config for tenant ${tenantId}`)
    return null
  }
  
  // Use default channel settings if not found
  const channelSettings: ChannelSettings = channel || {
    channelType,
    displayName: 'Web Portal',
    displayNameAr: 'البوابة الإلكترونية',
    category: 'internal',
    responseStyle: 'adaptive',
    useEmojis: false,
    emojiFrequency: 'none',
    maxMessageLength: 10000,
    supportsRichText: true,
    supportsMarkdown: true,
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: true,
    typingIndicatorEnabled: true,
    responseDelayMinMs: 500,
    responseDelayMaxMs: 2000,
    sessionTimeoutMinutes: 60,
    languageDetectionEnabled: true,
    language: 'ar',
    welcomeFlowEnabled: true,
    maxConsecutiveAiMessages: 3,
    defaultGreeting: null,
    defaultGreetingAr: null,
    customGreeting: null,
    customGreetingAr: null,
    customPromptAddition: null,
    forbiddenTopics: [],
    escalationKeywords: [],
    personalityTraits: {},
    autoTicketCreation: true,
    requireNameBeforeTicket: false,
    sendSatisfactionSurvey: false,
    rateLimitOverride: null,
    aiEnabled: true,
    kbSearchEnabled: true,
    ticketFlowEnabled: true,
    humanHandoffEnabled: true,
    features: {},
  }
  
  // Determine which model to use based on provider
  const provider = limits.primaryAiProvider
  let model: string
  switch (provider) {
    case 'groq':
      model = limits.groqModel
      break
    case 'gemini':
      model = limits.geminiModel
      break
    case 'openai':
      model = limits.openaiModel
      break
    case 'anthropic':
      model = limits.anthropicModel
      break
    default:
      model = limits.groqModel
  }
  
  return {
    limits,
    channel: channelSettings,
    
    // Computed values
    provider,
    model,
    temperature: limits.modelTemperature,
    maxTokens: limits.maxResponseTokens,
    
    // Feature toggles - easy access
    features: {
      conversationState: limits.enableConversationState,
      multiProblemDetection: limits.enableMultiProblemDetection,
      problemRefinement: limits.enableProblemRefinement,
      entityExtraction: limits.enableEntityExtraction,
      intentClassification: limits.enableIntentClassification,
      fewShotLearning: limits.enableFewShotLearning,
      smartContext: limits.enableSmartContext,
      duplicateDetection: limits.enableDuplicateDetection,
      structuredOutput: limits.enableStructuredOutput,
      services: limits.enableServices,
      conversationSummary: limits.enableConversationSummary,
      customerProfile: limits.enableCustomerProfile,
      businessHoursContext: limits.enableBusinessHoursContext,
      knowledgeBase: limits.enableKnowledgeBase && channelSettings.kbSearchEnabled,
      ticketCreation: limits.enableTicketCreation && channelSettings.ticketFlowEnabled,
      humanHandoff: limits.enableHumanHandoff && channelSettings.humanHandoffEnabled,
      categoryContext: limits.enableCategoryContext,
      serviceContext: limits.enableServiceContext,
      districtContext: limits.enableDistrictContext,
      productContext: limits.enableProductContext,
    }
  }
}

/**
 * Get model name for a specific provider from limits
 */
export function getModelForProvider(limits: TenantAILimits, provider: string): string {
  switch (provider) {
    case 'groq':
      return limits.groqModel
    case 'gemini':
      return limits.geminiModel
    case 'openai':
      return limits.openaiModel
    case 'anthropic':
      return limits.anthropicModel
    default:
      return limits.groqModel
  }
}

/**
 * Build channel-specific prompt additions
 */
export function buildChannelPromptAddition(channel: ChannelSettings): string {
  const parts: string[] = []
  
  // Response style
  if (channel.responseStyle === 'concise') {
    parts.push('Be concise but INFORMATIVE. When users ask about services, products, or information, provide relevant details — do not give one-line answers. Avoid unnecessary filler, but always answer the question fully.')
  } else if (channel.responseStyle === 'detailed') {
    parts.push('Provide DETAILED and COMPREHENSIVE responses. Users expect thorough explanations.')
  }
  
  // Emoji guidance
  if (channel.useEmojis) {
    if (channel.emojiFrequency === 'frequent') {
      parts.push('Use emojis FREQUENTLY to make responses friendly and engaging. 😊✨👋')
    } else if (channel.emojiFrequency === 'moderate') {
      parts.push('Use emojis MODERATELY for warmth. 👍')
    } else if (channel.emojiFrequency === 'minimal') {
      parts.push('Use emojis SPARINGLY, only for emphasis.')
    }
  } else {
    parts.push('Do NOT use emojis in your responses.')
  }
  
  // Message length
  if (channel.maxMessageLength < 1000) {
    parts.push(`IMPORTANT: Keep responses under ${channel.maxMessageLength} characters. This platform has strict limits.`)
  }
  
  // Forbidden topics
  if (channel.forbiddenTopics.length > 0) {
    parts.push(`FORBIDDEN TOPICS - Never discuss: ${channel.forbiddenTopics.join(', ')}`)
  }
  
  // Escalation keywords
  if (channel.escalationKeywords.length > 0) {
    parts.push(`ESCALATION TRIGGERS - If user says: ${channel.escalationKeywords.join(', ')} → Immediately offer human agent`)
  }
  
  // Personality traits
  if (channel.personalityTraits && Object.keys(channel.personalityTraits).length > 0) {
    const traits = Object.entries(channel.personalityTraits)
      .map(([key, value]) => `- ${key}: ${value}`)
      .join('\n')
    parts.push(`PERSONALITY TRAITS:\n${traits}`)
  }

  // Custom prompt addition
  if (channel.customPromptAddition) {
    parts.push(`\nADDITIONAL INSTRUCTIONS:\n${channel.customPromptAddition}`)
  }

  if (parts.length === 0) return ''
  
  return `\n=== ${channel.displayName.toUpperCase()} CHANNEL RULES ===\n${parts.join('\n')}\n`
}

/**
 * Token usage data from OpenAI-compatible API responses
 */
export interface TokenUsage {
  prompt_tokens: number
  completion_tokens: number
  total_tokens: number
}

/**
 * Result from callOpenAICompatible — includes both text and token usage
 */
export interface OpenAICompatibleResult {
  text: string | null
  usage?: TokenUsage
}

/**
 * Call an OpenAI-compatible API (Groq, OpenAI, and potentially others)
 * Returns both response text and token usage for accurate tracking.
 */
export async function callOpenAICompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: Array<{ role: string; parts?: Array<{ text: string }> }>,
  currentMessage: string,
  temperature: number,
  maxTokens: number
): Promise<OpenAICompatibleResult> {
  const chatMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map(msg => ({
      role: msg.role === 'model' ? 'assistant' : 'user',
      content: msg.parts?.[0]?.text || ''
    })),
    { role: 'user', content: currentMessage }
  ]

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: chatMessages,
        max_tokens: maxTokens,
        temperature
      })
    })

    if (!response.ok) {
      const errBody = await response.text().catch(() => '(no body)')
      console.error(`OpenAI-compatible API error (${baseUrl}): ${response.status} ${response.statusText} — ${errBody.slice(0, 300)}`)
      return { text: null }
    }
    const data = await response.json()
    const content = data.choices?.[0]?.message?.content || null
    if (!content) {
      console.warn(`OpenAI-compatible API (${baseUrl}): response OK but no content — finish_reason=${data.choices?.[0]?.finish_reason}, model=${data.model}`)
    }
    // Extract token usage from OpenAI-compatible response
    const usage: TokenUsage | undefined = data.usage ? {
      prompt_tokens: data.usage.prompt_tokens ?? 0,
      completion_tokens: data.usage.completion_tokens ?? 0,
      total_tokens: data.usage.total_tokens ?? 0,
    } : undefined
    return { text: content, usage }
  } catch (err) {
    console.error(`OpenAI-compatible API call failed (${baseUrl}):`, err)
    return { text: null }
  }
}

/**
 * Clear settings cache for a tenant
 */
export function clearSettingsCache(tenantId: string, channelType?: string): void {
  SETTINGS_CACHE.delete(tenantId)
  if (channelType) {
    CHANNEL_SETTINGS_CACHE.delete(`${tenantId}:${channelType}`)
  } else {
    // Clear all channel caches for this tenant
    for (const key of CHANNEL_SETTINGS_CACHE.keys()) {
      if (key.startsWith(`${tenantId}:`)) {
        CHANNEL_SETTINGS_CACHE.delete(key)
      }
    }
  }
}
