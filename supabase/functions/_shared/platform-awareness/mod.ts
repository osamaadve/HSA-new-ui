/**
 * Platform Awareness Module
 * Central export point for all platform-aware AI chat utilities
 * 
 * @module platform-awareness
 * @version 1.0.0
 * 
 * Usage:
 * ```typescript
 * import { 
 *   ChannelType, 
 *   getChannelConfig,
 *   createWhatsAppContext,
 *   buildFullSystemPrompt,
 *   formatResponseForChannel 
 * } from '../_shared/platform-awareness/mod.ts'
 * ```
 */

// ============================================================
// CHANNEL TYPES & CONFIGURATION
// ============================================================

export {
  // Types
  type ChannelType,
  type ChannelCategory,
  type AuthStatus,
  type ResponseStyle,
  type EmojiFrequency,
  type ChannelFeatures,
  type ChannelCharacteristics,
  
  // Configuration
  CHANNEL_CONFIG,
  
  // Helper functions
  getChannelConfig,
  isInternalChannel,
  isSocialMediaChannel,
  getMaxMessageLength,
  getChannelsByCategory,
  getChannelDisplayName,
  channelSupportsFeature,
  isValidChannelType,
  getSessionTimeout
} from '../channel-types.ts'

// ============================================================
// AI CONTEXT
// ============================================================

export {
  // Types
  type CustomerInfo,
  type RecentTicket,
  type BaseAIContext,
  type WebContext,
  type WhatsAppContext,
  type MessengerContext,
  type InstagramContext,
  type TelegramContext,
  type TikTokContext,
  type AIContext,
  
  // Context builders
  createBaseContext,
  createWebContext,
  createWhatsAppContext,
  createMessengerContext,
  createInstagramContext,
  createTelegramContext,
  createTikTokContext,
  
  // Type guards
  isWebContext,
  isWhatsAppContext,
  isMessengerContext,
  isInstagramContext,
  isTelegramContext,
  isTikTokContext,
  
  // Utilities
  getCustomerIdentifier,
  getContactId,
  isSocialMediaContext,
  getContextDisplayName
} from '../ai-context.ts'

// ============================================================
// PROMPT BUILDER
// ============================================================

export {
  // Types
  type AdditionalContext,
  
  // Prompt builders
  buildPlatformPromptSection,
  buildFullSystemPrompt,
  buildMinimalPrompt,
  getDefaultGreeting
} from '../prompt-builder.ts'

// ============================================================
// RESPONSE FORMATTER
// ============================================================

export {
  // Types
  type FormattedResponse,
  type FormatterOptions,
  
  // Markdown handling
  stripMarkdown,
  convertMarkdownToTelegram,
  
  // Message splitting
  splitMessage,
  smartSplitMessage,
  
  // Emoji handling
  stripEmojis,
  addContextualEmoji,
  
  // Main formatter
  formatResponseForChannel,
  formatErrorForChannel,
  truncateForChannel,
  fitsChannelLimit,
  getRecommendedLength
} from '../response-formatter.ts'
