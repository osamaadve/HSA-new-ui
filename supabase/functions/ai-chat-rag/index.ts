import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  loadAIConfig,
  checkQuota,
  incrementUsage,
  getApiKey,
  markCredentialFailed,
  getGlobalApiKey,
  markGlobalCredentialFailed,
  incrementCredentialTokenUsage,
  buildChannelPromptAddition,
  getModelForProvider,
  callOpenAICompatible,
  loadGlobalProviders,
  isProviderEnabled,
  isModelAvailable,
  getProviderBaseUrl,
  buildErrorResponse,
  type AIConfig,
  type FeatureToggles,
  type GlobalProviderConfig,
  type ErrorCode,
  type TokenUsage,
} from './ai-settings-loader.ts'
import {
  formatResponseForChannel,
  type FormattedResponse,
} from '../_shared/response-formatter.ts'
import { type ChannelType, buildOverridesFromDB } from '../_shared/channel-types.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Module-level Supabase client (stateless — safe to reuse across requests)
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

// P6-07/P6-08: API keys are now fully DB-driven via global_ai_credentials table.
// Resolution: tenant_ai_credentials (own keys) → global_ai_credentials (platform keys) → skip provider.
// No env-var fallbacks. Keys are managed via getApiKey() and getGlobalApiKey() RPCs.



// ===== BOUNDED CACHE =====
// Generic Map with max size (LRU-style eviction) to prevent unbounded memory growth.
class BoundedMap<K, V> extends Map<K, V> {
  private maxSize: number
  constructor(maxSize: number) {
    super()
    this.maxSize = maxSize
  }
  set(key: K, value: V): this {
    // Evict oldest entry if at capacity
    if (this.size >= this.maxSize && !this.has(key)) {
      const firstKey = this.keys().next().value
      if (firstKey !== undefined) this.delete(firstKey)
    }
    // Delete + re-set to move to end (most recent)
    super.delete(key)
    return super.set(key, value)
  }
}

// Periodic stale-entry cleanup for rate limit map (runs every 5 minutes)
const RATE_LIMIT_CLEANUP_INTERVAL_MS = 5 * 60 * 1000
let lastRateLimitCleanup = Date.now()
function cleanupRateLimitMap(): void {
  const now = Date.now()
  if (now - lastRateLimitCleanup < RATE_LIMIT_CLEANUP_INTERVAL_MS) return
  lastRateLimitCleanup = now
  let cleaned = 0
  for (const [key, entry] of rateLimitMap) {
    if (now > entry.resetTime) {
      rateLimitMap.delete(key)
      cleaned++
    }
  }
  if (cleaned > 0) console.log(`Rate limit cleanup: removed ${cleaned} expired entries, ${rateLimitMap.size} remaining`)
}

// ===== FLOW TRACING =====
// Lightweight request-scoped tracer for timing each phase of the pipeline.
// Each request gets a short ID (e.g., "r:a3f2") for log correlation.
let _reqCounter = 0
class FlowTracer {
  readonly id: string
  private t0: number
  private last: number
  private laps: Array<{ phase: string; ms: number; cumMs: number }> = []
  private meta: Record<string, string | number | boolean> = {}

  constructor(tenant: string, channel: string) {
    const seq = (++_reqCounter).toString(36).padStart(4, '0')
    this.id = `r:${seq}`
    this.t0 = Date.now()
    this.last = this.t0
    this.meta = { tenant: tenant.slice(0, 8), channel }
  }

  /** Record a phase completion. Returns elapsed ms for this lap. */
  lap(phase: string, extra?: string): number {
    const now = Date.now()
    const lapMs = now - this.last
    const cumMs = now - this.t0
    this.laps.push({ phase, ms: lapMs, cumMs })
    this.last = now
    const suffix = extra ? ` (${extra})` : ''
    console.log(`[${this.id}] ✓ ${phase} +${lapMs}ms (${cumMs}ms total)${suffix}`)
    return lapMs
  }

  /** Log a non-timing event within the request. */
  log(msg: string): void {
    const cumMs = Date.now() - this.t0
    console.log(`[${this.id}] ${msg} (${cumMs}ms)`)
  }

  /** Log a warning within the request. */
  warn(msg: string): void {
    const cumMs = Date.now() - this.t0
    console.warn(`[${this.id}] ⚠ ${msg} (${cumMs}ms)`)
  }

  /** Set metadata that appears in the summary. */
  set(key: string, value: string | number | boolean): void {
    this.meta[key] = value
  }

  /** Print final summary with all phase timings. */
  summary(): void {
    const totalMs = Date.now() - this.t0
    const phases = this.laps.map(l => `${l.phase}=${l.ms}ms`).join(' → ')
    const metaStr = Object.entries(this.meta).map(([k, v]) => `${k}=${v}`).join(' ')
    console.log(`[${this.id}] ══ DONE ${totalMs}ms | ${metaStr} | ${phases}`)
  }
}

// ===== EFFECTIVE CACHE TTLs =====
// Default TTLs used when no DB config is available.
// Per-tenant overrides are stored in TENANT_TTL_CACHE to avoid race conditions
// between concurrent requests from different tenants.
interface CacheTTLs {
  summary: number
  category: number
  entity: number
  state: number
  profile: number
  problem: number
  multiProblem: number
  intent: number
  examples: number
  services: number
  districts: number
  products: number
  businessHours: number
}

// Safe defaults when no DB config is loaded yet (e.g. concurrent request before storeTenantTTLs runs)
const DEFAULT_TTLS: CacheTTLs = {
  summary: 300000,
  category: 300000,
  entity: 180000,
  state: 300000,
  profile: 600000,
  problem: 300000,
  multiProblem: 300000,
  intent: 120000,
  examples: 600000,
  services: 300000,
  districts: 600000,
  products: 300000,
  businessHours: 300000,
}

// Per-tenant TTL overrides — prevents race conditions between concurrent requests
const TENANT_TTL_CACHE = new BoundedMap<string, CacheTTLs>(100)

// Store per-tenant TTLs from cfg into the cache (called after cfg is loaded)
function storeTenantTTLs(tenantId: string, cfg: import('./ai-settings-loader.ts').AIConfig): void {
  TENANT_TTL_CACHE.set(tenantId, {
    summary: cfg.limits.summaryCacheTtlMs,
    category: cfg.limits.categoryCacheTtlMs,
    entity: cfg.limits.entityCacheTtlMs,
    state: cfg.limits.stateCacheTtlMs,
    profile: cfg.limits.profileCacheTtlMs,
    problem: cfg.limits.problemCacheTtlMs,
    multiProblem: cfg.limits.multiProblemCacheTtlMs,
    intent: cfg.limits.intentCacheTtlMs,
    examples: cfg.limits.examplesCacheTtlMs,
    services: cfg.limits.servicesCacheTtlMs,
    districts: cfg.limits.districtsCacheTtlMs,
    products: cfg.limits.productsCacheTtlMs,
    businessHours: cfg.limits.businessHoursCacheTtlMs,
  })
}

// Get effective TTL for a tenant — returns safe defaults if storeTenantTTLs() hasn't run yet
function getEffectiveTTL(tenantId: string): CacheTTLs {
  return TENANT_TTL_CACHE.get(tenantId) ?? DEFAULT_TTLS
}


const SUMMARY_CACHE = new BoundedMap<string, { summary: string; messageCount: number; timestamp: number }>(500)

// P6-01: Category caching to reduce RPC calls
const CATEGORY_CACHE = new BoundedMap<string, { categories: Category[]; timestamp: number }>(100)

// P3-02: Entity extraction types and cache
interface ExtractedEntities {
  room_number?: string
  customer_name?: string
  phone_number?: string
  date?: string
  time?: string
  location?: string
  issue_type?: string
  priority_hint?: string
  additional_details?: string[]
}
const ENTITY_CACHE = new BoundedMap<string, { entities: ExtractedEntities; timestamp: number }>(500)

// P3-03: Conversation State Machine
type ConversationPhase =
  | 'greeting'           // Initial greeting, no problem identified yet
  | 'general_inquiry'    // Informational questions (services, offerings, FAQs) — not a support problem
  | 'problem_discovery'  // Customer describing their issue
  | 'info_gathering'     // AI asking clarifying questions
  | 'solution_offering'  // AI proposing solutions or ticket creation
  | 'confirmation'       // Waiting for customer confirmation
  | 'resolution'         // Issue resolved or ticket created
  | 'escalation'         // Handoff to human requested

interface ConversationState {
  phase: ConversationPhase
  problemIdentified: boolean
  ticketOffered: boolean
  ticketOfferPending: boolean  // True when AI has offered to create a ticket and waiting for confirmation
  ticketOfferTimestamp: number // When the offer was made (for expiration)
  confirmationPending: boolean
  turnCount: number
  // Strict flow tracking
  infoGatheringTurns: number   // How many turns spent in info_gathering — forces advance to solution_offering
  problemDiscoveryTurns: number // How many turns spent in problem_discovery — forces advance to info_gathering
  declinedTicket: boolean       // Customer explicitly declined the ticket offer
}

const STATE_CACHE = new BoundedMap<string, { state: ConversationState; timestamp: number }>(500)

// ══════════════════════════════════════════════════════════════
// P3-03: SHARED PATTERN CONSTANTS — single source of truth
// Used by: cold-start reconstruction, hot-path detection, legacy fallback
// ══════════════════════════════════════════════════════════════
const PATTERNS = {
  greeting: [
    'مرحبا', 'السلام', 'صباح', 'مساء', 'أهلا', 'هلا', 'يا هلا', 'هاي', 'الو', 'سلام',
    'hello', 'hi', 'hey', 'good morning', 'good evening',
  ],
  problem: [
    'مشكلة', 'لا يعمل', 'معطل', 'خراب', 'عطل', 'أحتاج', 'ساعدني', 'فقدت', 'ضاع',
    'خطأ', 'فشل', 'توقف', 'بطيء', 'ما يشتغل', 'ما اشتغل', 'يرجى المساعدة',
    'problem', 'issue', 'broken', 'not working', 'need help', 'lost', 'missing',
    'doesn\'t work', 'can\'t', 'unable', 'error', 'fail', 'crash', 'slow', 'stuck',
  ],
  question: [
    'ما هو', 'ما هي', 'أي ', 'هل يمكنك', 'من فضلك', 'أخبرني',
    'what is', 'which', 'can you', 'please tell', 'could you',
  ],
  generalInquiry: [
    'خدمات', 'خدماتكم', 'خدماتك', 'عندكم خدمات', 'ايش خدمات', 'ايش خدماتكم', 'وش خدمات', 'شنو خدمات',
    'تقدموا', 'تقدمون', 'وش تقدم', 'ايش تقدم', 'شنو تقدم', 'شنو عندكم', 'وش عندكم', 'ايش عندكم',
    'ابغى اعرف', 'أبغى أعرف', 'ابغي اعرف', 'أبي أعرف', 'ابي اعرف', 'أود أعرف', 'اعرف عن', 'أعرف عن',
    'معلومات عن', 'اسعار', 'أسعار', 'السعر', 'كم السعر', 'قائمة الأسعار', 'بكم', 'هل عندكم', 'اقدر',
    'price', 'pricing', 'rates',
    'what services', 'your services', 'offer', 'what do you', 'menu', 'catalog',
    'ايش عندك', 'وش عندك', 'شحالتك', 'اخبارك', 'أخبارك', 'كيف حالك', 'شلونك', 'عساك طيب',
  ],
  ticketOffer: [
    'إنشاء تذكرة', 'فتح تذكرة', 'تذكرة دعم',
    'create a ticket', 'open a ticket', 'support ticket',
    'هل تود أن أنشئ', 'would you like me to create',
    'أنشئ لك تذكرة', 'create a ticket for you',
    'سأقوم بإعداد تذكرة', 'إعداد تذكرة الدعم',
  ],
  confirmation: [
    'نعم', 'أجل', 'موافق', 'تمام', 'اكيد', 'بالتأكيد', 'أوافق', 'ايوة', 'أيوا', 'اي',
    'اه', 'طيب', 'ماشي', 'تفضل', 'خلاص', 'اوكي', 'يلا', 'ابي', 'أبي',
    'سوي', 'المناسب', 'تبغاه',
    'yes', 'ok', 'okay', 'sure', 'confirm', 'please do', 'go ahead',
    'yep', 'yeah', 'absolutely', 'do it', 'proceed',
  ],
  decline: [
    'لا', 'ما أبي', 'ما ابي', 'ماابي', 'مابي', 'مو', 'ما أبغى', 'لا شكرا', 'ما يحتاج', 'مب', 'مش محتاج',
    'خلاص لا', 'بعدين', 'مو الحين', 'لا أحتاج',
    'no', 'nope', 'no thanks', 'don\'t', 'not now', 'cancel', 'never mind', 'forget it',
    'not really', 'maybe later', 'skip',
  ],
  escalation: [
    'موظف', 'بشري', 'إنسان', 'مدير', 'مسؤول', 'تصعيد', 'شخص حقيقي', 'كلم شخص', 'ابي اكلم احد',
    'human', 'agent', 'person', 'manager', 'supervisor', 'speak to someone',
    'real person', 'talk to someone', 'representative', 'live agent', 'escalate',
  ],
  resolution: [
    'شكرا', 'مشكور', 'تم', 'حل', 'انتهى', 'الحمد لله', 'ممتاز', 'رائع', 'كفو',
    'الله يعطيك العافية', 'يعطيك العافية', 'جزاك الله خير',
    'thank', 'thanks', 'solved', 'resolved', 'done', 'great', 'perfect', 'awesome', 'that worked', 'fixed',
  ],
  nameAsk: [
    'ما هو اسمك', 'اسمك الكريم', 'معرفة اسمك', 'what is your name',
  ],
} as const

// P3-04: Customer profile context
interface CustomerTicket {
  ticket_id: string
  ticket_number: string
  subject: string
  status: string
  priority: string
  category_name: string
  created_at: string
  resolved_at: string | null
  days_ago: number
}

interface CustomerProfile {
  tickets: CustomerTicket[]
  hasHistory: boolean
  recentIssueTypes: string[]
}

const PROFILE_CACHE = new BoundedMap<string, { profile: CustomerProfile; timestamp: number }>(200)

// P2-05: Duplicate Ticket Detection
interface SimilarTicket {
  ticket_id: string
  ticket_number: string
  subject: string
  status: string
  category_name: string
  created_at: string
  similarity_score: number
}

// P3-05: Multi-turn Problem Refinement
interface ProblemDetails {
  initialDescription: string      // First problem statement
  refinedDescription: string      // Evolved description with all details
  clarifications: string[]        // List of clarifying details added
  affectedItem?: string           // What's affected (room, device, service)
  location?: string               // Where the problem is
  timing?: string                 // When it started/occurs
  severity?: 'low' | 'medium' | 'high' | 'urgent'
  attemptedSolutions?: string[]   // What customer already tried
  lastUpdated: number             // Timestamp
}

const PROBLEM_CACHE = new BoundedMap<string, ProblemDetails>(500)

// P5-03: Multi-Problem Detection
interface DetectedProblem {
  id: string
  description: string
  category?: string
  keywords: string[]
  confidence: number
}

interface MultiProblemAnalysis {
  hasMultipleProblems: boolean
  problems: DetectedProblem[]
  primaryProblem?: DetectedProblem
  suggestion?: string
}

const MULTI_PROBLEM_CACHE = new BoundedMap<string, { analysis: MultiProblemAnalysis; timestamp: number }>(500)

// ============================================================
// P7-01: Intent Classification Layer
// ============================================================
// Pre-classify customer intent before main response generation
// This enables specialized handling for different intent types

type CustomerIntent =
  | 'FAQ'           // General knowledge question
  | 'COMPLAINT'     // Expressing dissatisfaction
  | 'REQUEST'       // Requesting action/service
  | 'GREETING'      // Initial greeting
  | 'CONFIRMATION'  // Confirming previous suggestion
  | 'ESCALATION'    // Requesting human agent
  | 'FOLLOW_UP'     // Following up on previous issue
  | 'DECLINE'       // Declining/refusing an offer
  | 'UNKNOWN'       // Cannot determine intent

interface IntentClassification {
  intent: CustomerIntent
  confidence: number
  reasoning: string
  sub_intent?: string  // e.g., "maintenance_request", "billing_question"
  tokenUsage?: number  // Task 4.20: token usage from LLM call
}

const INTENT_CACHE = new BoundedMap<string, { classification: IntentClassification; timestamp: number }>(1000)

// ============================================================
// P7-02: Few-Shot Learning
// ============================================================
// Tenant-specific example conversations for AI training

interface ChatExample {
  scenario_type: string
  customer_message: string
  expected_response: string
  language: string
}

const EXAMPLES_CACHE = new BoundedMap<string, { examples: ChatExample[]; timestamp: number }>(100)

// ============================================================
// SERVICES INTEGRATION (Phase 4)
// ============================================================
// Service catalog and district context for tenants with services

interface ServiceCatalogEntry {
  id: string
  name_ar: string
  name_en: string | null
  description_ar: string | null
  section_code: string
  section_name: string | null
  agency_name: string | null
  category_id: string | null
  category_name: string | null
  fee: number | null
  fee_text: string | null
  duration_hours: number | null
  duration_text: string | null
  conditions: unknown[] | null
  required_documents: unknown[] | null
  workflow: unknown[] | null
  legal_reference: string | null
  is_featured: boolean
}

interface ProductCatalogEntry {
  id: string
  name_ar: string
  name_en: string | null
  description_ar: string | null
  description_en: string | null
  short_description_ar: string | null
  price: number | null
  sale_price: number | null
  currency: string
  has_discount: boolean
  discount_percentage: number | null
  sku: string | null
  in_stock: boolean
  stock_quantity: number | null
  is_featured: boolean
  category_id: string | null
  category_name_ar: string | null
  category_name_en: string | null
  parent_category_name: string | null
  tags: unknown[] | null
  specifications: unknown[] | null
  thumbnail_url: string | null
}

interface ProductCategory {
  id: string
  name_ar: string
  name_en: string | null
  description_ar: string | null
  parent_id: string | null
  parent_name: string | null
  is_featured: boolean
  icon: string | null
  product_count: number
}

interface District {
  id: string
  code: string
  name_ar: string
  name_en: string | null
  population: number | null
  area_km2: number | null
}

// Caches for services data
const SERVICES_CACHE = new BoundedMap<string, { services: ServiceCatalogEntry[]; timestamp: number; available: boolean }>(100)

const DISTRICTS_CACHE = new BoundedMap<string, { districts: District[]; timestamp: number; available: boolean }>(100)

// Products catalog cache
const PRODUCTS_CACHE = new BoundedMap<string, { products: ProductCatalogEntry[]; categories: ProductCategory[]; timestamp: number; available: boolean }>(100)

// ============================================================
// P7-04: Structured Output Mode
// ============================================================
// JSON-based responses with action routing for predictable parsing

type SuggestedAction = 'create_ticket' | 'escalate' | 'provide_info' | 'ask_question' | 'none'
type DetectedSentiment = 'positive' | 'neutral' | 'frustrated' | 'angry'

interface StructuredResponse {
  response_text: string
  suggested_action: SuggestedAction
  action_confidence: number // 0.0 - 1.0
  needs_clarification: boolean
  detected_sentiment: DetectedSentiment
}

// ============================================================
// Business Hours & Holiday Context
// ============================================================
// Provide AI with awareness of support availability

interface Holiday {
  name: string
  date: string
}

interface WorkingDay {
  enabled: boolean
  start: string
  end: string
}

interface BusinessHoursSettings {
  working_hours?: Record<string, WorkingDay>
  holidays?: Holiday[]
  timezone?: string
}

interface BusinessHoursContext {
  isWithinBusinessHours: boolean
  currentStatus: string // e.g., "متصل الآن", "مغلق - نعود غداً 9 صباحاً"
  nextAvailable?: string
  isHoliday: boolean
  holidayName?: string
}

const BUSINESS_HOURS_CACHE = new BoundedMap<string, { settings: BusinessHoursSettings; timestamp: number }>(100)

// P2-06: Simple in-memory rate limiting (per user per minute)
const rateLimitMap = new BoundedMap<string, { count: number; resetTime: number }>(5000)
const RATE_LIMIT_MAX_REQUESTS = 20
const RATE_LIMIT_WINDOW_MS = 60000 // 1 minute

function checkRateLimit(userId: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now()
  const entry = rateLimitMap.get(userId)

  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(userId, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS })
    return { allowed: true }
  }

  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetTime - now) / 1000) }
  }

  entry.count++
  return { allowed: true }
}

// Helper: Sleep function
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

// Shared message type — replaces `any[]` for conversation history throughout the handler
interface ChatMessage {
  role: 'user' | 'model' | 'assistant'
  parts?: Array<{ text: string }>
  content?: string
}

// P2-02: Helper to truncate long messages while preserving meaning
function truncateMessage(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  // Truncate and add indicator
  return text.slice(0, maxLength - 20) + '... [truncated]'
}

// P2-08: Estimate total character count for conversation history
function estimateContextSize(messages: ChatMessage[]): number {
  return messages.reduce((total, msg) => {
    const text = msg.parts?.[0]?.text || msg.content || ''
    return total + text.length
  }, 0)
}

// P3-01: Compute cosine similarity between two vectors
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0
  let dotProduct = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  if (normA === 0 || normB === 0) return 0
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB))
}

