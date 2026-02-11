/**
 * Telegram Bot API Provider Implementation
 * 
 * Implements the TelegramProvider interface using the Telegram Bot API.
 * 
 * @see https://core.telegram.org/bots/api
 */

import {
    TelegramProvider,
    TelegramParsedMessage,
    TelegramSendResult,
    TelegramWebhookEvent,
    TelegramWebhookEventType,
    TelegramBotConfig,
    sanitizeTelegramContent,
} from './types.ts'

// =====================================================
// Telegram Bot API Types
// =====================================================

/** Telegram Update object from webhook */
interface TelegramUpdate {
    update_id: number
    message?: TelegramMessage
    edited_message?: TelegramMessage
    callback_query?: {
        id: string
        from: TelegramUser
        message?: TelegramMessage
        data?: string
    }
}

/** Telegram Message object */
interface TelegramMessage {
    message_id: number
    from?: TelegramUser
    chat: {
        id: number
        type: string
        title?: string
        username?: string
        first_name?: string
        last_name?: string
    }
    date: number
    text?: string
    entities?: Array<{
        type: string
        offset: number
        length: number
    }>
    photo?: Array<{ file_id: string; width: number; height: number }>
    video?: { file_id: string; duration: number }
    audio?: { file_id: string; duration: number }
    document?: { file_id: string; file_name?: string }
    sticker?: { file_id: string; emoji?: string }
    voice?: { file_id: string; duration: number }
    video_note?: { file_id: string; length: number }
    location?: { latitude: number; longitude: number }
    caption?: string
}

/** Telegram User object */
interface TelegramUser {
    id: number
    is_bot: boolean
    first_name: string
    last_name?: string
    username?: string
    language_code?: string
}

/**
 * Telegram Bot API Provider Implementation
 */
export class TelegramBotProvider implements TelegramProvider {
    readonly name = 'telegram_bot' as const

    private readonly baseUrl: string
    private readonly botToken: string
    private readonly secretToken?: string

    constructor(config: TelegramBotConfig) {
        this.botToken = config.botToken
        this.secretToken = config.secretToken || config.webhookSecret
        this.baseUrl = `https://api.telegram.org/bot${this.botToken}`
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a text message via Telegram Bot API
     */
    async sendTextMessage(
        chatId: string,
        text: string,
        options?: { parseMode?: 'HTML' | 'Markdown' | 'MarkdownV2'; disableNotification?: boolean }
    ): Promise<TelegramSendResult> {
        try {
            const sanitized = sanitizeTelegramContent(text)
            if (!sanitized) {
                return { success: false, error: 'Empty message after sanitization', chatId }
            }

            const body: Record<string, unknown> = {
                chat_id: chatId,
                text: sanitized,
            }

            if (options?.parseMode) {
                body.parse_mode = options.parseMode
            }
            if (options?.disableNotification) {
                body.disable_notification = true
            }

            const response = await fetch(`${this.baseUrl}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            })

            const result = await response.json()

            if (!result.ok) {
                console.error('[Telegram] sendMessage error:', result)
                return {
                    success: false,
                    error: result.description || 'Unknown Telegram API error',
                    errorCode: result.error_code,
                    chatId,
                }
            }

            return {
                success: true,
                messageId: result.result.message_id,
                chatId,
            }
        } catch (error) {
            console.error('[Telegram] sendTextMessage exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                chatId,
            }
        }
    }

    /**
     * Send a message with a reply keyboard
     */
    async sendReplyKeyboard(
        chatId: string,
        text: string,
        keyboard: Array<Array<{ text: string }>>
    ): Promise<TelegramSendResult> {
        try {
            const sanitized = sanitizeTelegramContent(text)

            const response = await fetch(`${this.baseUrl}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: sanitized,
                    reply_markup: {
                        keyboard,
                        one_time_keyboard: true,
                        resize_keyboard: true,
                    },
                }),
            })

            const result = await response.json()

