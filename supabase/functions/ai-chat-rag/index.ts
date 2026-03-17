import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// P6-07: API Key Rotation - Support multiple Gemini API keys
const GEMINI_API_KEYS = [
  Deno.env.get('GEMINI_API_KEY'),
  Deno.env.get('GEMINI_API_KEY_2'),
  Deno.env.get('GEMINI_API_KEY_3'),
  Deno.env.get('GEMINI_API_KEY_4'),
  Deno.env.get('GEMINI_API_KEY_5'),
].filter(Boolean) as string[]

// Log key count and partial keys at startup for debugging
console.log(`P6-07: Initialized with ${GEMINI_API_KEYS.length} API key(s)`)
GEMINI_API_KEYS.forEach((key, idx) => {
  const keyEnd = key.slice(-4)
  console.log(`  Key ${idx + 1}: ...${keyEnd}`)
})

// Track failed keys temporarily (5 min cooldown)
const FAILED_KEYS = new Map<string, number>()
const KEY_COOLDOWN_MS = 5 * 60 * 1000 // 5 minutes

// Round-robin key index
let currentKeyIndex = 0

// P6-07: Get next available API key with rotation
function getNextApiKey(): string {
  const now = Date.now()

  // Try each key starting from current index
  for (let i = 0; i < GEMINI_API_KEYS.length; i++) {
    const index = (currentKeyIndex + i) % GEMINI_API_KEYS.length
    const key = GEMINI_API_KEYS[index]
    const failedTime = FAILED_KEYS.get(key)
    const keyEnd = key.slice(-4)

    // Skip keys that failed recently
    if (failedTime && (now - failedTime) < KEY_COOLDOWN_MS) {
      const remainingSec = Math.round((KEY_COOLDOWN_MS - (now - failedTime)) / 1000)
      console.log(`P6-07: Skipping key ${index + 1} (...${keyEnd}), cooldown ${remainingSec}s remaining`)
      continue
    }

    // Clear expired failure record
    if (failedTime && (now - failedTime) >= KEY_COOLDOWN_MS) {
      FAILED_KEYS.delete(key)
      console.log(`P6-07: Key ${index + 1} (...${keyEnd}) cooldown expired, now available`)
    }

    // Use this key and advance for next call
    currentKeyIndex = (index + 1) % GEMINI_API_KEYS.length
    console.log(`P6-07: Using key ${index + 1} (...${keyEnd}), next will try key ${currentKeyIndex + 1}`)
    return key
  }

  // All keys failed recently, use first one anyway
  const firstKeyEnd = GEMINI_API_KEYS[0].slice(-4)
  console.warn(`P6-07: All ${GEMINI_API_KEYS.length} API keys in cooldown, forcing key 1 (...${firstKeyEnd})`)
  return GEMINI_API_KEYS[0]
}

// P6-07: Mark key as failed
function markKeyFailed(key: string): void {
  const keyIndex = GEMINI_API_KEYS.indexOf(key) + 1
  const keyEnd = key.slice(-4)
  FAILED_KEYS.set(key, Date.now())
  console.warn(`P6-07: Key ${keyIndex} (...${keyEnd}) marked as FAILED, ${GEMINI_API_KEYS.length - FAILED_KEYS.size}/${GEMINI_API_KEYS.length} keys remaining`)
}

// P6-08: Groq Fallback Configuration (FREE - uses Llama 3.3 70B)
// Support multiple Groq API keys with rotation
const GROQ_API_KEYS = [
  Deno.env.get('GROQ_API_KEY'),
  Deno.env.get('GROQ_API_KEY_2'),
  Deno.env.get('GROQ_API_KEY_3'),
  Deno.env.get('GROQ_API_KEY_4'),
  Deno.env.get('GROQ_API_KEY_5'),
].filter(Boolean) as string[]

const GROQ_ENABLED = GROQ_API_KEYS.length > 0
if (GROQ_ENABLED) {
  console.log(`P6-08: Groq fallback enabled with ${GROQ_API_KEYS.length} key(s) (Llama 3.3 70B - FREE)`)
}

// Groq key rotation state
const FAILED_GROQ_KEYS = new Map<string, number>()
let currentGroqKeyIndex = 0

// Get next available Groq API key with rotation
function getNextGroqApiKey(): string {
  const now = Date.now()

  for (let i = 0; i < GROQ_API_KEYS.length; i++) {
    const index = (currentGroqKeyIndex + i) % GROQ_API_KEYS.length
    const key = GROQ_API_KEYS[index]
    const failedTime = FAILED_GROQ_KEYS.get(key)

    if (failedTime && (now - failedTime) < KEY_COOLDOWN_MS) {
      continue
    }

    if (failedTime && (now - failedTime) >= KEY_COOLDOWN_MS) {
      FAILED_GROQ_KEYS.delete(key)
    }

    currentGroqKeyIndex = (index + 1) % GROQ_API_KEYS.length
    return key
  }

  return GROQ_API_KEYS[0]
}

// Mark Groq key as failed
function markGroqKeyFailed(key: string): void {
  FAILED_GROQ_KEYS.set(key, Date.now())
  const keyEnd = key.slice(-4)
  console.warn(`P6-08: Groq key ...${keyEnd} marked as failed, ${GROQ_API_KEYS.length - FAILED_GROQ_KEYS.size}/${GROQ_API_KEYS.length} keys remaining`)
}

// P6-09: Primary AI Provider Selection
// Set PRIMARY_AI_PROVIDER=groq to use Groq first (FREE), or PRIMARY_AI_PROVIDER=gemini for Gemini first
const PRIMARY_AI_PROVIDER = (Deno.env.get('PRIMARY_AI_PROVIDER') || 'groq').toLowerCase()
console.log(`P6-09: Primary AI provider set to: ${PRIMARY_AI_PROVIDER.toUpperCase()}`)

// Retry configuration
const MAX_RETRIES = 3
const INITIAL_RETRY_DELAY_MS = 1000

// P2-02: Message handling limits
const MAX_MESSAGE_LENGTH = 5000
const MAX_HISTORY_MESSAGES = 20
const MAX_HISTORY_CHARS_PER_MESSAGE = 1500 // Truncate long historical messages

// P2-08: Conversation summarization thresholds
const MAX_CONTEXT_TOKENS = 8000 // Gemini 2.0 Flash has ~1M tokens, but we keep it small for speed
const CHARS_PER_TOKEN = 4 // Rough estimate for Arabic/English mix
const MAX_CONTEXT_CHARS = MAX_CONTEXT_TOKENS * CHARS_PER_TOKEN // ~32,000 chars
const RECENT_MESSAGES_TO_KEEP = 6 // Keep last 6 messages intact (3 exchanges)
const SUMMARY_CACHE = new Map<string, { summary: string; messageCount: number; timestamp: number }>()
const SUMMARY_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

// P3-01: Smart context window configuration
const MAX_RELEVANT_OLDER_MESSAGES = 4 // Keep top 4 most relevant older messages
const RELEVANCE_THRESHOLD = 0.3 // Minimum similarity score to include

// P6-01: Category caching to reduce RPC calls
const CATEGORY_CACHE = new Map<string, { categories: Category[]; timestamp: number }>()
const CATEGORY_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes - categories rarely change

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
const ENTITY_CACHE = new Map<string, { entities: ExtractedEntities; timestamp: number }>()
const ENTITY_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes (longer than summary cache)

// P3-03: Conversation State Machine
type ConversationPhase =
  | 'greeting'           // Initial greeting, no problem identified yet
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
  confirmationPending: boolean
  turnCount: number
}

const STATE_CACHE = new Map<string, { state: ConversationState; timestamp: number }>()
const STATE_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes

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

const PROFILE_CACHE = new Map<string, { profile: CustomerProfile; timestamp: number }>()
const PROFILE_CACHE_TTL_MS = 10 * 60 * 1000 // 10 minutes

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

const PROBLEM_CACHE = new Map<string, ProblemDetails>()
const PROBLEM_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes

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

const MULTI_PROBLEM_CACHE = new Map<string, { analysis: MultiProblemAnalysis; timestamp: number }>()
const MULTI_PROBLEM_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes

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
  | 'UNKNOWN'       // Cannot determine intent

interface IntentClassification {
  intent: CustomerIntent
  confidence: number
  reasoning: string
  sub_intent?: string  // e.g., "maintenance_request", "billing_question"
}

const INTENT_CACHE = new Map<string, { classification: IntentClassification; timestamp: number }>()
const INTENT_CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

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

const EXAMPLES_CACHE = new Map<string, { examples: ChatExample[]; timestamp: number }>()
const EXAMPLES_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes

// ============================================================
// CIVIL SERVICES INTEGRATION (Phase 4)
// ============================================================
// Service catalog and district context for tenants with civil services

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
const SERVICES_CACHE = new Map<string, { services: ServiceCatalogEntry[]; timestamp: number; available: boolean }>()
const SERVICES_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes

const DISTRICTS_CACHE = new Map<string, { districts: District[]; timestamp: number; available: boolean }>()
const DISTRICTS_CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes - districts rarely change

// Products catalog cache
const PRODUCTS_CACHE = new Map<string, { products: ProductCatalogEntry[]; categories: ProductCategory[]; timestamp: number; available: boolean }>()
const PRODUCTS_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes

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

const BUSINESS_HOURS_CACHE = new Map<string, { settings: BusinessHoursSettings; timestamp: number }>()
const BUSINESS_HOURS_CACHE_TTL_MS = 15 * 60 * 1000 // 15 minutes

// P2-06: Simple in-memory rate limiting (per user per minute)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_MAX_REQUESTS = 20
const RATE_LIMIT_WINDOW_MS = 60000 // 1 minute

