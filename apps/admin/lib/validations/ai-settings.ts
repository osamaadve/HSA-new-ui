import { z } from "zod"

// Shared validation messages (Arabic)
const msg = {
    required: "هذا الحقل مطلوب",
    min: (n: number) => `يجب أن تكون القيمة ${n} على الأقل`,
    max: (n: number) => `يجب ألا تتجاوز القيمة ${n}`,
    between: (min: number, max: number) => `يجب أن تكون القيمة بين ${min} و ${max}`,
    positiveInt: "يجب أن يكون رقماً صحيحاً موجباً",
    invalidNumber: "يجب أن يكون رقماً صحيحاً",
    invalidApiKey: "مفتاح API غير صالح",
    apiKeyMin: "يجب أن يكون مفتاح API 8 أحرف على الأقل",
}

// --- Helpers (use transform().pipe() to preserve output types) ---

/** Coerce empty/null/undefined → null, otherwise Number(v), then validate as nullable positive int */
const nullablePositiveInt = z.unknown()
    .transform((v) => (v === "" || v === undefined || v === null ? null : Number(v)))
    .pipe(
        z.number({ invalid_type_error: msg.invalidNumber })
            .int(msg.positiveInt)
            .positive(msg.positiveInt)
            .nullable()
    )

/** Nullable positive int with explicit upper bound — prevents DB integer overflow (max 2,147,483,647) */
const nullablePositiveIntMax = (maxVal: number) =>
    z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? null : Number(v)))
        .pipe(
            z.number({ invalid_type_error: msg.invalidNumber })
                .int(msg.positiveInt)
                .positive(msg.positiveInt)
                .max(maxVal, msg.max(maxVal))
                .nullable()
        )

/** Coerce to number, validate as positive int (required) */
const requiredPositiveInt = z.unknown()
    .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
    .pipe(
        z.number({ required_error: msg.required, invalid_type_error: msg.invalidNumber })
            .int(msg.positiveInt)
            .positive(msg.positiveInt)
            .optional()
    )

/** Coerce to number, validate as positive int with an explicit upper bound (required) */
const requiredPositiveIntMax = (maxVal: number) =>
    z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(
            z.number({ required_error: msg.required, invalid_type_error: msg.invalidNumber })
                .int(msg.positiveInt)
                .positive(msg.positiveInt)
                .max(maxVal, msg.max(maxVal))
                .optional()
        )

/** Coerce to number, validate as float between min and max */
const floatBetween = (min: number, max: number) =>
    z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(
            z.number({ required_error: msg.required, invalid_type_error: msg.invalidNumber })
                .min(min, msg.min(min))
                .max(max, msg.max(max))
                .optional()
        )

/** Nullable float between min and max — DB: numeric(3,2) CHECK (col BETWEEN min AND max) */
const nullableFloatBetween = (min: number, max: number) =>
    z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? null : Number(v)))
        .pipe(
            z.number({ invalid_type_error: msg.invalidNumber })
                .min(min, msg.min(min))
                .max(max, msg.max(max))
                .nullable()
        )

/** Nullable number (≥0) for cost fields — DB: numeric(10,6) nullable */
const nullableNonNegativeNumber = z.unknown()
    .transform((v) => (v === "" || v === undefined || v === null ? null : Number(v)))
    .pipe(
        z.number({ invalid_type_error: msg.invalidNumber })
            .min(0, msg.min(0))
            .nullable()
    )

/** Coerce empty string → null for optional text fields */
const nullableString = z.unknown()
    .transform((v) => (v === "" || v === undefined || v === null ? null : String(v)))
    .pipe(z.string().nullable())

// ============================================================
// Subscription Tier Edit Schema
// ============================================================