            if (!result.ok) {
                console.error('[Telegram] sendReplyKeyboard error:', result)
                return {
                    success: false,
                    error: result.description || 'Unknown Telegram API error',
                    errorCode: result.error_code,
                    chatId,
                }
            }

            return {
                success: true,
                messageId: result.result.message_id,
                chatId,
            }
        } catch (error) {
            console.error('[Telegram] sendReplyKeyboard exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                chatId,
            }
        }
    }

    /**
     * Send a message with an inline keyboard
     */
    async sendInlineKeyboard(
        chatId: string,
        text: string,
        inlineKeyboard: Array<Array<{ text: string; callback_data?: string; url?: string }>>
    ): Promise<TelegramSendResult> {
        try {
            const sanitized = sanitizeTelegramContent(text)

            const response = await fetch(`${this.baseUrl}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    text: sanitized,
                    reply_markup: {
                        inline_keyboard: inlineKeyboard,
                    },
                }),
            })

            const result = await response.json()

            if (!result.ok) {
                console.error('[Telegram] sendInlineKeyboard error:', result)
                return {
                    success: false,
                    error: result.description || 'Unknown Telegram API error',
                    errorCode: result.error_code,
                    chatId,
                }
            }

            return {
                success: true,
                messageId: result.result.message_id,
                chatId,
            }
        } catch (error) {
            console.error('[Telegram] sendInlineKeyboard exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                chatId,
            }
        }
    }

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming Telegram Update into unified format
     */
    parseWebhookPayload(rawPayload: unknown): TelegramWebhookEvent | null {
        try {
            const update = rawPayload as TelegramUpdate

            if (!update || typeof update.update_id !== 'number') {
                console.warn('[Telegram] Invalid update payload:', rawPayload)
                return null
            }

            // Handle callback_query
            if (update.callback_query) {
                const cq = update.callback_query
                const chatId = cq.message?.chat.id?.toString() || ''

                return {
                    type: 'callback_query',
                    chatId,
                    timestamp: cq.message ? new Date(cq.message.date * 1000) : new Date(),
                    callbackQuery: {
                        id: cq.id,
                        data: cq.data || '',
                        messageId: cq.message?.message_id,
                    },
                    rawPayload: update,
                }
            }

            // Handle message or edited_message
            const msg = update.message || update.edited_message
            if (!msg) {
                console.warn('[Telegram] Update has no message or callback_query:', update.update_id)
                return null
            }

            const chatId = msg.chat.id.toString()
            const isEdited = !!update.edited_message

            // Determine event type
            let type: TelegramWebhookEventType = isEdited ? 'edited_message' : 'message'
            let command: { command: string; args: string } | undefined

            // Check for bot commands
            if (msg.text && msg.entities) {
                const botCommand = msg.entities.find(e => e.type === 'bot_command' && e.offset === 0)
                if (botCommand) {
                    type = 'command'
                    const cmdText = msg.text.substring(botCommand.offset, botCommand.offset + botCommand.length)
                    const cmdName = cmdText.startsWith('/') ? cmdText.substring(1) : cmdText
                    // Remove @botname suffix if present
                    const cleanCmd = cmdName.split('@')[0]
                    command = {
                        command: cleanCmd,
                        args: msg.text.substring(botCommand.offset + botCommand.length).trim(),
                    }
                }
            }

            // Check for media
            let hasMedia = false
            let mediaType: TelegramParsedMessage['mediaType']
            let mediaFileId: string | undefined

            if (msg.photo && msg.photo.length > 0) {
                hasMedia = true
                mediaType = 'photo'
                // Use the largest photo (last in array)
                mediaFileId = msg.photo[msg.photo.length - 1].file_id
            } else if (msg.video) {
                hasMedia = true
                mediaType = 'video'
                mediaFileId = msg.video.file_id
            } else if (msg.audio) {
                hasMedia = true
                mediaType = 'audio'
                mediaFileId = msg.audio.file_id
            } else if (msg.document) {
                hasMedia = true
                mediaType = 'document'
                mediaFileId = msg.document.file_id
            } else if (msg.sticker) {
                hasMedia = true
                mediaType = 'sticker'
                mediaFileId = msg.sticker.file_id
            } else if (msg.voice) {
                hasMedia = true
                mediaType = 'voice'
                mediaFileId = msg.voice.file_id
            } else if (msg.video_note) {
                hasMedia = true
                mediaType = 'video_note'
                mediaFileId = msg.video_note.file_id
            } else if (msg.location) {
                hasMedia = true
                mediaType = 'location'
            }

            if (hasMedia && type === 'message') {
                type = 'message.media'
            }

            // Build parsed message
            const parsedMessage: TelegramParsedMessage = {
                updateId: update.update_id,
                messageId: msg.message_id,
                chatId,
                text: msg.text || msg.caption || '',
                timestamp: new Date(msg.date * 1000),
                hasMedia,
                mediaType,
                mediaFileId,
                firstName: msg.from?.first_name,
                lastName: msg.from?.last_name,
                username: msg.from?.username,
                rawPayload: update,
            }

            return {
                type,
                chatId,
                timestamp: new Date(msg.date * 1000),
                message: parsedMessage,
                command,
                rawPayload: update,
            }
        } catch (error) {
            console.error('[Telegram] Error parsing webhook payload:', error)
            return null
        }
    }

    /**
     * Verify webhook secret token
     */
    verifyWebhookSecret(headerToken: string | null): boolean {
        if (!this.secretToken) {
            // No secret configured, skip verification
            console.warn('[Telegram] No secret token configured, skipping verification')
            return true
        }

        if (!headerToken) {
            console.warn('[Telegram] No secret token in request header')
            return false
        }

        return headerToken === this.secretToken
    }

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Send a chat action (typing indicator, etc.)
     */
    async sendAction(
        chatId: string,
        action: 'typing' | 'upload_photo' | 'upload_video' | 'upload_audio' | 'upload_document' | 'find_location' | 'record_voice' | 'record_video_note'
    ): Promise<void> {
        try {
            await fetch(`${this.baseUrl}/sendChatAction`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: chatId,
                    action,
                }),
            })
        } catch (error) {
            console.error('[Telegram] sendChatAction error:', error)
        }
    }

    /**
     * Get bot information via getMe API
     */
    async getBotInfo(): Promise<{
        id: number
        firstName: string
        username: string
        canJoinGroups: boolean
        canReadAllGroupMessages: boolean
    } | null> {
        try {
            const response = await fetch(`${this.baseUrl}/getMe`)
            const result = await response.json()

            if (!result.ok) {
                console.error('[Telegram] getMe error:', result)
                return null
            }

            return {
                id: result.result.id,
                firstName: result.result.first_name,
                username: result.result.username,
                canJoinGroups: result.result.can_join_groups ?? false,
                canReadAllGroupMessages: result.result.can_read_all_group_messages ?? false,
            }
        } catch (error) {
            console.error('[Telegram] getBotInfo exception:', error)
            return null
        }
    }

    /**
     * Answer a callback query (acknowledge inline keyboard button press)
     */
    async answerCallbackQuery(callbackQueryId: string, text?: string): Promise<void> {
        try {
            await fetch(`${this.baseUrl}/answerCallbackQuery`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    callback_query_id: callbackQueryId,
                    text,
                }),
            })
        } catch (error) {
            console.error('[Telegram] answerCallbackQuery error:', error)
        }
    }

    /**
     * Check connection health by calling getMe
     */
    async checkHealth(): Promise<{
        healthy: boolean
        error?: string
        botUsername?: string
    }> {
        try {
            const botInfo = await this.getBotInfo()
            if (!botInfo) {
                return { healthy: false, error: 'Failed to get bot info' }
            }

            return {
                healthy: true,
                botUsername: botInfo.username,
            }
        } catch (error) {
            return {
                healthy: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }
}
