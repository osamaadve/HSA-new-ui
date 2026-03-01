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
 * - get_tenant_api_key(tenant_id, provider)
 * - mark_credential_failed(credential_id, cooldown_ms)
 */

// ============================================================
// Type Definitions
// ============================================================

export interface TenantAILimits {
  subscriptionTier: 'free' | 'basic' | 'pro' | 'enterprise'
  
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
  enableCivilServices: boolean
  enableConversationSummary: boolean
  enableCustomerProfile: boolean
  enableBusinessHoursContext: boolean
  enableKnowledgeBase: boolean
  enableTicketCreation: boolean
  enableHumanHandoff: boolean
  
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
  suspendedUntil?: string
}

export interface ApiKeyResult {
  useGlobalKeys: boolean
  apiKey?: string
  credentialId?: string
  reason?: string
}

export interface AIConfig {
  // Limits
  limits: TenantAILimits
  
  // Channel settings
  channel: ChannelSettings
  
  // Computed values for easy access
  provider: string
  model: string
  temperature: number
  maxTokens: number
  
  // Feature toggles object for easy checking
  features: {
    conversationState: boolean
    multiProblemDetection: boolean
    problemRefinement: boolean
    entityExtraction: boolean
    intentClassification: boolean
    fewShotLearning: boolean
    smartContext: boolean
    duplicateDetection: boolean
    structuredOutput: boolean
    civilServices: boolean
    conversationSummary: boolean
    customerProfile: boolean
    businessHoursContext: boolean
    knowledgeBase: boolean
    ticketCreation: boolean
    humanHandoff: boolean
  }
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

const SETTINGS_CACHE = new Map<string, CachedSettings>()
const CHANNEL_SETTINGS_CACHE = new Map<string, CachedChannelSettings>()
const SETTINGS_CACHE_TTL_MS = 60 * 1000 // 1 minute cache

// ============================================================
// Main Functions
// ============================================================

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
      enableCivilServices: data.enableCivilServices ?? false,
      enableConversationSummary: data.enableConversationSummary ?? true,
      enableCustomerProfile: data.enableCustomerProfile ?? true,
      enableBusinessHoursContext: data.enableBusinessHoursContext ?? true,
      enableKnowledgeBase: data.enableKnowledgeBase ?? true,
      enableTicketCreation: data.enableTicketCreation ?? true,
      enableHumanHandoff: data.enableHumanHandoff ?? true,
      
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
      console.error('Failed to check quota:', error.message)
      return { canSend: false, reason: 'Quota check failed' }
    }
    
    return {
      canSend: data?.canSend ?? false,
      reason: data?.reason,
      limit: data?.limit,
      used: data?.used,
      dailyRemaining: data?.dailyRemaining,
      monthlyRemaining: data?.monthlyRemaining,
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
  provider: string
): Promise<ApiKeyResult> {
  try {
    const { data, error } = await supabase.rpc('get_tenant_api_key', {
      p_tenant_id: tenantId,
      p_provider: provider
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
      civilServices: limits.enableCivilServices,
      conversationSummary: limits.enableConversationSummary,
      customerProfile: limits.enableCustomerProfile,
      businessHoursContext: limits.enableBusinessHoursContext,
      knowledgeBase: limits.enableKnowledgeBase && channelSettings.kbSearchEnabled,
      ticketCreation: limits.enableTicketCreation && channelSettings.ticketFlowEnabled,
      humanHandoff: limits.enableHumanHandoff && channelSettings.humanHandoffEnabled,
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
    parts.push('Keep responses SHORT and DIRECT. Users on this channel expect quick answers.')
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
  
  // Custom prompt addition
  if (channel.customPromptAddition) {
    parts.push(`\nADDITIONAL INSTRUCTIONS:\n${channel.customPromptAddition}`)
  }
  
  if (parts.length === 0) return ''
  
  return `\n=== ${channel.displayName.toUpperCase()} CHANNEL RULES ===\n${parts.join('\n')}\n`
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
