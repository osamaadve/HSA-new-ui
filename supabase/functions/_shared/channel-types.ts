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
// DB OVERRIDE SUPPORT
// ============================================================

/**
 * Subset of DB ChannelSettings that can override platform defaults.
 * All fields are optional — only provided fields override the defaults.
 */
export interface ChannelConfigOverrides {
  maxMessageLength?: number
  supportsRichText?: boolean
  supportsMarkdown?: boolean
  supportsMedia?: boolean
  supportsButtons?: boolean
  supportsQuickReplies?: boolean
  preferredResponseStyle?: ResponseStyle
  useEmojis?: boolean
  emojiFrequency?: EmojiFrequency
  sessionTimeoutMinutes?: number
  category?: ChannelCategory
  displayName?: string
  displayNameAr?: string
}

/**
 * Build overrides from DB ChannelSettings object (maps field names where they differ).
 * Returns only fields that are explicitly set in the DB config.
 */
export function buildOverridesFromDB(dbSettings: {
  maxMessageLength?: number
  supportsRichText?: boolean
  supportsMarkdown?: boolean
  supportsMedia?: boolean
  supportsButtons?: boolean
  supportsQuickReplies?: boolean
  responseStyle?: ResponseStyle
  useEmojis?: boolean
  emojiFrequency?: EmojiFrequency
  sessionTimeoutMinutes?: number
  category?: ChannelCategory
  displayName?: string
  displayNameAr?: string
}): ChannelConfigOverrides {
  const overrides: ChannelConfigOverrides = {}
  if (dbSettings.maxMessageLength != null) overrides.maxMessageLength = dbSettings.maxMessageLength
  if (dbSettings.supportsRichText != null) overrides.supportsRichText = dbSettings.supportsRichText
  if (dbSettings.supportsMarkdown != null) overrides.supportsMarkdown = dbSettings.supportsMarkdown
  if (dbSettings.supportsMedia != null) overrides.supportsMedia = dbSettings.supportsMedia
  if (dbSettings.supportsButtons != null) overrides.supportsButtons = dbSettings.supportsButtons
  if (dbSettings.supportsQuickReplies != null) overrides.supportsQuickReplies = dbSettings.supportsQuickReplies
  if (dbSettings.responseStyle != null) overrides.preferredResponseStyle = dbSettings.responseStyle
  if (dbSettings.useEmojis != null) overrides.useEmojis = dbSettings.useEmojis
  if (dbSettings.emojiFrequency != null) overrides.emojiFrequency = dbSettings.emojiFrequency
  if (dbSettings.sessionTimeoutMinutes != null) overrides.sessionTimeoutMinutes = dbSettings.sessionTimeoutMinutes
  if (dbSettings.category != null) overrides.category = dbSettings.category
  if (dbSettings.displayName != null) overrides.displayName = dbSettings.displayName
  if (dbSettings.displayNameAr != null) overrides.displayNameAr = dbSettings.displayNameAr
  return overrides
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

/**
 * Get channel configuration by type (platform defaults only)
 */
export function getChannelConfig(channel: ChannelType): ChannelCharacteristics {
  return CHANNEL_CONFIG[channel] || CHANNEL_CONFIG.web
}

/**
 * Get channel configuration with optional DB overrides merged on top of platform defaults.
 * DB values take precedence over hardcoded CHANNEL_CONFIG defaults.
 */
export function getChannelConfigWithOverrides(
  channel: ChannelType,
  overrides?: ChannelConfigOverrides
): ChannelCharacteristics {
  const base = getChannelConfig(channel)
  if (!overrides) return base
  return { ...base, ...overrides }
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