export const subscriptionTierSchema = z.object({
    // Quotas (all nullable — null = unlimited)
    messages_per_day: nullablePositiveInt,
    messages_per_month: nullablePositiveInt,
    ai_tokens_per_month: nullablePositiveInt,
    // Rate limits
    messages_per_minute: requiredPositiveInt,
    messages_per_hour: requiredPositiveInt,
    cooldown_after_limit_seconds: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).optional()),
    contact_messages_per_day: requiredPositiveInt,
    max_channels: requiredPositiveInt,
    // Model settings
    primary_ai_provider: z.enum(["groq", "gemini", "openai", "anthropic"], {
        required_error: msg.required,
    }),
    fallback_enabled: z.boolean(),
    model_temperature: floatBetween(0, 2),
    max_response_tokens: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(64, msg.min(64)).max(16384, msg.max(16384)).optional()),
    max_input_message_length: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(100, msg.min(100)).max(100000, msg.max(100000)).optional()),
    // Model names
    gemini_model: z.string().min(1, msg.required).optional(),
    groq_model: z.string().min(1, msg.required).optional(),
    openai_model: z.string().min(1, msg.required).optional(),
    anthropic_model: z.string().min(1, msg.required).optional(),
    embedding_model: z.string().min(1, msg.required).optional(),
    embedding_provider: z.enum(["gemini", "openai"]).optional(),
    fallback_provider_order: z.array(z.string()).nullable().optional(),
    // System prompt
    base_system_prompt: nullableString,
    system_prompt_language: z.enum(["auto", "en", "ar", "bilingual"]).optional(),
    // Task temperatures — DB: numeric(3,2) CHECK (BETWEEN 0 AND 2)
    classification_temperature: floatBetween(0, 2),
    summarization_temperature: floatBetween(0, 2),
    analysis_temperature: floatBetween(0, 2),
    // Task max tokens
    classification_max_tokens: requiredPositiveInt,
    summarization_max_tokens: requiredPositiveInt,
    analysis_max_tokens: requiredPositiveInt,
    // Retry & Failover
    max_retries: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(10, msg.max(10)).optional()),
    initial_retry_delay_ms: requiredPositiveInt,
    key_cooldown_ms: requiredPositiveInt,
    // Safety
    content_filter_level: z.enum(["off", "standard", "strict"]).optional(),
    auto_escalate_after_turns: nullablePositiveInt,
    escalate_on_negative_sentiment: z.boolean().optional(),
    // Channels
    allowed_channels: z.array(z.string()).nullable().optional(),
    // Context & History
    max_history_messages: requiredPositiveInt,
    max_context_chars: requiredPositiveInt,
    max_messages_per_session: requiredPositiveInt,
    max_history_chars_per_message: requiredPositiveInt,
    recent_messages_to_keep: requiredPositiveInt,
    chars_per_token: requiredPositiveInt,
    // Smart Context
    max_relevant_older_messages: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).optional()),
    relevance_threshold: nullableFloatBetween(0, 1),
    // Cache TTLs (ms) — DB: integer NOT NULL
    summary_cache_ttl_ms: requiredPositiveInt,
    category_cache_ttl_ms: requiredPositiveInt,
    entity_cache_ttl_ms: requiredPositiveInt,
    state_cache_ttl_ms: requiredPositiveInt,
    profile_cache_ttl_ms: requiredPositiveInt,
    problem_cache_ttl_ms: requiredPositiveInt,
    intent_cache_ttl_ms: requiredPositiveInt,
    examples_cache_ttl_ms: requiredPositiveInt,
    business_hours_cache_ttl_ms: requiredPositiveInt,
    services_cache_ttl_ms: requiredPositiveInt,
    districts_cache_ttl_ms: requiredPositiveInt,
    products_cache_ttl_ms: requiredPositiveInt,
    multi_problem_cache_ttl_ms: requiredPositiveInt,
    // Duplicate detection
    duplicate_check_hours_back: requiredPositiveInt,
    duplicate_similarity_threshold: nullableFloatBetween(0, 1),
    duplicate_block_threshold: nullableFloatBetween(0, 1),
    duplicate_block_hours: requiredPositiveInt,
    // KB search
    kb_match_count: requiredPositiveInt,
    kb_match_threshold: nullableFloatBetween(0, 1),
    // Context display limits — DB: integer NOT NULL CHECK (> 0)
    max_services_in_context: requiredPositiveInt,
    max_districts_in_context: requiredPositiveInt,
    max_product_categories_in_context: requiredPositiveInt,
    max_products_per_category_in_context: requiredPositiveInt,
    customer_profile_ticket_limit: requiredPositiveInt,
    // Other config
    summary_max_chars: requiredPositiveInt,
    embedding_max_input_chars: requiredPositiveInt,
    multi_problem_confidence_threshold: nullableFloatBetween(0, 1),
    min_messages_for_ticket_analysis: requiredPositiveInt,
    // Feature toggles (all 20)
    enable_knowledge_base: z.boolean().optional(),
    enable_ticket_creation: z.boolean().optional(),
    enable_human_handoff: z.boolean().optional(),
    enable_duplicate_detection: z.boolean().optional(),
    enable_entity_extraction: z.boolean().optional(),
    enable_conversation_state: z.boolean().optional(),
    enable_problem_refinement: z.boolean().optional(),
    enable_conversation_summary: z.boolean().optional(),
    enable_multi_problem_detection: z.boolean().optional(),
    enable_customer_profile: z.boolean().optional(),
    enable_smart_context: z.boolean().optional(),
    enable_category_context: z.boolean().optional(),
    enable_service_context: z.boolean().optional(),
    enable_product_context: z.boolean().optional(),
    enable_district_context: z.boolean().optional(),
    enable_business_hours_context: z.boolean().optional(),
    enable_intent_classification: z.boolean().optional(),
    enable_few_shot_learning: z.boolean().optional(),
    enable_structured_output: z.boolean().optional(),
    enable_services: z.boolean().optional(),
}).partial()