function checkRateLimit(userId: string): { allowed: boolean; retryAfter?: number } {
  const now = Date.now()
  const key = userId
  const entry = rateLimitMap.get(key)

  if (!entry || now > entry.resetTime) {
    // Reset or new entry
    rateLimitMap.set(key, { count: 1, resetTime: now + RATE_LIMIT_WINDOW_MS })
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

// P2-02: Helper to truncate long messages while preserving meaning
function truncateMessage(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  // Truncate and add indicator
  return text.slice(0, maxLength - 20) + '... [truncated]'
}

// P2-08: Estimate total character count for conversation history
function estimateContextSize(messages: any[]): number {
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

// P3-01: Get embedding for a text using Gemini embedding API (with key rotation and retry)
async function getTextEmbedding(text: string): Promise<number[] | null> {
  const maxKeyAttempts = Math.min(GEMINI_API_KEYS.length, 3) // Try up to 3 keys for embeddings
  
  for (let keyAttempt = 0; keyAttempt < maxKeyAttempts; keyAttempt++) {
    try {
      const apiKey = getNextApiKey()
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: 'models/text-embedding-004',
            content: { parts: [{ text: text.slice(0, 2000) }] }, // Limit text length
          }),
        }
      )

      if (response.ok) {
        const data = await response.json()
        return data.embedding?.values || null
      }

      // Handle rate limit - try next key
      if (response.status === 429) {
        console.warn(`Embedding API 429 on key attempt ${keyAttempt + 1}, trying next key`)
        markKeyFailed(apiKey)
        await sleep(500) // Small delay before trying next key
        continue
      }

      // Handle auth errors - mark key as failed and try next
      if (response.status === 401 || response.status === 403) {
        markKeyFailed(apiKey)
        continue
      }

      // Other errors - don't retry
      console.warn(`Embedding API error: ${response.status}`)
      return null
    } catch (error) {
      console.error('Error getting embedding:', error)
      // Network error - try next key
      continue
    }
  }

  // All key attempts failed
  console.warn('All embedding API key attempts failed')
  return null
}

// P3-01: Score messages by relevance to current query
// IMPORTANT: Process sequentially to avoid rate limit bursts
async function scoreMessagesByRelevance(
  messages: any[],
  currentQuery: string
): Promise<Array<{ message: any; score: number; index: number }>> {
  // Skip if no messages or smart context is disabled
  if (!messages || messages.length === 0) {
    return []
  }

  // Get embedding for current query first
  const queryEmbedding = await getTextEmbedding(currentQuery)
  if (!queryEmbedding) {
    // Fallback: return messages with default scores based on position
    console.warn('Could not get query embedding, using position-based scoring')
    return messages.map((msg, idx) => ({
      message: msg,
      score: 0.5,
      index: idx
    }))
  }

  // Process messages SEQUENTIALLY to avoid rate limit bursts
  const scoredMessages: Array<{ message: any; score: number; index: number }> = []
  
  for (let idx = 0; idx < messages.length; idx++) {
    const msg = messages[idx]
    const text = msg.parts?.[0]?.text || msg.content || ''
    
    // Add small delay between embedding calls to avoid rate limits
    if (idx > 0) {
      await sleep(100) // 100ms delay between calls
    }
    
    const msgEmbedding = await getTextEmbedding(text)
    const score = msgEmbedding ? cosineSimilarity(queryEmbedding, msgEmbedding) : 0.3
    scoredMessages.push({ message: msg, score, index: idx })
  }

  return scoredMessages
}