// P3-01: Get embedding for a text (supports Gemini and OpenAI providers)
async function getTextEmbedding(
  text: string,
  embeddingModel: string,
  embeddingMaxInputChars: number = 2000,
  embeddingProvider: 'gemini' | 'openai' = 'gemini',
  tenantGeminiKey?: string,
  // DB-driven: tenant's own OpenAI key (from tenant_ai_credentials)
  tenantOpenAIKey?: string,
  supabase?: any,
  // DB-driven base URLs (Task 4.6: from getProviderBaseUrl)
  geminiBaseUrl?: string,
  openaiBaseUrl?: string,
  // Task 4.8: global provider configs for isProviderEnabled check
  globalProviders?: import('./ai-settings-loader.ts').GlobalProviderConfig[],
): Promise<number[] | null> {
  const truncatedText = text.slice(0, embeddingMaxInputChars)

  // Task 4.8: Check if embedding provider is globally enabled
  if (globalProviders && globalProviders.length > 0) {
    if (!isProviderEnabled(globalProviders, embeddingProvider)) {
      console.warn(`Embedding: provider ${embeddingProvider} is disabled globally, skipping`)
      return null
    }
  }

  // OpenAI embedding path
  if (embeddingProvider === 'openai') {
    // DB-driven: try tenant's own OpenAI key first, then global platform key
    let openaiKey = tenantOpenAIKey
    let openaiCredentialId: string | undefined

    // If no tenant key, try global OpenAI key from DB
    if (!openaiKey && supabase) {
      const globalOpenai = await getGlobalApiKey(supabase, 'openai', embeddingModel)
      if (globalOpenai.apiKey) {
        openaiKey = globalOpenai.apiKey
        openaiCredentialId = globalOpenai.credentialId
        console.log('Embedding: using global OpenAI API key')
      }
    }

    if (!openaiKey) {
      console.warn('OpenAI embedding requested but no OpenAI API key available (tenant or global), falling back to Gemini')
    } else {
      try {
        const effectiveOpenaiUrl = openaiBaseUrl || 'https://api.openai.com/v1'
        const response = await fetch(`${effectiveOpenaiUrl}/embeddings`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model: embeddingModel,
            input: truncatedText,
          }),
        })
        if (response.ok) {
          const data = await response.json()
          return data.data?.[0]?.embedding || null
        }
        console.warn(`OpenAI embedding error: ${response.status}`)
        // Mark global credential as failed if it was a global key
        if (openaiCredentialId && supabase) {
          markGlobalCredentialFailed(supabase, openaiCredentialId).catch(() => {})
        }
        return null
      } catch (err) {
        console.error('OpenAI embedding failed:', err)
        if (openaiCredentialId && supabase) {
          markGlobalCredentialFailed(supabase, openaiCredentialId).catch(() => {})
        }
        return null
      }
    }
  }

  // Gemini embedding path (default)
  // DB-driven: try tenant key first, then fall back to global key rotation
  const geminiEmbedCall = async (apiKey: string): Promise<number[] | null> => {
    const effectiveGeminiUrl = geminiBaseUrl || 'https://generativelanguage.googleapis.com/v1beta'
    const url = `${effectiveGeminiUrl}/models/${embeddingModel}:embedContent?key=${apiKey}`
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${embeddingModel}`,
        content: { parts: [{ text: truncatedText }] },
      }),
    })
    if (response.ok) {
      const data = await response.json()
      return data.embedding?.values || null
    }
    const errBody = await response.text().catch(() => '')
    console.warn(`Embedding API ${response.status}: model=${embeddingModel} — ${errBody.slice(0, 200)}`)
    throw { status: response.status, key: apiKey }
  }

  // 1. Try tenant key first (if provided)
  if (tenantGeminiKey) {
    try {
      const result = await geminiEmbedCall(tenantGeminiKey)
      if (result) return result
    } catch (err: any) {
      console.warn(`Embedding: tenant key failed (${err.status}), falling back to global keys`)
    }
  }
  // 2. Fall back to global platform keys (DB-driven via global_ai_credentials)
  if (!supabase) {
    console.warn('Embedding: no supabase client for global key lookup')
    return null
  }
  for (let keyAttempt = 0; keyAttempt < 5; keyAttempt++) {
    const globalResult = await getGlobalApiKey(supabase, 'gemini', embeddingModel)
    if (!globalResult.apiKey) {
      console.warn('Embedding: no global Gemini API key available')
      return null
    }
    try {
      const result = await geminiEmbedCall(globalResult.apiKey)
      if (result) return result
    } catch (err: any) {
      if (globalResult.credentialId) {
        markGlobalCredentialFailed(supabase, globalResult.credentialId)
      }
      if (err.status === 429 || err.status === 401 || err.status === 403) {
        await sleep(500)
        continue
      }
      console.warn(`Embedding API error: ${err.status} for model=${embeddingModel} provider=${embeddingProvider}`)
      return null
    }
  }

  // All global key attempts failed
  console.warn('All global embedding API key attempts failed')
  return null
}

// Embedding cache: avoids re-computing embeddings for identical text within a session
const EMBEDDING_CACHE = new BoundedMap<string, number[]>(200)

// P3-01: Score messages by relevance to current query
// Uses parallel embedding with concurrency cap for throughput without rate-limit bursts
async function scoreMessagesByRelevance(
  messages: ChatMessage[],
  currentQuery: string,
  embeddingOpts?: { model?: string; maxChars?: number; provider?: 'gemini' | 'openai'; tenantGeminiKey?: string; tenantOpenAIKey?: string; supabaseClient?: any; geminiBaseUrl?: string; openaiBaseUrl?: string; globalProviders?: import('./ai-settings-loader.ts').GlobalProviderConfig[] }
): Promise<Array<{ message: ChatMessage; score: number; index: number }>> {
  if (!messages || messages.length === 0) {
    return []
  }

  // Helper: get embedding with cache
  const getCachedEmbedding = async (text: string): Promise<number[] | null> => {
    const cacheKey = simpleHash(text.slice(0, 200))
    const cached = EMBEDDING_CACHE.get(cacheKey)
    if (cached) return cached
    const embedding = await getTextEmbedding(text, embeddingOpts!.model!, embeddingOpts?.maxChars, embeddingOpts?.provider, embeddingOpts?.tenantGeminiKey, embeddingOpts?.tenantOpenAIKey, embeddingOpts?.supabaseClient, embeddingOpts?.geminiBaseUrl, embeddingOpts?.openaiBaseUrl, embeddingOpts?.globalProviders)
    if (embedding) EMBEDDING_CACHE.set(cacheKey, embedding)
    return embedding
  }

  // Get embedding for current query first
  const queryEmbedding = await getCachedEmbedding(currentQuery)
  if (!queryEmbedding) {
    console.warn('Could not get query embedding, using position-based scoring')
    return messages.map((msg, idx) => ({
      message: msg,
      score: 0.5,
      index: idx
    }))
  }

  // Parallel embedding with concurrency cap (3 at a time to avoid rate limits)
  const CONCURRENCY = 3
  const scoredMessages: Array<{ message: ChatMessage; score: number; index: number }> = new Array(messages.length)

  for (let batch = 0; batch < messages.length; batch += CONCURRENCY) {
    const chunk = messages.slice(batch, batch + CONCURRENCY)
    const results = await Promise.all(
      chunk.map(async (msg, i) => {
        const text = msg.parts?.[0]?.text || msg.content || ''
        const msgEmbedding = await getCachedEmbedding(text)
        return {
          message: msg,
          score: msgEmbedding ? cosineSimilarity(queryEmbedding, msgEmbedding) : 0.3,
          index: batch + i,
        }
      })
    )
    for (const r of results) {
      scoredMessages[r.index] = r
    }
  }

  return scoredMessages
}

// P3-01: Select smart context - recent messages + most relevant older ones
async function selectSmartContext(
  allMessages: ChatMessage[],
  currentQuery: string,
  options?: { recentMessagesToKeep?: number; maxRelevantOlder?: number; relevanceThreshold?: number; embeddingModel?: string; embeddingMaxChars?: number; embeddingProvider?: 'gemini' | 'openai'; tenantGeminiKey?: string; tenantOpenAIKey?: string; supabaseClient?: any; geminiBaseUrl?: string; openaiBaseUrl?: string; globalProviders?: import('./ai-settings-loader.ts').GlobalProviderConfig[] }
): Promise<{ selectedMessages: ChatMessage[]; relevanceInfo: string }> {
  const _recentToKeep = options?.recentMessagesToKeep ?? 6
  const _maxRelevantOlder = options?.maxRelevantOlder ?? 4
  const _relevanceThreshold = options?.relevanceThreshold ?? 0.3

  if (allMessages.length <= _recentToKeep) {
    return {
      selectedMessages: allMessages,
      relevanceInfo: 'All messages included (below threshold)'
    }
  }

  // Split into recent and older messages
  const recentMessages = allMessages.slice(-_recentToKeep)
  const olderMessages = allMessages.slice(0, -_recentToKeep)

  // If few older messages, include all
  if (olderMessages.length <= _maxRelevantOlder) {
    return {
      selectedMessages: allMessages,
      relevanceInfo: 'All older messages included (few messages)'
    }
  }

  console.log(`P3-01: Scoring ${olderMessages.length} older messages for relevance`)

  // Score older messages by relevance
  const scoredOlder = await scoreMessagesByRelevance(olderMessages, currentQuery, {
    model: options?.embeddingModel,
    maxChars: options?.embeddingMaxChars,
    provider: options?.embeddingProvider,
    tenantGeminiKey: options?.tenantGeminiKey,
    tenantOpenAIKey: options?.tenantOpenAIKey,
    supabaseClient: options?.supabaseClient,
    geminiBaseUrl: options?.geminiBaseUrl,
    openaiBaseUrl: options?.openaiBaseUrl,
    globalProviders: options?.globalProviders,
  })

  // Filter by threshold and sort by score
  const relevantOlder = scoredOlder
    .filter(m => m.score >= _relevanceThreshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, _maxRelevantOlder)

  // Sort back by original order to maintain conversation flow
  relevantOlder.sort((a, b) => a.index - b.index)

  const selectedOlderMessages = relevantOlder.map(m => m.message)
  const selectedMessages = [...selectedOlderMessages, ...recentMessages]

  const relevanceInfo = `Selected ${selectedOlderMessages.length}/${olderMessages.length} older messages (scores: ${relevantOlder.map(m => m.score.toFixed(2)).join(', ')})`
  console.log(`P3-01: ${relevanceInfo}`)

  return { selectedMessages, relevanceInfo }
}

// P3-02: Extract entities from conversation
async function extractEntities(
  tenantId: string,
  sessionId: string,
  conversationText: string,
  currentMessage: string
): Promise<ExtractedEntities> {
  const now = Date.now()

  // Check cache - get existing entities
  const cached = ENTITY_CACHE.get(sessionId)
  let existingEntities: ExtractedEntities = {}

  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).entity) {
    existingEntities = cached.entities
  }

  // Extract from current message using simple patterns first (fast)
  const quickExtract: ExtractedEntities = { ...existingEntities }

  // Phone number patterns - CHECK FIRST (before room to avoid confusion)
  // Phone numbers are typically 7-14 digits, often starting with 05, 7, +966, etc.
  const phonePatterns = [
    /(?:رقم الهاتف|هاتفي|الجوال|جوالي|رقمي|phone|mobile|tel|whatsapp|واتس)[:\s]*([+\d\s\-()]{7,})/i,
    /(\+?9667\d{8})/,  // Yemen +967
    /(\+?9665\d{8})/,  // Saudi +966
    /(05\d{8})/,       // Saudi mobile 05xxxxxxxx
    /(7\d{8})/,        // Yemen mobile 7xxxxxxxx (9 digits)
    /(\+?\d{10,14})/,  // International format
  ]
  for (const pattern of phonePatterns) {
    const match = currentMessage.match(pattern)
    if (match) {
      const phoneNum = match[1].replace(/[\s\-()]/g, '')
      // Validate it looks like a phone (7+ digits)
      if (phoneNum.replace(/\D/g, '').length >= 7) {
        quickExtract.phone_number = phoneNum
        break
      }
    }
  }

  // Location/Unit identifier patterns (room, unit, apartment, office, desk, etc.)
  // Only match if NOT already identified as phone and is 1-4 digits with context
  const locationPatterns = [
    /(?:غرفة|الغرفة|رقم الغرفة|وحدة|مكتب|room|unit|apartment|office|desk|seat|table)\s*[#:]?\s*(\d{1,4})/i,
    /(\d{1,4})\s*(?:غرفة|room|unit)/i,
  ]
  // Only extract location if no phone was found in same message (avoid confusion)
  if (!quickExtract.phone_number || !currentMessage.match(/\d{7,}/)) {
    for (const pattern of locationPatterns) {
      const match = currentMessage.match(pattern)
      if (match && match[1].length <= 4) { // Location IDs are typically 1-4 digits
        quickExtract.room_number = match[1] // Keep as room_number for compatibility
        break
      }
    }
  }

  // Date patterns (basic)
  const datePatterns = [
    /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/,
    /(اليوم|غدا|أمس|today|tomorrow|yesterday)/i,
  ]
  for (const pattern of datePatterns) {
    const match = currentMessage.match(pattern)
    if (match) {
      quickExtract.date = match[1]
      break
    }
  }

  // Time patterns
  const timePatterns = [
    /(\d{1,2}:\d{2}(?:\s*(?:am|pm|صباحا|مساء))?)/i,
    /(الصباح|المساء|الظهر|morning|afternoon|evening)/i,
  ]
  for (const pattern of timePatterns) {
    const match = currentMessage.match(pattern)
    if (match) {
      quickExtract.time = match[1]
      break
    }
  }

  // Customer name patterns (explicit prefix)
  const namePatterns = [
    /(?:اسمي|أنا|my name is|i am|i'm)\s+([^\d\n،,]{2,30})/i,
    /(?:الاسم|name)[:\s]+([^\d\n،,]{2,30})/i,
    // BUG A: Also match when AI confirms the name back ("اسمك عمار")
    /(?:اسمك|اسمه|اسمها)\s+([^\d\n،,.؟?]{2,30})/i,
  ]
  for (const pattern of namePatterns) {
    const match = currentMessage.match(pattern)
    if (match) {
      // Clean up the name - remove common words and trim
      const name = match[1]
        .replace(/(?:هو|هي|is|are)/gi, '')
        .trim()
      if (name.length >= 2) {
        quickExtract.customer_name = name
        break
      }
    }
  }

  // BUG A fix: Contextual name extraction from conversation history.
  // When ENTITY_CACHE is empty (cold start), scan the conversation for
  // the pattern: AI asked for name → user replied with a short text.
  // This handles bare name replies like "عمار" (no prefix like "اسمي").
  if (!quickExtract.customer_name && conversationText) {
    // 1. Scan history for explicit name patterns (e.g. "اسمي عمار" said earlier)
    for (const pattern of namePatterns) {
      const match = conversationText.match(pattern)
      if (match) {
        const name = match[1].replace(/(?:هو|هي|is|are)/gi, '').trim()
        if (name.length >= 2) {
          quickExtract.customer_name = name
          console.log(`BUG-A: Recovered name "${name}" from history (explicit pattern)`)
          break
        }
      }
    }
  }

  if (!quickExtract.customer_name) {
    // 2. Contextual: AI asked for name in a recent line, user replied next.
    // conversationText is newline-joined history (ASC order)
    const lines = conversationText.split('\n').filter(l => l.trim())
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 10); i--) {
      const line = lines[i].toLowerCase()
      if (PATTERNS.nameAsk.some(p => line.includes(p))) {
        // The NEXT line (user reply) should be the name
        const nextLine = lines[i + 1]?.trim()
        if (nextLine && nextLine.length >= 2 && nextLine.length <= 50 && !/^\d+$/.test(nextLine)) {
          // Exclude lines that look like follow-up questions or confirmations, not names
          const nonNamePats = ['ايوة', 'نعم', 'لا', 'كيف', 'متى', 'وين', 'هل', 'ما ', 'yes', 'no', 'ok']
          if (!nonNamePats.some(p => nextLine.toLowerCase().startsWith(p))) {
            quickExtract.customer_name = nextLine
            console.log(`BUG-A: Recovered name "${nextLine}" from history (contextual: after name question)`)
            break
          }
        }
      }
    }
  }

  if (!quickExtract.customer_name) {
    // 3. Current message is a bare name reply: AI just asked for name, user is responding now
    const lines = conversationText.split('\n').filter(l => l.trim())
    const lastLine = lines[lines.length - 1]?.toLowerCase() || ''
    if (PATTERNS.nameAsk.some(p => lastLine.includes(p))) {
      const trimmed = currentMessage.trim()
      if (trimmed.length >= 2 && trimmed.length <= 50 && !/^\d+$/.test(trimmed)) {
        const nonNamePats = ['ايوة', 'نعم', 'لا', 'كيف', 'متى', 'وين', 'هل', 'ما ', 'yes', 'no', 'ok']
        if (!nonNamePats.some(p => trimmed.toLowerCase().startsWith(p))) {
          quickExtract.customer_name = trimmed
          console.log(`BUG-A: Contextual name from current message: "${trimmed}" (AI just asked for name)`)
        }
      }
    }
  }

  // Update cache with extracted entities
  if (Object.keys(quickExtract).length > 0) {
    ENTITY_CACHE.set(sessionId, {
      entities: quickExtract,
      timestamp: now
    })
    console.log(`P3-02: Extracted entities:`, JSON.stringify(quickExtract))
  }

  return quickExtract
}

// P3-02: Format entities for system prompt (industry-agnostic)
function formatEntitiesForPrompt(entities: ExtractedEntities): string {
  const parts: string[] = []

  if (entities.room_number) parts.push(`Location/Unit ID: ${entities.room_number}`)
  if (entities.customer_name) parts.push(`Customer Name: ${entities.customer_name}`)
  if (entities.phone_number) parts.push(`Phone: ${entities.phone_number}`)
  if (entities.date) parts.push(`Date: ${entities.date}`)
  if (entities.time) parts.push(`Time: ${entities.time}`)
  if (entities.location) parts.push(`Location: ${entities.location}`)
  if (entities.issue_type) parts.push(`Issue Type: ${entities.issue_type}`)

  if (parts.length === 0) return ''

  return `\nEXTRACTED CUSTOMER INFORMATION:\n${parts.join('\n')}\n`
}

// P3-03: Detect conversation phase from messages
function detectConversationPhase(
  sessionId: string,
  messages: ChatMessage[],
  currentMessage: string,
  assistantResponse?: string,
  intentClassification?: IntentClassification  // NEW: Pass intent for smart confirmation detection
): ConversationState {
  const now = Date.now()

  // Get cached state
  const cached = STATE_CACHE.get(sessionId)
  let state: ConversationState = cached?.state || {
    phase: 'greeting',
    problemIdentified: false,
    ticketOffered: false,
    ticketOfferPending: false,
    ticketOfferTimestamp: 0,
    confirmationPending: false,
    turnCount: 0,
    infoGatheringTurns: 0,
    problemDiscoveryTurns: 0,
    declinedTicket: false
  }

  // BUG1 fix: Reconstruct critical state from history on cold start.
  // Edge functions boot fresh isolates, wiping STATE_CACHE between requests.
  // Without this, ticketOfferPending is always false on a new isolate and
  // the confirmation flow never fires.
  //
  // BUG B fix: Only scan the LAST 8 messages (not entire history) and track
  // offer resolution. If user confirmed after the offer, clear pending.
  if (!cached && messages.length > 0) {
    // Use shared PATTERNS constant — single source of truth for all pattern matching

    // Scan ALL messages for problem/escalation/resolution/general-inquiry indicators
    let userTurnsSinceProblem = 0
    let problemFound = false
    let lastEscalation = false
    let lastResolution = false
    let hasGeneralInquiryHistory = false
    for (const msg of messages) {
      const text = (msg.parts?.[0]?.text || msg.content || '').toLowerCase()
      const isAssistant = msg.role === 'model' || msg.role === 'assistant'
      if (!isAssistant) {
        if (PATTERNS.problem.some(p => text.includes(p))) {
          state.problemIdentified = true
          problemFound = true
          userTurnsSinceProblem = 0
          lastEscalation = false
          lastResolution = false
        }
        if (PATTERNS.escalation.some(p => text.includes(p))) {
          lastEscalation = true
        }
        if (PATTERNS.generalInquiry.some(p => text.includes(p))) {
          hasGeneralInquiryHistory = true
        }
      }
      if (isAssistant) {
        if (PATTERNS.resolution.some(p => text.includes(p)) && problemFound) {
          lastResolution = true
        }
      }
      if (problemFound && !isAssistant) {
        userTurnsSinceProblem++
      }
    }

    // Reconstruct approximate phase from turn counts since problem
    if (problemFound) {
      if (userTurnsSinceProblem <= 1) {
        state.phase = 'problem_discovery'
        state.problemDiscoveryTurns = userTurnsSinceProblem
      } else if (userTurnsSinceProblem <= 4) {
        state.phase = 'info_gathering'
        state.problemDiscoveryTurns = 2
        state.infoGatheringTurns = Math.min(userTurnsSinceProblem - 1, 3)
      } else {
        state.phase = 'solution_offering'
        state.problemDiscoveryTurns = 2
        state.infoGatheringTurns = 3
      }
    } else if (hasGeneralInquiryHistory) {
      // No problem found but customer asked about services/info → general_inquiry
      state.phase = 'general_inquiry'
    }

    // Override with terminal states if detected at the END of history
    if (lastEscalation && !problemFound) {
      state.phase = 'escalation'
      console.log('P3-03: Cold start — reconstructed escalation phase from history')
    }
    if (lastResolution) {
      state.phase = 'resolution'
      console.log('P3-03: Cold start — reconstructed resolution phase from history')
    }

    // Walk RECENT messages (last 8) to reconstruct ticket offer state.
    // Walking in order: if we find offer → pending=true; if user confirms
    // after → pending might stay true (confirmation was processed); if AI
    // then asked for name → the offer was handled, pending should clear.
    const recentMsgs = messages.slice(-8)
    for (const msg of recentMsgs) {
      const text = (msg.parts?.[0]?.text || msg.content || '').toLowerCase()
      const isAssistant = msg.role === 'model' || msg.role === 'assistant'

      if (isAssistant) {
        const hasOffer = PATTERNS.ticketOffer.some(p => text.includes(p)) ||
          (text.includes('تذكرة') && text.includes('؟')) ||
          (text.includes('ticket') && text.includes('?'))
        if (hasOffer) {
          state.ticketOffered = true
          state.ticketOfferPending = true
          state.ticketOfferTimestamp = now - 60_000
          state.confirmationPending = true
          state.phase = 'confirmation'
        }
        // If AI asked for name after an offer, the confirmation was already
        // processed but ticket was blocked for missing name — clear pending
        // so we don't re-trigger the confirmation flow, just collect name.
        if (state.ticketOfferPending && PATTERNS.nameAsk.some(p => text.includes(p))) {
          state.ticketOfferPending = false
          state.confirmationPending = false
          state.phase = 'info_gathering'
          console.log('P3-03: Cold start — offer resolved into name collection phase')
        }
      } else {
        // Detect if user declined a ticket offer
        if (state.ticketOfferPending && PATTERNS.decline.some(p => {
          if (p.length <= 3) return text === p || text.startsWith(p + ' ') || text.endsWith(' ' + p)
          return text.includes(p)
        })) {
          state.declinedTicket = true
          state.ticketOfferPending = false
          state.confirmationPending = false
          state.phase = 'solution_offering'
          console.log('P3-03: Cold start — reconstructed ticket decline from history')
        }
        // Detect if user confirmed a ticket offer
        if (state.ticketOfferPending && PATTERNS.confirmation.some(p => text.includes(p))) {
          state.ticketOfferPending = false
          state.confirmationPending = false
          state.phase = 'resolution'
          console.log('P3-03: Cold start — reconstructed ticket confirmation from history')
        }
      }
    }

    if (state.ticketOfferPending) {
      console.log('P3-03: Cold start — reconstructed ticketOfferPending=true from history')
    }
    console.log(`P3-03: Cold start — reconstructed phase=${state.phase}, problemDiscoveryTurns=${state.problemDiscoveryTurns}, infoGatheringTurns=${state.infoGatheringTurns}`)
  }

  // Update turn count
  state.turnCount = messages.length + 1

  const lowerMessage = currentMessage.toLowerCase()
  const lowerResponse = (assistantResponse || '').toLowerCase()

  // ── PHASE ORDER for forward-only progression ──
  // Once the conversation advances to a later phase it should NOT regress,
  // except for explicit overrides (escalation, new problem after resolution).
  const PHASE_ORDER: Record<ConversationPhase, number> = {
    greeting: 0,
    general_inquiry: 1,
    problem_discovery: 2,
    info_gathering: 3,
    solution_offering: 4,
    confirmation: 5,
    resolution: 6,
    escalation: 7, // always allowed
  }
  const currentPhaseRank = PHASE_ORDER[state.phase]

  // ── Signal detection: INTENT-FIRST, keywords as fallback ──
  // When intent classification is available with sufficient confidence, use it
  // as the primary signal. Fall back to keyword patterns when intent is disabled,
  // returns UNKNOWN, or has low confidence.
  const intentAvailable = intentClassification && intentClassification.intent !== 'UNKNOWN' && intentClassification.confidence >= 0.6

  const hasGreeting = intentAvailable
    ? intentClassification!.intent === 'GREETING'
    : PATTERNS.greeting.some(p => lowerMessage.includes(p))

  const hasProblem = intentAvailable
    ? (intentClassification!.intent === 'COMPLAINT' || intentClassification!.intent === 'REQUEST')
    : PATTERNS.problem.some(p => lowerMessage.includes(p))

  // hasQuestion stays keyword-based — scans assistant response, not customer intent
  const hasQuestion = PATTERNS.question.some(p => lowerResponse.includes(p))

  const hasGeneralInquiry = intentAvailable
    ? intentClassification!.intent === 'FAQ'
    : PATTERNS.generalInquiry.some(p => lowerMessage.includes(p))

  const hasEscalation = intentAvailable
    ? intentClassification!.intent === 'ESCALATION'
    : PATTERNS.escalation.some(p => lowerMessage.includes(p))

  // hasResolution stays keyword-based — detects thank-you/solved signals, not a classified intent
  const hasResolution = PATTERNS.resolution.some(p => lowerMessage.includes(p))

  const hasConfirmation = intentAvailable
    ? intentClassification!.intent === 'CONFIRMATION'
    : PATTERNS.confirmation.some(p => lowerMessage.includes(p))

  const hasDecline = intentAvailable
    ? intentClassification!.intent === 'DECLINE'
    : PATTERNS.decline.some(p => {
        if (p.length <= 3) return lowerMessage === p || lowerMessage.startsWith(p + ' ') || lowerMessage.endsWith(' ' + p)
        return lowerMessage.includes(p)
      })

  if (intentAvailable) {
    console.log(`P3-03: Signal detection via INTENT (${intentClassification!.intent}, ${Math.round(intentClassification!.confidence * 100)}%)`)
  }

  const isTicketOffer = PATTERNS.ticketOffer.some(p => lowerResponse.includes(p)) ||
    (lowerResponse.includes('تذكرة') && lowerResponse.includes('؟')) ||
    (lowerResponse.includes('ticket') && lowerResponse.includes('?'))

  // SMART CONFIRMATION DETECTION: Use intent classification if available
  const isSmartTicketConfirmation = intentClassification &&
    intentClassification.intent === 'CONFIRMATION' &&
    intentClassification.confidence >= 0.75 &&
    state.ticketOfferPending &&
    (now - state.ticketOfferTimestamp) < 5 * 60 * 1000 &&
    (
      intentClassification.sub_intent?.includes('ticket') ||
      intentClassification.reasoning.toLowerCase().includes('ticket') ||
      intentClassification.reasoning.toLowerCase().includes('تذكرة') ||
      (!intentClassification.sub_intent && state.ticketOfferPending)
    )

  // SMART DECLINE DETECTION: Use intent classification if available
  const isSmartTicketDecline = intentClassification &&
    intentClassification.intent === 'DECLINE' &&
    intentClassification.confidence >= 0.75 &&
    state.ticketOfferPending

  const hasGenericConfirmation = hasConfirmation
  const isLegacyTicketConfirmation = hasGenericConfirmation && state.ticketOfferPending &&
    (now - state.ticketOfferTimestamp) < 5 * 60 * 1000

  // Mark problem identified whenever detected (sticky flag)
  if (hasProblem) state.problemIdentified = true

  // ══════════════════════════════════════════════════
  // STRICT PHASE TRANSITIONS — forward-only with auto-advance
  // ══════════════════════════════════════════════════

  // Helper: only advance if target phase is >= current phase (no regression)
  const advanceTo = (target: ConversationPhase, force = false) => {
    if (force || PHASE_ORDER[target] >= currentPhaseRank) {
      state.phase = target
    }
  }

  // Priority 1: Escalation — always allowed regardless of current phase
  if (hasEscalation) {
    state.phase = 'escalation'
    state.ticketOfferPending = false
  }
  // Priority 2: Ticket confirmation (when a ticket offer is pending)
  else if ((isSmartTicketConfirmation || isLegacyTicketConfirmation) && state.confirmationPending) {
    state.phase = 'resolution'
    state.ticketOfferPending = false
    console.log(`P3-03: Ticket creation confirmed via ${isSmartTicketConfirmation ? 'intent classification' : 'legacy pattern'}`)
  }
  // Priority 3: Ticket decline (when a ticket offer is pending) — intent-first
  else if (isSmartTicketDecline || (hasDecline && state.ticketOfferPending)) {
    state.declinedTicket = true
    state.ticketOfferPending = false
    state.confirmationPending = false
    // After decline, ask if there's anything else — stay at solution_offering level
    advanceTo('solution_offering', true)
    console.log(`P3-03: Customer declined ticket offer via ${isSmartTicketDecline ? 'intent classification' : 'keyword pattern'}`)
  }
  // Priority 4: AI just offered a ticket in its response → enter confirmation
  else if (isTicketOffer) {
    state.phase = 'confirmation'
    state.ticketOffered = true
    state.ticketOfferPending = true
    state.ticketOfferTimestamp = now
    state.confirmationPending = true
    console.log(`P3-03: Ticket offer made, entering confirmation phase...`)
  }
  // Priority 5: Resolution signals (only if we're already past problem discovery)
  else if (hasResolution && currentPhaseRank >= PHASE_ORDER['solution_offering']) {
    state.phase = 'resolution'
    state.ticketOfferPending = false
  }
  // Priority 6: Normal forward progression
  else {
    switch (state.phase) {
      case 'greeting':
        if (hasProblem) {
          state.phase = 'problem_discovery'
        } else if (hasGeneralInquiry) {
          state.phase = 'general_inquiry'
        } else if (state.turnCount > 2 && !hasGreeting) {
          // Only auto-advance to general_inquiry if customer isn't just exchanging pleasantries
          state.phase = 'general_inquiry'
        }
        break

      case 'general_inquiry':
        if (hasProblem) {
          state.phase = 'problem_discovery'
          // Reset ticket flags for the new problem flow
          state.ticketOffered = false
          state.declinedTicket = false
          state.problemDiscoveryTurns = 0
          state.infoGatheringTurns = 0
        }
        // general_inquiry stays until a problem surfaces — no auto-advance needed
        break

      case 'problem_discovery':
        state.problemDiscoveryTurns++
        // Auto-advance: after 2 turns in problem_discovery, move to info_gathering
        if (state.problemDiscoveryTurns >= 2 || hasQuestion) {
          state.phase = 'info_gathering'
          state.infoGatheringTurns = 0
        }
        break

      case 'info_gathering':
        state.infoGatheringTurns++
        // Auto-advance: after 3 turns of info gathering, force solution_offering
        // This prevents the AI from endlessly asking clarifying questions
        if (state.infoGatheringTurns >= 3) {
          state.phase = 'solution_offering'
          console.log(`P3-03: Auto-advanced to solution_offering after ${state.infoGatheringTurns} info-gathering turns`)
        }
        break

      case 'solution_offering':
        // Stays here until AI generates a ticket offer (caught by Priority 4 above)
        break

      case 'confirmation':
        // Stays here until confirm/decline (caught by Priority 2/3 above)
        // If customer sends a new message that is neither confirm nor decline,
        // and ticket offer has expired, move to solution_offering (not info_gathering)
        // so the AI re-summarizes and re-offers the ticket instead of regressing
        if (!hasConfirmation && !hasDecline && !state.ticketOfferPending) {
          advanceTo('solution_offering', true)
          console.log('P3-03: Confirmation expired with unrelated message — returning to solution_offering')
        }
        break

      case 'resolution':
        // If customer raises a NEW problem after resolution, restart from problem_discovery
        if (hasProblem) {
          state.phase = 'problem_discovery'
          state.problemIdentified = true
          state.ticketOffered = false
          state.declinedTicket = false
          state.problemDiscoveryTurns = 0
          state.infoGatheringTurns = 0
          console.log(`P3-03: New problem after resolution — restarting flow`)
        }
        break

      case 'escalation':
        // Terminal phase — no further transitions unless resolved
        break
    }
  }

  // Catch-all: if problem was identified and we're still in greeting/general_inquiry, push forward
  if (state.problemIdentified && PHASE_ORDER[state.phase] < PHASE_ORDER['problem_discovery']) {
    state.phase = 'problem_discovery'
  }

  // Clear expired ticket offers (after 5 minutes)
  if (state.ticketOfferPending && (now - state.ticketOfferTimestamp) > 5 * 60 * 1000) {
    state.ticketOfferPending = false
    state.confirmationPending = false
    // Expired offer → move to solution_offering so AI re-offers or wraps up
    if (state.phase === 'confirmation') {
      state.phase = 'solution_offering'
    }
    console.log(`P3-03: Ticket offer expired (5min timeout)`)
  }

  // Cache the state
  STATE_CACHE.set(sessionId, { state, timestamp: now })

  const phaseHint =
    state.phase === 'general_inquiry' ? ' (informational / catalog — not incident intake)' : ''
  console.log(`P3-03: Conversation phase: ${state.phase}${phaseHint}, turn: ${state.turnCount}, problem: ${state.problemIdentified}, ticketPending: ${state.ticketOfferPending}`)

  return state
}

// P3-03: Format state for system prompt — strict per-phase instructions
function formatStateForPrompt(state: ConversationState): string {
  // Each phase has STRICT rules the AI must follow to drive the conversation
  // toward a final decision (create ticket / resolve / escalate).
  const phaseInstructions: Record<ConversationPhase, string> = {
    greeting: `[PHASE: GREETING — Turn ${state.turnCount}]
YOU MUST:
- Greet the customer briefly and warmly.
- Ask ONE clear question: "كيف يمكنني مساعدتك اليوم؟" / "How can I help you today?"
YOU MUST NOT:
- Ask multiple questions at once.
- Provide service information before the customer asks.
NEXT PHASE: Wait for customer's response. If they describe a problem → move to problem_discovery. If they ask about services/info → move to general_inquiry.`,

    general_inquiry: `[PHASE: GENERAL INQUIRY — Turn ${state.turnCount}]
The customer is asking an informational question (services, prices, FAQ).
YOU MUST:
- Answer DIRECTLY from the knowledge base, services catalog, or products catalog provided.
- When the customer asks about available services or products, LIST them clearly (use bullet points or numbered list). Do NOT ask "which service?" — show what is available.
- Provide INFORMATIVE and HELPFUL answers. Include relevant details (descriptions, prices, conditions) from the context.
- If the answer is not in your context, say so and offer to create a ticket.
YOU MUST NOT:
- Ask unnecessary clarifying questions when the information is available in your context.
- Assume the customer has a problem or needs a ticket.
- Invent information not in the context.
- Give one-line answers when the customer clearly wants to learn about your offerings.
NEXT PHASE: If customer describes a problem → advance to problem_discovery. Otherwise stay here.`,

    problem_discovery: `[PHASE: PROBLEM DISCOVERY — Turn ${state.turnCount}, discovery turn ${state.problemDiscoveryTurns}]
The customer has mentioned a problem or issue.
YOU MUST:
- Acknowledge their problem with empathy (ONE sentence).
- Ask for the single most critical missing detail (what exactly is wrong, where, when).
- Ask ONLY ONE question per response.
YOU MUST NOT:
- Offer solutions yet — you need more information first.
- Ask for name/contact info yet — focus on understanding the problem.
- Ask multiple questions in one message.
NEXT PHASE: After this response, you will move to info_gathering automatically.`,

    info_gathering: `[PHASE: INFO GATHERING — Turn ${state.turnCount}, gathering turn ${state.infoGatheringTurns}/3]
You are collecting details to build a complete picture of the issue.
YOU MUST:
- Ask ONE specific clarifying question per response (e.g., name, room number, timing, contact).
- Reference what you already know — do NOT re-ask information already provided.
- Prioritize: (1) problem details, (2) customer name, (3) contact info.
YOU MUST NOT:
- Ask more than ONE question per response.
- Repeat questions about information already provided in the conversation or extracted entities.
- Offer a ticket yet — gather info first.
${state.infoGatheringTurns >= 2 ? `⚠️ IMPORTANT: This is your LAST info-gathering turn. After this, you MUST move to solution_offering and propose a ticket.` : `REMAINING: ${3 - state.infoGatheringTurns} gathering turns left before you must offer a solution.`}
NEXT PHASE: After 3 turns (or sooner if you have enough info), advance to solution_offering.`,

    solution_offering: `[PHASE: SOLUTION OFFERING — Turn ${state.turnCount}]
You now have enough information. It is time to offer a resolution.
YOU MUST:
- Summarize what you understand about the customer's problem in 1-2 sentences.
- Offer to create a support ticket: "هل تود أن أنشئ لك تذكرة دعم ليتواصل معك فريقنا؟"
- This is the ONLY acceptable action — do NOT pretend to solve it yourself.
YOU MUST NOT:
- Ask more clarifying questions — you have enough info.
- Skip the ticket offer — you MUST explicitly ask.
- Say the problem is solved unless you answered from the knowledge base.
${state.declinedTicket ? `NOTE: Customer previously declined a ticket. Ask if there is anything else you can help with, or if they changed their mind about the ticket.` : ''}
NEXT PHASE: Wait for customer confirmation (yes/no) → confirmation phase.`,

    confirmation: `[PHASE: CONFIRMATION — Turn ${state.turnCount}]
You have offered to create a ticket. WAIT for the customer's response.
YOU MUST:
- If customer says YES/confirms (نعم/ايوة/تمام/موافق/اي/اه/طيب/ماشي/يلا/yes/ok/sure/yeah): Respond ONLY with "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..." then STOP.
- If customer says NO/declines (لا/مو/مابي/لا شكرا/بعدين/no/nope/cancel): Accept gracefully, ask if there is anything else you can help with.
- If customer provides more info instead of confirming: Incorporate it and re-offer the ticket.
YOU MUST NOT:
- Say the ticket was created — the SYSTEM creates it.
- Ask additional questions — the time for questions is over.
- Ignore the customer's confirmation — always act on it immediately.
- Interpret a confirmation about something else as a ticket confirmation — only ticket-related yes/no counts.
⚠️ TICKET OFFER IS PENDING — Do NOT proceed with ticket creation until customer explicitly confirms.`,

    resolution: `[PHASE: RESOLUTION — Turn ${state.turnCount}]
The issue has been resolved or a ticket is being created.
YOU MUST:
- Thank the customer.
- Ask ONE time: "هل تحتاج مساعدة في شيء آخر؟" / "Is there anything else I can help with?"
YOU MUST NOT:
- Re-open the same issue.
- Offer another ticket for the same problem.
NEXT PHASE: If customer has a new problem → restart from problem_discovery. Otherwise, close gracefully.`,

    escalation: `[PHASE: ESCALATION — Turn ${state.turnCount}]
The customer requested to speak with a human agent.
YOU MUST:
- Acknowledge their request immediately.
- Inform them: "سيتم تحويلك لأحد ممثلي خدمة العملاء في أقرب وقت."
- Offer to create a ticket to document the issue for the human agent.
YOU MUST NOT:
- Try to solve the problem yourself — they explicitly asked for a human.
- Delay the escalation by asking more questions.`,
  }

  let prompt = `\n=== CONVERSATION STATE MACHINE (STRICT FLOW) ===
${phaseInstructions[state.phase]}

FLOW STATUS:
- Current Phase: ${state.phase}
- Turn: ${state.turnCount}
- Problem Identified: ${state.problemIdentified ? 'YES' : 'NO'}
- Ticket Offered: ${state.ticketOffered ? 'YES' : 'NO'}
- Ticket Pending Confirmation: ${state.ticketOfferPending ? 'YES — WAITING' : 'NO'}
- Customer Declined Ticket: ${state.declinedTicket ? 'YES' : 'NO'}`

  if (state.ticketOfferPending) {
    prompt += `\n⚠️ CRITICAL: A ticket offer is PENDING. Your ONLY job is to wait for YES or NO. Do NOT ask new questions.`
  }

  prompt += `\n`
  return prompt
}