export type SubscriptionTierFormValues = z.infer<typeof subscriptionTierSchema>

// ============================================================
// Provider Edit Schema
// ============================================================

export const providerEditSchema = z.object({
    isEnabled: z.boolean().optional(),
    isDefaultFallback: z.boolean().optional(),
    defaultChatModel: z.string().min(1, "اسم النموذج مطلوب").optional(),
    defaultEmbeddingModel: nullableString,
    requestsPerMinuteLimit: nullablePositiveInt,
    requestsPerDayLimit: nullablePositiveInt,
    tokensPerMinuteLimit: nullablePositiveInt,
    costPer1kInputTokens: nullableNonNegativeNumber,
    costPer1kOutputTokens: nullableNonNegativeNumber,
    apiBaseUrl: nullableString,
    apiVersion: nullableString,
})

export type ProviderEditFormValues = z.infer<typeof providerEditSchema>

// ============================================================
// Channel Edit Schema
// ============================================================

// Global channel defaults edit schema (snake_case keys for update_channel_default RPC)
export const channelEditSchema = z.object({
    preferred_response_style: z.enum(["concise", "detailed", "adaptive"]).optional(),
    emoji_frequency: z.enum(["none", "minimal", "moderate", "frequent"]).optional(),
    default_greeting: nullableString,
    default_greeting_ar: nullableString,
    max_message_length: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(100, msg.min(100)).max(100000, msg.max(100000)).optional()),
    default_language: z.enum(["en", "ar"]).optional(),
    max_consecutive_ai_messages: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(20, msg.max(20)).optional()),
    session_timeout_minutes: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(1440, msg.max(1440)).optional()),
    response_delay_min_ms: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(30000, msg.max(30000)).optional()),
    response_delay_max_ms: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(30000, msg.max(30000)).optional()),
    typing_indicator_enabled: z.boolean().optional(),
    language_detection_enabled: z.boolean().optional(),
    welcome_flow_enabled: z.boolean().optional(),
    use_emojis: z.boolean().optional(),
    // Feature toggles
    ai_enabled: z.boolean().optional(),
    kb_search_enabled: z.boolean().optional(),
    ticket_flow_enabled: z.boolean().optional(),
    human_handoff_enabled: z.boolean().optional(),
    auto_ticket_creation: z.boolean().optional(),
}).refine(
    (data) => {
        if (data.response_delay_min_ms !== undefined && data.response_delay_max_ms !== undefined) {
            return data.response_delay_min_ms <= data.response_delay_max_ms
        }
        return true
    },
    {
        message: "الحد الأدنى للتأخير يجب أن يكون أقل من أو يساوي الحد الأقصى",
        path: ["response_delay_min_ms"],
    }
)

