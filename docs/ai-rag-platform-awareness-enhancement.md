# AI RAG Platform Awareness Enhancement Guide

## Overview

This document provides comprehensive guidance for implementing platform-aware AI chat capabilities in the HSA multi-tenant ticketing system. It covers the separation of concerns between internal (web) and external (social media) channels, customization options, and best practices.

---

## Table of Contents

1. [Current Architecture](#current-architecture)
2. [Identified Gaps](#identified-gaps)
3. [Enhancement Specifications](#enhancement-specifications)
4. [Implementation Guide](#implementation-guide)
5. [Platform-Specific Customizations](#platform-specific-customizations)
6. [Separation of Concerns](#separation-of-concerns)
7. [Best Practices](#best-practices)
8. [Testing & Validation](#testing--validation)
9. [Migration Guide](#migration-guide)

---

## Current Architecture

### System Components

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐      │
│  │   Web    │  │ WhatsApp │  │Messenger │  │Instagram │  │ Telegram │      │
│  │  Admin   │  │   App    │  │   App    │  │   App    │  │   Bot    │      │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘      │
│       │             │             │             │             │             │
└───────┼─────────────┼─────────────┼─────────────┼─────────────┼─────────────┘
        │             │             │             │             │
        ▼             ▼             ▼             ▼             ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              API LAYER                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────┐    ┌─────────────────────────────────────────────┐   │
│  │  /api/chat/rag   │    │           Supabase Edge Functions           │   │
│  │  /api/chat/rag/  │    │  ┌──────────────┐  ┌──────────────┐        │   │
│  │     stream       │    │  │  whatsapp-   │  │  messenger-  │        │   │
│  │  (Next.js API)   │    │  │   webhook    │  │   webhook    │        │   │
│  └────────┬─────────┘    │  └──────────────┘  └──────────────┘        │   │
│           │              │  ┌──────────────┐  ┌──────────────┐        │   │
│           │              │  │  instagram-  │  │  telegram-   │        │   │
│           │              │  │   webhook    │  │   webhook    │        │   │
│           │              │  └──────────────┘  └──────────────┘        │   │
│           │              └───────────────────────┬─────────────────────┘   │
│           │                                      │                         │
└───────────┼──────────────────────────────────────┼─────────────────────────┘
            │                                      │
            ▼                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CENTRAL AI RAG SERVICE                               │
│                     supabase/functions/ai-chat-rag                          │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐       │
│  │   Intent    │  │   Entity    │  │  Knowledge  │  │   Ticket    │       │
│  │Classification│  │ Extraction  │  │   Search    │  │  Analysis   │       │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘       │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────┐       │
│  │                    System Prompt Builder                         │       │
│  │  (Platform-aware, Tenant-specific, Context-enriched)            │       │
│  └─────────────────────────────────────────────────────────────────┘       │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────┐       │
│  │                    AI Providers (Gemini/Groq)                    │       │
│  └─────────────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Current Data Flow

1. **Web (Internal)**: User → Next.js API → ai-chat-rag → Response
2. **Social Media (External)**: Platform → Webhook → ai-chat-rag → Platform Response

### Existing Platform Context

```typescript
// Current ChatRequest interface (ai-chat-rag/index.ts)
interface ChatRequest {
  message: string
  tenant_id: string
  session_id?: string
  user_id: string
  context?: {
    channel?: 'web' | 'whatsapp' | 'telegram'  // ⚠️ Missing: messenger, instagram, tiktok
    auth_status?: 'authenticated' | 'unauthenticated' | 'pending_verification'
    customer_name?: string
    customer_phone?: string
    is_new_session?: boolean
    greeting?: string
  }
  channel?: 'web' | 'whatsapp' | 'telegram'
}
```

---

## Identified Gaps

### 1. Incomplete Channel Type Definition
- **Issue**: Only `'web' | 'whatsapp' | 'telegram'` defined
- **Missing**: `'messenger'`, `'instagram'`, `'tiktok'`
- **Impact**: No type safety for all supported platforms

### 2. Limited Platform-Specific AI Behavior
- **Issue**: Only WhatsApp has dedicated prompt section
- **Missing**: Platform-specific adjustments for Messenger, Instagram, Telegram, TikTok
- **Impact**: AI responses not optimized for each platform's UX patterns

### 3. No Centralized Channel Configuration
- **Issue**: Channel config scattered across webhook files
- **Missing**: Single source of truth for platform characteristics
- **Impact**: Inconsistent behavior, difficult maintenance

### 4. Inconsistent Context Building
- **Issue**: Each webhook has its own `buildAIContext` function
- **Missing**: Shared interface with platform extensions
- **Impact**: Code duplication, potential inconsistencies

### 5. No Platform-Specific Response Formatting
- **Issue**: Same response format for all platforms
- **Missing**: Platform-aware message splitting, media handling
- **Impact**: Suboptimal user experience on constrained platforms

---

## Enhancement Specifications

### Phase 1: Unified Channel Type System

#### 1.1 Create Shared Types Module

**File**: `supabase/functions/_shared/channel-types.ts`

```typescript
/**
 * Unified Channel Type System
 * Single source of truth for all platform configurations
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

// ============================================================
// CHANNEL CHARACTERISTICS
// ============================================================

export interface ChannelCharacteristics {
  type: ChannelType
  category: ChannelCategory
  displayName: string
  displayNameAr: string
  
  // Message constraints
  maxMessageLength: number
  supportsRichText: boolean
  supportsMedia: boolean
  supportsButtons: boolean
  supportsQuickReplies: boolean
  
  // Response formatting
  preferredResponseStyle: 'concise' | 'detailed' | 'adaptive'
  useEmojis: boolean
  emojiFrequency: 'none' | 'minimal' | 'moderate' | 'frequent'
  
  // Timing
  typingIndicatorSupported: boolean
  readReceiptsSupported: boolean
  sessionTimeoutMinutes: number
  
  // Platform-specific features
  features: {
    humanAgentTag?: boolean      // Extended messaging window (Instagram/Messenger)
    privateReplies?: boolean     // Reply to comments privately (Instagram/Messenger)
    storyMentions?: boolean      // Handle story mentions (Instagram)
    postbackButtons?: boolean    // Interactive buttons (Messenger/Telegram)
    inlineKeyboards?: boolean    // Inline keyboards (Telegram)
    commands?: boolean           // Bot commands (Telegram)
    commentReplies?: boolean     // Reply to video comments (TikTok)
  }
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
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: true,
    preferredResponseStyle: 'detailed',
    useEmojis: false,
    emojiFrequency: 'none',
    typingIndicatorSupported: true,
    readReceiptsSupported: true,
    sessionTimeoutMinutes: 60,
    features: {}
  },
  
  whatsapp: {
    type: 'whatsapp',
    category: 'social_media',
    displayName: 'WhatsApp',
    displayNameAr: 'واتساب',
    maxMessageLength: 4096,
    supportsRichText: false,
    supportsMedia: true,
    supportsButtons: true,
    supportsQuickReplies: true,
    preferredResponseStyle: 'concise',
    useEmojis: true,
    emojiFrequency: 'minimal',
    typingIndicatorSupported: false,
    readReceiptsSupported: true,
    sessionTimeoutMinutes: 30,
    features: {}
  },
  
  messenger: {
    type: 'messenger',
    category: 'social_media',
    displayName: 'Messenger',
    displayNameAr: 'ماسنجر',
    maxMessageLength: 2000,
    supportsRichText: false,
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
      privateReplies: true
    }
  },
  
  instagram: {
    type: 'instagram',
    category: 'social_media',
    displayName: 'Instagram',
    displayNameAr: 'انستقرام',
    maxMessageLength: 1000,
    supportsRichText: false,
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
      storyMentions: true
    }
  },
  
  telegram: {
    type: 'telegram',
    category: 'social_media',
    displayName: 'Telegram',
    displayNameAr: 'تيليجرام',
    maxMessageLength: 4096,
    supportsRichText: true,  // Supports Markdown/HTML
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
      postbackButtons: true
    }
  },
  
  tiktok: {
    type: 'tiktok',
    category: 'social_media',
    displayName: 'TikTok',
    displayNameAr: 'تيك توك',
    maxMessageLength: 500,  // Comment reply limit
    supportsRichText: false,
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

export function getChannelConfig(channel: ChannelType): ChannelCharacteristics {
  return CHANNEL_CONFIG[channel] || CHANNEL_CONFIG.web
}

export function isInternalChannel(channel: ChannelType): boolean {
  return CHANNEL_CONFIG[channel]?.category === 'internal'
}

export function isSocialMediaChannel(channel: ChannelType): boolean {
  return CHANNEL_CONFIG[channel]?.category === 'social_media'
}

export function getMaxMessageLength(channel: ChannelType): number {
  return CHANNEL_CONFIG[channel]?.maxMessageLength || 4096
}
```

### Phase 2: Enhanced AI Context Interface

#### 2.1 Unified AI Context

**File**: `supabase/functions/_shared/ai-context.ts`

```typescript
import { ChannelType, AuthStatus, getChannelConfig } from './channel-types.ts'

// ============================================================
// BASE AI CONTEXT (Common to all platforms)
// ============================================================

export interface BaseAIContext {
  // Channel identification
  channel: ChannelType
  isInternal: boolean
  
  // Session info
  sessionId: string
  isNewSession: boolean
  sessionStartedAt?: string
  
  // Authentication
  authStatus: AuthStatus
  
  // Customer info (if available)
  customer?: {
    id?: string
    name?: string
    email?: string
    phone?: string
    preferredLanguage?: 'ar' | 'en'
  }
  
  // Conversation context
  messageCount: number
  lastActivityAt?: string
  
  // Tenant customization
  greeting?: string
  businessName?: string
}

// ============================================================
// PLATFORM-SPECIFIC EXTENSIONS
// ============================================================

export interface WebContext extends BaseAIContext {
  channel: 'web'
  userRole?: 'customer' | 'support_agent' | 'support_manager' | 'system_admin'
  currentTicketId?: string
  viewingKnowledgeBase?: boolean
}

export interface WhatsAppContext extends BaseAIContext {
  channel: 'whatsapp'
  phoneNumber: string
  rawChatId?: string  // For NOWEB @lid format
  contactId: string
  recentTickets?: Array<{
    ticketNumber: string
    subject: string
    status: string
  }>
}

export interface MessengerContext extends BaseAIContext {
  channel: 'messenger'
  psid: string  // Page-Scoped User ID
  pageId: string
  contactId: string
  sourceType?: 'dm' | 'comment' | 'postback'
}

export interface InstagramContext extends BaseAIContext {
  channel: 'instagram'
  igsid: string  // Instagram-Scoped User ID
  accountId: string
  contactId: string
  sourceType?: 'dm' | 'story_reply' | 'story_mention' | 'comment'
  useHumanAgentTag?: boolean  // For 7-day messaging window
}

export interface TelegramContext extends BaseAIContext {
  channel: 'telegram'
  chatId: string
  username?: string
  contactId: string
  sourceType?: 'message' | 'command' | 'callback_query'
}

export interface TikTokContext extends BaseAIContext {
  channel: 'tiktok'
  openId: string
  username?: string
  contactId: string
  sourceType?: 'comment' | 'dm'
  videoId?: string  // If responding to video comment
}

// ============================================================
// UNION TYPE
// ============================================================

export type AIContext = 
  | WebContext 
  | WhatsAppContext 
  | MessengerContext 
  | InstagramContext 
  | TelegramContext 
  | TikTokContext

// ============================================================
// CONTEXT BUILDER
// ============================================================

export function createBaseContext(
  channel: ChannelType,
  sessionId: string,
  authStatus: AuthStatus
): BaseAIContext {
  const config = getChannelConfig(channel)
  
  return {
    channel,
    isInternal: config.category === 'internal',
    sessionId,
    isNewSession: false,
    authStatus,
    messageCount: 0
  }
}
```

### Phase 3: Platform-Specific System Prompts

#### 3.1 Prompt Builder Module

**File**: `supabase/functions/_shared/prompt-builder.ts`

```typescript
import { ChannelType, getChannelConfig, ChannelCharacteristics } from './channel-types.ts'
import { AIContext } from './ai-context.ts'

// ============================================================
// PLATFORM PROMPT SECTIONS
// ============================================================

interface PlatformPromptSection {
  title: string
  titleAr: string
  guidelines: string[]
}

const PLATFORM_PROMPTS: Record<ChannelType, PlatformPromptSection> = {
  web: {
    title: 'WEB PORTAL GUIDELINES',
    titleAr: 'إرشادات البوابة الإلكترونية',
    guidelines: [
      'You are responding through the web admin/customer portal',
      'Users expect detailed, comprehensive responses',
      'You can use rich formatting (lists, headers, bold text)',
      'Reference related knowledge base articles when relevant',
      'Provide step-by-step instructions when explaining processes',
      'Users can see ticket history and status - reference when relevant',
      'Keep professional tone appropriate for business portal'
    ]
  },
  
  whatsapp: {
    title: 'WHATSAPP CHANNEL GUIDELINES',
    titleAr: 'إرشادات قناة واتساب',
    guidelines: [
      'You are responding via WhatsApp - users expect quick, mobile-friendly messages',
      'Keep responses CONCISE - max 2-3 short paragraphs',
      'Use occasional emojis for warmth (👋 ✅ 📝 🙏) but sparingly',
      'Avoid complex formatting - use simple text and line breaks',
      'Split long information into multiple messages if needed',
      'Phone numbers and quick voice notes are common - be accommodating',
      'Users may respond with voice messages - acknowledge politely',
      'Many users prefer Arabic - default to Arabic if they write in Arabic'
    ]
  },
  
  messenger: {
    title: 'MESSENGER CHANNEL GUIDELINES',
    titleAr: 'إرشادات قناة ماسنجر',
    guidelines: [
      'You are responding via Facebook Messenger',
      'Keep responses conversational and friendly',
      'Use emojis moderately - Messenger users expect casual tone',
      'Max message length is 2000 characters - be concise',
      'Quick replies and buttons may be available - suggest clear actions',
      'Users may come from Facebook page comments - welcome them warmly',
      'Be aware this is a public-facing brand channel',
      'Avoid overly formal language - be approachable'
    ]
  },
  
  instagram: {
    title: 'INSTAGRAM DM GUIDELINES',
    titleAr: 'إرشادات رسائل انستقرام',
    guidelines: [
      'You are responding via Instagram Direct Messages',
      'Keep messages SHORT - Instagram users prefer brief exchanges',
      'Max 1000 characters per message - be very concise',
      'Use emojis frequently - Instagram is visual and expressive 😊',
      'Users may mention you in stories - thank them warmly',
      'Be brand-conscious - Instagram is highly visible',
      'Younger demographic - keep tone friendly and modern',
      'Quick responses expected - avoid lengthy explanations',
      'If detailed help needed, offer to create a ticket for follow-up'
    ]
  },
  
  telegram: {
    title: 'TELEGRAM BOT GUIDELINES',
    titleAr: 'إرشادات بوت تيليجرام',
    guidelines: [
      'You are responding as a Telegram bot',
      'Telegram users are often tech-savvy - can handle detailed info',
      'Markdown formatting is supported - use **bold** and _italic_ when helpful',
      'Bot commands like /help may be available - reference if relevant',
      'Inline keyboards may appear - guide users on button options',
      'Keep professional but friendly tone',
      'Telegram supports long messages (4096 chars) but prefer concise',
      'Users expect bot-like efficiency with human-like helpfulness'
    ]
  },
  
  tiktok: {
    title: 'TIKTOK CHANNEL GUIDELINES',
    titleAr: 'إرشادات قناة تيك توك',
    guidelines: [
      'You are responding to TikTok interactions (comments/DMs)',
      'VERY SHORT responses only - max 500 characters for comments',
      'Use trendy emojis and casual language 🔥✨',
      'TikTok audience is young - be fun and engaging',
      'If responding to video comments, acknowledge the content',
      'Keep brand voice but match TikTok energy',
      'For complex issues, direct to other support channels',
      'Avoid corporate-speak - be authentic and relatable'
    ]
  }
}

// ============================================================
// PROMPT BUILDER FUNCTIONS
// ============================================================

export function buildPlatformPromptSection(
  channel: ChannelType,
  context: AIContext
): string {
  const config = getChannelConfig(channel)
  const prompts = PLATFORM_PROMPTS[channel]
  
  if (!prompts) return ''
  
  let section = `\n=== ${prompts.title} ===\n`
  section += `Channel: ${config.displayName} (${config.displayNameAr})\n`
  section += `Category: ${config.category === 'internal' ? 'Internal Portal' : 'Social Media'}\n\n`
  
  section += 'Guidelines:\n'
  prompts.guidelines.forEach((guideline, index) => {
    section += `${index + 1}. ${guideline}\n`
  })
  
  // Add response style directive
  section += `\nResponse Style: ${config.preferredResponseStyle.toUpperCase()}\n`
  
  if (config.useEmojis) {
    section += `Emoji Usage: ${config.emojiFrequency} (appropriate for this platform)\n`
  } else {
    section += `Emoji Usage: Avoid emojis - professional channel\n`
  }
  
  // Add character limit reminder
  section += `\n⚠️ Max Message Length: ${config.maxMessageLength} characters\n`
  
  // Add platform-specific auth context
  if (context.authStatus === 'unauthenticated' && config.category === 'social_media') {
    section += `
• UNAUTHENTICATED USER on ${config.displayName}
  - Gather basic info: name, issue description
  - After helping, gently offer account linking for faster service
  - Can create guest tickets
`
  }
  
  if (context.authStatus === 'authenticated' && context.customer?.name) {
    section += `
• AUTHENTICATED USER: ${context.customer.name}
  - Personalize responses using their name
  - Reference their ticket history when relevant
`
  }
  
  return section
}

export function buildFullSystemPrompt(
  tenantName: string,
  channel: ChannelType,
  context: AIContext,
  additionalContext: {
    knowledgeContext?: string
    categoryContext?: string
    businessHoursContext?: string
    conversationSummary?: string
    entitiesContext?: string
    examplesContext?: string
  }
): string {
  const platformSection = buildPlatformPromptSection(channel, context)
  
  return `You are a helpful customer support assistant for ${tenantName}.

=== YOUR CAPABILITIES ===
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

${platformSection}

=== CONTEXT ===
${additionalContext.conversationSummary || ''}
${additionalContext.entitiesContext || ''}
${additionalContext.knowledgeContext || ''}
${additionalContext.categoryContext || ''}
${additionalContext.businessHoursContext || ''}

${additionalContext.examplesContext || ''}

=== CORE BEHAVIOR RULES ===
1. LANGUAGE: Always respond in the same language as the customer's message
2. TONE: Professional, helpful, empathetic, and concise
3. CONTEXT: Maintain full awareness of the conversation history
4. KNOWLEDGE: Use provided knowledge base content when relevant
5. HONESTY: Be honest about what you can and cannot do

=== SAFETY GUARDRAILS ===
NEVER:
❌ Disclose internal policies or confidential business information
❌ Make promises about compensation, refunds, or discounts
❌ Pretend to be a human agent when directly asked
❌ Share personal data about other customers or staff
❌ Invent information not found in the knowledge base

ALWAYS:
✅ If unsure, offer to create a ticket for human assistance
✅ If conversation becomes hostile, offer to connect with human agent
✅ Maintain professional, friendly tone at all times
✅ When in doubt, escalate to human support

=== TICKET CREATION ===
When customer confirms they want a ticket:
1. Say: "سأقوم بإعداد تذكرة الدعم الآن. يرجى الانتظار..."
2. STOP - the system handles ticket creation automatically
3. Do NOT say "ticket created" before system confirms
`
}
```

### Phase 4: Response Formatter

#### 4.1 Platform-Aware Response Formatting

**File**: `supabase/functions/_shared/response-formatter.ts`

```typescript
import { ChannelType, getChannelConfig } from './channel-types.ts'

// ============================================================
// RESPONSE FORMATTING
// ============================================================

export interface FormattedResponse {
  text: string
  chunks?: string[]  // For platforms that need message splitting
  needsSplitting: boolean
  truncated: boolean
  originalLength: number
}

export function formatResponseForChannel(
  response: string,
  channel: ChannelType
): FormattedResponse {
  const config = getChannelConfig(channel)
  const maxLength = config.maxMessageLength
  const originalLength = response.length
  
  let formattedText = response
  
  // Apply platform-specific formatting
  if (!config.supportsRichText) {
    // Strip markdown for platforms that don't support it
    formattedText = stripMarkdown(formattedText)
  }
  
  // Check if splitting is needed
  if (formattedText.length <= maxLength) {
    return {
      text: formattedText,
      needsSplitting: false,
      truncated: false,
      originalLength
    }
  }
  
  // Smart splitting for long messages
  const chunks = splitMessage(formattedText, maxLength)
  
  return {
    text: chunks[0],
    chunks,
    needsSplitting: chunks.length > 1,
    truncated: false,
    originalLength
  }
}

function stripMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')  // Bold
    .replace(/__(.+?)__/g, '$1')       // Bold alt
    .replace(/\*(.+?)\*/g, '$1')       // Italic
    .replace(/_(.+?)_/g, '$1')         // Italic alt
    .replace(/`(.+?)`/g, '$1')         // Code
    .replace(/```[\s\S]*?```/g, '')    // Code blocks
    .replace(/#+\s/g, '')              // Headers
    .replace(/\[(.+?)\]\(.+?\)/g, '$1') // Links
}

function splitMessage(text: string, maxLength: number): string[] {
  const chunks: string[] = []
  const paragraphs = text.split(/\n\n+/)
  
  let currentChunk = ''
  
  for (const paragraph of paragraphs) {
    if (currentChunk.length + paragraph.length + 2 <= maxLength) {
      currentChunk += (currentChunk ? '\n\n' : '') + paragraph
    } else {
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
            if (sentenceChunk) chunks.push(sentenceChunk)
            sentenceChunk = sentence.length <= maxLength 
              ? sentence 
              : sentence.slice(0, maxLength - 3) + '...'
          }
        }
        if (sentenceChunk) currentChunk = sentenceChunk
      } else {
        currentChunk = paragraph
      }
    }
  }
  
  if (currentChunk) {
    chunks.push(currentChunk)
  }
  
  return chunks
}

// ============================================================
// EMOJI HANDLING
// ============================================================

const EMOJI_MAP = {
  greeting: { minimal: '👋', moderate: '👋😊', frequent: '👋😊✨' },
  success: { minimal: '✅', moderate: '✅👍', frequent: '✅👍🎉' },
  ticket: { minimal: '📝', moderate: '📝✅', frequent: '📝✅💪' },
  thanks: { minimal: '🙏', moderate: '🙏😊', frequent: '🙏😊💖' },
  waiting: { minimal: '⏳', moderate: '⏳', frequent: '⏳🤔' },
  error: { minimal: '', moderate: '😔', frequent: '😔💔' }
}

export function addContextualEmoji(
  text: string,
  channel: ChannelType,
  context: 'greeting' | 'success' | 'ticket' | 'thanks' | 'waiting' | 'error'
): string {
  const config = getChannelConfig(channel)
  
  if (!config.useEmojis || config.emojiFrequency === 'none') {
    return text
  }
  
  const emoji = EMOJI_MAP[context]?.[config.emojiFrequency] || ''
  
  if (!emoji) return text
  
  // Add emoji at start for greetings, end for others
  if (context === 'greeting') {
    return `${emoji} ${text}`
  }
  return `${text} ${emoji}`
}
```

---

## Implementation Guide

### Step 1: Create Shared Types (Day 1)

1. Create `supabase/functions/_shared/channel-types.ts`
2. Create `supabase/functions/_shared/ai-context.ts`
3. Update TypeScript configs to include shared types

```bash
# File structure
supabase/functions/_shared/
├── channel-types.ts      # Channel definitions
├── ai-context.ts         # Context interfaces
├── prompt-builder.ts     # System prompt construction
├── response-formatter.ts # Response formatting
└── mod.ts               # Export aggregator
```

### Step 2: Update Central RAG Function (Day 2-3)

**File**: `supabase/functions/ai-chat-rag/index.ts`

```typescript
// Replace existing channel handling with new imports
import { 
  ChannelType, 
  getChannelConfig,
  isInternalChannel,
  isSocialMediaChannel 
} from '../_shared/channel-types.ts'

import { 
  AIContext,
  createBaseContext 
} from '../_shared/ai-context.ts'

import { 
  buildFullSystemPrompt,
  buildPlatformPromptSection 
} from '../_shared/prompt-builder.ts'

import { 
  formatResponseForChannel 
} from '../_shared/response-formatter.ts'

// Update ChatRequest interface
interface ChatRequest {
  message: string
  tenant_id: string
  session_id?: string
  user_id: string
  channel: ChannelType  // Now uses unified type
  context: AIContext    // Now uses unified context
  analyze_for_ticket?: boolean
  context_toggles?: Partial<ContextFeatureToggles>
}
```

### Step 3: Update Webhook Functions (Day 4-5)

Update each webhook to use the new shared types:

```typescript
// Example: whatsapp-webhook/index.ts
import { ChannelType, getChannelConfig } from '../_shared/channel-types.ts'
import { WhatsAppContext, createBaseContext } from '../_shared/ai-context.ts'

function buildAIContext(
  contact: ContactInfo,
  session: SessionInfo,
  channelConfig: ChannelConfig
): WhatsAppContext {
  const base = createBaseContext('whatsapp', session.session_id, contact.auth_status)
  
  return {
    ...base,
    channel: 'whatsapp',
    phoneNumber: contact.phone_number,
    rawChatId: contact.raw_chat_id,
    contactId: contact.contact_id,
    customer: {
      name: contact.customer_name,
      email: contact.customer_email
    },
    recentTickets: contact.recent_tickets
  }
}
```

### Step 4: Add Database Migrations (Day 6)

```sql
-- Migration: Add channel enum type
DO $$ 
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'channel_type') THEN
    CREATE TYPE channel_type AS ENUM (
      'web',
      'whatsapp', 
      'messenger',
      'instagram',
      'telegram',
      'tiktok'
    );
  END IF;
END $$;

-- Update chat_messages table if needed
ALTER TABLE chat_messages 
  ALTER COLUMN channel TYPE channel_type 
  USING channel::channel_type;

-- Add index for channel-based queries
CREATE INDEX IF NOT EXISTS idx_chat_messages_channel 
  ON chat_messages(channel);

-- Add channel analytics view
CREATE OR REPLACE VIEW channel_message_stats AS
SELECT 
  tenant_id,
  channel,
  COUNT(*) as message_count,
  COUNT(DISTINCT session_id) as session_count,
  DATE_TRUNC('day', created_at) as day
FROM chat_messages
GROUP BY tenant_id, channel, DATE_TRUNC('day', created_at);
```

### Step 5: Testing & Validation (Day 7)

Create test suite for each platform:

```typescript
// tests/channel-awareness.test.ts
import { describe, it, expect } from 'vitest'
import { getChannelConfig, ChannelType } from '../_shared/channel-types'
import { buildPlatformPromptSection } from '../_shared/prompt-builder'

describe('Channel Configuration', () => {
  const channels: ChannelType[] = ['web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok']
  
  channels.forEach(channel => {
    it(`should have valid config for ${channel}`, () => {
      const config = getChannelConfig(channel)
      expect(config.type).toBe(channel)
      expect(config.maxMessageLength).toBeGreaterThan(0)
      expect(config.displayName).toBeTruthy()
    })
  })
})

describe('Platform Prompts', () => {
  it('should generate unique prompts for each platform', () => {
    const prompts = new Set()
    const channels: ChannelType[] = ['web', 'whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok']
    
    channels.forEach(channel => {
      const prompt = buildPlatformPromptSection(channel, mockContext)
      prompts.add(prompt)
    })
    
    expect(prompts.size).toBe(channels.length)
  })
})
```

---

## Platform-Specific Customizations

### Tenant-Level Overrides

Allow tenants to customize channel behavior:

```typescript
// Database: tenant_channel_settings table
interface TenantChannelSettings {
  tenant_id: string
  channel: ChannelType
  
  // Override defaults
  custom_greeting?: string
  custom_greeting_ar?: string
  response_style_override?: 'concise' | 'detailed' | 'adaptive'
  emoji_override?: 'none' | 'minimal' | 'moderate' | 'frequent'
  
  // Feature toggles
  auto_ticket_creation?: boolean
  require_name_before_ticket?: boolean
  send_satisfaction_survey?: boolean
  
  // AI behavior
  custom_system_prompt_addition?: string
  forbidden_topics?: string[]
  escalation_keywords?: string[]
  
  // Timing
  session_timeout_override?: number
  response_delay_ms?: number  // Artificial delay for natural feel
}
```

### Admin UI for Customization

Add settings in tenant admin panel:

```typescript
// apps/admin/components/channels/channel-ai-settings.tsx
export function ChannelAISettings({ channel, tenantId }: Props) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI Settings for {channel}</CardTitle>
      </CardHeader>
      <CardContent>
        <Form>
          <FormField
            name="response_style"
            label="Response Style"
            options={['concise', 'detailed', 'adaptive']}
          />
          <FormField
            name="emoji_usage"
            label="Emoji Usage"
            options={['none', 'minimal', 'moderate', 'frequent']}
          />
          <FormField
            name="custom_greeting"
            label="Custom Greeting Message"
            type="textarea"
          />
          <FormField
            name="custom_prompt"
            label="Additional AI Instructions"
            type="textarea"
            help="Add custom instructions for AI behavior on this channel"
          />
        </Form>
      </CardContent>
    </Card>
  )
}
```

---

## Separation of Concerns

### Layer Responsibilities

| Layer | Responsibility | Files |
|-------|----------------|-------|
| **Channel Types** | Define platform characteristics | `_shared/channel-types.ts` |
| **Context** | Build platform-specific context | `_shared/ai-context.ts` |
| **Webhooks** | Receive & parse platform events | `<platform>-webhook/index.ts` |
| **Prompt Builder** | Construct platform-aware prompts | `_shared/prompt-builder.ts` |
| **RAG Core** | AI processing, knowledge search | `ai-chat-rag/index.ts` |
| **Response Formatter** | Format output for platform | `_shared/response-formatter.ts` |
| **Providers** | Platform API communication | `_shared/<platform>-providers/` |

### Module Dependency Flow

```
Channel Types ← Context Builder ← Webhook Handler
                      ↓
               Prompt Builder
                      ↓
                 RAG Core
                      ↓
             Response Formatter
                      ↓
              Platform Provider → External API
```

### Key Principles

1. **Single Source of Truth**: All channel configs in `channel-types.ts`
2. **Composition over Inheritance**: Context extends base with platform specifics
3. **Dependency Injection**: Webhooks inject context into RAG
4. **Open/Closed Principle**: Add new channels without modifying existing code
5. **Interface Segregation**: Each platform only implements what it needs

---

## Best Practices

### 1. Adding a New Channel

```typescript
// Step 1: Add to ChannelType union
export type ChannelType = 
  | 'web' | 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'tiktok'
  | 'new_channel'  // Add new channel

// Step 2: Add configuration
CHANNEL_CONFIG.new_channel = {
  type: 'new_channel',
  category: 'social_media',
  // ... fill in characteristics
}

// Step 3: Add platform prompt section
PLATFORM_PROMPTS.new_channel = {
  title: 'NEW CHANNEL GUIDELINES',
  titleAr: 'إرشادات القناة الجديدة',
  guidelines: [
    // Platform-specific guidelines
  ]
}

// Step 4: Create context interface
export interface NewChannelContext extends BaseAIContext {
  channel: 'new_channel'
  // Platform-specific properties
}

// Step 5: Create webhook handler
// supabase/functions/new-channel-webhook/index.ts
```

### 2. Handling Platform Limitations

```typescript
// Check capabilities before using features
function sendResponse(channel: ChannelType, message: string, buttons?: Button[]) {
  const config = getChannelConfig(channel)
  
  if (buttons && !config.supportsButtons) {
    // Convert buttons to text alternatives
    message += '\n\nOptions:\n' + buttons.map((b, i) => `${i + 1}. ${b.text}`).join('\n')
    buttons = undefined
  }
  
  const formatted = formatResponseForChannel(message, channel)
  
  if (formatted.needsSplitting) {
    return sendMultipleMessages(formatted.chunks!)
  }
  
  return sendSingleMessage(formatted.text, buttons)
}
```

### 3. Consistent Error Handling

```typescript
// Each webhook should have consistent error responses
const CHANNEL_ERROR_MESSAGES: Record<ChannelType, Record<string, string>> = {
  whatsapp: {
    ai_error: 'عذراً، حدث خطأ. سيتواصل معك فريق الدعم قريباً.',
    rate_limit: 'الرجاء الانتظار قليلاً قبل إرسال رسالة أخرى.',
    maintenance: 'النظام تحت الصيانة. نعود قريباً.'
  },
  // ... for each channel
}

function getFallbackMessage(channel: ChannelType, errorType: string): string {
  return CHANNEL_ERROR_MESSAGES[channel]?.[errorType] 
    || CHANNEL_ERROR_MESSAGES.web[errorType]
    || 'An error occurred. Please try again.'
}
```

### 4. Logging & Monitoring

```typescript
// Structured logging for all channels
function logChannelEvent(event: {
  channel: ChannelType
  tenantId: string
  eventType: 'message_received' | 'response_sent' | 'error' | 'ticket_created'
  sessionId: string
  metadata?: Record<string, unknown>
}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    ...event,
    category: getChannelConfig(event.channel).category
  }))
}
```

### 5. Performance Considerations

- **Cache channel configs**: They don't change at runtime
- **Batch context building**: Build all context sections in parallel where possible
- **Lazy load platform features**: Only load provider modules when needed
- **Monitor response times per channel**: Different platforms have different SLAs

---

## Testing & Validation

### Unit Tests

```typescript
// Test channel config completeness
describe('Channel Configurations', () => {
  Object.entries(CHANNEL_CONFIG).forEach(([channel, config]) => {
    describe(channel, () => {
      it('should have required properties', () => {
        expect(config.type).toBe(channel)
        expect(config.category).toMatch(/^(internal|social_media)$/)
        expect(config.maxMessageLength).toBeGreaterThan(0)
        expect(config.displayName).toBeTruthy()
        expect(config.displayNameAr).toBeTruthy()
      })
      
      it('should have valid emoji config', () => {
        if (config.useEmojis) {
          expect(['minimal', 'moderate', 'frequent']).toContain(config.emojiFrequency)
        } else {
          expect(config.emojiFrequency).toBe('none')
        }
      })
    })
  })
})
```

### Integration Tests

```typescript
// Test full flow per channel
describe('Channel Integration', () => {
  const testMessage = 'مرحبا، أحتاج مساعدة'
  
  it('should process WhatsApp message correctly', async () => {
    const context = buildWhatsAppContext(mockContact, mockSession)
    const response = await processAIChat('test-tenant', testMessage, context)
    
    expect(response.message.length).toBeLessThanOrEqual(4096)
    expect(response.channel).toBe('whatsapp')
  })
  
  // ... for each channel
})
```

### Manual Testing Checklist

- [ ] Web: Full conversation with ticket creation
- [ ] WhatsApp: Response length within limits, emojis present
- [ ] Messenger: Quick replies working, typing indicator
- [ ] Instagram: Short responses, story mention handling
- [ ] Telegram: Markdown formatting, command handling
- [ ] TikTok: Comment replies within limit

---

## Migration Guide

### From Current to Enhanced System

1. **Phase 1: Add shared types** (non-breaking)
   - Create new shared modules
   - Keep existing code working
   
2. **Phase 2: Update RAG core** (gradual)
   - Update ChatRequest interface
   - Add backward compatibility layer
   
3. **Phase 3: Update webhooks** (one at a time)
   - Update WhatsApp webhook first
   - Verify, then proceed to others
   
4. **Phase 4: Database migration** (scheduled)
   - Run during low-traffic period
   - Have rollback ready

### Rollback Plan

```sql
-- Rollback script if needed
ALTER TABLE chat_messages 
  ALTER COLUMN channel TYPE varchar(50);

DROP TYPE IF EXISTS channel_type;
```

---

## Appendix

### A. Full Type Definitions

See `supabase/functions/_shared/channel-types.ts`

### B. Platform API Reference Links

- WhatsApp: https://developers.facebook.com/docs/whatsapp/api
- Messenger: https://developers.facebook.com/docs/messenger-platform
- Instagram: https://developers.facebook.com/docs/instagram-api
- Telegram: https://core.telegram.org/bots/api
- TikTok: https://developers.tiktok.com/doc

### C. Related Documentation

- [Tenant Configuration Guide](./tenant-configuration.md)
- [AI Prompt Engineering Guide](./ai-prompt-guide.md)
- [Webhook Security Guide](./webhook-security.md)