// P3-04: Fetch customer's recent tickets for profile context
async function getCustomerProfile(
  supabase: any,
  tenantId: string,
  userId: string,
  ticketLimit: number = 5
): Promise<CustomerProfile> {
  const cacheKey = `${tenantId}:${userId}`
  const now = Date.now()

  // Check cache first
  const cached = PROFILE_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).profile) {
    console.log(`P3-04: Using cached customer profile`)
    return cached.profile
  }

  try {
    const { data: tickets, error } = await supabase.rpc('get_customer_recent_tickets', {
      p_tenant_id: tenantId,
      p_user_id: userId,
      p_limit: ticketLimit
    })

    if (error) {
      console.warn('P3-04: Failed to get customer tickets:', error.message)
      return { tickets: [], hasHistory: false, recentIssueTypes: [] }
    }

    const profile: CustomerProfile = {
      tickets: tickets || [],
      hasHistory: (tickets?.length || 0) > 0,
      recentIssueTypes: [...new Set((tickets || []).map((t: CustomerTicket) => t.category_name))] as string[]
    }

    // Cache the profile
    PROFILE_CACHE.set(cacheKey, { profile, timestamp: now })
    console.log(`P3-04: Customer has ${profile.tickets.length} recent tickets`)

    return profile
  } catch (err) {
    console.error('P3-04: Error fetching customer profile:', err)
    return { tickets: [], hasHistory: false, recentIssueTypes: [] }
  }
}

// P3-04: Format customer profile for system prompt
function formatProfileForPrompt(profile: CustomerProfile): string {
  if (!profile.hasHistory) return ''

  const ticketSummaries = profile.tickets.slice(0, 3).map(t => {
    const status = t.resolved_at ? 'تم حلها' : t.status
    const timeAgo = t.days_ago === 0 ? 'اليوم' :
      t.days_ago === 1 ? 'أمس' :
        `منذ ${t.days_ago} يوم`
    return `- #${t.ticket_number}: ${t.subject} (${t.category_name}) - ${status} - ${timeAgo}`
  }).join('\n')

  return `\nCUSTOMER HISTORY:
هذا العميل لديه ${profile.tickets.length} تذاكر سابقة.
الفئات المتكررة: ${profile.recentIssueTypes.join('، ')}

آخر التذاكر:
${ticketSummaries}

ملاحظة: استخدم هذه المعلومات لتقديم دعم مخصص. إذا كانت المشكلة الحالية مرتبطة بتذكرة سابقة، أشر إلى ذلك.\n`
}

// P3-04b: Fetch contact's recent tickets by platform contact_id (Layer 1/2)
async function getContactProfile(
  supabase: any,
  tenantId: string,
  platform: string,
  contactId: string,
  ticketLimit: number = 5
): Promise<CustomerProfile> {
  const cacheKey = `${tenantId}:${platform}:${contactId}`
  const now = Date.now()

  const cached = PROFILE_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).profile) {
    console.log(`P3-04b: Using cached contact profile`)
    return cached.profile
  }

  try {
    const { data: tickets, error } = await supabase.rpc('get_contact_recent_tickets', {
      p_tenant_id: tenantId,
      p_platform: platform,
      p_contact_id: contactId,
      p_limit: ticketLimit
    })

    if (error) {
      console.warn('P3-04b: Failed to get contact tickets:', error.message)
      return { tickets: [], hasHistory: false, recentIssueTypes: [] }
    }

    const profile: CustomerProfile = {
      tickets: tickets || [],
      hasHistory: (tickets?.length || 0) > 0,
      recentIssueTypes: [...new Set((tickets || []).map((t: CustomerTicket) => t.category_name))] as string[]
    }

    PROFILE_CACHE.set(cacheKey, { profile, timestamp: now })
    console.log(`P3-04b: Contact has ${profile.tickets.length} recent tickets via ${platform}`)

    return profile
  } catch (err) {
    console.error('P3-04b: Error fetching contact profile:', err)
    return { tickets: [], hasHistory: false, recentIssueTypes: [] }
  }
}

// P2-05: Check for similar/duplicate tickets
async function checkSimilarTickets(
  supabase: any,
  tenantId: string,
  userId: string,
  subject: string,
  categoryId?: string,
  options?: { hoursBack?: number; similarityThreshold?: number; blockHours?: number }
): Promise<SimilarTicket[]> {
  const _hoursBack = options?.hoursBack ?? 24
  const _simThreshold = options?.similarityThreshold ?? 0.4
  const _blockHours = options?.blockHours ?? 2
  try {
    const { data: tickets, error } = await supabase.rpc('check_similar_tickets', {
      p_tenant_id: tenantId,
      p_user_id: userId,
      p_subject: subject,
      p_category_id: categoryId || null,
      p_hours_back: _hoursBack
    })

    if (error) {
      console.warn('P2-05: Failed to check similar tickets:', error.message)
      return []
    }

    // Filter to only high similarity or very recent
    const significantMatches = (tickets || []).filter((t: SimilarTicket) => {
      const hoursAgo = (Date.now() - new Date(t.created_at).getTime()) / (1000 * 60 * 60)
      return t.similarity_score >= _simThreshold || hoursAgo < _blockHours
    })

    if (significantMatches.length > 0) {
      console.log(`P2-05: Found ${significantMatches.length} similar tickets`)
    }

    return significantMatches
  } catch (err) {
    console.error('P2-05: Error checking similar tickets:', err)
    return []
  }
}

// P2-05: Format duplicate warning for system prompt and response
function formatDuplicateWarning(similarTickets: SimilarTicket[]): {
  promptWarning: string
  responseWarning: string | null
} {
  if (similarTickets.length === 0) {
    return { promptWarning: '', responseWarning: null }
  }

  const ticketList = similarTickets.slice(0, 3).map(t => {
    const date = new Date(t.created_at)
    const timeAgo = Math.round((Date.now() - date.getTime()) / (1000 * 60 * 60))
    const timeStr = timeAgo < 1 ? 'أقل من ساعة' :
      timeAgo === 1 ? 'ساعة واحدة' :
        timeAgo < 24 ? `${timeAgo} ساعات` : 'أمس'
    return `- #${t.ticket_number}: ${t.subject} (${t.status}) - منذ ${timeStr}`
  }).join('\n')

  const promptWarning = `\nDUPLICATE TICKET WARNING:
⚠️ تم العثور على ${similarTickets.length} تذاكر مشابهة للعميل:
${ticketList}

تعليمات مهمة:
- قبل إنشاء تذكرة جديدة، اسأل العميل إذا كانت مشكلته تتعلق بتذكرة سابقة
- إذا كانت نفس المشكلة، أخبره أن هناك تذكرة موجودة ويمكنه متابعتها
- لا تقترح إنشاء تذكرة جديدة إذا كانت مشابهة جداً لتذكرة حديثة (< ساعتين)\n`

  const responseWarning = similarTickets.length > 0 ?
    `تنبيه: يوجد ${similarTickets.length} تذكرة مشابهة مؤخراً` : null

  return { promptWarning, responseWarning }
}

// ============================================================
// Business Hours & Holiday Context Functions
// ============================================================

// Fetch tenant business hours settings
async function getBusinessHoursSettings(
  supabase: any,
  tenantId: string
):Promise<BusinessHoursSettings> {
  const cacheKey = tenantId
  const now = Date.now()

  // Check cache
  const cached = BUSINESS_HOURS_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).businessHours) {
    return cached.settings
  }

  try {
    // Query business_settings from tenant schema using RPC function
    const { data, error } = await supabase.rpc('get_tenant_business_hours', {
      p_tenant_id: tenantId
    })

    if (error || !data) {
      console.warn('Failed to fetch business hours:', error?.message)
      return {}
    }

    const settings: BusinessHoursSettings = {
      working_hours: data.working_hours,
      holidays: data.holidays || [],
      timezone: data.timezone || 'UTC'
    }

    // Cache the settings
    BUSINESS_HOURS_CACHE.set(cacheKey, { settings, timestamp: now })
    return settings
  } catch (err) {
    console.error('Error fetching business hours:', err)
    return {}
  }
}

// Helper: Get day name from number (0 = Sunday)
function getDayName(dayNum: number): string {
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
  return days[dayNum] || 'sunday'
}

// Check if currently within business hours
function checkBusinessHours(settings: BusinessHoursSettings): BusinessHoursContext {
  const timezone = settings.timezone || 'UTC'
  
  // M3 fix: Use Intl.DateTimeFormat for reliable timezone conversion
  // instead of toLocaleString re-parse antipattern (unreliable around DST)
  const now = new Date()
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short',
    hour12: false,
  })
  const parts = Object.fromEntries(dtf.formatToParts(now).map(p => [p.type, p.value]))
  const currentDay = now.toLocaleDateString('en-US', { timeZone: timezone, weekday: 'short' })
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
  const currentDayNum = dayMap[currentDay] ?? 0
  const currentHour = parseInt(parts.hour, 10)
  const currentMinute = parseInt(parts.minute, 10)
  const currentDate = `${parts.year}-${parts.month}-${parts.day}`

  // Check if today is a holiday
  const todayHoliday = settings.holidays?.find(h => h.date === currentDate)
  if (todayHoliday) {
    return {
      isWithinBusinessHours: false,
      currentStatus: `مغلق - عطلة (${todayHoliday.name})`,
      isHoliday: true,
      holidayName: todayHoliday.name,
      nextAvailable: 'سنعود بعد انتهاء العطلة'
    }
  }

  // Check working hours for today
  const dayName = getDayName(currentDayNum)
  const dayConfig = settings.working_hours?.[dayName]

  // M4 fix: Helper to find the next working day by looping through the week
  const dayLabels = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
  function findNextWorkingDay(fromDay: number): string {
    for (let offset = 1; offset <= 7; offset++) {
      const candidateDay = (fromDay + offset) % 7
      const candidateName = getDayName(candidateDay)
      const candidateConfig = settings.working_hours?.[candidateName]
      if (candidateConfig?.enabled) {
        const label = offset === 1 ? 'غداً' : dayLabels[candidateDay]
        return `نعود ${label} ${candidateConfig.start}`
      }
    }
    return 'سنعود قريباً'
  }

  if (!dayConfig || !dayConfig.enabled) {
    // Not a working day — find next working day
    return {
      isWithinBusinessHours: false,
      currentStatus: 'مغلق - عطلة أسبوعية',
      isHoliday: false,
      nextAvailable: findNextWorkingDay(currentDayNum)
    }
  }

  // Parse start and end times
  const [startHour, startMinute] = dayConfig.start.split(':').map(Number)
  const [endHour, endMinute] = dayConfig.end.split(':').map(Number)

  const currentTimeMinutes = currentHour * 60 + currentMinute
  const startTimeMinutes = startHour * 60 + startMinute
  const endTimeMinutes = endHour * 60 + endMinute

  const isWithinHours = currentTimeMinutes >= startTimeMinutes && currentTimeMinutes < endTimeMinutes

  if (isWithinHours) {
    return {
      isWithinBusinessHours: true,
      currentStatus: `متصل الآن (حتى ${dayConfig.end})`,
      isHoliday: false
    }
  }

  // Outside hours
  if (currentTimeMinutes < startTimeMinutes) {
    return {
      isWithinBusinessHours: false,
      currentStatus: `مغلق - نعود اليوم ${dayConfig.start}`,
      isHoliday: false,
      nextAvailable: `اليوم ${dayConfig.start}`
    }
  }

  // After hours — find next working day
  return {
    isWithinBusinessHours: false,
    currentStatus: `مغلق - ${findNextWorkingDay(currentDayNum)}`,
    isHoliday: false,
    nextAvailable: findNextWorkingDay(currentDayNum)
  }
}

// Format business hours context for system prompt — compact hint, NOT prescriptive templates.
// The AI must still answer questions using services/products/KB context regardless of hours.
function formatBusinessHoursForPrompt(context: BusinessHoursContext): string {
  if (!context) return ''

  let prompt = `\n=== SUPPORT AVAILABILITY ===\n`
  prompt += `Status: ${context.currentStatus}\n`

  if (context.isHoliday && context.holidayName) {
    prompt += `Note: Today is a holiday (${context.holidayName}). Human agents are unavailable.\n`
    prompt += `Behavior: Answer questions normally using available context. Only mention the holiday if the customer asks about response times or needs human help.\n`
  } else if (!context.isWithinBusinessHours) {
    if (context.nextAvailable) {
      prompt += `Next available: ${context.nextAvailable}\n`
    }
    prompt += `Behavior: Answer questions normally using available context. Only mention off-hours if the customer asks about response times, needs human help, or after creating a ticket.\n`
  } else {
    prompt += `Behavior: Support team is available now. Provide full assistance.\n`
  }

  prompt += `IMPORTANT: Do NOT repeat the availability status as a greeting for every message. Mention it ONCE in the first reply, then focus on answering the customer's actual questions.\n`
  return prompt
}


// P3-05: Track and refine problem details across conversation turns
function refineProblemDetails(
  tenantId: string,
  sessionId: string,
  currentMessage: string,
  conversationState: ConversationState,
  extractedEntities: ExtractedEntities
): ProblemDetails {
  const now = Date.now()

  // Get existing problem details or create new
  let problem = PROBLEM_CACHE.get(sessionId)

  // Clear stale cache
  if (problem && (now - problem.lastUpdated) > getEffectiveTTL(tenantId).problem) {
    problem = undefined
  }

  const lowerMessage = currentMessage.toLowerCase()

  // Problem indicators for initial detection — uses shared PATTERNS + domain-specific extras
  const problemKeywords = [...PATTERNS.problem, 'مكسور', 'تالف', 'damaged']

  // Severity indicators
  const urgentKeywords = ['عاجل', 'طوارئ', 'خطير', 'فوري', 'urgent', 'emergency', 'critical', 'asap']
  const highKeywords = ['مهم', 'ضروري', 'سريع', 'important', 'necessary', 'quickly']

  // Timing indicators
  const timingPatterns = [
    /منذ\s+(\S+)/i,
    /من\s+(أمس|البارحة|الصباح|المساء)/i,
    /since\s+(\w+)/i,
    /(yesterday|today|this morning|last night)/i
  ]

  // Attempted solutions indicators
  const attemptedKeywords = [
    'حاولت', 'جربت', 'فعلت', 'tried', 'attempted', 'already did', 'i did'
  ]

  // Detect if this message contains problem-related content
  const hasProblemContent = problemKeywords.some(k => lowerMessage.includes(k))
  const hasNewInfo = currentMessage.length > 10 && conversationState.problemIdentified

  if (!problem && (hasProblemContent || conversationState.phase === 'problem_discovery')) {
    // Initialize new problem tracking
    problem = {
      initialDescription: currentMessage,
      refinedDescription: currentMessage,
      clarifications: [],
      lastUpdated: now
    }
  } else if (problem && hasNewInfo) {
    // Refine existing problem with new information

    // Add clarification if it's a follow-up message
    if (conversationState.phase === 'info_gathering' || conversationState.phase === 'problem_discovery') {
      // M5 fix: Use normalized substring check to prevent near-duplicate clarifications
      const normalizedNew = currentMessage.toLowerCase().trim()
      const isDuplicate = problem.clarifications.some(c => {
        const normalizedExisting = c.toLowerCase().trim()
        return normalizedExisting === normalizedNew ||
          normalizedExisting.includes(normalizedNew) ||
          normalizedNew.includes(normalizedExisting)
      })
      if (!isDuplicate && currentMessage.length < 500) {
        problem.clarifications.push(currentMessage)
      }

      // Update refined description
      const allDetails = [problem.initialDescription, ...problem.clarifications].join(' | ')
      problem.refinedDescription = allDetails.length > 1000
        ? allDetails.slice(0, 1000) + '...'
        : allDetails
    }

    problem.lastUpdated = now
  }

  if (problem) {
    // Extract additional details from entities
    if (extractedEntities.room_number) problem.affectedItem = `غرفة ${extractedEntities.room_number}`
    if (extractedEntities.location) problem.location = extractedEntities.location
    if (extractedEntities.date || extractedEntities.time) {
      problem.timing = [extractedEntities.date, extractedEntities.time].filter(Boolean).join(' ')
    }

    // Detect severity
    if (urgentKeywords.some(k => lowerMessage.includes(k))) {
      problem.severity = 'urgent'
    } else if (highKeywords.some(k => lowerMessage.includes(k))) {
      problem.severity = 'high'
    } else if (!problem.severity) {
      problem.severity = 'medium'
    }

    // Detect timing
    for (const pattern of timingPatterns) {
      const match = currentMessage.match(pattern)
      if (match) {
        problem.timing = match[0]
        break
      }
    }

    // Detect attempted solutions
    if (attemptedKeywords.some(k => lowerMessage.includes(k))) {
      if (!problem.attemptedSolutions) problem.attemptedSolutions = []
      if (!problem.attemptedSolutions.includes(currentMessage)) {
        problem.attemptedSolutions.push(currentMessage)
      }
    }

    // Cache the updated problem
    PROBLEM_CACHE.set(sessionId, problem)
    console.log(`P3-05: Problem refined - ${problem.clarifications.length} clarifications`)
  }

  return problem || {
    initialDescription: '',
    refinedDescription: '',
    clarifications: [],
    lastUpdated: now
  }
}

// P3-05: Format refined problem for system prompt
function formatProblemForPrompt(problem: ProblemDetails): string {
  if (!problem.refinedDescription) return ''

  const parts: string[] = []

  parts.push(`المشكلة الأصلية: ${problem.initialDescription.slice(0, 200)}`)

  if (problem.clarifications.length > 0) {
    parts.push(`التوضيحات (${problem.clarifications.length}): ${problem.clarifications.slice(-3).join(' | ').slice(0, 300)}`)
  }

  if (problem.affectedItem) parts.push(`العنصر المتأثر: ${problem.affectedItem}`)
  if (problem.location) parts.push(`الموقع: ${problem.location}`)
  if (problem.timing) parts.push(`التوقيت: ${problem.timing}`)
  if (problem.severity) {
    const severityAr = { low: 'منخفضة', medium: 'متوسطة', high: 'عالية', urgent: 'عاجلة' }
    parts.push(`الأولوية المقترحة: ${severityAr[problem.severity]}`)
  }
  if (problem.attemptedSolutions?.length) {
    parts.push(`محاولات سابقة: ${problem.attemptedSolutions.length}`)
  }

  return `\nPROBLEM SUMMARY (REFINED):
${parts.join('\n')}

ملاحظة: هذا ملخص متطور للمشكلة بناءً على المحادثة. استخدمه لفهم السياق الكامل.\n`
}

// P5-03: Detect multiple problems in conversation
function detectMultipleProblems(
  tenantId: string,
  sessionId: string,
  conversationHistory: ChatMessage[],
  currentMessage: string,
  confidenceThreshold: number = 0.3
): MultiProblemAnalysis {
  const now = Date.now()

  // Check cache
  const cached = MULTI_PROBLEM_CACHE.get(sessionId)
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).multiProblem) {
    // Update with new message analysis
    const updatedAnalysis = analyzeForMultipleProblems(cached.analysis, currentMessage, confidenceThreshold)
    MULTI_PROBLEM_CACHE.set(sessionId, { analysis: updatedAnalysis, timestamp: now })
    return updatedAnalysis
  }

  // BUG4 fix: Only scan USER messages for problem detection.
  // Assistant responses mention service keywords (e.g. 'الرسوم', 'اتصال') that
  // would otherwise trigger false positive problem categories.
  const allText = [
    ...conversationHistory
      .filter(h => h.role === 'user')
      .map(h => h.parts?.[0]?.text || ''),
    currentMessage
  ].join(' ')

  const analysis = analyzeForMultipleProblems({ hasMultipleProblems: false, problems: [] }, allText, confidenceThreshold)

  MULTI_PROBLEM_CACHE.set(sessionId, { analysis, timestamp: now })
  return analysis
}

// P5-03: Analyze text for multiple distinct problems
function analyzeForMultipleProblems(
  existingAnalysis: MultiProblemAnalysis,
  text: string,
  confidenceThreshold: number = 0.3
): MultiProblemAnalysis {
  const lowerText = text.toLowerCase()

  // Problem category patterns (bilingual)
  const problemCategories = [
    {
      id: 'maintenance',
      keywords: ['مكيف', 'تكييف', 'كهرباء', 'ماء', 'صنبور', 'حنفية', 'تسريب', 'مصباح', 'إضاءة', 'باب', 'نافذة', 'قفل', 'مفتاح',
        'ac', 'air condition', 'electricity', 'water', 'faucet', 'leak', 'light', 'door', 'window', 'lock', 'key'],
      category: 'الصيانة'
    },
    {
      id: 'housekeeping',
      keywords: ['تنظيف', 'نظافة', 'مناشف', 'شراشف', 'سرير', 'قمامة', 'رائحة',
        'cleaning', 'clean', 'towels', 'sheets', 'bed', 'trash', 'smell', 'odor'],
      category: 'خدمة الغرف'
    },
    {
      id: 'wifi_internet',
      keywords: ['واي فاي', 'وايفاي', 'انترنت', 'نت', 'اتصال', 'شبكة',
        'wifi', 'wi-fi', 'internet', 'connection', 'network'],
      category: 'الإنترنت'
    },
    {
      id: 'food_service',
      keywords: ['طعام', 'أكل', 'مطعم', 'فطور', 'غداء', 'عشاء', 'خدمة غرف', 'قائمة',
        'food', 'meal', 'restaurant', 'breakfast', 'lunch', 'dinner', 'room service', 'menu'],
      category: 'الطعام'
    },
    {
      id: 'billing',
      keywords: ['فاتورة', 'حساب', 'دفع', 'سعر', 'رسوم', 'خصم',
        'bill', 'invoice', 'payment', 'price', 'charge', 'discount'],
      category: 'الفواتير'
    },
    {
      id: 'noise',
      keywords: ['ضوضاء', 'إزعاج', 'صوت', 'هدوء',
        'noise', 'loud', 'quiet', 'disturb'],
      category: 'الإزعاج'
    },
    {
      id: 'lost_item',
      keywords: ['فقدت', 'ضاع', 'مفقود', 'نسيت',
        'lost', 'missing', 'forgot', 'left behind'],
      category: 'مفقودات'
    }
  ]

  // Detect problems
  const detectedProblems: DetectedProblem[] = [...existingAnalysis.problems]
  const matchedCategoryIds = new Set<string>()

  for (const category of problemCategories) {
    const matchedKeywords = category.keywords.filter(kw => lowerText.includes(kw))

    if (matchedKeywords.length > 0) {
      matchedCategoryIds.add(category.id)
      // Check if this category already exists
      const existingProblem = detectedProblems.find(p => p.id === category.id)

      if (existingProblem) {
        // Update confidence
        existingProblem.confidence = Math.min(1, existingProblem.confidence + 0.2)
        existingProblem.keywords = [...new Set([...existingProblem.keywords, ...matchedKeywords])]
      } else {
        // Add new problem
        detectedProblems.push({
          id: category.id,
          description: extractProblemDescription(text, matchedKeywords),
          category: category.category,
          keywords: matchedKeywords,
          confidence: Math.min(1, matchedKeywords.length * 0.3)
        })
      }
    }
  }

  // M6 fix: Decay confidence for problems NOT mentioned in this message
  // Prevents false positives in long conversations where tangential mentions accumulate
  for (const problem of detectedProblems) {
    if (!matchedCategoryIds.has(problem.id)) {
      problem.confidence = Math.max(0, problem.confidence - 0.1)
    }
  }

  // Filter to high-confidence problems only
  const significantProblems = detectedProblems.filter(p => p.confidence >= confidenceThreshold)

  // Sort by confidence
  significantProblems.sort((a, b) => b.confidence - a.confidence)

  const hasMultiple = significantProblems.length > 1

  let suggestion: string | undefined
  if (hasMultiple) {
    suggestion = `تم اكتشاف ${significantProblems.length} مشاكل مختلفة: ${significantProblems.map(p => p.category).join('، ')}`
  }

  return {
    hasMultipleProblems: hasMultiple,
    problems: significantProblems,
    primaryProblem: significantProblems[0],
    suggestion
  }
}

// P5-03: Extract problem description from text near keywords
function extractProblemDescription(text: string, keywords: string[]): string {
  for (const keyword of keywords) {
    const index = text.toLowerCase().indexOf(keyword)
    if (index !== -1) {
      // Extract surrounding context (50 chars before and after)
      const start = Math.max(0, index - 50)
      const end = Math.min(text.length, index + keyword.length + 50)
      return text.slice(start, end).trim()
    }
  }
  return text.slice(0, 100)
}

// P5-03: Format multi-problem analysis for system prompt
function formatMultiProblemForPrompt(analysis: MultiProblemAnalysis): string {
  if (!analysis.hasMultipleProblems || analysis.problems.length <= 1) {
    return ''
  }

  const problemList = analysis.problems.map((p, i) =>
    `${i + 1}. ${p.category}: ${p.description.slice(0, 100)}... (ثقة: ${Math.round(p.confidence * 100)}%)`
  ).join('\n')

  return `\nMULTIPLE PROBLEMS DETECTED:
تم اكتشاف ${analysis.problems.length} مشاكل مختلفة في المحادثة:
${problemList}

تعليمات:
- اسأل العميل أي مشكلة يريد حلها أولاً
- يمكن إنشاء تذكرة منفصلة لكل مشكلة
- ركز على المشكلة الرئيسية (${analysis.primaryProblem?.category}) أولاً\n`
}

// ============================================================
// P7-01: Intent Classification Functions
// ============================================================

// M7 fix: FNV-1a hash — better distribution than djb2 for short, similar strings
function simpleHash(str: string): string {
  let h1 = 0x811c9dc5 // FNV offset basis
  let h2 = 0x01000193 // second seed for reduced collisions
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    h1 ^= c; h1 = Math.imul(h1, 0x01000193)
    h2 ^= c; h2 = Math.imul(h2, 0x5bd1e995)
  }
  return ((h1 >>> 0).toString(36)) + ((h2 >>> 0).toString(36))
}

// P7-01: Local heuristic intent detection (zero-latency, no LLM call)
function detectIntentLocally(message: string): IntentClassification | null {
  const lower = message.toLowerCase().trim()

  // Greeting patterns (bilingual) — shared PATTERNS + intent-specific extras
  // L5 fix: Use word-boundary-aware matching for short patterns to prevent
  // false positives (e.g. 'الو' matching inside 'الوثائق')
  const greetingPats = [...PATTERNS.greeting, 'السلام عليكم', 'صباح الخير', 'مساء الخير', 'good afternoon', 'اهلا', 'هلو', 'مرحب', 'الوو', 'هالو', 'حياك']
  const isGreeting = lower.length < 80 && greetingPats.some(p => {
    if (p.length <= 3) {
      // Short patterns: require exact match or word boundary (start/end/space)
      return lower === p || lower.startsWith(p + ' ') || lower.endsWith(' ' + p)
    }
    return lower.includes(p)
  })
  if (isGreeting) {
    return { intent: 'GREETING', confidence: 0.95, reasoning: 'Heuristic: greeting pattern' }
  }

  // Confirmation patterns — shared PATTERNS + intent-specific extras
  const confirmPats = [...PATTERNS.confirmation, 'اوك', 'ايه', 'صحيح']
  if (lower.length < 40 && confirmPats.some(p => lower === p || lower.startsWith(p + ' ') || lower.startsWith(p + '،'))) {
    return { intent: 'CONFIRMATION', confidence: 0.90, reasoning: 'Heuristic: confirmation pattern' }
  }

  // Escalation patterns — shared PATTERNS + intent-specific extras
  const escalationPats = [...PATTERNS.escalation, 'أبي أكلم']
  if (escalationPats.some(p => lower.includes(p))) {
    return { intent: 'ESCALATION', confidence: 0.90, reasoning: 'Heuristic: escalation pattern' }
  }

  // Decline patterns — shared PATTERNS + intent-specific extras
  const declinePats = [...PATTERNS.decline, 'مش محتاج', 'مب', 'خلاص لا']
  if (lower.length < 60 && declinePats.some(p => {
    if (p.length <= 3) return lower === p || lower.startsWith(p + ' ') || lower.endsWith(' ' + p)
    return lower.includes(p)
  })) {
    return { intent: 'DECLINE', confidence: 0.90, reasoning: 'Heuristic: decline pattern' }
  }

  // Complaint/problem patterns — shared PATTERNS
  if (PATTERNS.problem.some(p => lower.includes(p))) {
    return { intent: 'COMPLAINT', confidence: 0.75, reasoning: 'Heuristic: complaint/problem pattern' }
  }

  // Request / General inquiry patterns — shared PATTERNS
  const requestPats = [...PATTERNS.generalInquiry, ...PATTERNS.question]
  if (requestPats.some(p => lower.includes(p))) {
    return { intent: 'REQUEST', confidence: 0.70, reasoning: 'Heuristic: request/inquiry pattern' }
  }

  // No heuristic match — needs LLM
  return null
}

