/**
 * Unified Channel Type System
 * Single source of truth for all platform configurations
 * 
 * @module channel-types
 * @version 1.0.0
 */

// ============================================================
// CHANNEL DEFINITIONS
// ============================================================

export type ChannelType = 
  | 'web'        // Internal admin/customer portal
  | 'whatsapp'   // WhatsApp Business API
  | 'messenger'  // Facebook Messenger
  | 'instagram'  // Instagram DM
  | 'telegram'   // Telegram Bot
  | 'tiktok'     // TikTok Business

export type ChannelCategory = 'internal' | 'social_media'

export type AuthStatus = 
  | 'authenticated'
  | 'unauthenticated' 
  | 'pending_verification'
  | 'guest'

export type ResponseStyle = 'concise' | 'detailed' | 'adaptive'

export type EmojiFrequency = 'none' | 'minimal' | 'moderate' | 'frequent'

// ============================================================
// CHANNEL CHARACTERISTICS
// ============================================================

export interface ChannelFeatures {
  humanAgentTag?: boolean      // Extended messaging window (Instagram/Messenger)
  privateReplies?: boolean     // Reply to comments privately (Instagram/Messenger)
  storyMentions?: boolean      // Handle story mentions (Instagram)
  postbackButtons?: boolean    // Interactive buttons (Messenger/Telegram)
  inlineKeyboards?: boolean    // Inline keyboards (Telegram)
  commands?: boolean           // Bot commands (Telegram)
  commentReplies?: boolean     // Reply to video comments (TikTok)
  voiceMessages?: boolean      // Voice message support
  reactions?: boolean          // Message reactions
}

export interface ChannelCharacteristics {
  type: ChannelType
  category: ChannelCategory
  displayName: string
  displayNameAr: string
  
  // Message constraints
  maxMessageLength: number
  supportsRichText: boolean
  supportsMarkdown: boolean
  supportsMedia: boolean
  supportsButtons: boolean
  supportsQuickReplies: boolean
  
  // Response formatting
  preferredResponseStyle: ResponseStyle
  useEmojis: boolean
  emojiFrequency: EmojiFrequency
  
  // Timing
  typingIndicatorSupported: boolean
  readReceiptsSupported: boolean
  sessionTimeoutMinutes: number
  
  // Platform-specific features
  features: ChannelFeatures
}

// ============================================================
// CHANNEL CONFIGURATIONS (Default Settings)
// ============================================================

