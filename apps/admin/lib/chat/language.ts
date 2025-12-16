/**
 * Language Detection
 * 
 * Detect and manage user language preferences
 */

export type SupportedLanguage = 'ar' | 'en' | 'auto'

interface LanguageDetectionResult {
  language: SupportedLanguage
  confidence: number
  isRTL: boolean
}

// Arabic Unicode ranges
const ARABIC_RANGE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/

// Common Arabic words
const ARABIC_WORDS = [
  'مرحبا', 'أريد', 'كيف', 'أين', 'لماذا', 'متى', 'ما',
  'شكرا', 'من فضلك', 'مساعدة', 'مشكلة', 'تذكرة', 'طلب',
]

// Common English words
const ENGLISH_WORDS = [
  'hello', 'hi', 'help', 'please', 'thank', 'want', 'need',
  'how', 'what', 'when', 'where', 'why', 'problem', 'issue',
]

/**
 * Detect language from text
 */
export function detectLanguage(text: string): LanguageDetectionResult {
  if (!text || text.trim().length === 0) {
    return { language: 'ar', confidence: 0, isRTL: true }
  }

  const cleanText = text.toLowerCase().trim()
  
  // Count Arabic characters
  const arabicMatches = text.match(ARABIC_RANGE) || []
  const arabicRatio = arabicMatches.length / text.replace(/\s/g, '').length

  // Check for Arabic words
  const arabicWordCount = ARABIC_WORDS.filter(w => 
    cleanText.includes(w)
  ).length

  // Check for English words
  const englishWordCount = ENGLISH_WORDS.filter(w => 
    cleanText.includes(w)
  ).length

  // Determine language
  let language: SupportedLanguage
  let confidence: number

  if (arabicRatio > 0.3 || arabicWordCount > englishWordCount) {
    language = 'ar'
    confidence = Math.min(1, arabicRatio + (arabicWordCount * 0.1))
  } else if (englishWordCount > 0 || arabicRatio < 0.1) {
    language = 'en'
    confidence = Math.min(1, 1 - arabicRatio + (englishWordCount * 0.1))
  } else {
    language = 'ar' // Default to Arabic
    confidence = 0.5
  }

  return {
    language,
    confidence: Math.round(confidence * 100) / 100,
    isRTL: language === 'ar',
  }
}

/**
 * Get language instruction for AI prompt
 */
export function getLanguageInstruction(language: SupportedLanguage): string {
  switch (language) {
    case 'ar':
      return 'أجب باللغة العربية فقط. استخدم لغة رسمية ومهذبة.'
    case 'en':
      return 'Respond in English only. Use professional and polite language.'
    default:
      return 'Respond in the same language as the user\'s message.'
  }
}

/**
 * Detect language from session messages
 */
export function detectSessionLanguage(
  messages: { content: string; role: string }[]
): SupportedLanguage {
  // Only analyze user messages
  const userMessages = messages
    .filter(m => m.role === 'user')
    .map(m => m.content)
    .join(' ')

  if (!userMessages) return 'ar'

  const result = detectLanguage(userMessages)
  return result.language
}

/**
 * Get CSS direction for language
 */
export function getTextDirection(language: SupportedLanguage): 'rtl' | 'ltr' {
  return language === 'ar' ? 'rtl' : 'ltr'
}

/**
 * Format text direction inline style
 */
export function getDirectionStyle(language: SupportedLanguage): React.CSSProperties {
  return {
    direction: getTextDirection(language),
    textAlign: language === 'ar' ? 'right' : 'left',
  }
}