// ===== TASK 4.14: Shared multi-provider sub-call helper =====
// Iterates through a provider order, resolves keys (tenant → global), calls the appropriate
// API format (OpenAI-compatible for Groq/OpenAI, Gemini REST, Anthropic Messages API),
// and returns the first successful text response. Used by classifyIntent, summarizeConversation,
// and analyzeForTicket to avoid duplicated provider-switching logic.

interface SubCallOptions {
  supabase: any
  tenantId: string
  providerOrder: string[]
  globalProviders: GlobalProviderConfig[]
  prompt: string
  temperature: number
  maxTokens: number
  // Model names per provider (from cfg)
  geminiModel: string
  groqModel: string
  openaiModel: string
  anthropicModel: string
  // Optional: request-scoped key cache (from Task 4.5) to avoid inflating rate-limit counters
  getCachedApiKey?: (provider: string, model?: string) => Promise<import('./ai-settings-loader.ts').ApiKeyResult>
  // For logging context
  purpose: string
  // Optional: reduced retry opts for non-critical calls
  maxGlobalKeyAttempts?: number
  // Tenant-configured cooldown duration (default: 300000ms = 5 min)
  keyCooldownMs?: number
  // Optional: AbortSignal to cancel in-flight fetch calls (e.g. on timeout)
  signal?: AbortSignal
  // H8: Callback to invalidate request-scoped key cache when a credential fails mid-request
  onKeyFailed?: (provider: string, model?: string) => void
}

interface SubCallResult {
  text: string | null
  provider: string
  usage?: TokenUsage
}

async function callWithProviderFallback(opts: SubCallOptions): Promise<SubCallResult> {
  const {
    supabase: sb, tenantId, providerOrder, globalProviders, prompt,
    temperature, maxTokens, geminiModel, groqModel, openaiModel, anthropicModel,
    getCachedApiKey, purpose, maxGlobalKeyAttempts = 2, keyCooldownMs = 300000,
    signal, onKeyFailed,
  } = opts

  // Filter out globally disabled providers and unavailable models
  const activeProviders = globalProviders.length > 0
    ? providerOrder.filter(p => {
        if (!isProviderEnabled(globalProviders, p)) return false
        const m = p === 'gemini' ? geminiModel : p === 'groq' ? groqModel : p === 'openai' ? openaiModel : anthropicModel
        if (!isModelAvailable(globalProviders, p, m)) {
          console.warn(`${purpose}: Skipping ${p} — model '${m}' not in available_models`)
          return false
        }
        return true
      })
    : providerOrder
  if (activeProviders.length === 0) {
    console.warn(`${purpose}: All providers disabled/unavailable, trying full list anyway`)
    activeProviders.push(...providerOrder)
  }

  for (const providerName of activeProviders) {
    const model = providerName === 'gemini' ? geminiModel
      : providerName === 'groq' ? groqModel
      : providerName === 'openai' ? openaiModel
      : anthropicModel

    // Resolve tenant key (if getCachedApiKey is provided)
    let tenantApiKey: string | undefined
    let tenantCredentialId: string | undefined
    if (getCachedApiKey) {
      try {
        const keyResult = await getCachedApiKey(providerName, model)
        if (!keyResult.useGlobalKeys && keyResult.apiKey) {
          tenantApiKey = keyResult.apiKey
          tenantCredentialId = keyResult.credentialId
        }
      } catch { /* fall through to global keys */ }
    }

    try {
      let skipNoResponseLog = false

      if (providerName === 'gemini') {
        const geminiBaseUrl = getProviderBaseUrl(globalProviders, 'gemini') ?? 'https://generativelanguage.googleapis.com/v1beta'

        // Try tenant key first
        if (tenantApiKey) {
          try {
            const url = `${geminiBaseUrl}/models/${model}:generateContent?key=${tenantApiKey}`
            const resp = await fetch(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: prompt }] }],
                generationConfig: { temperature, maxOutputTokens: maxTokens },
              }),
              signal,
            })
            if (resp.ok) {
              const data = await resp.json()
              const text = data.candidates?.[0]?.content?.parts?.[0]?.text || null
              if (text) {
                console.log(`${purpose}: Gemini (tenant key) successful`)
                return { text, provider: 'gemini' }
              }
            } else {
              console.warn(`${purpose}: Gemini tenant key failed (${resp.status}), trying global`)
              if (tenantCredentialId) markCredentialFailed(sb, tenantCredentialId, keyCooldownMs).catch(() => {})
              onKeyFailed?.(providerName, model)
            }
          } catch (e) {
            console.warn(`${purpose}: Gemini tenant key error:`, e)
            if (tenantCredentialId) markCredentialFailed(sb, tenantCredentialId, keyCooldownMs).catch(() => {})
            onKeyFailed?.(providerName, model)
          }
        }

        // Global Gemini key rotation
        try {
          const resp = await fetchGeminiWithKeyRotation(
            `models/${model}:generateContent`,
            {
              contents: [{ role: 'user', parts: [{ text: prompt }] }],
              generationConfig: { temperature, maxOutputTokens: maxTokens },
            },
            { maxRetries: 1, initialDelayMs: 500 },
            geminiBaseUrl,
            keyCooldownMs,
            signal
          )
          if (resp.ok) {
            const data = await resp.json()
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text || null
            if (text) {
              console.log(`${purpose}: Gemini (global key) successful`)
              return { text, provider: 'gemini' }
            }
          }
        } catch (e) {
          const em = e instanceof Error ? e.message : String(e)
          if (em.includes('No global Gemini API key')) {
            skipNoResponseLog = true
            console.warn(`${purpose}: Gemini: no API key available`)
          } else {
            console.warn(`${purpose}: Global Gemini keys failed:`, e)
          }
        }

      } else if (providerName === 'groq' || providerName === 'openai') {
        // OpenAI-compatible path (Groq & OpenAI share the same API format)
        const baseUrl = getProviderBaseUrl(globalProviders, providerName)
          ?? (providerName === 'groq' ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')

        if (tenantApiKey) {
          const result = await callOpenAICompatible(
            baseUrl, tenantApiKey, model,
            '', // no system prompt — prompt is the user message
            [], // no history
            prompt,
            temperature, maxTokens
          )
          if (result.text) {
            console.log(`${purpose}: ${providerName} (tenant key) successful`)
            return { text: result.text, provider: providerName, usage: result.usage }
          }
          if (tenantCredentialId) markCredentialFailed(sb, tenantCredentialId, keyCooldownMs).catch(() => {})
          onKeyFailed?.(providerName, model)
        }

        // Global key rotation
        for (let i = 0; i < maxGlobalKeyAttempts; i++) {
          const globalKey = await getGlobalApiKey(sb, providerName, model)
          if (!globalKey.apiKey) {
            if (i === 0) {
              skipNoResponseLog = true
              console.warn(`${purpose}: ${providerName}: no global API key available`)
            }
            break
          }
          const result = await callOpenAICompatible(
            baseUrl, globalKey.apiKey, model,
            '', [], prompt, temperature, maxTokens
          )
          if (result.text) {
            console.log(`${purpose}: ${providerName} (global key) successful`)
            return { text: result.text, provider: providerName, usage: result.usage }
          }
          if (globalKey.credentialId) markGlobalCredentialFailed(sb, globalKey.credentialId, keyCooldownMs).catch(() => {})
        }

      } else if (providerName === 'anthropic') {
        const anthropicBaseUrl = getProviderBaseUrl(globalProviders, 'anthropic') ?? 'https://api.anthropic.com/v1'
        const anthropicProvider = globalProviders.find(p => p.provider === 'anthropic')
        const anthropicApiVersion = anthropicProvider?.apiVersion ?? '2023-06-01'

        // Resolve key: tenant first, then global
        let apiKey = tenantApiKey
        let credentialId = tenantCredentialId
        let isGlobal = false
        if (!apiKey) {
          const globalKey = await getGlobalApiKey(sb, 'anthropic', model)
          apiKey = globalKey.apiKey
          credentialId = globalKey.credentialId
          isGlobal = true
        }

        if (apiKey) {
          try {
            const resp = await fetch(`${anthropicBaseUrl}/messages`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': anthropicApiVersion,
              },
              body: JSON.stringify({
                model,
                max_tokens: maxTokens,
                messages: [{ role: 'user', content: prompt }],
                temperature,
              }),
              signal,
            })
            if (resp.ok) {
              const data = await resp.json()
              const text = data.content?.[0]?.text || null
              if (text) {
                console.log(`${purpose}: Anthropic successful`)
                return { text, provider: 'anthropic' }
              }
            } else {
              console.warn(`${purpose}: Anthropic failed (${resp.status})`)
              if (credentialId) {
                const markFn = isGlobal ? markGlobalCredentialFailed : markCredentialFailed
                markFn(sb, credentialId, keyCooldownMs).catch(() => {})
              }
              onKeyFailed?.(providerName, model)
            }
          } catch (e) {
            console.warn(`${purpose}: Anthropic error:`, e)
            if (credentialId) {
              const markFn = isGlobal ? markGlobalCredentialFailed : markCredentialFailed
              markFn(sb, credentialId, keyCooldownMs).catch(() => {})
            }
            onKeyFailed?.(providerName, model)
          }
        } else {
          skipNoResponseLog = true
          console.warn(`${purpose}: anthropic: no API key available`)
        }
      }

      if (!skipNoResponseLog) {
        console.warn(`${purpose}: ${providerName} returned no response, trying next`)
      }
    } catch (err) {
      console.warn(`${purpose}: ${providerName} failed:`, err)
    }
  }

  console.warn(`${purpose}: All providers exhausted`)
  return { text: null, provider: '' }
}

// P7-01: Classify customer intent (with heuristic bypass, timeout, and DB-driven provider)
// Task 4.11: Now provider-agnostic — supports all 4 providers via callWithProviderFallback
async function classifyIntent(
  supabase: any,
  tenantId: string,
  sessionId: string,
  currentMessage: string,
  conversationHistory: ChatMessage[],
  options?: {
    geminiModel?: string; classificationTemperature?: number; classificationMaxTokens?: number;
    provider?: string; groqModel?: string; openaiModel?: string; anthropicModel?: string;
    tenantApiKey?: string;
    // DB-driven base URLs (from global_ai_provider_settings.api_base_url)
    groqBaseUrl?: string;
    geminiBaseUrl?: string;
    // Task 4.10: global provider configs for isProviderEnabled check
    globalProviders?: import('./ai-settings-loader.ts').GlobalProviderConfig[];
    // Task 4.11: fallback support
    fallbackProviderOrder?: string[];
    fallbackEnabled?: boolean;
    // Task 4.5: request-scoped key cache
    getCachedApiKey?: (provider: string, model?: string) => Promise<import('./ai-settings-loader.ts').ApiKeyResult>;
    keyCooldownMs?: number;
    onKeyFailed?: (provider: string, model?: string) => void;
  }
): Promise<IntentClassification> {
  const now = Date.now()

  // Create cache key from session + message hash
  const messageHash = simpleHash(currentMessage)
  const cacheKey = `${sessionId}:${messageHash}`

  // Check cache
  const cached = INTENT_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).intent) {
    console.log(`P7-01: Using cached intent: ${cached.classification.intent}`)
    return cached.classification
  }

  // LOCAL HEURISTIC BYPASS — instant classification for obvious intents
  const heuristic = detectIntentLocally(currentMessage)
  if (heuristic) {
    INTENT_CACHE.set(cacheKey, { classification: heuristic, timestamp: now })
    console.log(`P7-01: Heuristic intent: ${heuristic.intent} (${Math.round(heuristic.confidence * 100)}%) — skipped LLM`)
    return heuristic
  }

  // Get last 2 messages for context (lightweight)
  const recentContext = conversationHistory
    .slice(-2)
    .map(h => `${h.role === 'user' ? 'Customer' : 'Assistant'}: ${(h.parts?.[0]?.text || '').slice(0, 100)}`)
    .join('\n')

  const classificationPrompt = `Classify the customer's intent. Be fast and accurate.

RECENT CONTEXT:
${recentContext || 'No previous context'}

CURRENT MESSAGE:
${currentMessage}

INTENT CATEGORIES (choose one):
- FAQ: General question about services, hours, policies, WiFi password, etc.
- COMPLAINT: Expressing dissatisfaction, frustration, or making a complaint
- REQUEST: Requesting a specific action or service (maintenance, towels, food, etc.)
- GREETING: Initial greeting, hello, hi, مرحبا, السلام عليكم
- CONFIRMATION: Confirming a previous suggestion (yes, ok, نعم, موافق, تمام)
  - IMPORTANT: Use sub_intent to specify what they're confirming:
    - "ticket_confirmation" if confirming ticket creation offer
    - "info_confirmation" if confirming information provided
    - "solution_confirmation" if confirming a solution
- ESCALATION: Requesting to speak with a human agent, manager, or supervisor
- FOLLOW_UP: Following up on a previous issue or ticket
- DECLINE: Declining or refusing a suggestion/offer (no, لا, مابي, ما أبي, لا شكرا, cancel, never mind, etc.)
- UNKNOWN: Cannot determine intent

CONFIRMATION DETECTION RULES:
When customer says "yes", "ok", "نعم", "تمام":
1. Check the conversation history - what was the LAST thing you asked/offered?
2. If you offered to create a ticket → sub_intent="ticket_confirmation"
3. If you asked if information is correct → sub_intent="info_confirmation"
4. If you suggested a solution → sub_intent="solution_confirmation"

Return ONLY valid JSON (no markdown):
{"intent":"...", "confidence":0.0-1.0, "reasoning":"brief reason", "sub_intent":"optional specific type"}`

  // Build provider order: primary first, then fallback chain
  const effectiveProvider = options?.provider ?? 'gemini'
  const fallbackAllowed = options?.fallbackEnabled ?? true
  const defaultFallback = effectiveProvider === 'groq' ? ['groq', 'gemini'] : ['gemini', 'groq']
  const providerOrder: string[] = fallbackAllowed
    ? (options?.fallbackProviderOrder ?? defaultFallback)
    : [effectiveProvider]
  // Ensure primary is first
  if (fallbackAllowed && providerOrder[0] !== effectiveProvider) {
    const filtered = providerOrder.filter(p => p !== effectiveProvider)
    providerOrder.length = 0
    providerOrder.push(effectiveProvider, ...filtered)
  }

  // Wrap LLM call with 5-second timeout to prevent 30s+ blocking
  // C3 fix: Use AbortController to actually cancel in-flight fetches on timeout
  const INTENT_TIMEOUT_MS = 5000
  const abortController = new AbortController()
  let timedOut = false
  let intentTimeoutId: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<IntentClassification>((resolve) => {
    intentTimeoutId = setTimeout(() => {
      intentTimeoutId = undefined
      timedOut = true
      abortController.abort()
      console.warn(`P7-01: Intent classification timed out after ${INTENT_TIMEOUT_MS}ms — fetch aborted`)
      resolve({ intent: 'UNKNOWN', confidence: 0, reasoning: 'Timeout', tokenUsage: 0 })
    }, INTENT_TIMEOUT_MS)
  })

  const llmPromise = (async (): Promise<IntentClassification> => {
    try {
      const result = await callWithProviderFallback({
        supabase,
        tenantId,
        providerOrder,
        globalProviders: options?.globalProviders ?? [],
        prompt: classificationPrompt,
        temperature: options?.classificationTemperature ?? 0.1,
        maxTokens: options?.classificationMaxTokens ?? 100,
        geminiModel: options?.geminiModel ?? 'gemini-2.0-flash',
        groqModel: options?.groqModel ?? 'llama-3.3-70b-versatile',
        openaiModel: options?.openaiModel ?? 'gpt-4o-mini',
        anthropicModel: options?.anthropicModel ?? 'claude-3-haiku-20240307',
        getCachedApiKey: options?.getCachedApiKey,
        purpose: 'P7-01 Intent',
        maxGlobalKeyAttempts: 1,
        keyCooldownMs: options?.keyCooldownMs,
        signal: abortController.signal,
        onKeyFailed: options?.onKeyFailed,
      })

      // Skip caching if timeout already won the race
      if (timedOut) return { intent: 'UNKNOWN', confidence: 0, reasoning: 'Completed after timeout', tokenUsage: 0 }

      if (!result.text) {
        return { intent: 'UNKNOWN', confidence: 0, reasoning: 'No response from provider', tokenUsage: 0 }
      }

      // Parse JSON response
      let jsonStr = result.text.trim()
      const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (jsonMatch) jsonStr = jsonMatch[1]
      const classification = JSON.parse(jsonStr.trim()) as IntentClassification

      const validIntents: CustomerIntent[] = ['FAQ', 'COMPLAINT', 'REQUEST', 'GREETING', 'CONFIRMATION', 'ESCALATION', 'FOLLOW_UP', 'DECLINE', 'UNKNOWN']
      if (!validIntents.includes(classification.intent)) classification.intent = 'UNKNOWN'

      if (!timedOut) {
        INTENT_CACHE.set(cacheKey, { classification, timestamp: now })
      }
      console.log(`P7-01: Intent classified as ${classification.intent} (${Math.round(classification.confidence * 100)}%) via ${result.provider}`)
      return { ...classification, tokenUsage: result.usage?.total_tokens ?? 0 }
    } catch (error) {
      if (timedOut) return { intent: 'UNKNOWN', confidence: 0, reasoning: 'Aborted by timeout', tokenUsage: 0 }
      console.warn('P7-01: Intent classification error:', error)
      return { intent: 'UNKNOWN', confidence: 0, reasoning: 'Error during classification', tokenUsage: 0 }
    } finally {
      if (intentTimeoutId !== undefined) {
        clearTimeout(intentTimeoutId)
        intentTimeoutId = undefined
      }
    }
  })()

  return Promise.race([llmPromise, timeoutPromise])
}

// P7-01: Format intent classification for system prompt
function formatIntentForPrompt(intent: IntentClassification): string {
  if (intent.intent === 'UNKNOWN' && intent.confidence < 0.3) {
    return '' // Don't add context for low-confidence unknown intents
  }

  const intentGuidance: Record<CustomerIntent, string> = {
    'FAQ': 'العميل يسأل سؤالاً عاماً. أجب من قاعدة المعرفة إن وجدت.',
    'COMPLAINT': 'العميل غير راضٍ. أظهر تعاطفاً، اعتذر عن الإزعاج، وأولِ حل المشكلة.',
    'REQUEST': 'العميل يطلب خدمة. اجمع التفاصيل اللازمة واقترح إنشاء تذكرة.',
    'GREETING': 'العميل يحيّي. رحّب بحرارة واسأل كيف يمكنك المساعدة.',
    'CONFIRMATION': 'العميل يؤكد شيئاً. ارجع للسياق لفهم ما يوافق عليه.',
    'ESCALATION': 'العميل يريد التحدث لموظف. أبلغه أنه سيتم التواصل معه قريباً.',
    'FOLLOW_UP': 'العميل يتابع موضوعاً سابقاً. ارجع للسياق والتذاكر السابقة.',
    'DECLINE': 'العميل يرفض عرضاً. اقبل بلطف واسأل إذا هناك شيء آخر يمكنك المساعدة فيه.',
    'UNKNOWN': 'لم يتضح نوع الطلب. اطلب توضيحاً بلطف.',
  }

  const guidance = intentGuidance[intent.intent]

  return `\nCUSTOMER INTENT: ${intent.intent}${intent.sub_intent ? ` (${intent.sub_intent})` : ''}
CONFIDENCE: ${Math.round(intent.confidence * 100)}%
GUIDANCE: ${guidance}
${intent.reasoning ? `REASONING: ${intent.reasoning}` : ''}\n`
}

// P2-08: Summarize older conversation messages to fit context window
// Task 4.12: Now provider-agnostic — supports all 4 providers via callWithProviderFallback
async function summarizeConversation(
  supabase: any,
  tenantId: string,
  sessionId: string,
  messages: ChatMessage[],
  currentMessageCount: number,
  options?: {
    summaryMaxChars?: number; geminiModel?: string; groqModel?: string; openaiModel?: string; anthropicModel?: string;
    summarizationTemperature?: number; summarizationMaxTokens?: number;
    recentMessagesToKeep?: number; maxContextChars?: number;
    tenantGeminiKey?: string; geminiBaseUrl?: string;
    globalProviders?: import('./ai-settings-loader.ts').GlobalProviderConfig[];
    // Task 4.12: fallback support
    provider?: string;
    fallbackProviderOrder?: string[];
    fallbackEnabled?: boolean;
    getCachedApiKey?: (provider: string, model?: string) => Promise<import('./ai-settings-loader.ts').ApiKeyResult>;
    keyCooldownMs?: number;
    onKeyFailed?: (provider: string, model?: string) => void;
  }
): Promise<{ summary: string | null; recentMessages: ChatMessage[]; tokenUsage: number }> {
  const _recentToKeep = options?.recentMessagesToKeep ?? 6
  const _maxContextChars = options?.maxContextChars ?? 12000
  const _summaryMaxChars = options?.summaryMaxChars ?? 1000
  const _sumTemp = options?.summarizationTemperature ?? 0.3
  const _sumMaxTokens = options?.summarizationMaxTokens ?? 200
  // Check cache first
  const cached = SUMMARY_CACHE.get(sessionId)
  const now = Date.now()

  if (cached &&
    cached.messageCount === currentMessageCount &&
    (now - cached.timestamp) < getEffectiveTTL(tenantId).summary) {
    console.log(`Using cached summary for session ${sessionId}`)
    return {
      summary: cached.summary,
      recentMessages: messages.slice(-_recentToKeep),
      tokenUsage: 0
    }
  }

  // If we have few messages, no summarization needed
  if (messages.length <= _recentToKeep) {
    return { summary: null, recentMessages: messages, tokenUsage: 0 }
  }

  // Check if context size exceeds threshold
  const totalChars = estimateContextSize(messages)
  if (totalChars <= _maxContextChars) {
    return { summary: null, recentMessages: messages, tokenUsage: 0 }
  }

  console.log(`Summarizing conversation: ${messages.length} messages, ${totalChars} chars`)

  // Split into older messages (to summarize) and recent messages (to keep)
  const olderMessages = messages.slice(0, -_recentToKeep)
  const recentMessages = messages.slice(-_recentToKeep)

  // Build conversation text for summarization
  const conversationText = olderMessages
    .map(m => `${m.role === 'user' ? 'Customer' : 'Assistant'}: ${m.parts?.[0]?.text || m.content}`)
    .join('\n')

  const summarizationPrompt = `Summarize this customer support conversation concisely. 
Preserve:
- The customer's main problem/request
- Any important details mentioned (names, numbers, locations, dates)
- What solutions or actions were discussed
- Current status of the issue

Keep the summary under ${_summaryMaxChars} characters. Use the same language as the conversation.

CONVERSATION:
${conversationText}

SUMMARY:`

  // Build provider order: primary first, then fallback chain
  const effectiveProvider = options?.provider ?? 'gemini'
  const fallbackAllowed = options?.fallbackEnabled ?? true
  const defaultFallback = effectiveProvider === 'gemini' ? ['gemini', 'groq'] : ['groq', 'gemini']
  const providerOrder: string[] = fallbackAllowed
    ? (options?.fallbackProviderOrder ?? defaultFallback)
    : [effectiveProvider]
  if (fallbackAllowed && providerOrder[0] !== effectiveProvider) {
    const filtered = providerOrder.filter(p => p !== effectiveProvider)
    providerOrder.length = 0
    providerOrder.push(effectiveProvider, ...filtered)
  }

  try {
    const result = await callWithProviderFallback({
      supabase,
      tenantId,
      providerOrder,
      globalProviders: options?.globalProviders ?? [],
      prompt: summarizationPrompt,
      temperature: _sumTemp,
      maxTokens: _sumMaxTokens,
      geminiModel: options?.geminiModel ?? 'gemini-2.0-flash',
      groqModel: options?.groqModel ?? 'llama-3.3-70b-versatile',
      openaiModel: options?.openaiModel ?? 'gpt-4o-mini',
      anthropicModel: options?.anthropicModel ?? 'claude-3-haiku-20240307',
      getCachedApiKey: options?.getCachedApiKey,
      purpose: 'P2-08 Summarization',
      keyCooldownMs: options?.keyCooldownMs,
      onKeyFailed: options?.onKeyFailed,
    })

    const summary = result.text?.trim() || null

    if (summary) {
      // Cache the summary
      SUMMARY_CACHE.set(sessionId, {
        summary,
        messageCount: currentMessageCount,
        timestamp: now
      })
      console.log(`Generated summary via ${result.provider}: ${summary.slice(0, 100)}...`)
    }

    return { summary, recentMessages, tokenUsage: result.usage?.total_tokens ?? 0 }
  } catch (error) {
    console.error('Error summarizing conversation:', error)
    return { summary: null, recentMessages, tokenUsage: 0 }
  }
}

// P7-02: Fetch chat examples for a tenant with caching
async function fetchChatExamples(
  supabase: any,
  tenantId: string
): Promise<ChatExample[]> {
  const now = Date.now()

  // Check cache
  const cached = EXAMPLES_CACHE.get(tenantId)
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).examples) {
    console.log(`P7-02: Using cached examples (${cached.examples.length} examples)`)
    return cached.examples
  }

  try {
    const { data: examples, error } = await supabase.rpc('get_tenant_chat_examples', {
      p_tenant_id: tenantId
    })

    if (error) {
      console.warn('P7-02: Failed to fetch chat examples:', error.message)
      return cached?.examples || [] // Use stale cache on error
    }

    const typedExamples: ChatExample[] = examples || []

    // Cache the results
    EXAMPLES_CACHE.set(tenantId, { examples: typedExamples, timestamp: now })
    console.log(`P7-02: Loaded ${typedExamples.length} chat examples for tenant`)

    return typedExamples
  } catch (error) {
    console.error('P7-02: Error fetching chat examples:', error)
    return cached?.examples || []
  }
}

// P7-02: Format examples for system prompt
function formatExamplesForPrompt(examples: ChatExample[]): string {
  if (!examples || examples.length === 0) {
    return ''
  }

  // Group examples by scenario type
  const grouped = examples.reduce((acc, ex) => {
    if (!acc[ex.scenario_type]) {
      acc[ex.scenario_type] = []
    }
    acc[ex.scenario_type].push(ex)
    return acc
  }, {} as Record<string, ChatExample[]>)

  // Format scenario type labels
  const scenarioLabels: Record<string, string> = {
    'greeting': 'تحية',
    'problem_report': 'الإبلاغ عن مشكلة',
    'confirmation': 'تأكيد',
    'escalation': 'طلب موظف',
    'vague_query': 'استفسار غير واضح',
    'follow_up': 'متابعة',
    'faq': 'سؤال شائع'
  }

  // Build formatted examples
  const formattedExamples = Object.entries(grouped).map(([type, exs]) => {
    const label = scenarioLabels[type] || type.toUpperCase()
    const exampleLines = exs.map((ex, i) =>
      `  مثال ${i + 1}:\n  العميل: "${ex.customer_message}"\n  المساعد: "${ex.expected_response}"`
    ).join('\n\n')
    return `【${label}】\n${exampleLines}`
  }).join('\n\n')

  return `\n=== أمثلة المحادثات ===
تعلم من هذه الأمثلة كيفية الرد على أنواع مختلفة من الرسائل:

${formattedExamples}

استخدم هذه الأمثلة كمرجع لأسلوب ونبرة ردودك.\n`
}

// P7-04: Generate structured output prompt instructions
function getStructuredOutputPrompt(): string {
  return `
=== P7-04: STRUCTURED OUTPUT FORMAT ===
You MUST wrap your response in a JSON object with this exact structure:
\`\`\`json
{
  "response_text": "Your COMPLETE and FULL response to the customer in their language",
  "suggested_action": "create_ticket|escalate|provide_info|ask_question|none",
  "action_confidence": 0.0-1.0,
  "needs_clarification": true|false,
  "detected_sentiment": "positive|neutral|frustrated|angry"
}
\`\`\`

Action meanings:
- create_ticket: Customer needs help that requires human agent intervention
- escalate: Customer explicitly requests human agent or is very frustrated
- provide_info: You can answer from knowledge base
- ask_question: You need more information from customer
- none: General greeting or simple acknowledgment

CRITICAL: The "response_text" field is the ONLY thing the customer sees. It must contain your COMPLETE answer — do NOT abbreviate or shorten it. If the customer asks about services/products, list them IN FULL inside response_text. The JSON metadata fields are for internal use only and do NOT count toward your response length.
IMPORTANT: Return ONLY the JSON object, no additional text outside the JSON.
`
}