export const CHANNEL_CONFIG: Record<ChannelType, ChannelCharacteristics> = {
  web: {
    type: 'web',
    category: 'internal',
    displayName: 'Web Portal',
    displayNameAr: 'البوابة الإلكترونية',
    maxMessageLength: 10000,
    supportsRichText: true,
    supportsMarkdown: true,
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: true,
    preferredResponseStyle: 'detailed',
    useEmojis: false,
    emojiFrequency: 'none',
    typingIndicatorSupported: true,
    readReceiptsSupported: true,
    sessionTimeoutMinutes: 60,
    features: {
      reactions: true
    }
  },
  
  whatsapp: {
    type: 'whatsapp',
    category: 'social_media',
    displayName: 'WhatsApp',
    displayNameAr: 'واتساب',
    maxMessageLength: 4096,
    supportsRichText: false,
    supportsMarkdown: false,
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: true,
    preferredResponseStyle: 'concise',
    useEmojis: true,
    emojiFrequency: 'minimal',
    typingIndicatorSupported: false,
    readReceiptsSupported: true,
    sessionTimeoutMinutes: 30,
    features: {
      voiceMessages: true,
      reactions: true
    }
  },
  
  messenger: {
    type: 'messenger',
    category: 'social_media',
    displayName: 'Messenger',
    displayNameAr: 'ماسنجر',
    maxMessageLength: 2000,
    supportsRichText: false,
    supportsMarkdown: false,
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: true,
    preferredResponseStyle: 'concise',
    useEmojis: true,
    emojiFrequency: 'moderate',
    typingIndicatorSupported: true,
    readReceiptsSupported: true,
    sessionTimeoutMinutes: 30,
    features: {
      humanAgentTag: true,
      postbackButtons: true,
      privateReplies: true,
      reactions: true
    }
  },
  
  instagram: {
    type: 'instagram',
    category: 'social_media',
    displayName: 'Instagram',
    displayNameAr: 'انستقرام',
    maxMessageLength: 1000,
    supportsRichText: false,
    supportsMarkdown: false,
    supportsMedia: true,
    supportsButtons: false,
    supportsQuickReplies: true,
    preferredResponseStyle: 'concise',
    useEmojis: true,
    emojiFrequency: 'frequent',
    typingIndicatorSupported: true,
    readReceiptsSupported: true,
    sessionTimeoutMinutes: 30,
    features: {
      humanAgentTag: true,
      privateReplies: true,
      storyMentions: true,
      reactions: true
    }
  },
  
  telegram: {
    type: 'telegram',
    category: 'social_media',
    displayName: 'Telegram',
    displayNameAr: 'تيليجرام',
    maxMessageLength: 4096,
    supportsRichText: true,
    supportsMarkdown: true,
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: false,
    preferredResponseStyle: 'adaptive',
    useEmojis: true,
    emojiFrequency: 'minimal',
    typingIndicatorSupported: true,
    readReceiptsSupported: false,
    sessionTimeoutMinutes: 30,
    features: {
      inlineKeyboards: true,
      commands: true,
      postbackButtons: true,
      reactions: true
    }
  },
  
  tiktok: {
    type: 'tiktok',
    category: 'social_media',
    displayName: 'TikTok',
    displayNameAr: 'تيك توك',
    maxMessageLength: 500,
    supportsRichText: false,
    supportsMarkdown: false,
    supportsMedia: false,
    supportsButtons: false,
    supportsQuickReplies: false,
    preferredResponseStyle: 'concise',
    useEmojis: true,
    emojiFrequency: 'frequent',
    typingIndicatorSupported: false,
    readReceiptsSupported: false,
    sessionTimeoutMinutes: 30,
    features: {
      commentReplies: true
    }
  }
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Get channel configuration by type
 */
export function getChannelConfig(channel: ChannelType): ChannelCharacteristics {
  return CHANNEL_CONFIG[channel] || CHANNEL_CONFIG.web
}

/**
 * Check if channel is internal (web portal)
 */
export function isInternalChannel(channel: ChannelType): boolean {
  return CHANNEL_CONFIG[channel]?.category === 'internal'
}

/**
 * Check if channel is social media platform
 */
export function isSocialMediaChannel(channel: ChannelType): boolean {
  return CHANNEL_CONFIG[channel]?.category === 'social_media'
}

/**
 * Get maximum message length for channel
 */
export function getMaxMessageLength(channel: ChannelType): number {
  return CHANNEL_CONFIG[channel]?.maxMessageLength || 4096
}

/**
 * Get all channels of a specific category
 */
export function getChannelsByCategory(category: ChannelCategory): ChannelType[] {
  return (Object.keys(CHANNEL_CONFIG) as ChannelType[])
    .filter(channel => CHANNEL_CONFIG[channel].category === category)
}

/**
 * Get channel display name (localized)
 */
export function getChannelDisplayName(channel: ChannelType, locale: 'en' | 'ar' = 'en'): string {
  const config = CHANNEL_CONFIG[channel]
  return locale === 'ar' ? config?.displayNameAr : config?.displayName
}

/**
 * Check if channel supports a specific feature
 */
export function channelSupportsFeature(
  channel: ChannelType, 
  feature: keyof ChannelFeatures
): boolean {
  return CHANNEL_CONFIG[channel]?.features?.[feature] === true
}

/**
 * Validate if a string is a valid channel type
 */
export function isValidChannelType(value: string): value is ChannelType {
  return value in CHANNEL_CONFIG
}

/**
 * Get default session timeout for channel
 */
export function getSessionTimeout(channel: ChannelType): number {
  return CHANNEL_CONFIG[channel]?.sessionTimeoutMinutes || 30
}