export type ChannelEditFormValues = z.infer<typeof channelEditSchema>

// Tenant channel settings schema (camelCase keys for upsert_tenant_ai_channel_settings RPC)
// Covers all 26 tenant_ai_channel_settings override fields
export const tenantChannelSettingsSchema = z.object({
    // Response style
    responseStyle: z.enum(["concise", "detailed", "adaptive"]).optional(),
    // Emoji
    useEmojis: z.boolean().optional(),
    emojiFrequency: z.enum(["none", "minimal", "moderate", "frequent"]).optional(),
    // Message limits
    maxMessageLength: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(100, msg.min(100)).max(100000, msg.max(100000)).optional()),
    // Timing
    typingIndicatorEnabled: z.boolean().optional(),
    responseDelayMinMs: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(30000, msg.max(30000)).optional()),
    responseDelayMaxMs: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(30000, msg.max(30000)).optional()),
    // Language
    languageDetectionEnabled: z.boolean().optional(),
    language: z.enum(["en", "ar"]).optional(),
    // Conversation flow
    welcomeFlowEnabled: z.boolean().optional(),
    maxConsecutiveAiMessages: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(20, msg.max(20)).optional()),
    // Greetings
    customGreeting: nullableString,
    customGreetingAr: nullableString,
    customPromptAddition: nullableString,
    // Advanced
    forbiddenTopics: z.array(z.string()).nullable().optional(),
    escalationKeywords: z.array(z.string()).nullable().optional(),
    personalityTraits: z.record(z.unknown()).nullable().optional(),
    // Automation
    autoTicketCreation: z.boolean().optional(),
    requireNameBeforeTicket: z.boolean().optional(),
    sendSatisfactionSurvey: z.boolean().optional(),
    sessionTimeoutMinutes: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(1440, msg.max(1440)).optional()),
    rateLimitOverride: z.record(z.number()).nullable().optional(),
    // Feature toggles
    aiEnabled: z.boolean().optional(),
    kbSearchEnabled: z.boolean().optional(),
    ticketFlowEnabled: z.boolean().optional(),
    humanHandoffEnabled: z.boolean().optional(),
}).refine(
    (data) => {
        if (data.responseDelayMinMs !== undefined && data.responseDelayMaxMs !== undefined) {
            return data.responseDelayMinMs <= data.responseDelayMaxMs
        }
        return true
    },
    {
        message: "الحد الأدنى للتأخير يجب أن يكون أقل من أو يساوي الحد الأقصى",
        path: ["responseDelayMinMs"],
    }
)

export type TenantChannelSettingsFormValues = z.infer<typeof tenantChannelSettingsSchema>

// ============================================================
// Credential Add Schema
// ============================================================

export const credentialAddSchema = z.object({
    provider: z.enum(["gemini", "groq", "openai", "anthropic", "embedding"], {
        required_error: "يجب اختيار المزود",
    }),
    apiKey: z.string()
        .min(8, msg.apiKeyMin)
        .max(512, "مفتاح API طويل جداً"),
    keyName: nullableString,
    priority: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? 1 : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(10, msg.max(10))),
    dailyLimit: nullablePositiveInt,
    hourlyLimit: nullablePositiveInt,
    monthlyTokenLimit: nullablePositiveInt,
    allowedModels: z.array(z.string()).nullable().optional(),
})