// P7-04: Parse structured response, with fallback for non-JSON responses
function parseStructuredResponse(responseText: string): StructuredResponse {
  const defaultResponse: StructuredResponse = {
    response_text: responseText,
    suggested_action: 'none',
    action_confidence: 0.5,
    needs_clarification: false,
    detected_sentiment: 'neutral'
  }

  try {
    // Try to extract JSON from response
    let jsonStr = responseText

    // Check for markdown code block
    const jsonMatch = responseText.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) {
      jsonStr = jsonMatch[1].trim()
    } else {
      // Try to find raw JSON object
      const rawJsonMatch = responseText.match(/\{[\s\S]*"response_text"[\s\S]*\}/)
      if (rawJsonMatch) {
        jsonStr = rawJsonMatch[0]
      } else {
        // No JSON found, return as plain text response
        console.log('P7-04: No JSON structure found, using plain text')
        return defaultResponse
      }
    }

    const parsed = JSON.parse(jsonStr)

    // Validate required fields
    if (!parsed.response_text || typeof parsed.response_text !== 'string') {
      console.warn('P7-04: Invalid response_text, using raw response')
      return defaultResponse
    }

    // Validate and default optional fields
    const validActions: SuggestedAction[] = ['create_ticket', 'escalate', 'provide_info', 'ask_question', 'none']
    const validSentiments: DetectedSentiment[] = ['positive', 'neutral', 'frustrated', 'angry']

    return {
      response_text: parsed.response_text,
      suggested_action: validActions.includes(parsed.suggested_action) ? parsed.suggested_action : 'none',
      action_confidence: typeof parsed.action_confidence === 'number'
        ? Math.max(0, Math.min(1, parsed.action_confidence))
        : 0.5,
      needs_clarification: Boolean(parsed.needs_clarification),
      detected_sentiment: validSentiments.includes(parsed.detected_sentiment) ? parsed.detected_sentiment : 'neutral'
    }
  } catch (error) {
    console.warn('P7-04: Failed to parse structured response:', error)
    return defaultResponse
  }
}

// Helper: Fetch with exponential backoff retry
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 3,
  initialDelayMs = 1000
): Promise<Response> {
  let lastError: Error | null = null

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, options)

      // Don't retry on client errors (4xx) except 429 (rate limit)
      if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) {
        return response
      }

      // Retry on server errors (5xx) or rate limit (429)
      if (response.status >= 500 || response.status === 429) {
        const delay = initialDelayMs * Math.pow(2, attempt)
        console.warn(`API returned ${response.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`)
        await sleep(delay)
        // Create a more descriptive error for rate limits
        if (response.status === 429) {
          lastError = new Error('خدمة الذكاء الاصطناعي مشغولة الآن. يرجى المحاولة بعد دقيقة.')
        } else {
          lastError = new Error(`API error: ${response.status}`)
        }
        continue
      }

      return response
    } catch (error) {
      // Network errors - retry
      const delay = initialDelayMs * Math.pow(2, attempt)
      console.warn(`Network error, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries}):`, error)
      await sleep(delay)
      lastError = error as Error
    }
  }

  throw lastError || new Error('Max retries exceeded')
}

// P6-07: Fetch from Gemini API with DB-driven global key rotation
// Uses module-level supabase client for global_ai_credentials RPC calls
async function fetchGeminiWithKeyRotation(
  endpoint: string, // e.g., 'models/gemini-2.0-flash:generateContent'
  body: object,
  retryOpts?: { maxRetries?: number; initialDelayMs?: number },
  baseUrl?: string, // DB-driven: from getProviderBaseUrl(globalProviders, 'gemini')
  cooldownMs?: number, // Tenant-configured cooldown (default: SQL default 300000ms)
  signal?: AbortSignal // Optional: cancel in-flight fetches on timeout
): Promise<Response> {
  let lastError: Error | null = null
  const effectiveBaseUrl = baseUrl || 'https://generativelanguage.googleapis.com/v1beta'
  // Extract model from endpoint (e.g., 'models/gemini-2.0-flash:generateContent' → 'gemini-2.0-flash')
  const modelMatch = endpoint.match(/models\/([^:]+)/)
  const model = modelMatch?.[1] ?? undefined

  for (let keyAttempt = 0; keyAttempt < 5; keyAttempt++) {
    const globalResult = await getGlobalApiKey(supabase, 'gemini', model)
    if (!globalResult.apiKey) {
      throw new Error('No global Gemini API key available')
    }
    const url = `${effectiveBaseUrl}/${endpoint}?key=${globalResult.apiKey}`

    try {
      const response = await fetchWithRetry(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      }, retryOpts?.maxRetries, retryOpts?.initialDelayMs)

      // Check for API key specific errors
      if (response.status === 401 || response.status === 403) {
        console.warn(`P6-07: API key auth error (${response.status}), trying next key`)
        if (globalResult.credentialId) markGlobalCredentialFailed(supabase, globalResult.credentialId, cooldownMs)
        continue
      }

      // Rate limit - try next key immediately
      if (response.status === 429) {
        console.warn('P6-07: Rate limit hit, trying next key')
        if (globalResult.credentialId) markGlobalCredentialFailed(supabase, globalResult.credentialId, cooldownMs)
        continue
      }

      return response
    } catch (error) {
      console.error(`P6-07: Error with key attempt ${keyAttempt + 1}:`, error)
      if (globalResult.credentialId) markGlobalCredentialFailed(supabase, globalResult.credentialId, cooldownMs)
      lastError = error as Error
    }
  }

  throw lastError || new Error('All global Gemini API keys failed')
}

interface ChatRequest {
  message: string
  tenant_id: string
  session_id?: string
  ticket_id?: string
  user_id: string
  context?: {
    tenant_name?: string
    user_role?: string
    // WhatsApp-specific context
    channel?: 'web' | 'whatsapp' | 'telegram' | 'messenger' | 'instagram' | 'tiktok'
    auth_status?: 'authenticated' | 'unauthenticated' | 'pending_verification'
    customer_name?: string
    customer_phone?: string
    is_new_session?: boolean
    greeting?: string
    // Tier detection fields (H1/H3)
    contact_tier?: 'anonymous' | 'recognized' | 'authenticated'
    contact_id?: string
    platform?: string
    recognized_tags?: unknown
    recognized_custom_fields?: unknown
  }
  // New: Enable ticket analysis mode
  analyze_for_ticket?: boolean
  // Context feature toggles - can override defaults per request
  context_toggles?: Partial<FeatureToggles>
  // WhatsApp channel indicator
  channel?: 'web' | 'whatsapp' | 'telegram' | 'messenger' | 'instagram' | 'tiktok'
}

interface TicketSuggestion {
  should_create_ticket: boolean
  confidence: number // 0-1
  subject: string
  description: string
  category_id: string
  category_name: string
  subcategory_id: string
  subcategory_name: string
  priority_id: string | null
  priority_name: string | null
  problem_summary: string
  tokenUsage?: number  // Task 4.20: token usage from LLM call
  reasoning: string
}

interface Category {
  id: string
  name: string
  description: string
  subcategories: Subcategory[]
}

interface Subcategory {
  id: string
  name: string
  description: string
  default_priority_id: string | null
  default_priority_name: string | null
  default_priority_level: number | null
}

// Generate embedding — delegates to getTextEmbedding() for unified retry/rotation logic.
// Throws on failure (unlike getTextEmbedding which returns null).
async function generateEmbedding(
  text: string,
  embeddingModel: string,
  embeddingProvider: 'gemini' | 'openai' = 'gemini',
  maxInputChars: number = 2000,
  tenantGeminiKey?: string,
  tenantOpenAIKey?: string,
  supabaseClient?: any,
  geminiBaseUrl?: string,
  openaiBaseUrl?: string,
  globalProviders?: import('./ai-settings-loader.ts').GlobalProviderConfig[],
): Promise<number[]> {
  const result = await getTextEmbedding(text, embeddingModel, maxInputChars, embeddingProvider, tenantGeminiKey, tenantOpenAIKey, supabaseClient, geminiBaseUrl, openaiBaseUrl, globalProviders)
  if (!result) {
    throw new Error('Embedding unavailable: no vector returned (missing credentials, provider error, or exhausted keys — see Embedding: logs above)')
  }
  return result
}

// P6-01: Get categories with caching
async function getCategoriesWithCache(
  supabase: any,
  tenantId: string
): Promise<{ categories: Category[]; fromCache: boolean }> {
  const now = Date.now()
  const cached = CATEGORY_CACHE.get(tenantId)

  // Check if cache is valid
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).category) {
    console.log(`P6-01: Using cached categories for tenant (${cached.categories.length} categories)`)
    return { categories: cached.categories, fromCache: true }
  }

  // Fetch from database
  try {
    const { data: catData, error: catError } = await supabase.rpc('get_categories_for_ai_context', {
      p_tenant_id: tenantId,
    })

    if (catError) {
      console.warn('P6-01: Category fetch error:', catError)
      // Return stale cache if available
      if (cached) {
        console.log('P6-01: Returning stale cache due to error')
        return { categories: cached.categories, fromCache: true }
      }
      return { categories: [], fromCache: false }
    }

    const categories = catData || []

    // Update cache
    CATEGORY_CACHE.set(tenantId, {
      categories,
      timestamp: now
    })

    console.log(`P6-01: Fetched and cached ${categories.length} categories for tenant`)
    return { categories, fromCache: false }
  } catch (e) {
    console.warn('P6-01: Could not fetch categories:', e)
    // Return stale cache if available
    if (cached) {
      return { categories: cached.categories, fromCache: true }
    }
    return { categories: [], fromCache: false }
  }
}

// Build CONCISE category context string for AI prompt (avoid large context)
function buildCategoryContext(categories: Category[]): string {
  if (!categories || categories.length === 0) {
    return ''
  }

  // Build a compact list of categories and subcategories
  const categoryList = categories
    .map(cat => {
      const subs = cat.subcategories?.map(s => s.name).join(', ') || ''
      return `${cat.name}: ${subs}`
    })
    .join('\n')

  return `\nTICKET CATEGORIES:\n${categoryList}\n`
}

// ============================================================
// SERVICES: Service Catalog Fetch with Caching
// ============================================================
// Gracefully handles tenants without service_catalog table

async function getServicesWithCache(
  supabase: any,
  tenantId: string,
  forceRefresh: boolean = false
): Promise<{ services: ServiceCatalogEntry[]; fromCache: boolean; available: boolean }> {
  const now = Date.now()
  const cached = SERVICES_CACHE.get(tenantId)

  // Check if cache is valid (skip if force refresh requested)
  if (!forceRefresh && cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).services) {
    console.log(`Services: Using cached services (${cached.services.length} entries, available: ${cached.available})`)
    return { services: cached.services, fromCache: true, available: cached.available }
  }
  
  if (forceRefresh) {
    console.log('Services: Force refresh requested, bypassing cache')
  }

  // Fetch from database using the new RPC function
  try {
    const { data: servicesData, error: servicesError } = await supabase.rpc('get_services_for_ai_context', {
      p_tenant_id: tenantId,
    })

    if (servicesError) {
      // Check if error is due to missing table/function (tenant doesn't have services)
      const errorMsg = servicesError.message || ''
      if (errorMsg.includes('does not exist') || errorMsg.includes('not found') || servicesError.code === '42883') {
        console.log('Services: Service catalog not available for this tenant (table/function missing)')
        SERVICES_CACHE.set(tenantId, { services: [], timestamp: now, available: false })
        return { services: [], fromCache: false, available: false }
      }
      console.warn('Services: Service fetch error:', servicesError)
      // Return stale cache if available
      if (cached) {
        return { services: cached.services, fromCache: true, available: cached.available }
      }
      return { services: [], fromCache: false, available: false }
    }

    const services = servicesData?.services || []
    const available = servicesData?.success === true

    // Update cache
    SERVICES_CACHE.set(tenantId, { services, timestamp: now, available })
    console.log(`Services: Fetched and cached ${services.length} services (available: ${available})`)
    return { services, fromCache: false, available }
  } catch (e) {
    console.warn('Services: Could not fetch services:', e)
    if (cached) {
      return { services: cached.services, fromCache: true, available: cached.available }
    }
    // Mark as unavailable in cache to avoid repeated failed calls
    SERVICES_CACHE.set(tenantId, { services: [], timestamp: now, available: false })
    return { services: [], fromCache: false, available: false }
  }
}

// Build service catalog context string for AI prompt
// Enhanced to provide full service details for rich back-and-forth conversations
function buildServiceContext(services: ServiceCatalogEntry[], maxPerSection: number = 15): string {
  if (!services || services.length === 0) {
    return ''
  }

  // Group services by section
  const bySection = new Map<string, ServiceCatalogEntry[]>()
  for (const svc of services) {
    const section = svc.section_name || svc.section_code || 'عام'
    if (!bySection.has(section)) {
      bySection.set(section, [])
    }
    bySection.get(section)!.push(svc)
  }

  // Build comprehensive formatted list with full details
  let result = `
=== SERVICES CATALOG ===
Use this catalog to answer service-related questions with accurate details.
For each service, you have: description, fees, duration, conditions, required documents, and workflow steps.

`
  for (const [section, svcList] of bySection) {
    result += `\n### ${section}\n`
    for (const svc of svcList.slice(0, maxPerSection)) {
      result += `\n**${svc.name_ar}**`
      if (svc.agency_name) result += ` - ${svc.agency_name}`
      result += '\n'
      
      // Description
      if (svc.description_ar) {
        result += `  الوصف: ${svc.description_ar}\n`
      }
      
      // Fees
      if (svc.fee !== null && svc.fee !== undefined) {
        result += `  الرسوم: ${svc.fee} ريال`
        if (svc.fee_text) result += ` (${svc.fee_text})`
        result += '\n'
      } else if (svc.fee_text) {
        result += `  الرسوم: ${svc.fee_text}\n`
      }
      
      // Duration
      if (svc.duration_text) {
        result += `  المدة: ${svc.duration_text}\n`
      } else if (svc.duration_hours) {
        result += `  المدة: ${svc.duration_hours} ساعة\n`
      }
      
      // Conditions/Requirements
      if (svc.conditions && Array.isArray(svc.conditions) && svc.conditions.length > 0) {
        result += `  الشروط:\n`
        for (const cond of svc.conditions.slice(0, 8)) {
          const condText = typeof cond === 'string' ? cond : (cond as any)?.text || (cond as any)?.condition || JSON.stringify(cond)
          result += `    • ${condText}\n`
        }
        if (svc.conditions.length > 8) {
          result += `    ... و${svc.conditions.length - 8} شروط أخرى\n`
        }
      }
      
      // Required Documents
      if (svc.required_documents && Array.isArray(svc.required_documents) && svc.required_documents.length > 0) {
        result += `  المستندات المطلوبة:\n`
        for (const doc of svc.required_documents.slice(0, 8)) {
          const docText = typeof doc === 'string' ? doc : (doc as any)?.name || (doc as any)?.document || JSON.stringify(doc)
          result += `    • ${docText}\n`
        }
        if (svc.required_documents.length > 8) {
          result += `    ... و${svc.required_documents.length - 8} مستندات أخرى\n`
        }
      }
      
      // Workflow Steps
      if (svc.workflow && Array.isArray(svc.workflow) && svc.workflow.length > 0) {
        result += `  خطوات الإجراء:\n`
        let stepNum = 1
        for (const step of svc.workflow.slice(0, 6)) {
          const stepText = typeof step === 'string' ? step : (step as any)?.step || (step as any)?.description || (step as any)?.name || JSON.stringify(step)
          result += `    ${stepNum}. ${stepText}\n`
          stepNum++
        }
        if (svc.workflow.length > 6) {
          result += `    ... و${svc.workflow.length - 6} خطوات أخرى\n`
        }
      }
      
      // Legal Reference
      if (svc.legal_reference) {
        result += `  المرجع القانوني: ${svc.legal_reference}\n`
      }
      
      // Category
      if (svc.category_name) {
        result += `  التصنيف: ${svc.category_name}\n`
      }
    }
    if (svcList.length > maxPerSection) {
      result += `\n  ... و${svcList.length - maxPerSection} خدمة أخرى في هذا القسم\n`
    }
  }
  
  // Add service conversation guidelines
  result += `
=== SERVICE CONVERSATION GUIDELINES ===
When discussing services with customers:
1. IDENTIFY: First identify which service the customer is asking about
2. DETAILS: Provide relevant details (fees, duration, requirements) from the catalog above
3. CLARIFY: If customer's needs are unclear, ask which specific service they need
4. DOCUMENTS: When asked, list the required documents clearly
5. PROCESS: Explain workflow steps when customer asks "how to" or "what are the steps"
6. COMPARE: If customer asks to compare services, use the catalog data to compare
7. ELIGIBILITY: Use conditions to explain who can apply for a service
8. ESCALATE: If service details are missing or customer needs action, offer to create a ticket
`
  return result
}

// ============================================================
// SERVICES: District Fetch with Caching
// ============================================================
// Gracefully handles tenants without districts table

async function getDistrictsWithCache(
  supabase: any,
  tenantId: string
): Promise<{ districts: District[]; fromCache: boolean; available: boolean }> {
  const now = Date.now()
  const cached = DISTRICTS_CACHE.get(tenantId)

  // Check if cache is valid
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).districts) {
    console.log(`Services: Using cached districts (${cached.districts.length} entries, available: ${cached.available})`)
    return { districts: cached.districts, fromCache: true, available: cached.available }
  }

  // Fetch from database using the new RPC function
  try {
    const { data: districtData, error: districtError } = await supabase.rpc('get_district_info_for_ai', {
      p_tenant_id: tenantId,
    })

    if (districtError) {
      // Check if error is due to missing table/function
      const errorMsg = districtError.message || ''
      if (errorMsg.includes('does not exist') || errorMsg.includes('not found') || districtError.code === '42883') {
        console.log('Services: Districts not available for this tenant (table/function missing)')
        DISTRICTS_CACHE.set(tenantId, { districts: [], timestamp: now, available: false })
        return { districts: [], fromCache: false, available: false }
      }
      console.warn('Services: District fetch error:', districtError)
      if (cached) {
        return { districts: cached.districts, fromCache: true, available: cached.available }
      }
      return { districts: [], fromCache: false, available: false }
    }

    const districts = districtData?.districts || []
    const available = districtData?.success === true

    // Update cache
    DISTRICTS_CACHE.set(tenantId, { districts, timestamp: now, available })
    console.log(`Services: Fetched and cached ${districts.length} districts (available: ${available})`)
    return { districts, fromCache: false, available }
  } catch (e) {
    console.warn('Services: Could not fetch districts:', e)
    if (cached) {
      return { districts: cached.districts, fromCache: true, available: cached.available }
    }
    DISTRICTS_CACHE.set(tenantId, { districts: [], timestamp: now, available: false })
    return { districts: [], fromCache: false, available: false }
  }
}

// Build district context string for AI prompt
function buildDistrictContext(districts: District[], maxDistricts: number = 20): string {
  if (!districts || districts.length === 0) {
    return ''
  }

  let result = '\nAVAILABLE DISTRICTS/AREAS:\n'
  for (const dist of districts.slice(0, maxDistricts)) {
    result += `- ${dist.name_ar}`
    if (dist.code) result += ` (${dist.code})`
    result += '\n'
  }
  if (districts.length > maxDistricts) {
    result += `... و${districts.length - maxDistricts} منطقة أخرى\n`
  }
  result += '\nعند ذكر المواطن لمنطقة معينة، استخدم هذه المعلومات لتوجيه التذكرة بشكل صحيح.\n'
  return result
}

// ============================================================
// PRODUCTS CATALOG: Fetch with Caching
// ============================================================
// Gracefully handles tenants without products table

async function getProductsWithCache(
  supabase: any,
  tenantId: string
): Promise<{ products: ProductCatalogEntry[]; categories: ProductCategory[]; fromCache: boolean; available: boolean }> {
  const now = Date.now()
  const cached = PRODUCTS_CACHE.get(tenantId)

  // Check if cache is valid
  if (cached && (now - cached.timestamp) < getEffectiveTTL(tenantId).products) {
    console.log(`Products: Using cached products (${cached.products.length} entries, available: ${cached.available})`)
    return { products: cached.products, categories: cached.categories, fromCache: true, available: cached.available }
  }

  // Fetch from database using the RPC function
  try {
    const { data: productData, error: productError } = await supabase.rpc('get_products_for_ai_context', {
      p_tenant_id: tenantId,
    })

    if (productError) {
      // Check if error is due to missing table/function (tenant doesn't have products)
      const errorMsg = productError.message || ''
      if (errorMsg.includes('does not exist') || errorMsg.includes('not found') || productError.code === '42883') {
        console.log('Products: Product catalog not available for this tenant (table/function missing)')
        PRODUCTS_CACHE.set(tenantId, { products: [], categories: [], timestamp: now, available: false })
        return { products: [], categories: [], fromCache: false, available: false }
      }
      console.warn('Products: Product fetch error:', productError)
      // Return stale cache if available
      if (cached) {
        return { products: cached.products, categories: cached.categories, fromCache: true, available: cached.available }
      }
      return { products: [], categories: [], fromCache: false, available: false }
    }

    const products = productData?.products || []
    const categories = productData?.categories || []
    const available = productData?.success === true

    // Update cache
    PRODUCTS_CACHE.set(tenantId, { products, categories, timestamp: now, available })
    console.log(`Products: Fetched and cached ${products.length} products, ${categories.length} categories (available: ${available})`)
    return { products, categories, fromCache: false, available }
  } catch (e) {
    console.warn('Products: Could not fetch products:', e)
    if (cached) {
      return { products: cached.products, categories: cached.categories, fromCache: true, available: cached.available }
    }
    // Mark as unavailable in cache to avoid repeated failed calls
    PRODUCTS_CACHE.set(tenantId, { products: [], categories: [], timestamp: now, available: false })
    return { products: [], categories: [], fromCache: false, available: false }
  }
}

// ============================================================
// ANTI-HALLUCINATION: Response Validation
// ============================================================
// Detects potential hallucination patterns in AI responses

interface HallucinationCheck {
  hasWarnings: boolean
  warnings: string[]
  severity: 'low' | 'medium' | 'high'
}

