/**
 * Platform-Aware Response Formatter
 * Formats AI responses according to platform constraints and preferences
 * 
 * @module response-formatter
 * @version 1.0.0
 */

import { 
  ChannelType, 
  getChannelConfig,
  getChannelConfigWithOverrides,
  EmojiFrequency,
  type ChannelConfigOverrides,
} from './channel-types.ts'

// ============================================================
// RESPONSE FORMATTING TYPES
// ============================================================

export interface FormattedResponse {
  text: string
  chunks?: string[]  // For platforms that need message splitting
  needsSplitting: boolean
  truncated: boolean
  originalLength: number
  formattedLength: number
}

export interface FormatterOptions {
  preserveFormatting?: boolean  // Keep markdown even if not supported
  forceEmojis?: boolean         // Add emojis even if not preferred
  stripEmojis?: boolean         // Remove all emojis
  maxChunks?: number            // Max number of message splits
}

// ============================================================
// MARKDOWN HANDLING
// ============================================================

/**
 * Strip markdown formatting from text
 */
export function stripMarkdown(text: string): string {
  return text
    // Bold: **text** or __text__
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    // Italic: *text* or _text_
    .replace(/\*(.+?)\*/g, '$1')
    .replace(/_(.+?)_/g, '$1')
    // Strikethrough: ~~text~~
    .replace(/~~(.+?)~~/g, '$1')
    // Inline code: `code`
    .replace(/`(.+?)`/g, '$1')
    // Code blocks: ```code```
    .replace(/```[\s\S]*?```/g, '')
    // Headers: # ## ### etc
    .replace(/^#{1,6}\s+/gm, '')
    // Links: [text](url)
    .replace(/\[(.+?)\]\(.+?\)/g, '$1')
    // Images: ![alt](url)
    .replace(/!\[.*?\]\(.+?\)/g, '')
    // Blockquotes: > text
    .replace(/^>\s+/gm, '')
    // Horizontal rules: --- or ***
    .replace(/^[-*]{3,}$/gm, '')
    // List items: - or * or 1.
    .replace(/^[\s]*[-*+]\s+/gm, '• ')
    .replace(/^[\s]*\d+\.\s+/gm, '')
}

/**
 * Convert markdown to platform-specific format (e.g., Telegram HTML)
 */
export function convertMarkdownToTelegram(text: string): string {
  return text
    // Bold: **text** → <b>text</b>
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    // Italic: *text* → <i>text</i>
    .replace(/\*(.+?)\*/g, '<i>$1</i>')
    // Code: `code` → <code>code</code>
    .replace(/`(.+?)`/g, '<code>$1</code>')
    // Links: [text](url) → <a href="url">text</a>
    .replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>')
}

// ============================================================
// MESSAGE SPLITTING
// ============================================================

/**
 * Split long message into chunks that fit platform limits
 */
export function splitMessage(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) {
    return [text]
  }
  
  const chunks: string[] = []
  const paragraphs = text.split(/\n\n+/)
  
  let currentChunk = ''
  
  for (const paragraph of paragraphs) {
    // Check if adding this paragraph exceeds limit
    const newLength = currentChunk.length + (currentChunk ? 2 : 0) + paragraph.length
    
    if (newLength <= maxLength) {
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph
    } else {
      // Save current chunk if not empty
      if (currentChunk) {
        chunks.push(currentChunk)
      }
      
      // Handle very long paragraphs
      if (paragraph.length > maxLength) {
        const sentences = paragraph.match(/[^.!?]+[.!?]+/g) || [paragraph]
        let sentenceChunk = ''
        
        for (const sentence of sentences) {
          if (sentenceChunk.length + sentence.length <= maxLength) {
            sentenceChunk += sentence
          } else {
            if (sentenceChunk) chunks.push(sentenceChunk.trim())
            
            // Handle very long sentences
            if (sentence.length > maxLength) {
              sentenceChunk = sentence.slice(0, maxLength - 3) + '...'
            } else {
              sentenceChunk = sentence
            }
          }
        }
        currentChunk = sentenceChunk
      } else {
        currentChunk = paragraph
      }
    }
  }
  
  // Don't forget the last chunk
  if (currentChunk) {
    chunks.push(currentChunk)
  }
  
  return chunks
}