export type CredentialAddFormValues = z.infer<typeof credentialAddSchema>

// ============================================================
// Credential Edit Schema (no apiKey change)
// ============================================================

export const credentialEditSchema = z.object({
    keyName: nullableString,
    priority: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? 1 : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(10, msg.max(10))),
    dailyLimit: nullablePositiveInt,
    hourlyLimit: nullablePositiveInt,
    monthlyTokenLimit: nullablePositiveInt,
    allowedModels: z.array(z.string()).nullable().optional(),
})

export type CredentialEditFormValues = z.infer<typeof credentialEditSchema>

// ============================================================
// Tenant AI Limits Edit Schema
// ============================================================

export const tenantAiLimitsSchema = z.object({
    // Quotas — capped at DB integer max (2,147,483,647) to prevent overflow
    messagesPerDay: nullablePositiveIntMax(2147483647),
    messagesPerMonth: nullablePositiveIntMax(2147483647),
    aiTokensPerMonth: nullablePositiveIntMax(2147483647),
    // Rate limits
    messagesPerMinute: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(60, msg.max(60)).optional()),
    messagesPerHour: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(1, msg.min(1)).max(1000, msg.max(1000)).optional()),
    cooldownAfterLimitSeconds: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).optional()),
    contactMessagesPerDay: nullablePositiveIntMax(2147483647),
    // Model settings
    primaryAiProvider: z.enum(["groq", "gemini", "openai", "anthropic"]).optional(),
    fallbackEnabled: z.boolean().optional(),
    modelTemperature: floatBetween(0, 2).optional(),
    maxResponseTokens: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(128, msg.min(128)).max(16384, msg.max(16384)).optional()),
    maxInputMessageLength: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int(msg.positiveInt).min(100, msg.min(100)).max(100000, msg.max(100000)).optional()),
    // Model names
    geminiModel: z.string().min(1).optional(),
    groqModel: z.string().min(1).optional(),
    openaiModel: z.string().min(1).optional(),
    anthropicModel: z.string().min(1).optional(),
    embeddingModel: z.string().min(1).optional(),
    embeddingProvider: z.enum(["gemini", "openai"]).optional(),
    fallbackProviderOrder: z.array(z.string()).nullable().optional(),
    // System prompt
    baseSystemPrompt: nullableString,
    systemPromptLanguage: z.enum(["auto", "en", "ar", "bilingual"]).optional(),
    // Task temperatures
    classificationTemperature: floatBetween(0, 2),
    summarizationTemperature: floatBetween(0, 2),
    analysisTemperature: floatBetween(0, 2),
    // Task max tokens
    classificationMaxTokens: requiredPositiveIntMax(16384),
    summarizationMaxTokens: requiredPositiveIntMax(16384),
    analysisMaxTokens: requiredPositiveIntMax(16384),
    // Retry & Failover
    maxRetries: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(10, msg.max(10)).optional()),
    initialRetryDelayMs: requiredPositiveIntMax(30000),
    keyCooldownMs: requiredPositiveIntMax(3600000),
    // Context & History
    maxHistoryMessages: requiredPositiveIntMax(500),
    maxContextChars: requiredPositiveIntMax(500000),
    maxMessagesPerSession: requiredPositiveIntMax(1000),
    maxHistoryCharsPerMessage: requiredPositiveIntMax(50000),
    recentMessagesToKeep: requiredPositiveIntMax(100),
    charsPerToken: requiredPositiveIntMax(10),
    // Smart Context
    maxRelevantOlderMessages: z.unknown()
        .transform((v) => (v === "" || v === undefined || v === null ? undefined : Number(v)))
        .pipe(z.number({ invalid_type_error: msg.invalidNumber }).int().min(0, msg.min(0)).max(50, msg.max(50)).optional()),
    relevanceThreshold: nullableFloatBetween(0, 1),
    // Cache TTLs (ms) — max 86400000 = 24 hours (DB integer max = 2,147,483,647)
    summaryCacheTtlMs: requiredPositiveIntMax(86400000),
    categoryCacheTtlMs: requiredPositiveIntMax(86400000),
    entityCacheTtlMs: requiredPositiveIntMax(86400000),
    stateCacheTtlMs: requiredPositiveIntMax(86400000),
    profileCacheTtlMs: requiredPositiveIntMax(86400000),
    problemCacheTtlMs: requiredPositiveIntMax(86400000),
    intentCacheTtlMs: requiredPositiveIntMax(86400000),
    examplesCacheTtlMs: requiredPositiveIntMax(86400000),
    businessHoursCacheTtlMs: requiredPositiveIntMax(86400000),
    servicesCacheTtlMs: requiredPositiveIntMax(86400000),
    districtsCacheTtlMs: requiredPositiveIntMax(86400000),
    productsCacheTtlMs: requiredPositiveIntMax(86400000),
    multiProblemCacheTtlMs: requiredPositiveIntMax(86400000),
    // KB search
    kbMatchCount: requiredPositiveIntMax(50),
    kbMatchThreshold: nullableFloatBetween(0, 1),
    // Duplicate detection
    duplicateCheckHoursBack: requiredPositiveIntMax(720),
    duplicateSimilarityThreshold: nullableFloatBetween(0, 1),
    duplicateBlockThreshold: nullableFloatBetween(0, 1),
    duplicateBlockHours: requiredPositiveIntMax(720),
    // Context display limits
    maxServicesInContext: requiredPositiveIntMax(200),
    maxDistrictsInContext: requiredPositiveIntMax(500),
    maxProductCategoriesInContext: requiredPositiveIntMax(200),
    maxProductsPerCategoryInContext: requiredPositiveIntMax(100),
    customerProfileTicketLimit: requiredPositiveIntMax(100),
    // Other config
    summaryMaxChars: requiredPositiveIntMax(10000),
    embeddingMaxInputChars: requiredPositiveIntMax(10000),
    multiProblemConfidenceThreshold: nullableFloatBetween(0, 1),
    minMessagesForTicketAnalysis: requiredPositiveIntMax(50),
    // Safety
    contentFilterLevel: z.enum(["off", "standard", "strict"]).optional(),
    autoEscalateAfterTurns: nullablePositiveIntMax(500),
    escalateOnNegativeSentiment: z.boolean().optional(),
    aiEnabled: z.boolean().optional(),
    useOwnApiKeys: z.boolean().optional(),
    // Channels
    allowedChannels: z.array(z.string()).nullable().optional(),
    maxChannels: requiredPositiveIntMax(20),
    // Features (all 20)
    enableKnowledgeBase: z.boolean().optional(),
    enableTicketCreation: z.boolean().optional(),
    enableHumanHandoff: z.boolean().optional(),
    enableDuplicateDetection: z.boolean().optional(),
    enableEntityExtraction: z.boolean().optional(),
    enableConversationState: z.boolean().optional(),
    enableProblemRefinement: z.boolean().optional(),
    enableConversationSummary: z.boolean().optional(),
    enableMultiProblemDetection: z.boolean().optional(),
    enableCustomerProfile: z.boolean().optional(),
    enableSmartContext: z.boolean().optional(),
    enableCategoryContext: z.boolean().optional(),
    enableServiceContext: z.boolean().optional(),
    enableProductContext: z.boolean().optional(),
    enableDistrictContext: z.boolean().optional(),
    enableBusinessHoursContext: z.boolean().optional(),
    enableIntentClassification: z.boolean().optional(),
    enableFewShotLearning: z.boolean().optional(),
    enableStructuredOutput: z.boolean().optional(),
    enableServices: z.boolean().optional(),
}).partial()

export type TenantAiLimitsFormValues = z.infer<typeof tenantAiLimitsSchema>
