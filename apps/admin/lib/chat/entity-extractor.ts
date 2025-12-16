/**
 * Entity Extractor
 * 
 * Detect and extract entities from chat messages
 */

export interface ExtractedEntities {
  ticketIds: string[]
  orderIds: string[]
  emails: string[]
  phoneNumbers: string[]
  urls: string[]
}

// Regex patterns
const PATTERNS = {
  // Ticket/order IDs: TKT-123, ORD-456, #12345
  ticketId: /(?:TKT|TICKET|تذكرة)[\s-]?(\d{4,8})/gi,
  orderId: /(?:ORD|ORDER|طلب)[\s-]?(\d{4,8})/gi,
  genericId: /#(\d{4,10})/g,

  // Email
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,

  // Phone numbers (Saudi/international format)
  phone: /(?:\+966|00966|0)?(?:5\d{8}|\d{9,10})/g,

  // URLs
  url: /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi,
}

/**
 * Extract all entities from text
 */
export function extractEntities(text: string): ExtractedEntities {
  const entities: ExtractedEntities = {
    ticketIds: [],
    orderIds: [],
    emails: [],
    phoneNumbers: [],
    urls: [],
  }

  if (!text) return entities

  // Extract ticket IDs
  const ticketMatches = text.match(PATTERNS.ticketId)
  if (ticketMatches) {
    entities.ticketIds = Array.from(new Set(ticketMatches.map(m => 
      m.replace(/[^\d]/g, '')
    )))
  }

  // Extract order IDs
  const orderMatches = text.match(PATTERNS.orderId)
  if (orderMatches) {
    entities.orderIds = Array.from(new Set(orderMatches.map(m => 
      m.replace(/[^\d]/g, '')
    )))
  }

  // Extract generic IDs (could be either)
  const genericMatches = text.match(PATTERNS.genericId)
  if (genericMatches) {
    entities.ticketIds = [
      ...entities.ticketIds,
      ...genericMatches.map(m => m.replace('#', ''))
    ]
    entities.ticketIds = Array.from(new Set(entities.ticketIds))
  }

  // Extract emails
  const emailMatches = text.match(PATTERNS.email)
  if (emailMatches) {
    entities.emails = Array.from(new Set(emailMatches.map(e => e.toLowerCase())))
  }

  // Extract phone numbers
  const phoneMatches = text.match(PATTERNS.phone)
  if (phoneMatches) {
    entities.phoneNumbers = Array.from(new Set(
      phoneMatches.map(p => normalizePhoneNumber(p))
    ))
  }

  // Extract URLs
  const urlMatches = text.match(PATTERNS.url)
  if (urlMatches) {
    entities.urls = Array.from(new Set(urlMatches))
  }

  return entities
}

/**
 * Normalize Saudi phone number format
 */
function normalizePhoneNumber(phone: string): string {
  // Remove non-digits
  let digits = phone.replace(/\D/g, '')

  // Handle Saudi format
  if (digits.startsWith('966')) {
    digits = '0' + digits.slice(3)
  } else if (digits.startsWith('00966')) {
    digits = '0' + digits.slice(5)
  } else if (!digits.startsWith('0') && digits.length === 9) {
    digits = '0' + digits
  }

  return digits
}

/**
 * Extract entities from multiple messages
 */
export function extractEntitiesFromMessages(
  messages: { content: string }[]
): ExtractedEntities {
  const combined: ExtractedEntities = {
    ticketIds: [],
    orderIds: [],
    emails: [],
    phoneNumbers: [],
    urls: [],
  }

  for (const msg of messages) {
    const entities = extractEntities(msg.content)
    combined.ticketIds.push(...entities.ticketIds)
    combined.orderIds.push(...entities.orderIds)
    combined.emails.push(...entities.emails)
    combined.phoneNumbers.push(...entities.phoneNumbers)
    combined.urls.push(...entities.urls)
  }

  // Deduplicate
  return {
    ticketIds: Array.from(new Set(combined.ticketIds)),
    orderIds: Array.from(new Set(combined.orderIds)),
    emails: Array.from(new Set(combined.emails)),
    phoneNumbers: Array.from(new Set(combined.phoneNumbers)),
    urls: Array.from(new Set(combined.urls)),
  }
}

/**
 * Check if text contains any entities
 */
export function hasEntities(text: string): boolean {
  const entities = extractEntities(text)
  return (
    entities.ticketIds.length > 0 ||
    entities.orderIds.length > 0 ||
    entities.emails.length > 0 ||
    entities.phoneNumbers.length > 0
  )
}