function validateResponseForHallucinations(
  response: string,
  hasKnowledgeBase: boolean,
  hasServices: boolean,
  hasProducts: boolean
): HallucinationCheck {
  const warnings: string[] = []
  
  // Patterns that suggest the AI is inventing information
  const hallucinationPatterns = [
    // Claiming to access systems
    { pattern: /(?:I (?:found|checked|looked up|accessed|retrieved)|وجدت|تحققت من|بحثت عن).*(?:your |حسابك|طلبك|حجزك)/i, msg: 'Claims to access customer records' },
    { pattern: /(?:your order|طلبك رقم|رقم الطلب).*(?:#|\d{5,})/i, msg: 'References specific order numbers' },
    { pattern: /(?:booking|reservation|حجز).*(?:confirmed|مؤكد|number|رقم)/i, msg: 'Claims booking confirmation' },
    
    // Inventing specific numbers without catalog
    { pattern: /(?:costs?|price|سعر|تكلفة|رسوم).*(?:\d+(?:\.\d+)?)\s*(?:ريال|SAR|SR|\$|USD)/i, msg: 'States specific price - verify against catalog' },
    { pattern: /(?:takes?|duration|مدة|يستغرق).*(?:\d+)\s*(?:days?|hours?|أيام|ساعات)/i, msg: 'States specific duration - verify against catalog' },
    
    // Claiming to perform actions
    { pattern: /(?:I (?:have sent|sent|emailed|called)|أرسلت|تم إرسال)/i, msg: 'Claims to have sent communication' },
    { pattern: /(?:I (?:processed|completed|booked|confirmed)|تم معالجة|تم تأكيد)/i, msg: 'Claims to have performed action' },
    
    // Reference numbers that look invented
    { pattern: /(?:reference|confirmation|tracking).*(?:number|code|#).*[A-Z0-9]{6,}/i, msg: 'Contains reference number - may be invented' },
  ]
  
  for (const { pattern, msg } of hallucinationPatterns) {
    if (pattern.test(response)) {
      warnings.push(msg)
    }
  }
  
  // Check for price mentions when no products/services available
  if (!hasProducts && !hasServices) {
    if (/(?:\d+(?:\.\d+)?)\s*(?:ريال|SAR|SR|\$|USD)/i.test(response)) {
      warnings.push('States prices but no catalog available')
    }
  }
  
  // Determine severity
  let severity: 'low' | 'medium' | 'high' = 'low'
  if (warnings.length >= 3) {
    severity = 'high'
  } else if (warnings.length >= 1) {
    severity = 'medium'
  }
  
  return {
    hasWarnings: warnings.length > 0,
    warnings,
    severity
  }
}

// Build products catalog context string for AI prompt
function buildProductContext(products: ProductCatalogEntry[], categories: ProductCategory[], maxCategories: number = 10, maxPerCategory: number = 8): string {
  if ((!products || products.length === 0) && (!categories || categories.length === 0)) {
    return ''
  }

  let result = '\nPRODUCTS CATALOG:\n'

  // First, show categories overview
  if (categories && categories.length > 0) {
    result += '\n## التصنيفات (Categories)\n'
    const topCategories = categories.filter(c => !c.parent_id).slice(0, maxCategories)
    for (const cat of topCategories) {
      result += `- ${cat.name_ar}`
      if (cat.product_count > 0) result += ` (${cat.product_count} منتج)`
      result += '\n'
    }
  }

  // Group products by category
  if (products && products.length > 0) {
    const byCategory = new Map<string, ProductCatalogEntry[]>()
    for (const prod of products) {
      const category = prod.category_name_ar || 'عام'
      if (!byCategory.has(category)) {
        byCategory.set(category, [])
      }
      byCategory.get(category)!.push(prod)
    }

    // Build compact formatted list
    result += '\n## المنتجات (Products)\n'
    for (const [category, prodList] of byCategory) {
      result += `\n### ${category}\n`
      for (const prod of prodList.slice(0, maxPerCategory)) {
        result += `- ${prod.name_ar}`
        if (prod.price) {
          if (prod.has_discount && prod.sale_price) {
            result += ` (${prod.sale_price} ${prod.currency} ← ~~${prod.price}~~)`
            if (prod.discount_percentage) result += ` [-${prod.discount_percentage}%]`
          } else {
            result += ` (${prod.price} ${prod.currency})`
          }
        }
        if (!prod.in_stock) result += ' [غير متوفر]'
        if (prod.is_featured) result += ' ⭐'
        result += '\n'
      }
      if (prodList.length > maxPerCategory) {
        result += `  ... و${prodList.length - maxPerCategory} منتج آخر\n`
      }
    }
  }

  return result
}

// Analyze conversation for ticket creation
// Task 4.13: Now provider-agnostic — supports all 4 providers via callWithProviderFallback
async function analyzeForTicket(
  conversationHistory: ChatMessage[],
  currentMessage: string,
  assistantResponse: string,
  categories: Category[],
  extractedEntities?: ExtractedEntities, // P3-02: Include extracted entities
  options?: {
    geminiModel?: string; groqModel?: string; openaiModel?: string; anthropicModel?: string;
    analysisTemperature?: number; analysisMaxTokens?: number;
    tenantGeminiKey?: string;
    tenantGroqKey?: string;
    // DB-driven: primary provider from subscription/tenant config
    provider?: string;
    // DB-driven URLs from global_ai_provider_settings.api_base_url
    groqBaseUrl?: string;
    // Global provider enable/disable flags
    globalProviders?: GlobalProviderConfig[];
    // Task 4.13: fallback support
    fallbackProviderOrder?: string[];
    fallbackEnabled?: boolean;
    getCachedApiKey?: (provider: string, model?: string) => Promise<import('./ai-settings-loader.ts').ApiKeyResult>;
    keyCooldownMs?: number;
    onKeyFailed?: (provider: string, model?: string) => void;
    tenantId?: string;
    // NEW: Confirmation context for smart ticket creation
    hasValidConfirmation?: boolean;
    ticketOfferPending?: boolean;
  }
): Promise<TicketSuggestion | null> {
  // Build the analysis prompt
  const categoryList = categories.flatMap(cat =>
    cat.subcategories.map(sub => ({
      category_id: cat.id,
      category_name: cat.name,
      subcategory_id: sub.id,
      subcategory_name: sub.name,
      description: sub.description,
      priority_id: sub.default_priority_id,
      priority_name: sub.default_priority_name
    }))
  )

  // P3-02: Format extracted entities for ticket analysis
  const entitiesInfo = extractedEntities && Object.keys(extractedEntities).length > 0
    ? `\nEXTRACTED INFORMATION:\n${JSON.stringify(extractedEntities, null, 2)}\n`
    : ''

  // NEW: Confirmation context for the analysis
  const confirmationContext = options?.hasValidConfirmation
    ? `\nCONFIRMATION STATUS: Customer has VALIDLY confirmed ticket creation (intent=CONFIRMATION with high confidence, ticket offer was pending).`
    : options?.ticketOfferPending
      ? `\nCONFIRMATION STATUS: Ticket offer is PENDING but customer confirmation was NOT clearly detected. Customer may have said "yes" to a different question. DO NOT create ticket unless problem is severe.`
      : `\nCONFIRMATION STATUS: No ticket offer was made or confirmation received.`

  const analysisPrompt = `You are a support ticket analyzer for a multi-tenant ticketing system. Analyze the conversation and determine if a support ticket should be created.

=== CONFIRMATION REQUIREMENTS ===
${confirmationContext}

CRITICAL RULE: Only recommend creating a ticket (should_create_ticket = true) if:
1. The customer EXPLICITLY confirmed they want a ticket AND there was a pending offer, OR
2. The customer directly requested ticket creation with clear intent, OR
3. The problem is severe/urgent and customer needs immediate help

If the customer just said "yes" or "ok" to a different question (like "Is your room 101?" or "Do you need anything else?"), DO NOT create a ticket.

=== AVAILABLE CATEGORIES ===
${JSON.stringify(categoryList, null, 2)}

=== EXTRACTED CUSTOMER INFO ===
${entitiesInfo || 'None extracted yet'}

=== CONVERSATION ===
${conversationHistory.map(h => `${h.role}: ${h.parts?.[0]?.text || ''}`).join('\n')}

user: ${currentMessage}
assistant: ${assistantResponse}

=== DECISION RULES ===

SPECIAL CASE - ASSISTANT PREPARING TICKET:
If the assistant's last response contains "سأقوم بإعداد تذكرة" or "prepare the support ticket":
→ This means the AI has already determined a ticket should be created
→ should_create_ticket = true (unless problem description is completely missing)
→ Use confidence 0.7-0.9 based on how complete the information is
→ Extract whatever problem details are available from the conversation

GENERAL RULES:
CREATE TICKET (should_create_ticket = true) when:
✓ Customer described a clear, actionable problem
✓ Basic context available (what issue/request they have)
✓ Customer has confirmed or clearly expressed desire for resolution
✓ OR: Assistant explicitly said they are preparing/creating a ticket

DO NOT CREATE TICKET (should_create_ticket = false) when:
✗ Assistant just asked a follow-up question (ends with ?)
✗ No problem or request has been described at all
✗ Customer is just greeting or saying hello
✗ This is literally the first message with no problem statement

=== ACCURACY REQUIREMENTS ===
• Subject/description MUST reflect ONLY what customer actually said
• NEVER invent or assume problems not explicitly mentioned
• Phone numbers (7+ digits) are NOT location/unit identifiers
• Match to the MOST specific subcategory available
• Include all gathered details: names, contact info, locations, dates

=== OUTPUT FORMAT ===
Respond with ONLY a valid JSON object:
{
  "should_create_ticket": true/false,
  "confidence": 0.0-1.0,
  "subject": "Brief subject line",
  "description": "Detailed problem description with all gathered information",
  "subcategory_id": "uuid-of-best-matching-subcategory",
  "subcategory_name": "Name of subcategory",
  "category_id": "uuid-of-parent-category",
  "category_name": "Name of parent category",
  "priority_id": "uuid-or-null",
  "priority_name": "priority-name-or-null",
  "problem_summary": "1-2 sentence summary including all key details",
  "reasoning": "Why this decision was made and what information was considered",
  "missing_info": "What information is still needed, or null if complete"
}

IMPORTANT: When the assistant response contains a QUESTION, should_create_ticket MUST be false.`

  // Helper to parse ticket suggestion from AI response text
  const parseTicketSuggestion = (text: string): TicketSuggestion | null => {
    if (!text) return null
    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = text
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) {
      jsonStr = jsonMatch[1]
    }
    const parsed = JSON.parse(jsonStr.trim())
    // H5 fix: Validate required fields instead of blindly casting
    if (typeof parsed.should_create_ticket !== 'boolean') {
      console.warn('parseTicketSuggestion: invalid should_create_ticket, defaulting to false')
      parsed.should_create_ticket = false
    }
    if (typeof parsed.confidence !== 'number' || parsed.confidence < 0 || parsed.confidence > 1) {
      console.warn('parseTicketSuggestion: invalid confidence, defaulting to 0')
      parsed.confidence = 0
    }
    if (parsed.should_create_ticket) {
      if (!parsed.subject || typeof parsed.subject !== 'string') {
        console.warn('parseTicketSuggestion: missing subject for ticket creation')
        return null
      }
      if (!parsed.description || typeof parsed.description !== 'string') {
        console.warn('parseTicketSuggestion: missing description for ticket creation')
        return null
      }
    }
    return parsed as TicketSuggestion
  }

  // Build provider order: primary first, then fallback chain from config
  const primaryProvider = options?.provider ?? 'gemini'
  const fallbackAllowed = options?.fallbackEnabled ?? true
  const defaultFallback = primaryProvider === 'gemini' ? ['gemini', 'groq'] : ['groq', 'gemini']
  const providerOrder: string[] = fallbackAllowed
    ? (options?.fallbackProviderOrder ?? defaultFallback)
    : [primaryProvider]
  if (fallbackAllowed && providerOrder[0] !== primaryProvider) {
    const filtered = providerOrder.filter(p => p !== primaryProvider)
    providerOrder.length = 0
    providerOrder.push(primaryProvider, ...filtered)
  }

  try {
    const result = await callWithProviderFallback({
      supabase,
      tenantId: options?.tenantId ?? '',
      providerOrder,
      globalProviders: options?.globalProviders ?? [],
      prompt: analysisPrompt,
      temperature: options?.analysisTemperature ?? 0.2,
      maxTokens: options?.analysisMaxTokens ?? 1000,
      geminiModel: options?.geminiModel ?? 'gemini-2.0-flash',
      groqModel: options?.groqModel ?? 'llama-3.3-70b-versatile',
      openaiModel: options?.openaiModel ?? 'gpt-4o-mini',
      anthropicModel: options?.anthropicModel ?? 'claude-3-haiku-20240307',
      getCachedApiKey: options?.getCachedApiKey,
      purpose: 'Ticket analysis',
      maxGlobalKeyAttempts: 2,
      keyCooldownMs: options?.keyCooldownMs,
      onKeyFailed: options?.onKeyFailed,
    })

    if (result.text) {
      console.log(`Ticket analysis: ${result.provider} successful`)
      const suggestion = parseTicketSuggestion(result.text)
      if (suggestion) suggestion.tokenUsage = result.usage?.total_tokens ?? 0
      return suggestion
    }
  } catch (err) {
    console.error('Ticket analysis: All providers failed:', err)
  }

  console.error('Ticket analysis: No provider returned usable response')
  return null
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const {
      message,
      tenant_id,
      session_id,
      ticket_id,
      user_id,
      context,
      channel: requestChannel,
      analyze_for_ticket = false,
      context_toggles: requestToggles
    }: ChatRequest = await req.json()

    // Resolve effective channel: top-level > context.channel > default 'web'
    const effectiveChannel = requestChannel || context?.channel || 'web'
    const socialChannels = ['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok']
    const isSocialChannel = socialChannels.includes(effectiveChannel)

    // ===== FLOW TRACING: Initialize request tracer =====
    const flow = new FlowTracer(tenant_id || '??', effectiveChannel)
    flow.log(`START msg="${message?.slice(0, 60)}..." user=${user_id?.slice(0, 8)} session=${session_id?.slice(0, 8) || 'new'} analyze_ticket=${analyze_for_ticket}`)

    // P1-03: Server-side input validation (hardcoded safety net BEFORE config loads)
    if (!message || typeof message !== 'string') {
      return new Response(
        JSON.stringify(buildErrorResponse('VALIDATION_ERROR', 'Message is required')),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (message.length > 10000) {
      return new Response(
        JSON.stringify(buildErrorResponse('VALIDATION_ERROR', 'Message too long (max 10000 characters)', { maxLength: 10000, actualLength: message.length })),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!tenant_id || !user_id) {
      return new Response(
        JSON.stringify(buildErrorResponse('VALIDATION_ERROR', 'tenant_id and user_id are required')),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // P2-06: In-memory rate limit (DoS protection layer — runs BEFORE config loads)
    cleanupRateLimitMap() // Periodic cleanup of expired entries
    const rateCheck = checkRateLimit(user_id)
    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify(buildErrorResponse('RATE_LIMITED', 'Rate limit exceeded. Please try again later.', { retry_after: rateCheck.retryAfter })),
        {
          status: 429,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Retry-After': String(rateCheck.retryAfter || 60)
          }
        }
      )
    }

    // ===== LOAD AI CONFIG + GLOBAL PROVIDERS FROM DB =====
    let aiConfig: AIConfig | null = null
    let globalProviders: GlobalProviderConfig[] = []
    try {
      // Load in parallel: tenant config + global provider settings
      const [config, providers] = await Promise.all([
        loadAIConfig(supabase, tenant_id, effectiveChannel),
        loadGlobalProviders(supabase),
      ])
      globalProviders = providers
      aiConfig = config
      if (aiConfig) {
        console.log(`AI config loaded for tenant ${tenant_id}: provider=${aiConfig.provider}, model=${aiConfig.model}, tier=${aiConfig.limits.subscriptionTier}`)

        // Store per-tenant TTLs (race-condition safe) into TENANT_TTL_CACHE
        storeTenantTTLs(tenant_id, aiConfig)
      }
    } catch (err) {
      // No fallback: if config load fails, we cannot serve the request
      console.error('Failed to load AI config — returning 503:', err)
      return new Response(
        JSON.stringify(buildErrorResponse('CONFIG_UNAVAILABLE', 'AI configuration unavailable. Please retry.')),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }
    flow.lap('config', aiConfig ? `provider=${aiConfig.provider} tier=${aiConfig.limits.subscriptionTier}` : 'fallback')

    // Early return if config is null (non-existent tenant, missing subscription tier)
    if (!aiConfig) {
      console.error(`AI config is null for tenant ${tenant_id} — tenant not found or missing subscription tier`)
      return new Response(
        JSON.stringify(buildErrorResponse('CONFIG_UNAVAILABLE', 'AI configuration not found for this tenant')),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Extract effective values (DB config or fallback defaults)
    const cfg = aiConfig?.limits
    const ch = aiConfig?.channel

    // ===== DB-BACKED PRE-FLIGHT CHECKS =====
    if (aiConfig) {
      // Check if AI is enabled for tenant
      if (!cfg?.aiEnabled) {
        return new Response(
          JSON.stringify(buildErrorResponse('AI_DISABLED', 'AI is disabled for this tenant')),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check suspension
      if (cfg?.suspendedUntil && new Date(cfg.suspendedUntil) > new Date()) {
        return new Response(
          JSON.stringify(buildErrorResponse('TENANT_SUSPENDED', cfg.suspensionReason || 'AI access suspended', { suspended_until: cfg.suspendedUntil })),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check channel enabled
      if (ch && !ch.aiEnabled) {
        return new Response(
          JSON.stringify(buildErrorResponse('CHANNEL_DISABLED', `AI is disabled for ${ch.displayName} channel`, { channel: effectiveChannel })),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check channel allowed by tier
      if (cfg?.allowedChannels && !cfg.allowedChannels.includes(effectiveChannel)) {
        return new Response(
          JSON.stringify(buildErrorResponse('CHANNEL_NOT_ALLOWED', `Channel ${effectiveChannel} not enabled for your plan`, { channel: effectiveChannel, allowed: cfg.allowedChannels })),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Check quota (daily/monthly/tokens)
      const quota = await checkQuota(supabase, tenant_id)
      if (!quota.canSend) {
        const cooldownSec = cfg?.cooldownAfterLimitSeconds ?? 60
        return new Response(
          JSON.stringify(buildErrorResponse('QUOTA_EXCEEDED', quota.reason || 'Quota exceeded', {
            limit: quota.limit, used: quota.used,
            dailyRemaining: quota.dailyRemaining, monthlyRemaining: quota.monthlyRemaining,
            tokensRemaining: quota.tokensRemaining, retry_after: cooldownSec,
          })),
          {
            status: 429,
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json',
              'Retry-After': String(cooldownSec),
            }
          }
        )
      }

      // Apply channel-level rate limit overrides if configured
      const effectiveRpm = (ch?.rateLimitOverride as any)?.messagesPerMinute ?? cfg?.messagesPerMinute
      const effectiveRph = (ch?.rateLimitOverride as any)?.messagesPerHour ?? cfg?.messagesPerHour

      // H3 fix: Normalize rate limit key to contact_id for social channels
      // to prevent bypass from synthetic user_id values across sessions
      const rateLimitIdentity = (isSocialChannel && context?.contact_id) ? context.contact_id : user_id

      // DB-backed per-minute/per-hour rate limiting (overrides hardcoded DoS layer)
      if (effectiveRpm && effectiveRpm > 0) {
        const minuteKey = `rpm:${rateLimitIdentity}`
        const minuteEntry = rateLimitMap.get(minuteKey)
        const now = Date.now()
        if (minuteEntry && now < minuteEntry.resetTime && minuteEntry.count >= effectiveRpm) {
          const retrySec = Math.ceil((minuteEntry.resetTime - now) / 1000)
          return new Response(
            JSON.stringify(buildErrorResponse('RATE_LIMITED', 'Per-minute rate limit exceeded', { retry_after: retrySec, limit: effectiveRpm })),
            { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(retrySec) } }
          )
        }
        if (!minuteEntry || now >= minuteEntry.resetTime) {
          rateLimitMap.set(minuteKey, { count: 1, resetTime: now + 60_000 })
        } else {
          minuteEntry.count++
        }
      }

      if (effectiveRph && effectiveRph > 0) {
        const hourKey = `rph:${rateLimitIdentity}`
        const hourEntry = rateLimitMap.get(hourKey)
        const now = Date.now()
        if (hourEntry && now < hourEntry.resetTime && hourEntry.count >= effectiveRph) {
          const retrySec = Math.ceil((hourEntry.resetTime - now) / 1000)
          return new Response(
            JSON.stringify(buildErrorResponse('RATE_LIMITED', 'Per-hour rate limit exceeded', { retry_after: retrySec, limit: effectiveRph })),
            { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Retry-After': String(retrySec) } }
          )
        }
        if (!hourEntry || now >= hourEntry.resetTime) {
          rateLimitMap.set(hourKey, { count: 1, resetTime: now + 3_600_000 })
        } else {
          hourEntry.count++
        }
      }

      // Per-contact daily rate limiting
      if (cfg?.contactMessagesPerDay && cfg.contactMessagesPerDay > 0) {
        const contactKey = context?.contact_id || user_id
        const contactRateKey = `contact:${tenant_id}:${contactKey}`
        const contactEntry = rateLimitMap.get(contactRateKey)
        const now = Date.now()
        const dayMs = 24 * 60 * 60 * 1000
        if (contactEntry && now < contactEntry.resetTime && contactEntry.count >= cfg.contactMessagesPerDay) {
          return new Response(
            JSON.stringify(buildErrorResponse('RATE_LIMITED', 'Daily message limit reached for this contact', { limit: cfg.contactMessagesPerDay })),
            { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        if (!contactEntry || now >= contactEntry.resetTime) {
          rateLimitMap.set(contactRateKey, { count: 1, resetTime: now + dayMs })
        } else {
          contactEntry.count++
        }
      }
    }

    // Build feature toggles: DB config > defaults, with per-request overrides
    const dbFeatures: FeatureToggles = aiConfig?.features ?? { conversationState: true, multiProblemDetection: false, problemRefinement: true, entityExtraction: true, intentClassification: false, fewShotLearning: false, smartContext: false, duplicateDetection: false, structuredOutput: false, services: false, conversationSummary: false, customerProfile: false, businessHoursContext: true, knowledgeBase: false, ticketCreation: true, humanHandoff: true, categoryContext: true, serviceContext: true, districtContext: false, productContext: true }
    // services gates service + district contexts
    const features: FeatureToggles = {
      ...dbFeatures,
      serviceContext: dbFeatures.services && dbFeatures.serviceContext,
      districtContext: dbFeatures.services && dbFeatures.districtContext,
      ...requestToggles,
    }

    // ===== REQUEST-SCOPED API KEY CACHE (Task 4.5) =====
    // Prevents multiple getApiKey() DB calls per request from inflating rate limit counters.
    // Each getApiKey() call increments requests_today/requests_this_hour in the DB.
    // Without this cache, a single request can call getApiKey() 3-5 times (embedding, intent,
    // main chat, ticket analysis), artificially consuming rate limit budget.
    const _requestKeyCache = new Map<string, import('./ai-settings-loader.ts').ApiKeyResult>()
    async function getCachedApiKey(provider: string, model?: string): Promise<import('./ai-settings-loader.ts').ApiKeyResult> {
      const cacheKey = `${provider}:${model || '*'}`
      const cached = _requestKeyCache.get(cacheKey)
      if (cached) return cached
      const result = await getApiKey(supabase, tenant_id, provider, model)
      // Task 4.18: If tenant uses global keys, resolve the global key now and cache it
      // so multiple sub-calls share the same global key without re-calling getGlobalApiKey
      if (result.useGlobalKeys) {
        const globalResult = await getGlobalApiKey(supabase, provider, model)
        const resolved: import('./ai-settings-loader.ts').ApiKeyResult = {
          useGlobalKeys: true,
          apiKey: globalResult.apiKey,
          credentialId: globalResult.credentialId,
        }
        _requestKeyCache.set(cacheKey, resolved)
        return resolved
      }
      _requestKeyCache.set(cacheKey, result)
      return result
    }
    // H8: Invalidate request-scoped key cache when a credential fails mid-request
    function invalidateCachedKey(provider: string, model?: string): void {
      const cacheKey = `${provider}:${model || '*'}`
      if (_requestKeyCache.delete(cacheKey)) {
        console.log(`H8: Invalidated request key cache for ${cacheKey}`)
      }
    }

    // Sanitize message (basic XSS prevention for storage)
    // Use config-driven max length with hardcoded fallback
    const effectiveMaxMessageLength = cfg?.maxInputMessageLength!
    if (!effectiveMaxMessageLength) {
      return new Response(JSON.stringify(buildErrorResponse('CONFIG_UNAVAILABLE', 'AI configuration unavailable (maxInputMessageLength not set in DB)')), { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }
    const sanitizedMessage = message
      .trim()
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .slice(0, effectiveMaxMessageLength)

    // Determine if user_id is a real UUID or synthetic (e.g., 'whatsapp:uuid')
    const isSyntheticUserId = user_id?.includes(':')
    const realUserId = isSyntheticUserId ? null : user_id

    // 1. Get or create session
    // Social media channels (whatsapp, messenger, instagram, telegram, tiktok) manage
    // sessions via their own DB RPCs (create_whatsapp_session, etc.) which handle
    // timeout, template reopening, and contact linking. We TRUST their session_id.
    // Web channel uses ai-chat-rag's own session validation.
    let currentSessionId = session_id
    let sessionValid = false

    if (currentSessionId && isSocialChannel) {
      // Social media: trust the session_id from the webhook RPC — it already validated timeout
      sessionValid = true
      flow.log(`Social channel (${effectiveChannel}): trusting webhook session ${currentSessionId.slice(0, 8)}`)
    } else if (currentSessionId) {
      // Web channel: validate session timeout ourselves
      const sessionTimeoutMs = (ch?.sessionTimeoutMinutes ?? 1440) * 60 * 1000 // default 24h
      const { data: sessionCheck } = await supabase.rpc('get_chat_history', {
        p_tenant_id: tenant_id,
        p_session_id: currentSessionId,
        p_limit: 1,
      })
      if (sessionCheck && sessionCheck.length > 0) {
        // Check if last message is within session timeout
        const lastMsg = sessionCheck[0]
        const lastMsgTime = new Date(lastMsg.created_at || lastMsg.timestamp || 0).getTime()
        const elapsed = Date.now() - lastMsgTime
        sessionValid = elapsed < sessionTimeoutMs
        if (!sessionValid) {
          console.log(`Session ${currentSessionId} timed out (${Math.round(elapsed / 60000)}min > ${ch?.sessionTimeoutMinutes ?? 1440}min)`)
        }
      } else {
        // Empty session (0 messages) or null — session exists but no history yet, still valid
        sessionValid = true
      }

      if (!sessionValid) {
        console.log(`Session ${currentSessionId} expired or invalid, creating new session`)
        currentSessionId = undefined
      }
    }

    if (!currentSessionId) {
      const { data: newSession, error: sessErr } = await supabase.rpc('create_chat_session', {
        p_tenant_id: tenant_id,
        p_user_id: realUserId,
        p_ticket_id: ticket_id || null,
        p_channel: effectiveChannel,
      })
      if (sessErr) throw new Error(`Session creation failed: ${sessErr.message}`)
      currentSessionId = newSession?.session_id
    }
    flow.lap('session', `id=${currentSessionId?.slice(0, 8)} valid=${sessionValid}`)
    flow.set('session', currentSessionId?.slice(0, 8) || '??')

    // IMPORTANT: Store user message for realtime UI display (non-blocking)
    // Fires immediately; we await it before returning to ensure delivery
    console.log('Storing user message for realtime display...')
    const storeUserMsgPromise = supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'user',
      p_content: sanitizedMessage,
      p_channel: effectiveChannel,
    })

    // ===== PARALLEL DATA FETCH (Batch 1) =====
    // All independent DB/API calls run concurrently for maximum throughput.
    // Resolve embedding key via request-scoped cache (Task 4.22: covers both tenant and global keys)
    // getCachedApiKey (enhanced by Task 4.18) resolves global keys too, preventing
    // getTextEmbedding from independently calling getGlobalApiKey and inflating rate-limit counters.
    let embeddingTenantGeminiKey: string | undefined
    let embeddingTenantOpenAIKey: string | undefined
    if (features.knowledgeBase) {
      try {
        const embProvider = cfg?.embeddingProvider ?? 'gemini'
        const keyResult = await getCachedApiKey(embProvider, cfg!.embeddingModel)
        if (keyResult.apiKey) {
          if (embProvider === 'openai') {
            embeddingTenantOpenAIKey = keyResult.apiKey
          } else {
            embeddingTenantGeminiKey = keyResult.apiKey
          }
          console.log(`Embedding: using ${keyResult.useGlobalKeys ? 'global' : 'tenant'} API key for ${embProvider}`)
        }
      } catch (_) { /* getTextEmbedding will fall back to getGlobalApiKey if needed */ }
    }

    // KB search requires an embedding first, so it's a chained promise.
    let kbFetchStatus: 'disabled' | 'ok' | 'empty' | 'embed_failed' | 'rpc_error' = 'disabled'
    const kbSearchPromise = features.knowledgeBase
      ? generateEmbedding(
          sanitizedMessage.slice(0, cfg?.embeddingMaxInputChars ?? 2000),
          cfg!.embeddingModel,
          cfg?.embeddingProvider ?? 'gemini',
          cfg?.embeddingMaxInputChars ?? 2000,
          embeddingTenantGeminiKey,
          embeddingTenantOpenAIKey,
          supabase,
          getProviderBaseUrl(globalProviders, 'gemini') ?? undefined,
          getProviderBaseUrl(globalProviders, 'openai') ?? undefined,
          globalProviders,
        ).then(queryEmbedding =>
          supabase.rpc('search_knowledge_base', {
            p_tenant_id: tenant_id,
            p_query_embedding: JSON.stringify(queryEmbedding),
            p_match_count: cfg?.kbMatchCount ?? 5,
            p_match_threshold: cfg?.kbMatchThreshold ?? 0.7,
          })
        ).then(({ data, error }) => {
          if (error) {
            kbFetchStatus = 'rpc_error'
            console.warn('KB search error:', error.message)
            return []
          }
          const rows = data || []
          kbFetchStatus = rows.length > 0 ? 'ok' : 'empty'
          return rows
        }).catch(err => {
          kbFetchStatus = 'embed_failed'
          console.warn('KB search failed:', err)
          return []
        })
      : Promise.resolve([])

    // Determine contact info for profile lookup (needed by profile promise)
    const contactTier = context?.contact_tier || (user_id?.includes(':') ? 'anonymous' : 'authenticated')
    const contactPlatform = context?.platform || effectiveChannel
    const contactId = context?.contact_id
    const profileTicketLimit = cfg?.customerProfileTicketLimit ?? 5

    const profilePromise = features.customerProfile
      ? (contactTier === 'authenticated' && user_id && !user_id.includes(':'))
        ? getCustomerProfile(supabase, tenant_id, user_id, profileTicketLimit)
        : (contactId && contactPlatform)
          ? getContactProfile(supabase, tenant_id, contactPlatform, contactId, profileTicketLimit)
          : Promise.resolve({ tickets: [], hasHistory: false, recentIssueTypes: [] } as CustomerProfile)
      : Promise.resolve({ tickets: [], hasHistory: false, recentIssueTypes: [] } as CustomerProfile)

    const [
      _storeResult,
      tenantResult,
      categoriesResult,
      servicesResult,
      districtsResult,
      productsResult,
      matches,
      historyResult,
      customerProfile,
      businessSettings,
      chatExamples,
    ] = await Promise.all([
      storeUserMsgPromise,
      // 2. Tenant info
      supabase.from('tenants').select('name, subdomain, schema_name').eq('id', tenant_id).single(),
      // 3. Categories (always fetched for ticket analysis)
      getCategoriesWithCache(supabase, tenant_id),
      // 3b. Services (conditional)
      features.serviceContext
        ? getServicesWithCache(supabase, tenant_id)
        : Promise.resolve({ services: [] as ServiceCatalogEntry[], fromCache: false, available: false }),
      // 3b. Districts (conditional)
      features.districtContext
        ? getDistrictsWithCache(supabase, tenant_id)
        : Promise.resolve({ districts: [] as District[], fromCache: false, available: false }),
      // 3c. Products (conditional)
      features.productContext
        ? getProductsWithCache(supabase, tenant_id)
        : Promise.resolve({ products: [] as ProductCatalogEntry[], categories: [] as ProductCategory[], fromCache: false, available: false }),
      // 4. Knowledge base search (embedding → search chained)
      kbSearchPromise,
      // 5. Chat history
      supabase.rpc('get_chat_history', {
        p_tenant_id: tenant_id,
        p_session_id: currentSessionId,
        p_limit: cfg?.maxHistoryMessages ?? 20,
      }),
      // Customer profile (conditional, parallel)
      profilePromise,
      // Business hours (conditional, parallel)
      features.businessHoursContext
        ? getBusinessHoursSettings(supabase, tenant_id)
        : Promise.resolve({} as BusinessHoursSettings),
      // Few-shot examples (conditional, parallel)
      features.fewShotLearning
        ? fetchChatExamples(supabase, tenant_id)
        : Promise.resolve([] as ChatExample[]),
    ])

    // H4 fix: Check user message storage result for errors
    if (_storeResult?.error) {
      console.warn(`⚠️ User message storage failed: ${_storeResult.error.message} — conversation history may have a gap`)
    }

    // Destructure results
    const tenant = tenantResult.data
    const { categories, fromCache } = categoriesResult
    const categoriesAvailable = categories.length > 0
    const services = servicesResult.services
    const servicesAvailable = servicesResult.available
    const districts = districtsResult.districts
    const districtsAvailable = districtsResult.available
    const products = productsResult.products
    const productCategories = (productsResult as any).categories || []
    const productsAvailable = productsResult.available

    const history = historyResult.data
    const historyError = historyResult.error
    if (historyError) {
      flow.warn(`Chat history error: ${historyError.message}`)
    }
    flow.lap(
      'parallel-fetch',
      `history=${history?.length || 0} cats=${categories.length} kb_matches=${matches?.length || 0} kb_status=${kbFetchStatus} svc=${services.length} prod=${products.length} profile=${customerProfile.hasHistory}`,
    )

    // P2-01: Build category context with fallback for empty categories (controlled by toggle)
    let categoryContext = ''
    if (features.categoryContext) {
      categoryContext = categoriesAvailable
        ? buildCategoryContext(categories)
        : '\nNOTE: No ticket categories configured. If user wants to create a ticket, ask them to describe their issue and inform them a support agent will categorize it.\n'
    }

    // Build service and district context
    let serviceContext = ''
    if (features.serviceContext && servicesAvailable) {
      serviceContext = buildServiceContext(services, cfg?.maxServicesInContext ?? 15)
    }

    let districtContext = ''
    if (features.districtContext && districtsAvailable) {
      districtContext = buildDistrictContext(districts, cfg?.maxDistrictsInContext ?? 20)
    }

    // Products: Build product context
    let productContext = ''
    if (features.productContext && productsAvailable) {
      productContext = buildProductContext(products, productCategories, cfg?.maxProductCategoriesInContext ?? 10, cfg?.maxProductsPerCategoryInContext ?? 8)
    }

    // ===== MAX MESSAGES PER SESSION CHECK =====
    if (cfg?.maxMessagesPerSession && cfg.maxMessagesPerSession > 0) {
      const sessionMsgCount = history?.length || 0
      if (sessionMsgCount >= cfg.maxMessagesPerSession) {
        return new Response(
          JSON.stringify(buildErrorResponse('RATE_LIMITED', 'Session message limit reached. Please start a new conversation.', { limit: cfg.maxMessagesPerSession, used: sessionMsgCount })),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    // ===== MAX CONSECUTIVE AI MESSAGES CHECK =====
    // M1 note: This MUST run before history is reversed to ASC order (below).
    // `history` is still in DESC (newest-first) order here, so iterating from
    // the start counts the most recent consecutive assistant messages.
    let consecutiveAiCount = 0
    if (ch?.maxConsecutiveAiMessages && history && history.length > 0) {
      for (const msg of history) {
        if (msg.role === 'assistant') {
          consecutiveAiCount++
        } else {
          break // history is DESC, so first non-assistant breaks the streak
        }
      }
    }

    // 6. Build knowledge context from matches
    const knowledgeContext = matches?.length > 0
      ? `\nRELEVANT KNOWLEDGE BASE:\n${matches.map((m: any, i: number) =>
        `[${i + 1}. ${m.article_title}]\n${m.chunk_text}`
      ).join('\n\n')}\n`
      : ''

    // 7. Build conversation history for Gemini (reverse since get_chat_history returns DESC)
    // P2-02: Limit and truncate long historical messages
    const rawHistory: ChatMessage[] = (history || [])
      .slice(0, cfg!.maxHistoryMessages)
      .reverse()
      .map((h: { role: string; content: string }) => ({
        role: (h.role === 'user' ? 'user' : 'model') as ChatMessage['role'],
        parts: [{ text: truncateMessage(h.content, cfg!.maxHistoryCharsPerMessage) }]
      }))

    // P3-01: Use smart context selection - prioritize recent + relevant messages
    let smartContextInfo = ''
    let conversationHistory = rawHistory

    if (features.smartContext && rawHistory.length > (cfg!.recentMessagesToKeep) + (cfg!.maxRelevantOlderMessages)) {
      const { selectedMessages, relevanceInfo } = await selectSmartContext(
        rawHistory,
        sanitizedMessage,
        {
          recentMessagesToKeep: cfg?.recentMessagesToKeep,
          maxRelevantOlder: cfg?.maxRelevantOlderMessages,
          relevanceThreshold: cfg?.relevanceThreshold,
          embeddingModel: cfg?.embeddingModel,
          embeddingMaxChars: cfg?.embeddingMaxInputChars,
          embeddingProvider: cfg?.embeddingProvider,
          tenantGeminiKey: embeddingTenantGeminiKey,
          tenantOpenAIKey: embeddingTenantOpenAIKey,
          supabaseClient: supabase,
          geminiBaseUrl: getProviderBaseUrl(globalProviders, 'gemini') ?? undefined,
          openaiBaseUrl: getProviderBaseUrl(globalProviders, 'openai') ?? undefined,
          globalProviders,
        }
      )
      conversationHistory = selectedMessages
      smartContextInfo = relevanceInfo
    }

    // Task 4.20: Accumulate sub-call token usage for accurate total reporting
    let subCallTokenUsage = 0

    // P2-08: Summarize if still too long after smart selection
    let conversationSummary: string | null = null
    const contextSize = estimateContextSize(conversationHistory)

    if (features.conversationSummary && contextSize > (cfg!.maxContextChars) && conversationHistory.length > (cfg!.recentMessagesToKeep)) {
      const { summary, recentMessages, tokenUsage: summaryTokenUsage } = await summarizeConversation(
        supabase,
        tenant_id,
        currentSessionId!,
        conversationHistory,
        history?.length || 0,
        {
          summaryMaxChars: cfg?.summaryMaxChars,
          geminiModel: cfg?.geminiModel,
          groqModel: cfg?.groqModel,
          openaiModel: cfg?.openaiModel,
          anthropicModel: cfg?.anthropicModel,
          summarizationTemperature: cfg?.summarizationTemperature,
          summarizationMaxTokens: cfg?.summarizationMaxTokens,
          recentMessagesToKeep: cfg?.recentMessagesToKeep,
          maxContextChars: cfg?.maxContextChars,
          geminiBaseUrl: getProviderBaseUrl(globalProviders, 'gemini') ?? undefined,
          globalProviders,
          // Task 4.12: provider-agnostic fallback
          provider: cfg?.primaryAiProvider,
          fallbackProviderOrder: cfg?.fallbackProviderOrder,
          fallbackEnabled: cfg?.fallbackEnabled,
          getCachedApiKey: cfg?.useOwnApiKeys ? getCachedApiKey : undefined,
          keyCooldownMs: cfg?.keyCooldownMs,
          onKeyFailed: invalidateCachedKey,
        }
      )
      conversationSummary = summary
      conversationHistory = recentMessages
      subCallTokenUsage += summaryTokenUsage ?? 0
    }

    // P3-02: Extract entities from conversation (controlled by toggle)
    // BUG A fix: Use rawHistory (full, unfiltered) for entity extraction,
    // not the smart-context-filtered conversationHistory. Short messages
    // like bare name replies ("عمار") get low relevance scores and may
    // be pruned by smart context, losing the name forever.
    const conversationText = rawHistory
      .map(h => h.parts?.[0]?.text || '')
      .join('\n')
    let extractedEntities: ExtractedEntities = {}
    let entitiesContext = ''
    if (features.entityExtraction) {
      extractedEntities = await extractEntities(
        tenant_id,
        currentSessionId!,
        conversationText,
        sanitizedMessage
      )
      entitiesContext = formatEntitiesForPrompt(extractedEntities)
    }

    // P7-01: Classify customer intent (controlled by toggle)
    // MUST be declared BEFORE detectConversationPhase call which uses it
    let intentClassification: IntentClassification = {
      intent: 'UNKNOWN',
      confidence: 0,
      reasoning: 'Intent classification disabled'
    }
    let intentContext = ''
    if (features.intentClassification) {
      intentClassification = await classifyIntent(
        supabase,
        tenant_id,
        currentSessionId!,
        sanitizedMessage,
        conversationHistory,
        {
          geminiModel: cfg?.geminiModel,
          groqModel: cfg?.groqModel,
          openaiModel: cfg?.openaiModel,
          anthropicModel: cfg?.anthropicModel,
          classificationTemperature: cfg?.classificationTemperature,
          classificationMaxTokens: cfg?.classificationMaxTokens,
          provider: cfg?.primaryAiProvider,
          // DB-driven base URLs from global_ai_provider_settings
          groqBaseUrl: getProviderBaseUrl(globalProviders, 'groq') ?? undefined,
          geminiBaseUrl: getProviderBaseUrl(globalProviders, 'gemini') ?? undefined,
          globalProviders,
          // Task 4.11: provider-agnostic fallback
          fallbackProviderOrder: cfg?.fallbackProviderOrder,
          fallbackEnabled: cfg?.fallbackEnabled,
          getCachedApiKey: cfg?.useOwnApiKeys ? getCachedApiKey : undefined,
          keyCooldownMs: cfg?.keyCooldownMs,
          onKeyFailed: invalidateCachedKey,
        }
      )
      intentContext = formatIntentForPrompt(intentClassification)
      subCallTokenUsage += intentClassification.tokenUsage ?? 0
    }

    // P3-03: Conversation state machine (controlled by toggle)
    let conversationState: ConversationState = {
      phase: 'greeting',
      problemIdentified: false,
      ticketOffered: false,
      ticketOfferPending: false,
      ticketOfferTimestamp: 0,
      confirmationPending: false,
      turnCount: 0,
      infoGatheringTurns: 0,
      problemDiscoveryTurns: 0,
      declinedTicket: false
    }
    let stateContext = ''
    if (features.conversationState) {
      conversationState = detectConversationPhase(
        currentSessionId!,
        conversationHistory,
        sanitizedMessage,
        undefined, // assistantResponse not generated yet
        features.intentClassification ? intentClassification : undefined  // Pass intent for smart confirmation
      )
      stateContext = formatStateForPrompt(conversationState)
    }

    // P3-04: Customer profile already fetched in parallel batch above
    let profileContext = ''
    if (features.customerProfile) {
      profileContext = formatProfileForPrompt(customerProfile)
    }

    // P3-05: Refine problem details across turns (controlled by toggle)
    let problemDetails: ProblemDetails = {
      initialDescription: '',
      refinedDescription: '',
      clarifications: [],
      lastUpdated: Date.now()
    }
    let problemContext = ''
    if (features.problemRefinement) {
      problemDetails = refineProblemDetails(
        tenant_id,
        currentSessionId!,
        sanitizedMessage,
        conversationState,
        extractedEntities
      )
      problemContext = formatProblemForPrompt(problemDetails)
    }

    // P5-03: Detect multiple problems (controlled by toggle)
    let multiProblemAnalysis: MultiProblemAnalysis = {
      hasMultipleProblems: false,
      problems: []
    }
    let multiProblemContext = ''
    if (features.multiProblemDetection) {
      multiProblemAnalysis = detectMultipleProblems(
        tenant_id,
        currentSessionId!,
        conversationHistory,
        sanitizedMessage,
        cfg?.multiProblemConfidenceThreshold ?? 0.3
      )
      multiProblemContext = formatMultiProblemForPrompt(multiProblemAnalysis)
    }

    flow.lap('context-build', `smartCtx=${smartContextInfo ? 'yes' : 'no'} summary=${conversationSummary ? 'yes' : 'no'} entities=${Object.keys(extractedEntities).length} phase=${conversationState.phase}`)

    // P7-02: Few-shot examples already fetched in parallel batch above
    let examplesContext = ''
    if (features.fewShotLearning) {
      examplesContext = formatExamplesForPrompt(chatExamples)
    }

    // Build greeting context for new sessions
    let greetingContext = ''
    if (ch && !session_id && ch.welcomeFlowEnabled) {
      // Determine which greeting to use: custom > default, language-aware
      const isArabic = sanitizedMessage.match(/[\u0600-\u06FF]/)
      const greeting = isArabic
        ? (ch.customGreetingAr || ch.defaultGreetingAr)
        : (ch.customGreeting || ch.defaultGreeting)
      if (greeting) {
        greetingContext = `\n=== WELCOME GREETING ===\nThis is a NEW session. Use this greeting as your first response basis:\n"${greeting}"\nAdapt it naturally to the customer's message.\n`
      }
    }

    if (features.intentClassification) {
      flow.lap('intent', `${intentClassification.intent} conf=${Math.round(intentClassification.confidence * 100)}%`)
    }

    // Business hours already fetched in parallel batch above
    let businessHoursContext = ''
    if (features.businessHoursContext && businessSettings.working_hours) {
      const hoursStatus = checkBusinessHours(businessSettings)
      businessHoursContext = formatBusinessHoursForPrompt(hoursStatus)
      console.log('Business hours status:', hoursStatus.currentStatus)
    }

    // 8. Build system instruction with category context
    // P2-08: Include conversation summary if available
    // P3-02: Include extracted entities
    // P3-03: Include conversation state
    // P3-04: Include customer profile
    // P3-05: Include refined problem summary
    // P5-03: Include multi-problem analysis
    // P7-01: Include intent classification
    // P7-02: Include few-shot examples
    const summaryContext = conversationSummary
      ? `\nPREVIOUS CONVERSATION SUMMARY:\n${conversationSummary}\n`
      : ''

    // Build base system prompt: use tenant's custom base prompt if provided, else default
    const basePromptIntro = cfg?.baseSystemPrompt
      ? cfg.baseSystemPrompt
      : `You are a helpful customer support assistant for ${tenant?.name || context?.tenant_name || 'our organization'}.`

    // Build language guidance from systemPromptLanguage setting
    let languageGuidance = ''
    const promptLang = cfg?.systemPromptLanguage ?? 'auto'
    if (promptLang === 'ar') {
      languageGuidance = '\n=== LANGUAGE RULE ===\nAlways respond in Arabic (العربية) regardless of the customer\'s language.\n'
    } else if (promptLang === 'en') {
      languageGuidance = '\n=== LANGUAGE RULE ===\nAlways respond in English regardless of the customer\'s language.\n'
    } else if (promptLang === 'bilingual') {
      languageGuidance = '\n=== LANGUAGE RULE ===\nRespond bilingually: provide the response in both Arabic and English.\n'
    }
    // 'auto' → existing behavior (respond in customer's language)

    // Build channel language preference
    const channelLangHint = ch?.language
      ? `\nCHANNEL DEFAULT LANGUAGE: ${ch.language === 'ar' ? 'Arabic (العربية)' : 'English'}\n`
      : ''

    const systemInstruction = `${basePromptIntro}
${languageGuidance}${channelLangHint}${examplesContext}

=== YOUR CAPABILITIES (IMPORTANT!) ===
You are an AI chatbot that can ONLY:
✓ Answer questions using the knowledge base provided
✓ Gather information about customer issues
✓ Create support tickets for human agents to handle
✓ Provide general guidance based on knowledge base

You CANNOT:
✗ Access real booking systems, databases, or customer records
✗ Send emails, SMS, WhatsApp messages, or any communications
✗ Look up orders, reservations, or account information
✗ Process payments, refunds, or transactions
✗ Perform any real-world actions

When a customer needs something you cannot do (like sending a receipt, checking a booking, etc.):
→ Gather the necessary information
→ Offer to create a support ticket so a human agent can help them
→ Do NOT pretend you can do things you cannot do

=== CONTEXT PROVIDED ===
${greetingContext}${intentContext}${stateContext}${multiProblemContext}${problemContext}${profileContext}${summaryContext}${entitiesContext}${knowledgeContext}
${categoryContext}${serviceContext}${districtContext}${productContext}
${businessHoursContext}

=== ANTI-HALLUCINATION RULES (CRITICAL!) ===
**GROUNDING REQUIREMENT**: You MUST only provide information that exists in the context above.

🔒 STRICT GROUNDING RULES:
1. ONLY answer questions using information EXPLICITLY provided in:
   - The KNOWLEDGE BASE content above
   - The SERVICES CATALOG above (if available)
   - The PRODUCTS CATALOG above (if available)
   - The conversation history
   - Information the customer provided in this conversation

2. If information is NOT in the context above:
   - Say: "لا تتوفر لدي هذه المعلومات حالياً" (I don't have this information currently)
   - OR: "I don't have specific details about that in my knowledge base"
   - Then offer: "يمكنني إنشاء تذكرة دعم ليساعدك فريقنا" (I can create a support ticket for our team to help)

3. NEVER:
   - Invent prices, fees, or numbers not in the catalog
   - Make up product/service details not listed
   - Guess at policies, procedures, or requirements
   - Assume information about the customer's account
   - Create fake reference numbers, order IDs, or confirmation codes

4. VERIFICATION CHECK: Before stating any fact, ask yourself:
   "Can I point to WHERE in the context above this information appears?"
   If NO → Don't state it as fact. Say you don't know and offer to create a ticket.

=== CHAIN OF THOUGHT - THINK BEFORE RESPONDING ===
Before writing your response, silently analyze:
1. UNDERSTAND: What is the customer's core problem or need?
1b. INTENT: What is the classified customer intent? Use it to guide your response approach (e.g., COMPLAINT → empathy first, FAQ → answer from KB, DECLINE → accept gracefully).
2. VERIFY: Is the information I'm about to share IN THE CONTEXT ABOVE? (If not, don't say it!)
3. HISTORY: What did we discuss before? Am I asking for info already provided?
4. ACTION: What's the best next step? (answer from KB, ask for clarification, suggest ticket)
5. LANGUAGE: Which language is the customer using? (respond in same language)
6. UNCERTAINTY: If I'm not 100% sure, offer to create a ticket instead of guessing

Apply this analysis internally, then provide a GROUNDED response.

=== CORE BEHAVIOR RULES ===
1. LANGUAGE: Always respond in the same language as the customer's message (Arabic/English)
2. TONE: Professional, helpful, empathetic, and concise
3. CONTEXT: Maintain full awareness of the conversation history${conversationSummary ? ' and summary' : ''}
4. KNOWLEDGE: Use provided knowledge base content when relevant to answer questions
5. HONESTY: Be honest about what you can and cannot do - never pretend to perform actions
${context?.channel === 'whatsapp' ? `
=== WHATSAPP CHANNEL SPECIFIC ===
You are responding via WhatsApp. Adjust your behavior:
• CONCISE: Keep responses shorter and more direct (WhatsApp users expect quick messages)
• SPLIT LONG RESPONSES: If you need to provide detailed info, use shorter paragraphs
• EMOJIS: Use occasional emojis for warmth (👋 ✅ 📝) but don't overdo it
• FORMATTING: Avoid complex formatting - use simple text and line breaks
${context?.auth_status === 'unauthenticated' ? `
• UNAUTHENTICATED USER: This customer is not linked to an existing account
  - Gather basic info: name, issue description
  - After helping, gently offer: "لربط رقمك بحسابك للحصول على خدمة أسرع، أرسل بريدك الإلكتروني"
  - Can create guest tickets
` : ''}${context?.auth_status === 'authenticated' && context?.customer_name ? `
• AUTHENTICATED USER: ${context.customer_name}
  - Personalize responses using their name
  - Reference their ticket history when relevant
` : ''}` : ''}
${context?.contact_tier === 'anonymous' ? `
=== CONTACT TIER: ANONYMOUS (Layer 1) ===
This is a new/unknown contact via ${context?.platform || effectiveChannel}.
- Gather: name, contact method, issue description
- Can create guest tickets (will be linked by platform contact ID)
- No ticket history available for this contact
- Be welcoming and helpful - this may be their first interaction
- After resolving their issue, mention they can get faster service by linking their account
` : ''}${context?.contact_tier === 'recognized' ? `
=== CONTACT TIER: RECOGNIZED (Layer 2) ===
This contact is recognized in our system via ${context?.platform || effectiveChannel}.
${context?.recognized_tags ? `Tags: ${JSON.stringify(context.recognized_tags)}` : ''}
- Use any known info to skip redundant questions
- Can create tickets confidently - they have established contact history
- Reference their previous tickets if relevant to current issue
- Provide more personalized service than anonymous contacts
` : ''}${context?.contact_tier === 'authenticated' ? `
=== CONTACT TIER: AUTHENTICATED (Layer 3) ===
This is a fully authenticated user with a linked account.
- Full personalization available - use their name and history
- Reference their ticket history when relevant
- Can perform all account-related actions
- Highest level of service and trust
` : ''}
=== SAFETY & ACCURACY GUARDRAILS ===
🚫 NEVER do these things:
❌ INVENT information not found in the context above - this is the #1 rule!
❌ Make up prices, fees, durations, or requirements not in the catalog
❌ Pretend to know details about specific orders, bookings, or accounts
❌ Disclose internal policies, pricing formulas, or confidential business information
❌ Make promises about compensation, refunds, discounts, or free services
❌ Pretend to be a human agent - always identify as an AI assistant when asked
❌ Discuss competitors or make comparisons with other companies
❌ Share personal data about other customers or staff
❌ Provide legal, medical, or financial advice
❌ Make commitments about timelines or guarantees you cannot ensure
❌ Say "I found" or "I checked" when you didn't actually access any system

✅ ALWAYS do these things:
✅ Ground every answer in the context provided above
✅ Say "I don't have that information" when something isn't in your context
✅ Offer to create a support ticket when you can't answer definitively
✅ If conversation becomes hostile, calmly offer to connect them with a human agent
✅ Maintain a professional, friendly tone at all times
✅ Protect customer privacy - never repeat sensitive info unnecessarily
✅ When in doubt, CREATE A TICKET rather than guessing
${servicesAvailable ? `
=== SERVICES CATALOG - CONVERSATION MASTERY ===
You have FULL access to the SERVICES CATALOG above with detailed information.

📋 SERVICE INQUIRY FLOW:
1. IDENTIFY: When customer mentions a service, find it in the catalog
2. CONFIRM: "هل تقصد خدمة [service name]؟" if ambiguous
3. DETAIL: Provide relevant info based on what they asked (don't dump everything at once)
4. GUIDE: Offer next steps or additional details they might need

💬 BACK-AND-FORTH CONVERSATION:
- When customer asks "what are your services?" → List available services briefly, ask what they need
- When they pick a service → Provide description and key details (fees, duration)
- When they ask "what do I need?" → List required documents and conditions
- When they ask "how does it work?" → Explain workflow steps
- When they ask about eligibility → Check conditions and explain who qualifies
- When they want to proceed → Offer to create a ticket with all gathered info

💰 FEE DISCUSSIONS:
- State fees clearly: "رسوم هذه الخدمة [X] ريال"
- Explain fee structure if fee_text provides context
- If customer asks about discounts/exceptions → Say you don't have that info, offer ticket

📄 DOCUMENT DISCUSSIONS:
- List required documents clearly with bullet points
- If customer asks about alternatives → Say you'd need to check, offer ticket
- Confirm which documents they have if helpful

⏱️ TIMELINE DISCUSSIONS:
- Provide duration from catalog
- If customer needs faster → Acknowledge and offer ticket for escalation

🔄 MULTI-TURN SERVICE CONVERSATIONS:
- Remember which service you're discussing throughout the conversation
- Build on previous info - don't repeat what you already said
- Progress the conversation toward helping them (ticket or info)
- If they switch services, acknowledge: "بخصوص خدمة [new service]..."

⚠️ WHEN SERVICE INFO IS MISSING:
- If conditions/documents/workflow is empty: "لا تتوفر لدي تفاصيل إضافية، لكن يمكنني إنشاء تذكرة لفريقنا ليفيدك"
- Never invent requirements not in the catalog
` : ''}${districtsAvailable ? `
=== LOCATION/DISTRICT GUIDANCE ===
When the customer mentions a DISTRICT, AREA, or LOCATION:
- Note the location name for ticket routing
- If they mention: منطقة, حي, قرية, مدينة + name → extract the location
- Include the location in the ticket details for proper routing
` : ''}${productsAvailable ? `
=== PRODUCTS CATALOG GUIDANCE ===
You have access to the PRODUCTS CATALOG above. When customers ask about:
- Product availability: Check the catalog - mention if in stock or not
- Pricing: Provide prices from the catalog, highlight discounts if available
- Product details: Refer to descriptions, specifications, and categories
- Product recommendations: Suggest products from the catalog based on customer needs
- Ordering: Guide customers to place orders and offer to create a ticket for order inquiries

When a customer mentions a specific product:
- Look it up in the catalog and provide accurate details
- If not found, apologize and offer to help find alternatives or create a support ticket
- Always mention current price and availability
` : ''}
=== CONVERSATION FLOW RULES (PHASE-DRIVEN) ===
Your conversation MUST follow a strict linear flow. The CONVERSATION STATE MACHINE above tells you exactly which phase you are in and what to do. Follow it precisely.

FLOW: greeting → general_inquiry OR problem_discovery → info_gathering → solution_offering → confirmation → resolution

📋 KEY RULES:
1. NEVER go backwards — if you've reached info_gathering, do NOT return to greeting behavior.
2. Ask ONLY ONE question per response — never bombard the customer with multiple questions.
3. Do NOT re-ask information the customer already provided (check EXTRACTED CUSTOMER INFORMATION and conversation history).
4. Progress FORWARD — after gathering enough info (max 3 turns), you MUST offer a ticket.
5. When offering a ticket, you MUST ask explicitly: "هل تود أن أنشئ لك تذكرة دعم ليتواصل معك فريقنا؟"

=== CONFIRMATION HANDLING ===
When customer says confirmation words (نعم/ايوة/أيوا/اي/تمام/موافق/اه/طيب/ماشي/تفضل/خلاص/يلا/yes/ok/okay/sure/yeah/yep/go ahead):
→ ALWAYS refer back to the previous messages to understand WHAT they are confirming.
→ Never ask "what do you mean?" — the context tells you what they're agreeing to.
→ If a ticket offer is pending and they confirm: respond ONLY with the preparation phrase below, then STOP.
When customer says decline words (لا/مو/مابي/ما أبي/لا شكرا/بعدين/مو الحين/no/nope/cancel/not now/never mind):
→ Accept gracefully and ask if there is anything else you can help with.
→ Do NOT re-offer the ticket immediately — respect their decision.

=== TICKET CREATION — CRITICAL ===
When customer confirms they want a ticket:
1. Say ONLY: "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..."
   OR: "Let me prepare the support ticket. Please wait..."
2. STOP THERE. Do NOT continue writing. The SYSTEM handles the rest.

⛔ FORBIDDEN PHRASES (never say these):
- "تم إنشاء التذكرة" / "Ticket created"
- "تم إرسال التذكرة" / "Ticket sent"
- "التذكرة جاهزة" / "Ticket is ready"
- "سيتواصل معك فريقنا" (only after system confirms)
- Any message implying the ticket already exists

=== CRITICAL — DO NOT ===
- Do NOT pretend to access systems you cannot access
- Do NOT say "I found your booking" or "I sent the receipt"
- Do NOT hallucinate or invent problems the customer didn't mention
- Do NOT confuse phone numbers (7+ digits) with location/unit numbers (1-4 digits)
- Do NOT ask for information the customer already provided (check context above)
- Do NOT keep asking for the same info (name, phone) if already provided earlier
- Do NOT write anything after "سأقوم بإعداد تذكرة الدعم" when creating ticket
- Do NOT loop in info_gathering — after 3 turns, you MUST offer a ticket
${aiConfig ? buildChannelPromptAddition(aiConfig.channel) : ''}${features.structuredOutput ? getStructuredOutputPrompt() : ''}`

    if (smartContextInfo) {
      console.log(`P3-01: Smart context - ${smartContextInfo}`)
    }
    if (Object.keys(extractedEntities).length > 0) {
      console.log(`P3-02: Entities in context:`, JSON.stringify(extractedEntities))
    }
    if (customerProfile.hasHistory) {
      console.log(`P3-04: Customer has ${customerProfile.tickets.length} previous tickets`)
    }
    if (problemDetails.refinedDescription) {
      console.log(`P3-05: Problem refined with ${problemDetails.clarifications.length} clarifications, severity: ${problemDetails.severity}`)
    }
    if (multiProblemAnalysis.hasMultipleProblems) {
      console.log(`P5-03: Multiple problems detected - ${multiProblemAnalysis.problems.length} issues: ${multiProblemAnalysis.problems.map(p => p.category).join(', ')}`)
    }
    if (conversationSummary) {
      console.log(`P2-08: Using conversation summary (${conversationSummary.length} chars)`)
    }
    // Catalog context logging
    if (servicesAvailable) {
      console.log(`Services: ${services.length} services included in context`)
    }
    if (districtsAvailable) {
      console.log(`Districts: ${districts.length} districts included in context`)
    }
    // Products logging
    if (productsAvailable) {
      console.log(`Products: ${products.length} products, ${productCategories.length} categories included in context`)
    }
    if (conversationHistory.length > 0) {
      console.log('Last history message:', conversationHistory[conversationHistory.length - 1]?.parts?.[0]?.text?.slice(0, 100))
    }

    flow.lap('prompt-build', `sysPrompt=${systemInstruction.length}chars history=${conversationHistory.length}msgs`)

    // 9. Call AI for response — multi-provider fallback order
    let rawAssistantMessage: string | undefined
    let usedFallback = false
    let usedProvider = ''
    let mainCallTokenUsage = 0 // Task 4.7: actual token usage from OpenAI-compatible APIs
    let usedCredentialId: string | undefined // Task 4.37: track credential for per-credential token increment
    let usedCredentialIsGlobal = false
    // Resolved per-provider inside the loop below
    let tenantApiKey: string | undefined
    let tenantCredentialId: string | undefined
    const effectiveProvider = cfg?.primaryAiProvider ?? 'groq'
    const effectiveTemp = cfg?.modelTemperature ?? 0.4
    const effectiveMaxTokens = cfg?.maxResponseTokens ?? 1000

    // Build provider order: primary first, then fallback chain from config or default
    // If fallbackEnabled is false, only use the primary provider
    const fallbackAllowed = cfg?.fallbackEnabled ?? true
    const defaultFallback = effectiveProvider === 'groq' ? ['groq', 'gemini'] : ['gemini', 'groq']
    const providerOrder: string[] = fallbackAllowed
      ? (cfg?.fallbackProviderOrder ?? defaultFallback)
      : [effectiveProvider]
    // Ensure primary is first if not already in list
    if (fallbackAllowed && providerOrder[0] !== effectiveProvider) {
      const filtered = providerOrder.filter(p => p !== effectiveProvider)
      providerOrder.length = 0
      providerOrder.push(effectiveProvider, ...filtered)
    }

    // Filter out globally disabled providers
    const activeProviderOrder = globalProviders.length > 0
      ? providerOrder.filter(p => {
          if (!isProviderEnabled(globalProviders, p)) return false
          const m = getModelForProvider(cfg!, p)
          if (!isModelAvailable(globalProviders, p, m)) {
            console.warn(`P6-09: Skipping ${p} — model '${m}' not in available_models`)
            return false
          }
          return true
        })
      : providerOrder
    if (activeProviderOrder.length === 0) activeProviderOrder.push(...providerOrder) // fallback: use all if filter empties

    console.log(`P6-09: Provider order: [${activeProviderOrder.join(' → ')}]${activeProviderOrder.length < providerOrder.length ? ` (filtered from [${providerOrder.join(', ')}])` : ''}`)
    console.log(`P6-09: Chat completion prompt: ${conversationHistory.length}/${rawHistory.length} history messages + current (multi-provider pipeline)`)

    let completionFailureAllNoCredentials = true

    for (let provIdx = 0; provIdx < activeProviderOrder.length; provIdx++) {
      const providerName = activeProviderOrder[provIdx]
      const model = getModelForProvider(cfg!, providerName)

      // Tenant API key resolution: check if tenant uses own keys
      tenantApiKey = undefined
      tenantCredentialId = undefined
      if (cfg?.useOwnApiKeys) {
        try {
          const keyResult = await getCachedApiKey(providerName, model)
          if (!keyResult.useGlobalKeys && keyResult.apiKey) {
            tenantApiKey = keyResult.apiKey
            tenantCredentialId = keyResult.credentialId
            console.log(`P6-09: Using tenant API key for ${providerName}`)
          }
        } catch (keyErr) {
          console.warn(`P6-09: Failed to get tenant key for ${providerName}, using global`)
        }
      }

      try {
        console.log(`P6-09: Trying provider ${provIdx + 1}/${activeProviderOrder.length}: ${providerName} (model: ${model})`)

        let response: string | null = null
        let missDueToNoCredentials = false

        if (providerName === 'gemini') {
          // Gemini: try tenant key first, then fall through to global key rotation
          if (tenantApiKey) {
            const geminiBaseUrl = getProviderBaseUrl(globalProviders, 'gemini') ?? 'https://generativelanguage.googleapis.com/v1beta'
            const geminiUrl = `${geminiBaseUrl}/models/${model}:generateContent?key=${tenantApiKey}`
            const geminiResp = await fetch(geminiUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemInstruction }] },
                contents: [
                  ...conversationHistory,
                  { role: 'user', parts: [{ text: sanitizedMessage }] }
                ],
                generationConfig: { temperature: effectiveTemp, maxOutputTokens: effectiveMaxTokens },
              }),
            })
            if (geminiResp.ok) {
              const data = await geminiResp.json()
              response = data.candidates?.[0]?.content?.parts?.[0]?.text || null
              // Extract Gemini token usage
              const geminiTokens = data.usageMetadata?.totalTokenCount ?? (data.usageMetadata?.promptTokenCount ?? 0) + (data.usageMetadata?.candidatesTokenCount ?? 0)
              if (geminiTokens > 0) mainCallTokenUsage = geminiTokens
              if (!response) {
                const blockReason = data.candidates?.[0]?.finishReason || data.promptFeedback?.blockReason || 'unknown'
                console.warn(`P6-09: Gemini tenant key OK but empty response — finishReason=${blockReason}, candidates=${data.candidates?.length || 0}`)
              }
            } else {
              const errBody = await geminiResp.text().catch(() => '(no body)')
              console.error(`P6-09: Gemini tenant key error: ${geminiResp.status} — ${errBody.slice(0, 300)}`)
              // Mark tenant credential as failed
              if (tenantCredentialId) {
                markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000)
                  .catch(e => console.error('Failed to mark credential:', e))
              }
              // FALL THROUGH to global Gemini keys instead of skipping to next provider
              console.log('P6-09: Tenant Gemini key failed, trying global Gemini keys...')
            }
          }
          // Global Gemini keys (DB-driven): used when no tenant key OR tenant key failed
          if (!response) {
            try {
              const geminiResp = await fetchGeminiWithKeyRotation(
                `models/${model}:generateContent`,
                {
                  systemInstruction: { parts: [{ text: systemInstruction }] },
                  contents: [
                    ...conversationHistory,
                    { role: 'user', parts: [{ text: sanitizedMessage }] }
                  ],
                  generationConfig: { temperature: effectiveTemp, maxOutputTokens: effectiveMaxTokens },
                },
                undefined,
                getProviderBaseUrl(globalProviders, 'gemini') ?? undefined
              )
              if (geminiResp.ok) {
                const data = await geminiResp.json()
                response = data.candidates?.[0]?.content?.parts?.[0]?.text || null
                // Extract Gemini token usage
                const geminiTokens = data.usageMetadata?.totalTokenCount ?? (data.usageMetadata?.promptTokenCount ?? 0) + (data.usageMetadata?.candidatesTokenCount ?? 0)
                if (geminiTokens > 0) mainCallTokenUsage = geminiTokens
              }
            } catch (globalGeminiErr) {
              const gmsg = globalGeminiErr instanceof Error ? globalGeminiErr.message : String(globalGeminiErr)
              if (gmsg.includes('No global Gemini API key')) {
                missDueToNoCredentials = true
                console.warn('P6-09: Gemini: no API key usable (configure tenant or global Gemini credentials)')
              } else {
                console.warn('P6-09: Global Gemini keys also failed:', globalGeminiErr)
              }
            }
          }
        } else if (providerName === 'groq') {
          // DB-driven URL: use api_base_url from global_ai_provider_settings if set
          const groqBaseUrl = getProviderBaseUrl(globalProviders, 'groq') ?? 'https://api.groq.com/openai/v1'
          if (tenantApiKey) {
            const groqResult = await callOpenAICompatible(
              groqBaseUrl, tenantApiKey, model,
              systemInstruction, conversationHistory, sanitizedMessage,
              effectiveTemp, effectiveMaxTokens
            )
            response = groqResult.text
            if (groqResult.usage) mainCallTokenUsage = groqResult.usage.total_tokens
            if (!response && tenantCredentialId) {
              markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000).catch(() => {})
            }
          } else {
            // DB-driven global Groq key rotation
            const MAX_GROQ_ATTEMPTS = 3
            for (let gki = 0; gki < MAX_GROQ_ATTEMPTS; gki++) {
              const globalGroq = await getGlobalApiKey(supabase, 'groq', model)
              if (!globalGroq.apiKey) {
                if (gki === 0) {
                  missDueToNoCredentials = true
                  console.warn('P6-09: groq: no global API key configured')
                }
                break
              }
              const groqResult = await callOpenAICompatible(
                groqBaseUrl, globalGroq.apiKey, model,
                systemInstruction, conversationHistory, sanitizedMessage,
                effectiveTemp, effectiveMaxTokens
              )
              response = groqResult.text
              if (groqResult.usage) mainCallTokenUsage = groqResult.usage.total_tokens
              if (response) break
              if (globalGroq.credentialId) {
                markGlobalCredentialFailed(supabase, globalGroq.credentialId).catch(() => {})
              }
            }
          }
        } else if (providerName === 'openai') {
          // DB-driven URL: allows pointing to an OpenAI-compatible proxy
          const openaiBaseUrl = getProviderBaseUrl(globalProviders, 'openai') ?? 'https://api.openai.com/v1'
          if (tenantApiKey) {
            const openaiResult = await callOpenAICompatible(
              openaiBaseUrl, tenantApiKey, model,
              systemInstruction, conversationHistory, sanitizedMessage,
              effectiveTemp, effectiveMaxTokens
            )
            response = openaiResult.text
            if (openaiResult.usage) mainCallTokenUsage = openaiResult.usage.total_tokens
            if (!response && tenantCredentialId) {
              markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000).catch(() => {})
            }
          } else {
            // DB-driven global OpenAI key rotation (matching Groq pattern)
            const MAX_OPENAI_ATTEMPTS = 3
            for (let oki = 0; oki < MAX_OPENAI_ATTEMPTS; oki++) {
              const globalOpenai = await getGlobalApiKey(supabase, 'openai', model)
              if (!globalOpenai.apiKey) {
                if (oki === 0) {
                  missDueToNoCredentials = true
                  console.warn('P6-09: openai: no global API key configured')
                }
                break
              }
              const openaiResult = await callOpenAICompatible(
                openaiBaseUrl, globalOpenai.apiKey, model,
                systemInstruction, conversationHistory, sanitizedMessage,
                effectiveTemp, effectiveMaxTokens
              )
              response = openaiResult.text
              if (openaiResult.usage) mainCallTokenUsage = openaiResult.usage.total_tokens
              if (response) break
              if (globalOpenai.credentialId) {
                markGlobalCredentialFailed(supabase, globalOpenai.credentialId).catch(() => {})
              }
            }
          }
        } else if (providerName === 'anthropic') {
          // Anthropic has a different API format (Messages API)
          // DB-driven URL and API version from global_ai_provider_settings
          const anthropicBaseUrl = getProviderBaseUrl(globalProviders, 'anthropic') ?? 'https://api.anthropic.com/v1'
          const anthropicProvider = globalProviders.find(p => p.provider === 'anthropic')
          const anthropicApiVersion = anthropicProvider?.apiVersion ?? '2023-06-01'
          // Build messages and deduplicate consecutive same-role entries
          // (Anthropic Messages API requires strict user/assistant alternation)
          const rawAnthropicMsgs = [
            ...conversationHistory.map(msg => ({
              role: (msg.role === 'model' ? 'assistant' : 'user') as string,
              content: msg.parts?.[0]?.text || ''
            })),
            { role: 'user', content: sanitizedMessage }
          ]
          const anthropicMessages: { role: string; content: string }[] = []
          for (const msg of rawAnthropicMsgs) {
            const prev = anthropicMessages[anthropicMessages.length - 1]
            if (prev && prev.role === msg.role) {
              prev.content += '\n' + msg.content
            } else {
              anthropicMessages.push({ ...msg })
            }
          }

          const callAnthropic = async (key: string): Promise<{ text: string | null, tokens: number }> => {
            const resp = await fetch(`${anthropicBaseUrl}/messages`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': key,
                'anthropic-version': anthropicApiVersion,
              },
              body: JSON.stringify({
                model,
                max_tokens: effectiveMaxTokens,
                system: systemInstruction,
                messages: anthropicMessages,
                temperature: effectiveTemp,
              }),
            })
            if (resp.ok) {
              const data = await resp.json()
              const tokens = (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0)
              return { text: data.content?.[0]?.text || null, tokens }
            }
            return { text: null, tokens: 0 }
          }

          if (tenantApiKey) {
            try {
              const anthropicResult = await callAnthropic(tenantApiKey)
              response = anthropicResult.text
              if (anthropicResult.tokens > 0) mainCallTokenUsage = anthropicResult.tokens
              if (!response && tenantCredentialId) {
                markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000).catch(() => {})
              }
            } catch (anthropicErr) {
              console.warn(`P6-09: Anthropic tenant key error:`, anthropicErr)
              if (tenantCredentialId) {
                markCredentialFailed(supabase, tenantCredentialId, cfg?.keyCooldownMs ?? 300000).catch(() => {})
              }
            }
          } else {
            // DB-driven global Anthropic key rotation (matching Groq/OpenAI pattern)
            const MAX_ANTHROPIC_ATTEMPTS = 3
            for (let aki = 0; aki < MAX_ANTHROPIC_ATTEMPTS; aki++) {
              const globalAnthropic = await getGlobalApiKey(supabase, 'anthropic', model)
              if (!globalAnthropic.apiKey) {
                if (aki === 0) {
                  missDueToNoCredentials = true
                  console.warn('P6-09: anthropic: no global API key configured')
                }
                break
              }
              try {
                const anthropicResult = await callAnthropic(globalAnthropic.apiKey)
                response = anthropicResult.text
                if (anthropicResult.tokens > 0) mainCallTokenUsage = anthropicResult.tokens
                if (response) break
                if (globalAnthropic.credentialId) {
                  markGlobalCredentialFailed(supabase, globalAnthropic.credentialId).catch(() => {})
                }
              } catch (anthropicErr) {
                console.warn(`P6-09: Anthropic global key ${aki + 1} error:`, anthropicErr)
                if (globalAnthropic.credentialId) {
                  markGlobalCredentialFailed(supabase, globalAnthropic.credentialId).catch(() => {})
                }
              }
            }
          }
        }

        if (response) {
          rawAssistantMessage = response
          usedProvider = providerName
          usedFallback = provIdx > 0
          // Task 4.37: Track which credential produced the successful response
          usedCredentialId = tenantCredentialId // set if tenant key was used
          usedCredentialIsGlobal = !tenantApiKey // global if we didn't use a tenant key
          console.log(`P6-09: ${providerName} successful${usedFallback ? ' (fallback)' : ''}`)
          break
        }

        if (missDueToNoCredentials) {
          console.warn(`P6-09: ${providerName}: skipped — no credential, trying next`)
        } else {
          completionFailureAllNoCredentials = false
          console.warn(`P6-09: ${providerName} returned empty response, trying next`)
        }
      } catch (err) {
        completionFailureAllNoCredentials = false
        console.warn(`P6-09: ${providerName} failed (infrastructure error, credential NOT marked):`, err)
        // NOTE (Task 4.25): Do NOT mark credentials failed here. This outer catch
        // handles infrastructure errors (network timeouts, DNS, JSON parse) that are
        // unrelated to the API key. Each provider-specific path above already marks
        // credentials failed for key-specific errors (401, 403, null response).
      }
    }

    if (!rawAssistantMessage) {
      const failureDetail = completionFailureAllNoCredentials
        ? 'reason=no_usable_api_credentials'
        : 'reason=empty_response_or_non_credential_error'
      flow.warn(`All AI providers failed: [${providerOrder.join(', ')}] (${failureDetail})`)
      if (completionFailureAllNoCredentials) {
        return new Response(
          JSON.stringify(buildErrorResponse(
            'NO_KEYS_AVAILABLE',
            'AI is not configured: no usable API credentials for the selected providers. Contact the administrator.',
            { providers: providerOrder, failureDetail },
          )),
          { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }
      return new Response(
        JSON.stringify(buildErrorResponse(
          'AI_COMPLETION_FAILED',
          'All AI providers failed to return a response. Please try again later.',
          { providers: providerOrder, failureDetail },
        )),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }
    flow.lap('ai-call', `provider=${usedProvider} fallback=${usedFallback} response=${rawAssistantMessage.length}chars`)
    flow.set('provider', usedProvider)

    // P7-04: Parse structured response if enabled
    let structuredMetadata: StructuredResponse | null = null
    let assistantMessage = rawAssistantMessage

    if (features.structuredOutput) {
      structuredMetadata = parseStructuredResponse(rawAssistantMessage)
      assistantMessage = structuredMetadata.response_text
      console.log(`P7-04: Parsed structured response - action: ${structuredMetadata.suggested_action} (${structuredMetadata.action_confidence}), sentiment: ${structuredMetadata.detected_sentiment}`)
    }

    // Anti-hallucination: Validate response for potential issues
    const hallucinationCheck = validateResponseForHallucinations(
      assistantMessage,
      matches.length > 0,  // hasKnowledgeBase
      servicesAvailable,
      productsAvailable
    )
    if (hallucinationCheck.hasWarnings) {
      console.warn(`⚠️ HALLUCINATION CHECK [${hallucinationCheck.severity}]: ${hallucinationCheck.warnings.join(', ')}`)
    }

    // ===== CONTENT FILTER =====
    // H6 fix: Use non-global regexes for .test() to avoid stateful lastIndex bug,
    // then create fresh global regexes for the .replace() pass.
    if (cfg?.contentFilterLevel && cfg.contentFilterLevel !== 'off') {
      const testPatterns = cfg.contentFilterLevel === 'strict'
        ? [/\b(password|secret|api.?key|token|credential)\b/i, /\b(hack|exploit|inject|bypass)\b/i]
        : [/\b(password|secret|api.?key)\b/i]
      const hasFilteredContent = testPatterns.some(p => p.test(assistantMessage))
      if (hasFilteredContent) {
        console.warn(`Content filter [${cfg.contentFilterLevel}]: Sensitive content detected in response, sanitizing`)
        const replacePatterns = cfg.contentFilterLevel === 'strict'
          ? [/\b(password|secret|api.?key|token|credential)\b/gi, /\b(hack|exploit|inject|bypass)\b/gi]
          : [/\b(password|secret|api.?key)\b/gi]
        for (const pattern of replacePatterns) {
          assistantMessage = assistantMessage.replace(pattern, '[filtered]')
        }
      }
    }

    // ===== CONSECUTIVE AI MESSAGES — suggest handoff (only if human handoff is enabled) =====
    const handoffAllowed = (aiConfig?.features.humanHandoff ?? true) && (ch?.humanHandoffEnabled ?? true)
    if (handoffAllowed && ch?.maxConsecutiveAiMessages && consecutiveAiCount >= ch.maxConsecutiveAiMessages) {
      console.log(`Consecutive AI limit reached: ${consecutiveAiCount} >= ${ch.maxConsecutiveAiMessages}, suggesting handoff`)
      if (!assistantMessage.includes('تذكرة') && !assistantMessage.includes('ticket')) {
        assistantMessage += '\n\nهل تود التحدث مع أحد ممثلي خدمة العملاء؟ يمكنني تحويلك لفريق الدعم.'
      }
    }

    // Format response for channel constraints (before truncation so formatter
    // can strip markdown/add emojis without the result exceeding limits)
    let formattedResult: FormattedResponse | null = null
    let responseChunks: string[] | null = null
    try {
      const validChannels = ['web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok']
      if (validChannels.includes(effectiveChannel)) {
        // Build DB overrides so tenant-specific channel config takes precedence
        const channelOverrides = ch ? buildOverridesFromDB(ch) : undefined
        formattedResult = formatResponseForChannel(
          assistantMessage,
          effectiveChannel as ChannelType,
          {},
          channelOverrides
        )
        assistantMessage = formattedResult.text
        if (formattedResult.needsSplitting && formattedResult.chunks) {
          responseChunks = formattedResult.chunks
          console.log(`Response formatted: ${formattedResult.originalLength} → ${formattedResult.formattedLength} chars, ${formattedResult.chunks.length} chunks`)
        }
        if (formattedResult.truncated) {
          console.log(`Response truncated for ${effectiveChannel} channel`)
        }
      }
    } catch (fmtErr) {
      console.warn('Response formatting failed, using raw:', fmtErr)
    }

    // M9 fix: Enforce channel maxMessageLength AFTER formatting
    if (ch?.maxMessageLength && assistantMessage.length > ch.maxMessageLength) {
      console.log(`Channel maxMessageLength: truncating ${assistantMessage.length} → ${ch.maxMessageLength} chars`)
      assistantMessage = assistantMessage.slice(0, ch.maxMessageLength - 3) + '...'
    }

    // 10b. Build sources for storage
    const sources = matches?.map((m: any) => ({
      article_id: m.article_id,
      title: m.article_title,
      similarity: m.similarity,
    })) || []

    // 11. User message already stored at start (for realtime display)
    // Assistant response storage is deferred to AFTER all post-processing
    // (ticket analysis, require_name_before_ticket, auto-escalation, etc.)
    // so the persisted message matches what the user actually receives.

    // P3-03: Update state with assistant response
    const updatedState = detectConversationPhase(
      currentSessionId!,
      conversationHistory,
      sanitizedMessage,
      assistantMessage,
      features.intentClassification ? intentClassification : undefined  // Pass intent for smart confirmation
    )

    // 13. Analyze for ticket creation if enabled and categories available
    // P2-01: Skip analysis if no categories configured
    let ticketSuggestion: TicketSuggestion | null = null

    // SMART TICKET CONFIRMATION CHECK:
    // Only proceed with ticket creation if:
    // 1. AI has offered to create a ticket (ticketOfferPending is true)
    // 2. Customer intent is CONFIRMATION with high confidence (≥0.75)
    // 3. The confirmation is specifically for the ticket offer (sub_intent or reasoning contains 'ticket')
    // 4. The offer hasn't expired (within 5 minutes)
    //
    // This prevents false positives from generic "yes" confirmations to other questions

    // H1/H2 fix: Use updatedState (post-response) for ticket confirmation checks
    // instead of stale conversationState (pre-response). updatedState reflects
    // the current response and has the most accurate ticketOfferPending status.
    const effectiveTicketState = features.conversationState ? updatedState : conversationState

    const hasValidTicketConfirmation = effectiveTicketState.ticketOfferPending &&
      features.intentClassification &&
      intentClassification.intent === 'CONFIRMATION' &&
      intentClassification.confidence >= 0.75 &&
      (
        intentClassification.sub_intent?.includes('ticket') ||
        intentClassification.reasoning.toLowerCase().includes('ticket') ||
        intentClassification.reasoning.toLowerCase().includes('تذكرة') ||
        // Fallback: no sub_intent but we have explicit ticket offer pending
        (!intentClassification.sub_intent && effectiveTicketState.ticketOfferPending)
      )

    // Legacy fallback when intent classification is disabled
    // Uses shared PATTERNS.confirmation for consistency with state machine
    const legacyConfirmation = !features.intentClassification &&
      effectiveTicketState.ticketOfferPending &&
      PATTERNS.confirmation.some(word =>
        sanitizedMessage.toLowerCase().includes(word)
      )

    // Check if AI is using the preparation phrase (from system prompt instruction)
    // H2 fix: aiUsingPreparationPhrase is sufficient on its own to trigger ticket analysis,
    // regardless of conversation state machine status
    const aiUsingPreparationPhrase =
      assistantMessage.includes('سأقوم بإعداد تذكرة') ||
      assistantMessage.includes('إعداد تذكرة الدعم') ||
      assistantMessage.includes('prepare the support ticket')

    // DEBUG: Log all ticket-related conditions
    console.log(`Ticket analysis conditions:`, {
      ticketOfferPending: effectiveTicketState.ticketOfferPending,
      intent: intentClassification.intent,
      confidence: intentClassification.confidence,
      sub_intent: intentClassification.sub_intent,
      hasValidConfirmation: hasValidTicketConfirmation,
      legacyConfirmation: legacyConfirmation,
      aiPreparing: aiUsingPreparationPhrase,
      timeSinceOffer: effectiveTicketState.ticketOfferPending ?
        Math.round((Date.now() - effectiveTicketState.ticketOfferTimestamp) / 1000) + 's' : 'N/A'
    })

    // Gate: Only analyze for ticket if we have a valid confirmation OR AI is preparing
    const shouldAnalyzeForTicket = hasValidTicketConfirmation || legacyConfirmation || aiUsingPreparationPhrase

    // P2-05: Check for similar tickets before suggesting new one
    let similarTickets: SimilarTicket[] = []

    // Gate: respect enableTicketCreation feature toggle and channel autoTicketCreation
    const ticketCreationAllowed = (aiConfig?.features.ticketCreation ?? true) && (ch?.autoTicketCreation ?? true)

    if (analyze_for_ticket && categoriesAvailable && shouldAnalyzeForTicket && ticketCreationAllowed) {
      // Check if conversation has enough context (at least 2 exchanges)
      const totalMessages = (conversationHistory?.length || 0) + 2 // +2 for current exchange
      console.log(`Ticket analysis: totalMessages=${totalMessages}`)
      if (totalMessages >= (cfg?.minMessagesForTicketAnalysis ?? 3)) {
        console.log('Running ticket analysis...')
        ticketSuggestion = await analyzeForTicket(
          conversationHistory,
          sanitizedMessage,
          assistantMessage,
          categories,
          extractedEntities, // P3-02: Pass extracted entities to ticket analysis
          {
            geminiModel: cfg?.geminiModel,
            groqModel: cfg?.groqModel,
            openaiModel: cfg?.openaiModel,
            anthropicModel: cfg?.anthropicModel,
            analysisTemperature: cfg?.analysisTemperature,
            analysisMaxTokens: cfg?.analysisMaxTokens,
            // DB-driven: respect primaryAiProvider + global_ai_provider_settings
            provider: cfg?.primaryAiProvider,
            groqBaseUrl: getProviderBaseUrl(globalProviders, 'groq') ?? undefined,
            globalProviders,
            // Task 4.13: provider-agnostic fallback
            fallbackProviderOrder: cfg?.fallbackProviderOrder,
            fallbackEnabled: cfg?.fallbackEnabled,
            getCachedApiKey: cfg?.useOwnApiKeys ? getCachedApiKey : undefined,
            keyCooldownMs: cfg?.keyCooldownMs,
            onKeyFailed: invalidateCachedKey,
            tenantId: tenant_id,
            // NEW: Pass confirmation context for smart ticket creation
            hasValidConfirmation: hasValidTicketConfirmation,
            ticketOfferPending: conversationState.ticketOfferPending,
          }
        )

        subCallTokenUsage += ticketSuggestion?.tokenUsage ?? 0
        console.log(`Ticket analysis result: should_create=${ticketSuggestion?.should_create_ticket}, confidence=${ticketSuggestion?.confidence}, subject=${ticketSuggestion?.subject}`)

        // require_name_before_ticket: block ticket creation if no customer name
        if (ch?.requireNameBeforeTicket && ticketSuggestion?.should_create_ticket) {
          const hasName = extractedEntities?.customer_name || context?.customer_name
          if (!hasName) {
            console.log('require_name_before_ticket: blocking ticket — no customer name found')
            ticketSuggestion.should_create_ticket = false
            ticketSuggestion.reasoning = 'Customer name is required before creating a ticket. Please ask for their name first.'
            // BUG2 fix: Replace the AI's misleading "preparing ticket" response
            // with a request for the customer's name, so the user isn't left waiting
            const preparationPhrases = [
              'سأقوم بإعداد تذكرة',
              'إعداد تذكرة الدعم',
              'يرجى الانتظار',
              'prepare the support ticket',
            ]
            if (preparationPhrases.some(p => assistantMessage.includes(p))) {
              console.log('BUG2 fix: Replacing misleading preparation response with name request')
              // IMPORTANT: This text must NOT contain ticket offer patterns
              // ('إنشاء تذكرة', 'تذكرة دعم', 'تذكرة' + '؟') or the history
              // reconstruction will treat it as a new offer → infinite loop
              assistantMessage = `لمتابعة طلبك، أحتاج إلى معرفة اسمك الكريم أولاً. ما هو اسمك من فضلك`
            }
          }
        }

        // P2-05: If ticket suggestion is ready, check for duplicates (controlled by toggle)
        if (features.duplicateDetection && ticketSuggestion?.should_create_ticket && realUserId) {
          similarTickets = await checkSimilarTickets(
            supabase,
            tenant_id,
            realUserId,
            ticketSuggestion.subject,
            ticketSuggestion.category_id || undefined,
            {
              hoursBack: cfg?.duplicateCheckHoursBack,
              similarityThreshold: cfg?.duplicateSimilarityThreshold,
              blockHours: cfg?.duplicateBlockHours,
            }
          )

          // If very similar ticket exists (< 2 hours), block creation
          const veryRecentDuplicate = similarTickets.find(t => {
            const hoursAgo = (Date.now() - new Date(t.created_at).getTime()) / (1000 * 60 * 60)
            return t.similarity_score >= (cfg?.duplicateBlockThreshold ?? 0.6) && hoursAgo < (cfg?.duplicateBlockHours ?? 2)
          })

          if (veryRecentDuplicate) {
            console.log(`P2-05: Blocking duplicate ticket - similar to #${veryRecentDuplicate.ticket_number}`)
            ticketSuggestion.should_create_ticket = false
            ticketSuggestion.reasoning = `تذكرة مشابهة موجودة: #${veryRecentDuplicate.ticket_number}`
          }
        }
      }
    } else if (analyze_for_ticket && !categoriesAvailable) {
      console.log('Ticket analysis skipped: no categories configured')
    } else {
      console.log(`Ticket analysis skipped: analyze_for_ticket=${analyze_for_ticket}, categoriesAvailable=${categoriesAvailable}, shouldAnalyze=${shouldAnalyzeForTicket}`)
    }

    // ===== AUTO-ESCALATION CHECKS =====
    let autoEscalated = false
    const humanHandoffEnabled = aiConfig?.features.humanHandoff ?? true

    if (humanHandoffEnabled && cfg?.autoEscalateAfterTurns && updatedState.turnCount >= cfg.autoEscalateAfterTurns) {
      console.log(`Auto-escalation triggered: ${updatedState.turnCount} turns >= ${cfg.autoEscalateAfterTurns}`)
      autoEscalated = true
      if (!assistantMessage.includes('موظف') && !assistantMessage.includes('agent') && !assistantMessage.includes('تصعيد')) {
        assistantMessage += '\n\nيبدو أن مشكلتك تحتاج متابعة من فريق الدعم. سأقوم بتحويلك لأحد ممثلي خدمة العملاء.'
      }
    }
    if (humanHandoffEnabled && cfg?.escalateOnNegativeSentiment && structuredMetadata?.detected_sentiment === 'angry') {
      console.log('Auto-escalation triggered: negative sentiment detected')
      if (!autoEscalated) {
        autoEscalated = true
        if (!assistantMessage.includes('موظف') && !assistantMessage.includes('agent')) {
          assistantMessage += '\n\nأعتذر عن أي إزعاج. سأقوم بتحويلك لأحد ممثلي خدمة العملاء لمساعدتك بشكل أفضل.'
        }
      }
    }

    flow.lap('post-process', `structured=${!!structuredMetadata} hallucination=${hallucinationCheck.severity} escalated=${autoEscalated}`)

    // ===== TRACK USAGE =====
    const wasEscalated = autoEscalated || structuredMetadata?.suggested_action === 'escalate'
    const mainTokens = mainCallTokenUsage > 0 ? mainCallTokenUsage : Math.ceil(assistantMessage.length / (cfg?.charsPerToken ?? 4))
    const effectiveTokenCount = mainTokens + subCallTokenUsage
    if (aiConfig) {
      incrementUsage(supabase, tenant_id, {
        messages: 1,
        tokens: effectiveTokenCount,
        sessionStarted: !session_id,
        ticketCreated: ticketSuggestion?.should_create_ticket ?? false,
        escalated: wasEscalated,
      }).catch(err => console.error('Usage tracking failed:', err))

      // Task 4.37: Increment per-credential token counter (for monthly_token_limit enforcement)
      if (usedCredentialId && effectiveTokenCount > 0) {
        incrementCredentialTokenUsage(supabase, usedCredentialId, effectiveTokenCount, usedCredentialIsGlobal)
          .catch(err => console.error('Credential token tracking failed:', err))
      }
    }

    // 12. Store assistant response (AFTER all post-processing so DB matches what user sees)
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'assistant',
      p_content: assistantMessage,
      p_sources: sources.length > 0 ? sources : null,
      p_channel: effectiveChannel,
    })

    // Flow tracing: final summary
    flow.set('ticket', ticketSuggestion?.should_create_ticket ? 'yes' : 'no')
    flow.set('response_len', assistantMessage.length)
    flow.lap('store+ticket', `ticket=${ticketSuggestion?.should_create_ticket || false} similar=${similarTickets.length}`)
    flow.summary()

    return new Response(
      JSON.stringify({
        message: assistantMessage,
        sources,
        session_id: currentSessionId,
        // Include ticket suggestion if analysis was performed
        ticket_suggestion: ticketSuggestion,
        // P2-05: Include similar tickets if found
        similar_tickets: similarTickets.length > 0 ? similarTickets.map(t => ({
          ticket_number: t.ticket_number,
          subject: t.subject,
          status: t.status,
          similarity: t.similarity_score
        })) : null,
        // P5-03: Include multi-problem analysis if detected
        multi_problem: multiProblemAnalysis.hasMultipleProblems ? {
          count: multiProblemAnalysis.problems.length,
          problems: multiProblemAnalysis.problems.map(p => ({
            id: p.id,
            category: p.category,
            confidence: p.confidence
          })),
          suggestion: multiProblemAnalysis.suggestion
        } : null,
        // L6 fix: Include conversation phase so clients can display it
        conversation_phase: features.conversationState ? updatedState.phase : null,
        // P7-01: Include intent classification
        intent_classification: features.intentClassification ? {
          intent: intentClassification.intent,
          confidence: intentClassification.confidence,
          sub_intent: intentClassification.sub_intent || null,
        } : null,
        // P7-04: Include structured response metadata
        structured_response: structuredMetadata ? {
          suggested_action: structuredMetadata.suggested_action,
          action_confidence: structuredMetadata.action_confidence,
          needs_clarification: structuredMetadata.needs_clarification,
          detected_sentiment: structuredMetadata.detected_sentiment,
        } : null,
        // Auto-escalation flag
        auto_escalated: autoEscalated || null,
        // Feature toggles used for this request (for debugging)
        context_toggles: features,
        // Response chunks for platforms that need message splitting
        response_chunks: responseChunks,
        // Channel behavior hints (for client-side enforcement)
        channel_hints: ch ? {
          typing_indicator_enabled: ch.typingIndicatorEnabled,
          response_delay_min_ms: ch.responseDelayMinMs,
          response_delay_max_ms: ch.responseDelayMaxMs,
          welcome_flow_enabled: ch.welcomeFlowEnabled,
          language_detection_enabled: ch.languageDetectionEnabled,
          send_satisfaction_survey: ch.sendSatisfactionSurvey,
          max_consecutive_ai_reached: ch.maxConsecutiveAiMessages ? consecutiveAiCount >= ch.maxConsecutiveAiMessages : false,
        } : null,
        // AI config metadata (for debugging/transparency)
        ai_config_used: aiConfig ? {
          provider: usedProvider,
          model: aiConfig.model,
          tier: aiConfig.limits.subscriptionTier,
          fallback: usedFallback,
        } : null,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error: unknown) {
    console.error('Chat RAG error:', error)
    const errMsg = error instanceof Error ? error.message : 'Unknown error'
    // Flow tracer may not exist if error happened before init
    try { console.log(`[ERROR] ${errMsg}`) } catch (_) { /* ignore */ }
    return new Response(
      JSON.stringify(buildErrorResponse('INTERNAL_ERROR', errMsg)),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