/**
 * Smart split that preserves context between chunks
 */
export function smartSplitMessage(
  text: string, 
  maxLength: number, 
  maxChunks: number = 5
): string[] {
  const chunks = splitMessage(text, maxLength)
  
  if (chunks.length <= maxChunks) {
    return chunks
  }
  
  // Too many chunks - truncate with continuation message
  const truncatedChunks = chunks.slice(0, maxChunks - 1)
  const lastChunk = truncatedChunks[truncatedChunks.length - 1]
  
  // Add continuation indicator
  if (lastChunk.length + 50 < maxLength) {
    truncatedChunks[truncatedChunks.length - 1] = 
      lastChunk + '\n\n... للمزيد من المعلومات، يرجى إنشاء تذكرة دعم.'
  }
  
  return truncatedChunks
}

// ============================================================
// EMOJI HANDLING
// ============================================================

const EMOJI_PATTERNS = {
  all: /[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]/gu,
}

const CONTEXT_EMOJIS: Record<string, Record<EmojiFrequency, string>> = {
  greeting: { 
    none: '', 
    minimal: '👋', 
    moderate: '👋😊', 
    frequent: '👋😊✨' 
  },
  success: { 
    none: '', 
    minimal: '✅', 
    moderate: '✅👍', 
    frequent: '✅👍🎉' 
  },
  ticket: { 
    none: '', 
    minimal: '📝', 
    moderate: '📝✅', 
    frequent: '📝✅💪' 
  },
  thanks: { 
    none: '', 
    minimal: '🙏', 
    moderate: '🙏😊', 
    frequent: '🙏😊💖' 
  },
  waiting: { 
    none: '', 
    minimal: '⏳', 
    moderate: '⏳', 
    frequent: '⏳🤔' 
  },
  error: { 
    none: '', 
    minimal: '', 
    moderate: '😔', 
    frequent: '😔💔' 
  },
  info: { 
    none: '', 
    minimal: 'ℹ️', 
    moderate: 'ℹ️', 
    frequent: 'ℹ️📋' 
  },
  warning: { 
    none: '', 
    minimal: '⚠️', 
    moderate: '⚠️', 
    frequent: '⚠️❗' 
  }
}

/**
 * Strip all emojis from text
 */
export function stripEmojis(text: string): string {
  return text.replace(EMOJI_PATTERNS.all, '').replace(/\s{2,}/g, ' ').trim()
}

/**
 * Add contextual emoji to text based on channel preferences
 */
export function addContextualEmoji(
  text: string,
  channel: ChannelType,
  context: keyof typeof CONTEXT_EMOJIS
): string {
  const config = getChannelConfig(channel)
  
  if (!config.useEmojis || config.emojiFrequency === 'none') {
    return text
  }
  
  const emoji = CONTEXT_EMOJIS[context]?.[config.emojiFrequency] || ''
  
  if (!emoji) return text
  
  // Add emoji at start for greetings, end for others
  if (context === 'greeting') {
    return `${emoji} ${text}`
  }
  return `${text} ${emoji}`
}

// ============================================================
// MAIN FORMATTER
// ============================================================

/**
 * Format response for specific channel.
 * When channelOverrides is provided, DB ChannelSettings are merged on top of platform defaults.
 */