// P3-01: Select smart context - recent messages + most relevant older ones
async function selectSmartContext(
  allMessages: any[],
  currentQuery: string
): Promise<{ selectedMessages: any[]; relevanceInfo: string }> {
  if (allMessages.length <= RECENT_MESSAGES_TO_KEEP) {
    return {
      selectedMessages: allMessages,
      relevanceInfo: 'All messages included (below threshold)'
    }
  }

  // Split into recent and older messages
  const recentMessages = allMessages.slice(-RECENT_MESSAGES_TO_KEEP)
  const olderMessages = allMessages.slice(0, -RECENT_MESSAGES_TO_KEEP)

  // If few older messages, include all
  if (olderMessages.length <= MAX_RELEVANT_OLDER_MESSAGES) {
    return {
      selectedMessages: allMessages,
      relevanceInfo: 'All older messages included (few messages)'
    }
  }

  console.log(`P3-01: Scoring ${olderMessages.length} older messages for relevance`)

  // Score older messages by relevance
  const scoredOlder = await scoreMessagesByRelevance(olderMessages, currentQuery)

  // Filter by threshold and sort by score
  const relevantOlder = scoredOlder
    .filter(m => m.score >= RELEVANCE_THRESHOLD)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RELEVANT_OLDER_MESSAGES)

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
  sessionId: string,
  conversationText: string,
  currentMessage: string
): Promise<ExtractedEntities> {
  const now = Date.now()

  // Check cache - get existing entities
  const cached = ENTITY_CACHE.get(sessionId)
  let existingEntities: ExtractedEntities = {}

  if (cached && (now - cached.timestamp) < ENTITY_CACHE_TTL_MS) {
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

  // Customer name patterns
  const namePatterns = [
    /(?:اسمي|أنا|my name is|i am|i'm)\s+([^\d\n،,]{2,30})/i,
    /(?:الاسم|name)[:\s]+([^\d\n،,]{2,30})/i,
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
  messages: any[],
  currentMessage: string,
  assistantResponse?: string
): ConversationState {
  const now = Date.now()

  // Get cached state
  const cached = STATE_CACHE.get(sessionId)
  let state: ConversationState = cached?.state || {
    phase: 'greeting',
    problemIdentified: false,
    ticketOffered: false,
    confirmationPending: false,
    turnCount: 0
  }

  // Update turn count
  state.turnCount = messages.length + 1

  const lowerMessage = currentMessage.toLowerCase()
  const lowerResponse = (assistantResponse || '').toLowerCase()

  // Greeting indicators
  const greetingPatterns = [
    'مرحبا', 'السلام', 'صباح', 'مساء', 'أهلا', 'هلا',
    'hello', 'hi', 'hey', 'good morning', 'good evening'
  ]

  // Problem indicators
  const problemPatterns = [
    'مشكلة', 'لا يعمل', 'معطل', 'خراب', 'عطل', 'أحتاج', 'ساعدني', 'فقدت', 'ضاع',
    'problem', 'issue', 'broken', 'not working', 'need help', 'lost', 'missing',
    'doesn\'t work', 'can\'t', 'unable'
  ]

  // Question indicators (AI gathering info)
  const questionPatterns = [
    'ما هو', 'ما هي', 'أي ', 'هل يمكنك', 'من فضلك', 'أخبرني',
    'what is', 'which', 'can you', 'please tell', 'could you'
  ]

  // Ticket/solution offering indicators
  const ticketOfferPatterns = [
    'إنشاء تذكرة', 'فتح تذكرة', 'تذكرة دعم', 'أرغب في مساعدتك',
    'create a ticket', 'open a ticket', 'support ticket', 'I can help'
  ]

  // Confirmation indicators
  const confirmationPatterns = [
    'نعم', 'أجل', 'موافق', 'تمام', 'اكيد', 'بالتأكيد', 'أوافق',
    'yes', 'ok', 'okay', 'sure', 'confirm', 'please do', 'go ahead'
  ]

  // Escalation indicators
  const escalationPatterns = [
    'موظف', 'بشري', 'إنسان', 'مدير', 'مسؤول',
    'human', 'agent', 'person', 'manager', 'supervisor', 'speak to someone'
  ]

  // Resolution indicators
  const resolutionPatterns = [
    'شكرا', 'مشكور', 'تم', 'حل', 'انتهى',
    'thank', 'thanks', 'solved', 'resolved', 'done', 'great'
  ]

  // Determine phase based on patterns
  const hasGreeting = greetingPatterns.some(p => lowerMessage.includes(p))
  const hasProblem = problemPatterns.some(p => lowerMessage.includes(p))
  const hasQuestion = questionPatterns.some(p => lowerResponse.includes(p))
  const hasTicketOffer = ticketOfferPatterns.some(p => lowerResponse.includes(p))
  const hasConfirmation = confirmationPatterns.some(p => lowerMessage.includes(p))
  const hasEscalation = escalationPatterns.some(p => lowerMessage.includes(p))
  const hasResolution = resolutionPatterns.some(p => lowerMessage.includes(p))

  // State transitions
  if (hasEscalation) {
    state.phase = 'escalation'
  } else if (hasResolution && (state.ticketOffered || state.phase === 'solution_offering')) {
    state.phase = 'resolution'
  } else if (hasConfirmation && state.confirmationPending) {
    state.phase = 'resolution'
  } else if (hasTicketOffer) {
    state.phase = 'solution_offering'
    state.ticketOffered = true
    state.confirmationPending = true
  } else if (hasQuestion && state.problemIdentified) {
    state.phase = 'info_gathering'
  } else if (hasProblem) {
    state.phase = 'problem_discovery'
    state.problemIdentified = true
  } else if (hasGreeting && state.turnCount <= 2) {
    state.phase = 'greeting'
  } else if (state.problemIdentified) {
    // Default to info_gathering if problem was identified but no clear phase
    state.phase = hasQuestion ? 'info_gathering' : 'problem_discovery'
  }

  // Cache the state
  STATE_CACHE.set(sessionId, { state, timestamp: now })

  console.log(`P3-03: Conversation phase: ${state.phase}, turn: ${state.turnCount}, problem: ${state.problemIdentified}`)

  return state
}

// P3-03: Format state for system prompt
function formatStateForPrompt(state: ConversationState): string {
  const phaseDescriptions: Record<ConversationPhase, string> = {
    greeting: 'العميل في مرحلة الترحيب - قم بالترحيب واسأل كيف يمكنك المساعدة',
    problem_discovery: 'العميل يشرح مشكلته - استمع بعناية واطلب التفاصيل',
    info_gathering: 'جاري جمع المعلومات - اطرح أسئلة توضيحية محددة',
    solution_offering: 'تقديم الحل - اقترح إنشاء تذكرة دعم مع التفاصيل',
    confirmation: 'انتظار تأكيد العميل - انتظر موافقة العميل',
    resolution: 'تم الحل - اشكر العميل واسأل إذا يحتاج مساعدة أخرى',
    escalation: 'طلب تصعيد - أبلغ العميل أنه سيتم تحويله لموظف'
  }

  return `\nCONVERSATION PHASE: ${state.phase}
STATUS: ${phaseDescriptions[state.phase]}
TURN: ${state.turnCount}
PROBLEM IDENTIFIED: ${state.problemIdentified ? 'نعم' : 'لا'}
TICKET OFFERED: ${state.ticketOffered ? 'نعم' : 'لا'}\n`
}

// P3-04: Fetch customer's recent tickets for profile context
async function getCustomerProfile(
  supabase: any,
  tenantId: string,
  userId: string
): Promise<CustomerProfile> {
  const cacheKey = `${tenantId}:${userId}`
  const now = Date.now()

  // Check cache first
  const cached = PROFILE_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < PROFILE_CACHE_TTL_MS) {
    console.log(`P3-04: Using cached customer profile`)
    return cached.profile
  }

  try {
    const { data: tickets, error } = await supabase.rpc('get_customer_recent_tickets', {
      p_tenant_id: tenantId,
      p_user_id: userId,
      p_limit: 5
    })

    if (error) {
      console.warn('P3-04: Failed to get customer tickets:', error.message)
      return { tickets: [], hasHistory: false, recentIssueTypes: [] }
    }

    const profile: CustomerProfile = {
      tickets: tickets || [],
      hasHistory: (tickets?.length || 0) > 0,
      recentIssueTypes: [...new Set((tickets || []).map((t: CustomerTicket) => t.category_name))]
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
  contactId: string
): Promise<CustomerProfile> {
  const cacheKey = `${tenantId}:${platform}:${contactId}`
  const now = Date.now()

  const cached = PROFILE_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < PROFILE_CACHE_TTL_MS) {
    console.log(`P3-04b: Using cached contact profile`)
    return cached.profile
  }

  try {
    const { data: tickets, error } = await supabase.rpc('get_contact_recent_tickets', {
      p_tenant_id: tenantId,
      p_platform: platform,
      p_contact_id: contactId,
      p_limit: 5
    })

    if (error) {
      console.warn('P3-04b: Failed to get contact tickets:', error.message)
      return { tickets: [], hasHistory: false, recentIssueTypes: [] }
    }

    const profile: CustomerProfile = {
      tickets: tickets || [],
      hasHistory: (tickets?.length || 0) > 0,
      recentIssueTypes: [...new Set((tickets || []).map((t: CustomerTicket) => t.category_name))]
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
  categoryId?: string
): Promise<SimilarTicket[]> {
  try {
    const { data: tickets, error } = await supabase.rpc('check_similar_tickets', {
      p_tenant_id: tenantId,
      p_user_id: userId,
      p_subject: subject,
      p_category_id: categoryId || null,
      p_hours_back: 24
    })

    if (error) {
      console.warn('P2-05: Failed to check similar tickets:', error.message)
      return []
    }

    // Filter to only high similarity (>= 0.4) or very recent (< 2 hours)
    const significantMatches = (tickets || []).filter((t: SimilarTicket) => {
      const hoursAgo = (Date.now() - new Date(t.created_at).getTime()) / (1000 * 60 * 60)
      return t.similarity_score >= 0.4 || hoursAgo < 2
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
  if (cached && (now - cached.timestamp) < BUSINESS_HOURS_CACHE_TTL_MS) {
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
      timezone: data.timezone || 'Asia/Riyadh'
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
  const timezone = settings.timezone || 'Asia/Riyadh'
  
  // Get current time in tenant timezone
  const now = new Date()
  const localTime = new Date(now.toLocaleString('en-US', { timeZone: timezone }))
  const currentDay = localTime.getDay()
  const currentHour = localTime.getHours()
  const currentMinute = localTime.getMinutes()
  const currentDate = localTime.toISOString().split('T')[0]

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
  const dayName = getDayName(currentDay)
  const dayConfig = settings.working_hours?.[dayName]

  if (!dayConfig || !dayConfig.enabled) {
    // Not a working day
    const nextDay = (currentDay + 1) % 7
    const nextDayName = getDayName(nextDay)
    const nextDayConfig = settings.working_hours?.[nextDayName]
    
    return {
      isWithinBusinessHours: false,
      currentStatus: 'مغلق - عطلة أسبوعية',
      isHoliday: false,
      nextAvailable: nextDayConfig?.enabled 
        ? `نعود غداً ${nextDayConfig.start}`
        : 'سنعود قريباً'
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

  // After hours - check next day
  const tomorrow = new Date(localTime)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowDay = tomorrow.getDay()
  const tomorrowDayName = getDayName(tomorrowDay)
  const tomorrowConfig = settings.working_hours?.[tomorrowDayName]

  return {
    isWithinBusinessHours: false,
    currentStatus: tomorrowConfig?.enabled
      ? `مغلق - نعود غداً ${tomorrowConfig.start}`
      : 'مغلق - نعود قريباً',
    isHoliday: false,
    nextAvailable: tomorrowConfig?.enabled ? `غداً ${tomorrowConfig.start}` : undefined
  }
}

// Format business hours context for system prompt with professional Arabic guidance
function formatBusinessHoursForPrompt(context: BusinessHoursContext): string {
  if (!context) return ''

  let prompt = `\n=== سياق ساعات العمل والدعم ===\n`
  prompt += `الحالة الحالية: ${context.currentStatus}\n\n`
  
  if (context.isHoliday && context.holidayName) {
    // HOLIDAY SCENARIO
    prompt += `🎉 اليوم عطلة رسمية: ${context.holidayName}\n\n`
    prompt += `تعليمات التعامل مع العميل:\n`
    prompt += `1. رحب بالعميل بشكل ودي واحترافي\n`
    prompt += `2. اشكره على تواصله معنا\n`
    prompt += `3. أخبره بلطف أننا في عطلة رسمية اليوم (${context.holidayName})\n`
    prompt += `4. اسأله عن مشكلته أو احتياجه - ما الذي يحتاج مساعدة به؟\n`
    prompt += `5. اجمع المعلومات الضرورية: (اسمه، رقم هاتفه/إيميله، وصف المشكلة بالتفصيل)\n`
    prompt += `6. بعد جمع المعلومات الكافية، اقترح إنشاء تذكرة\n`
    prompt += `7. لا تعد بأوقات استجابة محددة خلال العطلة\n`
    prompt += `\n⚠️ مهم جداً: لا تقترح إنشاء تذكرة إلا بعد:\n`
    prompt += `- فهم المشكلة بوضوح\n`
    prompt += `- الحصول على اسم العميل (أو على الأقل سؤاله عنه)\n`
    prompt += `- الحصول على طريقة تواصل (هاتف أو إيميل)\n`
    prompt += `\nنموذج رد للترحيب الأول:\n`
    prompt += `"شكراً لتواصلك معنا! نحن حالياً في عطلة ${context.holidayName}. كيف يمكنني مساعدتك؟ ما المشكلة التي تواجهها؟"\n`
    prompt += `\nنموذج رد بعد جمع المعلومات:\n`
    prompt += `"فهمت مشكلتك. سيتم التعامل مع طلبك بكل اهتمام فور عودة فريق الدعم. هل تريد أن أساعدك بإنشاء تذكرة لضمان متابعة طلبك؟"\n`
    
  } else if (!context.isWithinBusinessHours) {
    // OUTSIDE BUSINESS HOURS SCENARIO
    prompt += `⏰ نحن حالياً خارج ساعات العمل الرسمية\n`
    if (context.nextAvailable) {
      prompt += `موعد العودة: ${context.nextAvailable}\n\n`
    }
    prompt += `تعليمات التعامل مع العميل:\n`
    prompt += `1. رحب بالعميل بشكل ودي\n`
    prompt += `2. اشكره على تواصله معنا\n`
    prompt += `3. أخبره بشفافية أن فريق الدعم غير متواجد حالياً\n`
    prompt += `4. اسأله عن مشكلته أو احتياجه - ما الذي يحتاج مساعدة به؟\n`
    prompt += `5. اجمع المعلومات الضرورية: (اسمه، رقم هاتفه/إيميله، وصف المشكلة بالتفصيل)\n`
    prompt += `6. بعد جمع المعلومات الكافية، اقترح إنشاء تذكرة دعم\n`
    prompt += `7. لا تقترح إنشاء تذكرة قبل فهم المشكلة وجمع المعلومات الأساسية\n`
    prompt += `8. لا تعد باستجابة فورية أو حل سريع\n`
    prompt += `\n⚠️ مهم جداً: لا تقترح إنشاء تذكرة إلا بعد:\n`
    prompt += `- فهم المشكلة بوضوح\n`
    prompt += `- الحصول على اسم العميل (أو على الأقل سؤاله عنه)\n`
    prompt += `- الحصول على طريقة تواصل (هاتف أو إيميل)\n`
    prompt += `\nنموذج رد للترحيب الأول:\n`
    prompt += `"أهلاً بك! شكراً لتواصلك معنا. فريق الدعم غير متواجد حالياً، لكن يسعدني مساعدتك. `
    prompt += `كيف يمكنني مساعدتك؟ ما المشكلة التي تواجهها؟"\n`
    prompt += `\nنموذج رد بعد جمع المعلومات:\n`
    prompt += `"فهمت مشكلتك. سيتم التعامل مع طلبك ${context.nextAvailable ? `بدءاً من ${context.nextAvailable}` : 'في أقرب وقت خلال ساعات العمل'}. `
    prompt += `هل تريد أن أنشئ لك تذكرة دعم لضمان متابعة طلبك؟"\n`
    
  } else {
    // WITHIN BUSINESS HOURS - SUPPORT AVAILABLE
    prompt += `✅ فريق الدعم متاح الآن\n\n`
    prompt += `تعليمات التعامل مع العميل:\n`
    prompt += `1. رحب بالعميل بحرارة وأظهر الاستعداد للمساعدة\n`
    prompt += `2. يمكنك تقديم دعم فوري ومباشر\n`
    prompt += `3. كن إيجابياً وأكد سرعة الاستجابة\n`
    prompt += `4. إذا تطلب الأمر تذكرة، أكد أن فريق الدعم جاهز للتعامل معها الآن\n`
    prompt += `5. أعط توقعات واقعية بناءً على أولوية الطلب\n`
    prompt += `\nنموذج رد:\n`
    prompt += `"أهلاً وسهلاً! فريق الدعم جاهز لمساعدتك. كيف يمكنني مساعدتك اليوم؟"\n`
  }

  return prompt
}


// P3-05: Track and refine problem details across conversation turns
function refineProblemDetails(
  sessionId: string,
  currentMessage: string,
  conversationState: ConversationState,
  extractedEntities: ExtractedEntities
): ProblemDetails {
  const now = Date.now()

  // Get existing problem details or create new
  let problem = PROBLEM_CACHE.get(sessionId)

  // Clear stale cache
  if (problem && (now - problem.lastUpdated) > PROBLEM_CACHE_TTL_MS) {
    problem = undefined
  }

  const lowerMessage = currentMessage.toLowerCase()

  // Problem indicators for initial detection
  const problemKeywords = [
    'مشكلة', 'لا يعمل', 'معطل', 'خراب', 'عطل', 'فقدت', 'ضاع', 'مكسور', 'تالف',
    'problem', 'issue', 'broken', 'not working', 'lost', 'missing', 'damaged'
  ]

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
      if (!problem.clarifications.includes(currentMessage) && currentMessage.length < 500) {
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
  sessionId: string,
  conversationHistory: any[],
  currentMessage: string
): MultiProblemAnalysis {
  const now = Date.now()

  // Check cache
  const cached = MULTI_PROBLEM_CACHE.get(sessionId)
  if (cached && (now - cached.timestamp) < MULTI_PROBLEM_CACHE_TTL_MS) {
    // Update with new message analysis
    const updatedAnalysis = analyzeForMultipleProblems(cached.analysis, currentMessage)
    MULTI_PROBLEM_CACHE.set(sessionId, { analysis: updatedAnalysis, timestamp: now })
    return updatedAnalysis
  }

  // Combine all messages for analysis
  const allText = [
    ...conversationHistory.map(h => h.parts?.[0]?.text || ''),
    currentMessage
  ].join(' ')

  const analysis = analyzeForMultipleProblems({ hasMultipleProblems: false, problems: [] }, allText)

  MULTI_PROBLEM_CACHE.set(sessionId, { analysis, timestamp: now })
  return analysis
}

// P5-03: Analyze text for multiple distinct problems
function analyzeForMultipleProblems(
  existingAnalysis: MultiProblemAnalysis,
  text: string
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

  for (const category of problemCategories) {
    const matchedKeywords = category.keywords.filter(kw => lowerText.includes(kw))

    if (matchedKeywords.length > 0) {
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

  // Filter to high-confidence problems only
  const significantProblems = detectedProblems.filter(p => p.confidence >= 0.3)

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

// Generate a simple hash for cache key
function simpleHash(str: string): string {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32bit integer
  }
  return hash.toString(36)
}

// P7-01: Classify customer intent using lightweight Gemini call
async function classifyIntent(
  sessionId: string,
  currentMessage: string,
  conversationHistory: any[]
): Promise<IntentClassification> {
  const now = Date.now()

  // Create cache key from session + message hash
  const messageHash = simpleHash(currentMessage)
  const cacheKey = `${sessionId}:${messageHash}`

  // Check cache
  const cached = INTENT_CACHE.get(cacheKey)
  if (cached && (now - cached.timestamp) < INTENT_CACHE_TTL_MS) {
    console.log(`P7-01: Using cached intent classification: ${cached.classification.intent}`)
    return cached.classification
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
- ESCALATION: Requesting to speak with a human agent, manager, or supervisor
- FOLLOW_UP: Following up on a previous issue or ticket
- UNKNOWN: Cannot determine intent

Return ONLY valid JSON (no markdown):
{"intent":"...", "confidence":0.0-1.0, "reasoning":"brief reason", "sub_intent":"optional specific type"}`

  try {
    // Use lightweight model call
    const response = await fetchGeminiWithKeyRotation(
      'models/gemini-2.0-flash:generateContent',
      {
        contents: [{ role: 'user', parts: [{ text: classificationPrompt }] }],
        generationConfig: {
          temperature: 0.1, // Very low for consistent classification
          maxOutputTokens: 100, // Short response
        },
      }
    )

    if (!response.ok) {
      console.warn('P7-01: Intent classification failed, using fallback')
      return { intent: 'UNKNOWN', confidence: 0, reasoning: 'Classification failed' }
    }

    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

    // Parse JSON response
    let classification: IntentClassification
    try {
      // Handle potential markdown code blocks
      let jsonStr = text.trim()
      const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (jsonMatch) {
        jsonStr = jsonMatch[1]
      }
      classification = JSON.parse(jsonStr.trim())

      // Validate intent type
      const validIntents: CustomerIntent[] = ['FAQ', 'COMPLAINT', 'REQUEST', 'GREETING', 'CONFIRMATION', 'ESCALATION', 'FOLLOW_UP', 'UNKNOWN']
      if (!validIntents.includes(classification.intent)) {
        classification.intent = 'UNKNOWN'
      }
    } catch (parseError) {
      console.warn('P7-01: Failed to parse intent response:', text)
      classification = { intent: 'UNKNOWN', confidence: 0.5, reasoning: 'Parse error' }
    }

    // Cache the result
    INTENT_CACHE.set(cacheKey, { classification, timestamp: now })
    console.log(`P7-01: Intent classified as ${classification.intent} (${Math.round(classification.confidence * 100)}%)`)

    return classification
  } catch (error) {
    console.error('P7-01: Intent classification error:', error)
    return { intent: 'UNKNOWN', confidence: 0, reasoning: 'Error during classification' }
  }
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
    'UNKNOWN': 'لم يتضح نوع الطلب. اطلب توضيحاً بلطف.',
  }

  const guidance = intentGuidance[intent.intent]

  return `\nCUSTOMER INTENT: ${intent.intent}${intent.sub_intent ? ` (${intent.sub_intent})` : ''}
CONFIDENCE: ${Math.round(intent.confidence * 100)}%
GUIDANCE: ${guidance}
${intent.reasoning ? `REASONING: ${intent.reasoning}` : ''}\n`
}

// P2-08: Summarize older conversation messages to fit context window
async function summarizeConversation(
  sessionId: string,
  messages: any[],
  currentMessageCount: number
): Promise<{ summary: string | null; recentMessages: any[] }> {
  // Check cache first
  const cached = SUMMARY_CACHE.get(sessionId)
  const now = Date.now()

  if (cached &&
    cached.messageCount === currentMessageCount &&
    (now - cached.timestamp) < SUMMARY_CACHE_TTL_MS) {
    console.log(`Using cached summary for session ${sessionId}`)
    return {
      summary: cached.summary,
      recentMessages: messages.slice(-RECENT_MESSAGES_TO_KEEP)
    }
  }

  // If we have few messages, no summarization needed
  if (messages.length <= RECENT_MESSAGES_TO_KEEP) {
    return { summary: null, recentMessages: messages }
  }

  // Check if context size exceeds threshold
  const totalChars = estimateContextSize(messages)
  if (totalChars <= MAX_CONTEXT_CHARS) {
    return { summary: null, recentMessages: messages }
  }

  console.log(`Summarizing conversation: ${messages.length} messages, ${totalChars} chars`)

  // Split into older messages (to summarize) and recent messages (to keep)
  const olderMessages = messages.slice(0, -RECENT_MESSAGES_TO_KEEP)
  const recentMessages = messages.slice(-RECENT_MESSAGES_TO_KEEP)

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

Keep the summary under 500 characters. Use the same language as the conversation.

CONVERSATION:
${conversationText}

SUMMARY:`

  try {
    // P6-07: Use key rotation for summarization
    const response = await fetchGeminiWithKeyRotation(
      'models/gemini-2.0-flash:generateContent',
      {
        contents: [{ role: 'user', parts: [{ text: summarizationPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 200,
        },
      }
    )

    if (!response.ok) {
      console.error('Summarization failed:', await response.text())
      // Fallback: just use recent messages without summary
      return { summary: null, recentMessages }
    }

    const data = await response.json()
    const summary = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()

    if (summary) {
      // Cache the summary
      SUMMARY_CACHE.set(sessionId, {
        summary,
        messageCount: currentMessageCount,
        timestamp: now
      })
      console.log(`Generated summary: ${summary.slice(0, 100)}...`)
    }

    return { summary, recentMessages }
  } catch (error) {
    console.error('Error summarizing conversation:', error)
    return { summary: null, recentMessages }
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
  if (cached && (now - cached.timestamp) < EXAMPLES_CACHE_TTL_MS) {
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
  "response_text": "Your complete response to the customer in their language",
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
  maxRetries = MAX_RETRIES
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
        const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt)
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
      const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt)
      console.warn(`Network error, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries}):`, error)
      await sleep(delay)
      lastError = error as Error
    }
  }

  throw lastError || new Error('Max retries exceeded')
}

// P6-07: Fetch from Gemini API with key rotation and failover
async function fetchGeminiWithKeyRotation(
  endpoint: string, // e.g., 'models/gemini-2.0-flash:generateContent'
  body: object
): Promise<Response> {
  const maxKeyAttempts = GEMINI_API_KEYS.length
  let lastError: Error | null = null

  for (let keyAttempt = 0; keyAttempt < maxKeyAttempts; keyAttempt++) {
    const apiKey = getNextApiKey()
    const url = `https://generativelanguage.googleapis.com/v1beta/${endpoint}?key=${apiKey}`

    try {
      const response = await fetchWithRetry(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })

      // Check for API key specific errors
      if (response.status === 401 || response.status === 403) {
        console.warn(`P6-07: API key auth error (${response.status}), trying next key`)
        markKeyFailed(apiKey)
        continue
      }

      // Rate limit - try next key immediately
      if (response.status === 429) {
        console.warn('P6-07: Rate limit hit, trying next key')
        markKeyFailed(apiKey)
        continue
      }

      return response
    } catch (error) {
      console.error(`P6-07: Error with key attempt ${keyAttempt + 1}:`, error)
      markKeyFailed(apiKey)
      lastError = error as Error
    }
  }

  throw lastError || new Error('All API keys failed')
}

// P6-08: Groq Fallback - Use Llama 3.3 70B (FREE) when all Gemini keys fail
async function callGroqFallback(
  systemPrompt: string,
  messages: Array<{ role: string; parts: Array<{ text: string }> }>,
  currentMessage: string
): Promise<string | null> {
  if (!GROQ_ENABLED || GROQ_API_KEYS.length === 0) {
    console.log('P6-08: Groq fallback not configured')
    return null
  }

  console.log(`P6-08: Attempting Groq fallback with ${GROQ_API_KEYS.length} key(s) (Llama 3.3 70B - FREE)`)

  // Build messages once (Groq uses OpenAI-compatible format)
  const groqMessages: Array<{ role: string; content: string }> = [
    { role: 'system', content: systemPrompt }
  ]

  // Add conversation history
  for (const msg of messages) {
    const content = msg.parts?.[0]?.text || ''
    const role = msg.role === 'model' ? 'assistant' : 'user'
    groqMessages.push({ role, content })
  }

  // Add current message
  groqMessages.push({ role: 'user', content: currentMessage })

  // Try each Groq API key
  for (let keyAttempt = 0; keyAttempt < GROQ_API_KEYS.length; keyAttempt++) {
    const apiKey = getNextGroqApiKey()
    const keyEnd = apiKey.slice(-4)

    try {
      console.log(`P6-08: Trying Groq key ${keyAttempt + 1} (...${keyEnd})`)

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',  // Production model - best quality
          messages: groqMessages,
          max_tokens: 1024,
          temperature: 0.4  // Lower temp for more grounded, less hallucination-prone responses
        })
      })

      if (response.ok) {
        const data = await response.json()
        const aiResponse = data.choices?.[0]?.message?.content

        if (aiResponse) {
          console.log(`P6-08: Groq fallback successful with key ...${keyEnd}`)
          return aiResponse
        }
      }

      // Rate limit or error - try next key
      if (response.status === 429) {
        console.warn(`P6-08: Groq rate limit on key ...${keyEnd}, trying next`)
        markGroqKeyFailed(apiKey)
        continue
      }

      const errorText = await response.text()
      console.error(`P6-08: Groq error ${response.status} with key ...${keyEnd}:`, errorText)
      markGroqKeyFailed(apiKey)

    } catch (error) {
      console.error(`P6-08: Groq network error with key ...${keyEnd}:`, error)
      markGroqKeyFailed(apiKey)
    }
  }

  console.error('P6-08: All Groq keys failed')
  return null
}

// ============================================================
// CONTEXT FEATURE TOGGLES - Control what context is included in AI prompt
// ============================================================
// Set to false to disable any context feature
// This allows fine-tuning the AI context for performance or debugging
interface ContextFeatureToggles {
  // P3-03: Conversation phase/state tracking
  enableConversationState: boolean
  // P5-03: Multi-problem detection
  enableMultiProblemDetection: boolean
  // P3-05: Problem refinement across turns
  enableProblemRefinement: boolean
  // P3-04: Customer profile (ticket history)
  enableCustomerProfile: boolean
  // P2-08: Conversation summarization
  enableConversationSummary: boolean
  // P3-02: Entity extraction (names, phones, dates, etc.)
  enableEntityExtraction: boolean
  // Knowledge base semantic search
  enableKnowledgeSearch: boolean
  // P3-01: Smart context selection (relevance-based history)
  enableSmartContext: boolean
  // Ticket categories context
  enableCategoryContext: boolean
  // Services catalog context
  enableServiceContext: boolean
  // Districts/locations context
  enableDistrictContext: boolean
  // Products catalog context
  enableProductContext: boolean
  // P2-05: Similar/duplicate ticket detection
  enableDuplicateDetection: boolean
  // P7-01: Intent classification layer
  enableIntentClassification: boolean
  // P7-02: Few-shot learning examples
  enableFewShotLearning: boolean
  // P7-04: Structured output mode
  enableStructuredOutput: boolean
}

// Default configuration - REDUCED for rate limit savings
// Disabled features that make EXTRA API calls:
// - enableIntentClassification: makes extra Gemini call
// - enableFewShotLearning: may increase prompt size
// - enableStructuredOutput: changes response format
// - enableSmartContext: makes embedding API calls
// - enableDuplicateDetection: database queries
const DEFAULT_CONTEXT_TOGGLES: ContextFeatureToggles = {
  enableConversationState: true,    // No API calls - just local state
  enableMultiProblemDetection: false,
  enableProblemRefinement: true,
  enableCustomerProfile: false,
  enableConversationSummary: false, // DISABLED - makes API calls
  enableEntityExtraction: true,     // No API calls - just regex
  enableKnowledgeSearch: false,     // DISABLED - makes embedding API calls!
  enableSmartContext: false,        // DISABLED - makes embedding API calls!
  enableCategoryContext: true,      // No API calls - just DB
  enableServiceContext: true,       // Services catalog context - enabled by default
  enableDistrictContext: false,     // Districts/locations context - disabled by default
  enableProductContext: true,      // Products catalog - disabled by default (optional feature)
  enableDuplicateDetection: false,
  enableIntentClassification: false, // DISABLED - makes API calls!
  enableFewShotLearning: false,
  enableStructuredOutput: false,
}

// Environment variable overrides for context toggles
// Set CONTEXT_DISABLE_<FEATURE>=true to DISABLE specific features
// This returns values only for features that are EXPLICITLY disabled via env vars
function getContextToggles(): Partial<ContextFeatureToggles> {
  const result: Partial<ContextFeatureToggles> = {}
  
  // Only set to false if explicitly disabled
  if (Deno.env.get('CONTEXT_DISABLE_CONVERSATION_STATE') === 'true') result.enableConversationState = false
  if (Deno.env.get('CONTEXT_DISABLE_MULTI_PROBLEM') === 'true') result.enableMultiProblemDetection = false
  if (Deno.env.get('CONTEXT_DISABLE_PROBLEM_REFINEMENT') === 'true') result.enableProblemRefinement = false
  if (Deno.env.get('CONTEXT_DISABLE_CUSTOMER_PROFILE') === 'true') result.enableCustomerProfile = false
  if (Deno.env.get('CONTEXT_DISABLE_CONVERSATION_SUMMARY') === 'true') result.enableConversationSummary = false
  if (Deno.env.get('CONTEXT_DISABLE_ENTITY_EXTRACTION') === 'true') result.enableEntityExtraction = false
  if (Deno.env.get('CONTEXT_DISABLE_KNOWLEDGE_SEARCH') === 'true') result.enableKnowledgeSearch = false
  if (Deno.env.get('CONTEXT_DISABLE_SMART_CONTEXT') === 'true') result.enableSmartContext = false
  if (Deno.env.get('CONTEXT_DISABLE_CATEGORY_CONTEXT') === 'true') result.enableCategoryContext = false
  // Services/Products toggles
  if (Deno.env.get('CONTEXT_ENABLE_SERVICE_CONTEXT') === 'true') result.enableServiceContext = true
  if (Deno.env.get('CONTEXT_ENABLE_DISTRICT_CONTEXT') === 'true') result.enableDistrictContext = true
  // Also support disable (in case enabled globally but want to disable per-deployment)
  if (Deno.env.get('CONTEXT_DISABLE_SERVICE_CONTEXT') === 'true') result.enableServiceContext = false
  if (Deno.env.get('CONTEXT_DISABLE_DISTRICT_CONTEXT') === 'true') result.enableDistrictContext = false
  // Products catalog toggle
  if (Deno.env.get('CONTEXT_ENABLE_PRODUCT_CONTEXT') === 'true') result.enableProductContext = true
  if (Deno.env.get('CONTEXT_DISABLE_PRODUCT_CONTEXT') === 'true') result.enableProductContext = false
  if (Deno.env.get('CONTEXT_DISABLE_DUPLICATE_DETECTION') === 'true') result.enableDuplicateDetection = false
  if (Deno.env.get('CONTEXT_DISABLE_INTENT_CLASSIFICATION') === 'true') result.enableIntentClassification = false
  if (Deno.env.get('CONTEXT_DISABLE_FEW_SHOT') === 'true') result.enableFewShotLearning = false
  if (Deno.env.get('CONTEXT_DISABLE_STRUCTURED_OUTPUT') === 'true') result.enableStructuredOutput = false
  
  return result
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
  context_toggles?: Partial<ContextFeatureToggles>
  // WhatsApp channel indicator
  channel?: 'web' | 'whatsapp' | 'telegram'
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

// Generate embedding using Gemini (with retry and key rotation)
async function generateEmbedding(text: string): Promise<number[]> {
  // P6-07: Use key rotation for embeddings
  const response = await fetchGeminiWithKeyRotation(
    'models/text-embedding-004:embedContent',
    {
      model: 'models/text-embedding-004',
      content: { parts: [{ text }] },
    }
  )

  if (!response.ok) throw new Error(`Embedding failed: ${await response.text()}`)
  const data = await response.json()
  return data.embedding.values
}

// P6-01: Get categories with caching
async function getCategoriesWithCache(
  supabase: any,
  tenantId: string
): Promise<{ categories: Category[]; fromCache: boolean }> {
  const now = Date.now()
  const cached = CATEGORY_CACHE.get(tenantId)

  // Check if cache is valid
  if (cached && (now - cached.timestamp) < CATEGORY_CACHE_TTL_MS) {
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
// CIVIL SERVICES: Service Catalog Fetch with Caching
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
  if (!forceRefresh && cached && (now - cached.timestamp) < SERVICES_CACHE_TTL_MS) {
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
      // Check if error is due to missing table/function (tenant doesn't have civil services)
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
function buildServiceContext(services: ServiceCatalogEntry[]): string {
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
    for (const svc of svcList.slice(0, 15)) { // Increased limit for richer context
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
    if (svcList.length > 15) {
      result += `\n  ... و${svcList.length - 15} خدمة أخرى في هذا القسم\n`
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
// CIVIL SERVICES: District Fetch with Caching
// ============================================================
// Gracefully handles tenants without districts table

async function getDistrictsWithCache(
  supabase: any,
  tenantId: string
): Promise<{ districts: District[]; fromCache: boolean; available: boolean }> {
  const now = Date.now()
  const cached = DISTRICTS_CACHE.get(tenantId)

  // Check if cache is valid
  if (cached && (now - cached.timestamp) < DISTRICTS_CACHE_TTL_MS) {
    console.log(`Civil Services: Using cached districts (${cached.districts.length} entries, available: ${cached.available})`)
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
        console.log('Civil Services: Districts not available for this tenant (table/function missing)')
        DISTRICTS_CACHE.set(tenantId, { districts: [], timestamp: now, available: false })
        return { districts: [], fromCache: false, available: false }
      }
      console.warn('Civil Services: District fetch error:', districtError)
      if (cached) {
        return { districts: cached.districts, fromCache: true, available: cached.available }
      }
      return { districts: [], fromCache: false, available: false }
    }

    const districts = districtData?.districts || []
    const available = districtData?.success === true

    // Update cache
    DISTRICTS_CACHE.set(tenantId, { districts, timestamp: now, available })
    console.log(`Civil Services: Fetched and cached ${districts.length} districts (available: ${available})`)
    return { districts, fromCache: false, available }
  } catch (e) {
    console.warn('Civil Services: Could not fetch districts:', e)
    if (cached) {
      return { districts: cached.districts, fromCache: true, available: cached.available }
    }
    DISTRICTS_CACHE.set(tenantId, { districts: [], timestamp: now, available: false })
    return { districts: [], fromCache: false, available: false }
  }
}

// Build district context string for AI prompt
function buildDistrictContext(districts: District[]): string {
  if (!districts || districts.length === 0) {
    return ''
  }

  let result = '\nAVAILABLE DISTRICTS/AREAS:\n'
  for (const dist of districts.slice(0, 20)) { // Limit to avoid huge context
    result += `- ${dist.name_ar}`
    if (dist.code) result += ` (${dist.code})`
    result += '\n'
  }
  if (districts.length > 20) {
    result += `... و${districts.length - 20} منطقة أخرى\n`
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
  if (cached && (now - cached.timestamp) < PRODUCTS_CACHE_TTL_MS) {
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
function buildProductContext(products: ProductCatalogEntry[], categories: ProductCategory[]): string {
  if ((!products || products.length === 0) && (!categories || categories.length === 0)) {
    return ''
  }

  let result = '\nPRODUCTS CATALOG:\n'

  // First, show categories overview
  if (categories && categories.length > 0) {
    result += '\n## التصنيفات (Categories)\n'
    const topCategories = categories.filter(c => !c.parent_id).slice(0, 10)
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
      for (const prod of prodList.slice(0, 8)) { // Limit per category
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
      if (prodList.length > 8) {
        result += `  ... و${prodList.length - 8} منتج آخر\n`
      }
    }
  }

  return result
}

// Analyze conversation for ticket creation
async function analyzeForTicket(
  conversationHistory: any[],
  currentMessage: string,
  assistantResponse: string,
  categories: Category[],
  extractedEntities?: ExtractedEntities // P3-02: Include extracted entities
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

  const analysisPrompt = `You are a support ticket analyzer for a multi-tenant ticketing system. Analyze the conversation and determine if a support ticket should be created.

=== AVAILABLE CATEGORIES ===
${JSON.stringify(categoryList, null, 2)}

=== EXTRACTED CUSTOMER INFO ===
${entitiesInfo || 'None extracted yet'}

=== CONVERSATION ===
${conversationHistory.map(h => `${h.role}: ${h.parts[0].text}`).join('\n')}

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
    return JSON.parse(jsonStr.trim()) as TicketSuggestion
  }

  try {
    // P6-07: Use key rotation for ticket analysis
    const response = await fetchGeminiWithKeyRotation(
      'models/gemini-2.0-flash:generateContent',
      {
        contents: [{ role: 'user', parts: [{ text: analysisPrompt }] }],
        generationConfig: {
          temperature: 0.2, // Low temperature for consistent structured output
          maxOutputTokens: 1000,
        },
      }
    )

    if (!response.ok) {
      const errorText = await response.text()
      console.error('Ticket analysis Gemini failed:', errorText)
      throw new Error('Gemini failed for ticket analysis')
    }

    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text
    return parseTicketSuggestion(text)
  } catch (geminiError) {
    // P6-08: Try Groq fallback for ticket analysis
    console.warn('P6-08: Gemini failed for ticket analysis, trying Groq fallback')
    
    if (!GROQ_ENABLED || GROQ_API_KEYS.length === 0) {
      console.error('P6-08: Groq fallback not available for ticket analysis')
      return null
    }

    // Try each Groq key
    for (let i = 0; i < GROQ_API_KEYS.length; i++) {
      const keyIndex = (currentGroqKeyIndex + i) % GROQ_API_KEYS.length
      const apiKey = GROQ_API_KEYS[keyIndex]
      const keyEnd = apiKey.slice(-4)

      try {
        console.log(`P6-08: Trying Groq key ${i + 1} (...${keyEnd}) for ticket analysis`)
        
        const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'user', content: analysisPrompt }
            ],
            temperature: 0.2,
            max_tokens: 1000,
          }),
        })

        if (groqResponse.ok) {
          const data = await groqResponse.json()
          const text = data.choices?.[0]?.message?.content
          if (text) {
            console.log(`P6-08: Groq fallback successful for ticket analysis`)
            currentGroqKeyIndex = (keyIndex + 1) % GROQ_API_KEYS.length
            return parseTicketSuggestion(text)
          }
        }
      } catch (groqError) {
        console.error(`P6-08: Groq key ${i + 1} failed for ticket analysis:`, groqError)
      }
    }

    console.error('P6-08: All Groq keys failed for ticket analysis')
    return null
  }
}

// P6-07: Log available API keys on startup
console.log(`P6-07: Initialized with ${GEMINI_API_KEYS.length} API key(s)`)

serve(async (req) => {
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

    // Merge context toggles: request overrides > env vars > defaults
    const envToggles = getContextToggles()
    const toggles: ContextFeatureToggles = {
      ...DEFAULT_CONTEXT_TOGGLES,
      ...envToggles,
      ...requestToggles
    }

    // Log active toggles for debugging
    const disabledFeatures = Object.entries(toggles)
      .filter(([_, enabled]) => !enabled)
      .map(([key, _]) => key)
    if (disabledFeatures.length > 0) {
      console.log(`Context features disabled: ${disabledFeatures.join(', ')}`)
    }

    // P1-03: Server-side input validation
    if (!message || typeof message !== 'string') {
      return new Response(
        JSON.stringify({ error: 'Message is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (message.length > 5000) {
      return new Response(
        JSON.stringify({ error: 'Message too long (max 5000 characters)' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!tenant_id || !user_id) {
      return new Response(
        JSON.stringify({ error: 'tenant_id and user_id are required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // P2-06: Check rate limit
    const rateCheck = checkRateLimit(user_id)
    if (!rateCheck.allowed) {
      return new Response(
        JSON.stringify({
          error: 'Rate limit exceeded. Please try again later.',
          retry_after: rateCheck.retryAfter
        }),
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

    // Sanitize message (basic XSS prevention for storage)
    const sanitizedMessage = message
      .trim()
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .slice(0, 5000)

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Determine if user_id is a real UUID or synthetic (e.g., 'whatsapp:uuid')
    const isSyntheticUserId = user_id?.includes(':')
    const realUserId = isSyntheticUserId ? null : user_id

    // 1. Get or create session
    // P2-04: Handle session timeout - verify session exists and is valid
    let currentSessionId = session_id
    let sessionValid = false

    if (currentSessionId) {
      // Check if session exists and is not too old (24 hours)
      const { data: existingSession, error: sessCheckErr } = await supabase
        .from('tenants')
        .select('id')
        .eq('id', tenant_id)
        .single()

      if (!sessCheckErr) {
        // Verify session exists in tenant schema
        const { data: sessionCheck } = await supabase.rpc('get_chat_history', {
          p_tenant_id: tenant_id,
          p_session_id: currentSessionId,
          p_limit: 1,
        })
        sessionValid = sessionCheck !== null // Session exists if we can query it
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

    // IMPORTANT: Store user message IMMEDIATELY after session is confirmed
    // This allows realtime UI to show the customer message before AI responds
    // The AI response will be stored separately after generation
    console.log('Storing user message for realtime display...')
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'user',
      p_content: sanitizedMessage,
      p_channel: effectiveChannel,
    })

    // 2. Get tenant info (including schema_name for business hours)
    const { data: tenant } = await supabase
      .from('tenants')
      .select('name, subdomain, schema_name')
      .eq('id', tenant_id)
      .single()

    // 3. Get categories for AI context - P6-01: Now with caching
    // Categories are always fetched for ticket analysis, but context string is optional
    const { categories, fromCache } = await getCategoriesWithCache(supabase, tenant_id)
    const categoriesAvailable = categories.length > 0

    // 3b. Civil Services: Get services and districts if enabled (Phase 4)
    let services: ServiceCatalogEntry[] = []
    let servicesAvailable = false
    if (toggles.enableServiceContext) {
      const servicesResult = await getServicesWithCache(supabase, tenant_id)
      services = servicesResult.services
      servicesAvailable = servicesResult.available
    }

    let districts: District[] = []
    let districtsAvailable = false
    if (toggles.enableDistrictContext) {
      const districtsResult = await getDistrictsWithCache(supabase, tenant_id)
      districts = districtsResult.districts
      districtsAvailable = districtsResult.available
    }

    // 3c. Products: Get products and categories if enabled
    let products: ProductCatalogEntry[] = []
    let productCategories: ProductCategory[] = []
    let productsAvailable = false
    if (toggles.enableProductContext) {
      const productsResult = await getProductsWithCache(supabase, tenant_id)
      products = productsResult.products
      productCategories = productsResult.categories
      productsAvailable = productsResult.available
    }

    // P2-01: Build category context with fallback for empty categories (controlled by toggle)
    let categoryContext = ''
    if (toggles.enableCategoryContext) {
      categoryContext = categoriesAvailable
        ? buildCategoryContext(categories)
        : '\nNOTE: No ticket categories configured. If user wants to create a ticket, ask them to describe their issue and inform them a support agent will categorize it.\n'
    }

    // Build service and district context
    let serviceContext = ''
    if (toggles.enableServiceContext && servicesAvailable) {
      serviceContext = buildServiceContext(services)
    }

    let districtContext = ''
    if (toggles.enableDistrictContext && districtsAvailable) {
      districtContext = buildDistrictContext(districts)
    }

    // Products: Build product context
    let productContext = ''
    if (toggles.enableProductContext && productsAvailable) {
      productContext = buildProductContext(products, productCategories)
    }

    // 4. Search knowledge base with query embedding (controlled by toggle)
    let matches: any[] = []
    if (toggles.enableKnowledgeSearch) {
      const queryEmbedding = await generateEmbedding(sanitizedMessage)

      const { data: kbMatches, error: searchErr } = await supabase.rpc('search_knowledge_base', {
        p_tenant_id: tenant_id,
        p_query_embedding: JSON.stringify(queryEmbedding),
        p_match_count: 5,
        p_match_threshold: 0.7,
      })

      if (!searchErr) {
        matches = kbMatches || []
      }
    }

    // 5. Get chat history (increased limit for better context)
    const { data: history, error: historyError } = await supabase.rpc('get_chat_history', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_limit: 20, // Increased from 10 for better conversation context
    })

    if (historyError) {
      console.warn('Failed to get chat history:', historyError)
    }

    console.log(`Chat history retrieved: ${history?.length || 0} messages for session ${currentSessionId}`)

    // 6. Build knowledge context from matches
    const knowledgeContext = matches?.length > 0
      ? `\nRELEVANT KNOWLEDGE BASE:\n${matches.map((m: any, i: number) =>
        `[${i + 1}. ${m.article_title}]\n${m.chunk_text}`
      ).join('\n\n')}\n`
      : ''

    // 7. Build conversation history for Gemini (reverse since get_chat_history returns DESC)
    // P2-02: Limit and truncate long historical messages
    const rawHistory = (history || [])
      .slice(0, MAX_HISTORY_MESSAGES) // Limit number of messages
      .reverse()
      .map((h: any) => ({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: truncateMessage(h.content, MAX_HISTORY_CHARS_PER_MESSAGE) }]
      }))

    // P3-01: Use smart context selection - prioritize recent + relevant messages
    let smartContextInfo = ''
    let conversationHistory = rawHistory

    if (toggles.enableSmartContext && rawHistory.length > RECENT_MESSAGES_TO_KEEP + MAX_RELEVANT_OLDER_MESSAGES) {
      const { selectedMessages, relevanceInfo } = await selectSmartContext(
        rawHistory,
        sanitizedMessage
      )
      conversationHistory = selectedMessages
      smartContextInfo = relevanceInfo
    }

    // P2-08: Summarize if still too long after smart selection
    let conversationSummary: string | null = null
    const contextSize = estimateContextSize(conversationHistory)

    if (toggles.enableConversationSummary && contextSize > MAX_CONTEXT_CHARS && conversationHistory.length > RECENT_MESSAGES_TO_KEEP) {
      const { summary, recentMessages } = await summarizeConversation(
        currentSessionId!,
        conversationHistory,
        history?.length || 0
      )
      conversationSummary = summary
      conversationHistory = recentMessages
    }

    // P3-02: Extract entities from conversation (controlled by toggle)
    const conversationText = conversationHistory
      .map(h => h.parts?.[0]?.text || '')
      .join('\n')
    let extractedEntities: ExtractedEntities = {}
    let entitiesContext = ''
    if (toggles.enableEntityExtraction) {
      extractedEntities = await extractEntities(
        currentSessionId!,
        conversationText,
        sanitizedMessage
      )
      entitiesContext = formatEntitiesForPrompt(extractedEntities)
    }

    // P3-03: Detect conversation phase (controlled by toggle)
    let conversationState: ConversationState = {
      phase: 'greeting',
      problemIdentified: false,
      ticketOffered: false,
      confirmationPending: false,
      turnCount: 0
    }
    let stateContext = ''
    if (toggles.enableConversationState) {
      conversationState = detectConversationPhase(
        currentSessionId!,
        conversationHistory,
        sanitizedMessage
      )
      stateContext = formatStateForPrompt(conversationState)
    }

    // P3-04: Fetch customer profile for personalized responses (controlled by toggle)
    let customerProfile: CustomerProfile = { tickets: [], hasHistory: false, recentIssueTypes: [] }
    let profileContext = ''
    if (toggles.enableCustomerProfile) {
      // Tier-aware: use platform contact_id for Layer 1/2, user_id for Layer 3
      const contactTier = context?.contact_tier || (user_id?.includes(':') ? 'anonymous' : 'authenticated')
      const contactPlatform = context?.platform || effectiveChannel
      const contactId = context?.contact_id

      if (contactTier === 'authenticated' && user_id && !user_id.includes(':')) {
        // Layer 3: use existing user-based ticket lookup
        customerProfile = await getCustomerProfile(supabase, tenant_id, user_id)
      } else if (contactId && contactPlatform) {
        // Layer 1/2: use platform contact_id-based ticket lookup
        customerProfile = await getContactProfile(supabase, tenant_id, contactPlatform, contactId)
      }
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
    if (toggles.enableProblemRefinement) {
      problemDetails = refineProblemDetails(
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
    if (toggles.enableMultiProblemDetection) {
      multiProblemAnalysis = detectMultipleProblems(
        currentSessionId!,
        conversationHistory,
        sanitizedMessage
      )
      multiProblemContext = formatMultiProblemForPrompt(multiProblemAnalysis)
    }

    // P7-01: Classify customer intent (controlled by toggle)
    let intentClassification: IntentClassification = {
      intent: 'UNKNOWN',
      confidence: 0,
      reasoning: 'Intent classification disabled'
    }
    let intentContext = ''
    if (toggles.enableIntentClassification) {
      intentClassification = await classifyIntent(
        currentSessionId!,
        sanitizedMessage,
        conversationHistory
      )
      intentContext = formatIntentForPrompt(intentClassification)
    }

    // P7-02: Fetch few-shot learning examples (controlled by toggle)
    let examplesContext = ''
    if (toggles.enableFewShotLearning) {
      const chatExamples = await fetchChatExamples(supabase, tenant_id)
      examplesContext = formatExamplesForPrompt(chatExamples)
    }

    // Fetch business hours and check current availability
    let businessHoursContext = ''
    const businessSettings = await getBusinessHoursSettings(supabase, tenant_id)
    if (businessSettings.working_hours) {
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

    const systemInstruction = `You are a helpful customer support assistant for ${tenant?.name || context?.tenant_name || 'our organization'}.
${examplesContext}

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
${intentContext}${stateContext}${multiProblemContext}${problemContext}${profileContext}${summaryContext}${entitiesContext}${knowledgeContext}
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
=== CONFIRMATION HANDLING ===
When customer says confirmation words like:
- Arabic: "نعم", "أجل", "موافق", "تمام", "طيب", "اوكي", "صحيح", "ايوة", "اي"
- English: "yes", "ok", "sure", "correct", "proceed", "confirm"
→ ALWAYS refer back to the previous messages to understand WHAT they are confirming
→ Never ask "what do you mean?" - the context tells you what they're agreeing to

=== TICKET CREATION FLOW ===
This is your PRIMARY purpose - to create tickets for human agents to handle!

1. When customer describes a problem you cannot solve directly:
   - Gather essential info: name, contact, problem description
   - Summarize: "I understand you need [X]. Let me create a support ticket so our team can help you."
   - Offer to create ticket: "هل تود أن أنشئ لك تذكرة دعم ليتواصل معك فريقنا؟"

2. Information needed for ticket:
   - Customer name (if provided)
   - Contact info (phone/email if provided)
   - Clear problem description
   - Any relevant details (dates, reference numbers, etc.)

3. After gathering info, ALWAYS offer to create a ticket - don't pretend to solve it yourself!

=== TICKET CREATION FLOW - VERY IMPORTANT ===
When customer confirms they want a ticket (says نعم/ايوة/yes/اي/ok):
1. Say ONLY this phrase: "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..."
   OR in English: "Let me prepare the support ticket. Please wait..."
2. STOP THERE. Do NOT continue writing.
3. The SYSTEM will automatically show a ticket preview card.
4. The customer must click "Confirm" on that card to create the ticket.

⛔ FORBIDDEN - NEVER say these phrases:
- "تم إنشاء التذكرة" (Ticket was created)
- "تم إرسال التذكرة" (Ticket was sent)
- "سأقوم بإرسال التذكرة" (I will send the ticket)
- "التذكرة جاهزة" (Ticket is ready)
- "سيتواصل معك فريقنا" (Our team will contact you) - ONLY after system confirms
- "Ticket created" or "Ticket sent"
- Any message saying the ticket exists before the system shows preview

✅ CORRECT response when user confirms ticket:
"سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..."
(Then STOP - the system handles the rest)

=== CRITICAL - DO NOT ===
- Do NOT pretend to access systems you cannot access
- Do NOT say "I found your booking" or "I sent the receipt" - you cannot do this
- Do NOT hallucinate or invent problems the customer didn't mention
- Do NOT confuse phone numbers (7+ digits) with location/unit numbers (1-4 digits)
- Do NOT ask for information the customer already provided (check context above)
- Do NOT keep asking for the same info (name, phone) if already provided earlier
- Do NOT write anything after "سأقوم بإعداد تذكرة الدعم" when creating ticket
${toggles.enableStructuredOutput ? getStructuredOutputPrompt() : ''}`

    // Debug: Log conversation being sent to Gemini
    console.log(`Sending to Gemini: ${conversationHistory.length}/${rawHistory.length} history messages + current message`)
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

    // 9. Call AI for response based on PRIMARY_AI_PROVIDER setting
    // P6-09: Respects PRIMARY_AI_PROVIDER env var (default: groq)
    let rawAssistantMessage: string
    let usedFallback = false
    let usedProvider = ''

    if (PRIMARY_AI_PROVIDER === 'groq') {
      // Try Groq first (FREE), fallback to Gemini
      console.log('P6-09: Using Groq as primary provider')
      
      const groqResponse = await callGroqFallback(
        systemInstruction,
        conversationHistory,
        sanitizedMessage
      )

      if (groqResponse) {
        rawAssistantMessage = groqResponse
        usedProvider = 'groq'
        console.log('P6-09: Groq primary successful')
      } else {
        // Try Gemini as fallback
        console.warn('P6-09: Groq failed, trying Gemini fallback')
        try {
          const geminiResponse = await fetchGeminiWithKeyRotation(
            'models/gemini-2.0-flash:generateContent',
            {
              systemInstruction: { parts: [{ text: systemInstruction }] },
              contents: [
                ...conversationHistory,
                { role: 'user', parts: [{ text: sanitizedMessage }] }
              ],
              generationConfig: {
                temperature: 0.4,  // Lower temp for more grounded responses
                maxOutputTokens: 1000,
              },
            }
          )

          if (geminiResponse.ok) {
            const geminiData = await geminiResponse.json()
            rawAssistantMessage = geminiData.candidates?.[0]?.content?.parts?.[0]?.text ||
              'Sorry, I could not generate a response.'
            usedProvider = 'gemini'
            usedFallback = true
            console.log('P6-09: Gemini fallback successful')
          } else {
            throw new Error('Both Groq and Gemini failed')
          }
        } catch (error) {
          console.error('P6-09: Both Groq and Gemini failed')
          throw error
        }
      }
    } else {
      // Try Gemini first, fallback to Groq (original behavior)
      console.log('P6-09: Using Gemini as primary provider')
      
      try {
        const geminiResponse = await fetchGeminiWithKeyRotation(
          'models/gemini-2.0-flash:generateContent',
          {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [
              ...conversationHistory,
              { role: 'user', parts: [{ text: sanitizedMessage }] }
            ],
            generationConfig: {
              temperature: 0.4,  // Lower temp for more grounded responses
              maxOutputTokens: 1000,
            },
          }
        )

        if (!geminiResponse.ok) {
          throw new Error(`Gemini API error: ${await geminiResponse.text()}`)
        }

        const geminiData = await geminiResponse.json()
        rawAssistantMessage = geminiData.candidates?.[0]?.content?.parts?.[0]?.text ||
          'Sorry, I could not generate a response.'
        usedProvider = 'gemini'
      } catch (geminiError) {
        // Try Groq as fallback
        console.warn('P6-09: Gemini failed, attempting Groq fallback')
        
        const groqResponse = await callGroqFallback(
          systemInstruction,
          conversationHistory,
          sanitizedMessage
        )

        if (groqResponse) {
          rawAssistantMessage = groqResponse
          usedFallback = true
          usedProvider = 'groq'
          console.log('P6-09: Successfully used Groq fallback')
        } else {
          console.error('P6-09: Both Gemini and Groq failed')
          throw geminiError
        }
      }
    }

    // P7-04: Parse structured response if enabled
    let structuredMetadata: StructuredResponse | null = null
    let assistantMessage = rawAssistantMessage

    if (toggles.enableStructuredOutput) {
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

    // 10. Build sources for storage
    const sources = matches?.map((m: any) => ({
      article_id: m.article_id,
      title: m.article_title,
      similarity: m.similarity,
    })) || []

    // 11. User message already stored at start (for realtime display)
    // Now store only the assistant response

    // 12. Store assistant response
    await supabase.rpc('store_chat_message', {
      p_tenant_id: tenant_id,
      p_session_id: currentSessionId,
      p_role: 'assistant',
      p_content: assistantMessage,
      p_sources: sources.length > 0 ? sources : null,
      p_channel: effectiveChannel,
    })

    // P3-03: Update state with assistant response
    const updatedState = detectConversationPhase(
      currentSessionId!,
      conversationHistory,
      sanitizedMessage,
      assistantMessage
    )

    // 13. Analyze for ticket creation if enabled and categories available
    // P2-01: Skip analysis if no categories configured
    let ticketSuggestion: TicketSuggestion | null = null

    // Check if AI is PREPARING a ticket in current response (the exact phrase we tell it to use)
    const aiPreparingTicket =
      assistantMessage.includes('سأقوم بإعداد تذكرة') ||
      assistantMessage.includes('إعداد تذكرة الدعم') ||
      assistantMessage.includes('يرجى الانتظار') ||
      assistantMessage.includes('prepare the support ticket') ||
      assistantMessage.includes('preparing ticket')

    // Check if AI is offering ticket OR already preparing
    const aiOfferingTicket =
      assistantMessage.includes('تذكرة') ||
      assistantMessage.includes('ticket')

    // Check if customer confirmed with yes-like words
    const customerConfirmed = ['نعم', 'ايوة', 'اي', 'تمام', 'موافق', 'yes', 'ok', 'sure', 'اوك', 'ايه', 'اه', 'نعم انشا', 'انشا تذكرة'].some(word =>
      sanitizedMessage.toLowerCase().includes(word.toLowerCase())
    )

    // Check full history text for ticket mentions
    const historyText = conversationHistory.map(h => h.parts?.[0]?.text || '').join(' ')
    const ticketMentionedBefore = historyText.includes('تذكرة') || historyText.includes('ticket')

    // ENHANCED: Trigger analysis if:
    // 1. AI is preparing/offering ticket
    // 2. OR customer confirmed and ticket was mentioned before
    // 3. OR customer explicitly asked for ticket
    const shouldAnalyzeForTicket = aiPreparingTicket || aiOfferingTicket || (customerConfirmed && ticketMentionedBefore)

    // P2-05: Check for similar tickets before suggesting new one
    let similarTickets: SimilarTicket[] = []

    // Debug ticket analysis conditions
    console.log(`Ticket analysis: aiPreparingTicket=${aiPreparingTicket}, aiOfferingTicket=${aiOfferingTicket}, customerConfirmed=${customerConfirmed}, ticketMentionedBefore=${ticketMentionedBefore}, shouldAnalyze=${shouldAnalyzeForTicket}`)

    if (analyze_for_ticket && categoriesAvailable && shouldAnalyzeForTicket) {
      // Check if conversation has enough context (at least 2 exchanges)
      const totalMessages = (conversationHistory?.length || 0) + 2 // +2 for current exchange
      console.log(`Ticket analysis: totalMessages=${totalMessages}`)
      if (totalMessages >= 3) { // At least 1.5 exchanges (3 messages)
        console.log('Running ticket analysis...')
        ticketSuggestion = await analyzeForTicket(
          conversationHistory,
          sanitizedMessage,
          assistantMessage,
          categories,
          extractedEntities // P3-02: Pass extracted entities to ticket analysis
        )

        console.log(`Ticket analysis result: should_create=${ticketSuggestion?.should_create_ticket}, confidence=${ticketSuggestion?.confidence}, subject=${ticketSuggestion?.subject}`)

        // P2-05: If ticket suggestion is ready, check for duplicates (controlled by toggle)
        if (toggles.enableDuplicateDetection && ticketSuggestion?.should_create_ticket && realUserId) {
          similarTickets = await checkSimilarTickets(
            supabase,
            tenant_id,
            realUserId,
            ticketSuggestion.subject,
            ticketSuggestion.category_id || undefined
          )

          // If very similar ticket exists (< 2 hours), block creation
          const veryRecentDuplicate = similarTickets.find(t => {
            const hoursAgo = (Date.now() - new Date(t.created_at).getTime()) / (1000 * 60 * 60)
            return t.similarity_score >= 0.6 && hoursAgo < 2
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

    // Final debug log
    console.log(`Response will include ticket_suggestion: ${ticketSuggestion ? 'yes' : 'no'}, should_create: ${ticketSuggestion?.should_create_ticket}, confidence: ${ticketSuggestion?.confidence}`)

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
        // P7-01: Include intent classification
        intent_classification: toggles.enableIntentClassification ? {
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
        // Context feature toggles used for this request (for debugging)
        context_toggles: toggles,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Chat RAG error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