export function formatResponseForChannel(
  response: string,
  channel: ChannelType,
  options: FormatterOptions = {},
  channelOverrides?: ChannelConfigOverrides
): FormattedResponse {
  const config = getChannelConfigWithOverrides(channel, channelOverrides)
  const maxLength = config.maxMessageLength
  const originalLength = response.length
  
  let formattedText = response
  
  // Step 1: Handle markdown based on platform support
  if (!config.supportsRichText && !options.preserveFormatting) {
    if (config.supportsMarkdown && channel === 'telegram') {
      // Convert markdown to Telegram HTML
      formattedText = convertMarkdownToTelegram(formattedText)
    } else {
      // Strip markdown for platforms that don't support it
      formattedText = stripMarkdown(formattedText)
    }
  }
  
  // Step 2: Handle emojis
  if (options.stripEmojis || (!config.useEmojis && !options.forceEmojis)) {
    formattedText = stripEmojis(formattedText)
  }
  
  // Step 3: Clean up whitespace
  formattedText = formattedText
    .replace(/\n{3,}/g, '\n\n')  // Max 2 newlines
    .replace(/[ \t]+/g, ' ')      // Single spaces
    .trim()
  
  // Step 4: Check if splitting is needed
  if (formattedText.length <= maxLength) {
    return {
      text: formattedText,
      needsSplitting: false,
      truncated: false,
      originalLength,
      formattedLength: formattedText.length
    }
  }
  
  // Step 5: Split message for long content
  const chunks = smartSplitMessage(
    formattedText, 
    maxLength, 
    options.maxChunks || 5
  )
  
  return {
    text: chunks[0],
    chunks,
    needsSplitting: chunks.length > 1,
    truncated: formattedText.length > chunks.reduce((sum, c) => sum + c.length, 0),
    originalLength,
    formattedLength: chunks.reduce((sum, c) => sum + c.length, 0)
  }
}

/**
 * Format error message for specific channel
 */
export function formatErrorForChannel(
  errorType: 'ai_error' | 'rate_limit' | 'maintenance' | 'unknown',
  channel: ChannelType,
  customMessage?: string
): string {
  const config = getChannelConfig(channel)
  
  const errorMessages: Record<string, Record<string, string>> = {
    ai_error: {
      ar: 'عذراً، حدث خطأ. سيتواصل معك فريق الدعم قريباً.',
      en: 'Sorry, an error occurred. Our support team will contact you soon.'
    },
    rate_limit: {
      ar: 'الرجاء الانتظار قليلاً قبل إرسال رسالة أخرى.',
      en: 'Please wait a moment before sending another message.'
    },
    maintenance: {
      ar: 'النظام تحت الصيانة. نعود قريباً.',
      en: 'System is under maintenance. We will be back soon.'
    },
    unknown: {
      ar: 'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.',
      en: 'An unexpected error occurred. Please try again.'
    }
  }
  
  const message = customMessage || errorMessages[errorType]?.ar || errorMessages.unknown.ar
  
  // Add emoji for social media channels
  if (config.useEmojis && config.emojiFrequency !== 'none') {
    return addContextualEmoji(message, channel, 'error')
  }
  
  return message
}

/**
 * Truncate text to fit channel limit with ellipsis
 */
export function truncateForChannel(
  text: string,
  channel: ChannelType,
  suffix: string = '...'
): string {
  const config = getChannelConfig(channel)
  const maxLength = config.maxMessageLength
  
  if (text.length <= maxLength) {
    return text
  }
  
  return text.slice(0, maxLength - suffix.length) + suffix
}

/**
 * Check if text fits within channel limits
 */
export function fitsChannelLimit(text: string, channel: ChannelType): boolean {
  const config = getChannelConfig(channel)
  return text.length <= config.maxMessageLength
}

/**
 * Get recommended response length for channel
 */
export function getRecommendedLength(channel: ChannelType): {
  min: number
  optimal: number
  max: number
} {
  const config = getChannelConfig(channel)
  const max = config.maxMessageLength
  
  switch (config.preferredResponseStyle) {
    case 'concise':
      return { min: 50, optimal: Math.min(300, max), max }
    case 'detailed':
      return { min: 100, optimal: Math.min(1000, max), max }
    case 'adaptive':
    default:
      return { min: 50, optimal: Math.min(500, max), max }
  }
}
