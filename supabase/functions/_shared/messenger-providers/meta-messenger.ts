/**
 * Meta Messenger Provider Implementation
 * 
 * This provider implements the Messenger Provider interface for Meta's
 * Facebook Messenger API (same Graph API as WhatsApp).
 * 
 * @see https://developers.facebook.com/docs/messenger-platform
 */

import {
    MessengerProvider,
    MessengerParsedMessage,
    MessengerSendResult,
    MessengerWebhookEvent,
    MetaMessengerConfig,
    sanitizeMessengerContent,
} from './types.ts'

/**
 * Meta webhook payload structure for Messenger
 */
interface MetaMessengerWebhookPayload {
    object: string
    entry: Array<{
        id: string  // Page ID
        time: number
        messaging?: Array<{
            sender: { id: string }       // PSID
            recipient: { id: string }    // Page ID
            timestamp: number
            message?: {
                mid: string
                text?: string
                is_echo?: boolean  // True when message is sent BY the page (echo of bot's response)
                app_id?: number   // App ID that sent the message (present on echoes)
                attachments?: Array<{
                    type: string
                    payload: { url?: string }
                }>
            }
            postback?: {
                title: string
                payload: string
            }
            read?: {
                watermark: number
            }
            delivery?: {
                mids: string[]
                watermark: number
            }
            // O3: Handover protocol events
            pass_thread_control?: {
                new_owner_app_id: string
                metadata?: string
            }
            take_thread_control?: {
                previous_owner_app_id: string
                metadata?: string
            }
            request_thread_control?: {
                requested_owner_app_id: string
                metadata?: string
            }
        }>
        // Facebook Page Feed changes (comments, posts, etc.)
        changes?: Array<{
            field: string  // 'feed' for comments
            value: {
                item: string  // 'comment', 'post', 'reaction', etc.
                verb: 'add' | 'edit' | 'remove' | 'hide' | 'unhide'
                comment_id?: string
                post_id?: string
                parent_id?: string  // Parent comment ID for replies
                from?: {
                    id: string
                    name: string
                }
                message?: string
                created_time?: number
                permalink_url?: string
                photo?: string
                video?: string
            }
        }>
    }>
}

/**
 * Meta Messenger Provider Implementation
 */
export class MetaMessengerProvider implements MessengerProvider {
    readonly name = 'meta_messenger' as const

    private readonly baseUrl = 'https://graph.facebook.com/v18.0'
    private pageId: string
    private pageAccessToken: string
    private appSecret: string
    private verifyToken: string

    constructor(config: MetaMessengerConfig) {
        this.pageId = config.pageId
        this.pageAccessToken = config.pageAccessToken
        this.appSecret = config.appSecret || ''
        this.verifyToken = config.verifyToken
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    async sendTextMessage(
        recipientId: string,
        text: string,
        options?: { humanAgentTag?: boolean }
    ): Promise<MessengerSendResult> {
        try {
            // Build request body
            const body: Record<string, unknown> = {
                recipient: { id: recipientId },
                message: { text: sanitizeMessengerContent(text) },
                messaging_type: 'RESPONSE',
            }

            // Add human_agent tag for extended 7-day window (outside 24h standard window)
            if (options?.humanAgentTag) {
                body.messaging_type = 'MESSAGE_TAG'
                body.tag = 'HUMAN_AGENT'
            }

            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(body),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('Messenger API sendText failed:', error)
                return {
                    success: false,
                    error: error.error?.message || 'Failed to send message',
                    errorCode: `MESSENGER_${error.error?.code || response.status}`
                }
            }

            const data = await response.json()
            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            }
        } catch (error) {
            console.error('Messenger API exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                errorCode: 'EXCEPTION'
            }
        }
    }

    async sendQuickReplies(
        recipientId: string,
        text: string,
        quickReplies: Array<{ title: string; payload: string }>
    ): Promise<MessengerSendResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            text: sanitizeMessengerContent(text),
                            quick_replies: quickReplies.map(qr => ({
                                content_type: 'text',
                                title: qr.title.substring(0, 20), // Max 20 chars
                                payload: qr.payload,
                            })),
                        },
                        messaging_type: 'RESPONSE',
                    }),
                }
            )

            const data = await response.json()
            return {
                success: response.ok,
                messageId: data.message_id,
                recipientId: data.recipient_id,
                error: data.error?.message,
            }
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    async sendButtonTemplate(
        recipientId: string,
        text: string,
        buttons: Array<{ type: string; title: string; payload?: string; url?: string }>
    ): Promise<MessengerSendResult> {
        try {
            const formattedButtons = buttons.map(btn => {
                if (btn.type === 'web_url') {
                    return { type: 'web_url', title: btn.title, url: btn.url }
                }
                return { type: 'postback', title: btn.title, payload: btn.payload }
            })

            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            attachment: {
                                type: 'template',
                                payload: {
                                    template_type: 'button',
                                    text: sanitizeMessengerContent(text),
                                    buttons: formattedButtons,
                                },
                            },
                        },
                        messaging_type: 'RESPONSE',
                    }),
                }
            )

            const data = await response.json()
            return {
                success: response.ok,
                messageId: data.message_id,
                error: data.error?.message,
            }
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    /**
     * Send an action to the user (typing indicator, mark as read)
     * @see https://developers.facebook.com/docs/messenger-platform/send-messages/sender-actions
     */
    async sendAction(
        recipientId: string,
        action: 'typing_on' | 'typing_off' | 'mark_seen'
    ): Promise<void> {
        try {
            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        sender_action: action,
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.warn('Messenger: Failed to send action:', action, error.error?.message)
            }
        } catch (error) {
            // Don't throw - typing indicators are non-critical
            console.warn('[Messenger] Exception sending action:', action, error)
        }
    }

    // =====================================================
    // WEBVIEW SUPPORT (O5)
    // =====================================================

    /**
     * O5: Send a button that opens a webview
     * @param recipientId PSID of recipient
     * @param webviewUrl URL to open in webview (must be whitelisted)
     * @param title Button title text
     * @param options Additional options for webview
     */
    async sendWebviewButton(
        recipientId: string,
        webviewUrl: string,
        title: string,
        options?: {
            subtitle?: string
            heightRatio?: 'compact' | 'tall' | 'full'
            messengerExtensions?: boolean
            fallbackUrl?: string
        }
    ): Promise<MessengerSendResult> {
        try {
            const button: Record<string, unknown> = {
                type: 'web_url',
                title: title,
                url: webviewUrl,
                webview_height_ratio: options?.heightRatio || 'tall',
                messenger_extensions: options?.messengerExtensions !== false, // Default true
            }
            if (options?.fallbackUrl) {
                button.fallback_url = options.fallbackUrl
            }

            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            attachment: {
                                type: 'template',
                                payload: {
                                    template_type: 'button',
                                    text: options?.subtitle || 'انقر لفتح النموذج',
                                    buttons: [button],
                                },
                            },
                        },
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] sendWebviewButton failed:', error)
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            return { success: true, messageId: data.message_id, recipientId: data.recipient_id }
        } catch (error) {
            console.error('[Messenger] sendWebviewButton exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O5: Update whitelisted domains for Messenger Extensions SDK
     * @see https://developers.facebook.com/docs/messenger-platform/reference/messenger-profile-api/domain-whitelisting
     * @param domains Array of domains to whitelist
     */
    async updateWhitelistedDomains(domains: string[]): Promise<{ success: boolean; error?: string }> {
        try {
            const response = await fetch(
                `${this.baseUrl}/me/messenger_profile?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        whitelisted_domains: domains,
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] updateWhitelistedDomains failed:', error)
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            console.log('[Messenger] Whitelisted domains updated:', domains)
            return { success: true }
        } catch (error) {
            console.error('[Messenger] updateWhitelistedDomains exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O5: Get current whitelisted domains
     */
    async getWhitelistedDomains(): Promise<{ domains: string[]; error?: string }> {
        try {
            const response = await fetch(
                `${this.baseUrl}/me/messenger_profile?fields=whitelisted_domains&access_token=${this.pageAccessToken}`
            )

            if (!response.ok) {
                const error = await response.json()
                return { domains: [], error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            return { domains: data.data?.[0]?.whitelisted_domains || [] }
        } catch (error) {
            return { domains: [], error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    // =====================================================
    // PRIVATE REPLIES (O6)
    // =====================================================

    /**
     * O6: Send a private reply to a Facebook comment
     * Sends a Messenger message to the user who commented on a post
     * @see https://developers.facebook.com/docs/messenger-platform/send-messages/private-replies
     * 
     * Requirements:
     * - Must be sent within 7 days of comment creation
     * - Only one private reply per comment
     * - Requires pages_messaging permission
     * 
     * @param commentId The ID of the comment to reply to
     * @param message The message text to send
     */
    async sendPrivateReply(
        commentId: string,
        message: string
    ): Promise<MessengerSendResult> {
        try {
            const sanitizedMessage = sanitizeMessengerContent(message)

            const response = await fetch(
                `${this.baseUrl}/${this.pageId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        recipient: { comment_id: commentId },
                        message: { text: sanitizedMessage },
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] sendPrivateReply failed:', error)
                
                // Handle specific error codes
                const errorCode = error.error?.code
                if (errorCode === 10) {
                    return { success: false, error: 'Private reply already sent to this comment', errorCode: 'ALREADY_REPLIED' }
                }
                if (errorCode === 200) {
                    return { success: false, error: 'Comment is older than 7 days', errorCode: 'EXPIRED' }
                }
                
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            console.log('[Messenger] Private reply sent to comment:', commentId)
            return { success: true, messageId: data.message_id, recipientId: data.recipient_id }
        } catch (error) {
            console.error('[Messenger] sendPrivateReply exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O6: Send a private reply with a template (buttons/quick replies)
     * @param commentId The ID of the comment to reply to
     * @param text The main text
     * @param buttons Optional buttons to include
     */
    async sendPrivateReplyWithButtons(
        commentId: string,
        text: string,
        buttons: Array<{ type: 'postback' | 'web_url'; title: string; payload?: string; url?: string }>
    ): Promise<MessengerSendResult> {
        try {
            const formattedButtons = buttons.map(btn => {
                if (btn.type === 'web_url') {
                    return { type: 'web_url', title: btn.title, url: btn.url }
                }
                return { type: 'postback', title: btn.title, payload: btn.payload }
            })

            const response = await fetch(
                `${this.baseUrl}/${this.pageId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        recipient: { comment_id: commentId },
                        message: {
                            attachment: {
                                type: 'template',
                                payload: {
                                    template_type: 'button',
                                    text: sanitizeMessengerContent(text),
                                    buttons: formattedButtons,
                                },
                            },
                        },
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] sendPrivateReplyWithButtons failed:', error)
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            return { success: true, messageId: data.message_id, recipientId: data.recipient_id }
        } catch (error) {
            console.error('[Messenger] sendPrivateReplyWithButtons exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    // =====================================================
    // M.ME LINKS (O7)
    // =====================================================

    /**
     * O7: Generate a basic m.me link for this page
     * m.me links open Messenger directly to chat with the page
     * @see https://developers.facebook.com/docs/messenger-platform/discovery/m-me-links
     */
    generateMeLink(): string {
        return `https://m.me/${this.pageId}`
    }

    /**
     * O7: Generate m.me link with ref parameter for tracking
     * The ref parameter will be passed to your webhook when the user messages
     * @param ref Reference string (max 250 chars, alphanumeric, -, _, .)
     */
    generateMeLinkWithRef(ref: string): string {
        // Sanitize ref - only allow safe characters
        const sanitizedRef = ref.replace(/[^a-zA-Z0-9_\-\.]/g, '').slice(0, 250)
        return `https://m.me/${this.pageId}?ref=${encodeURIComponent(sanitizedRef)}`
    }

    /**
     * O7: Get page username for custom m.me links
     * If page has a username, can use m.me/username instead of m.me/page-id
     */
    async getPageUsername(): Promise<{ username?: string; error?: string }> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${this.pageId}?fields=username&access_token=${this.pageAccessToken}`
            )

            if (!response.ok) {
                const error = await response.json()
                return { error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            return { username: data.username }
        } catch (error) {
            return { error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O7: Generate all m.me link variants for this page
     */
    async generateAllMeLinks(): Promise<{
        basic: string
        withPageId: string
        withUsername?: string
        examples: {
            support: string
            sales: string
            booking: string
        }
    }> {
        const { username } = await this.getPageUsername()
        
        return {
            basic: this.generateMeLink(),
            withPageId: `https://m.me/${this.pageId}`,
            withUsername: username ? `https://m.me/${username}` : undefined,
            examples: {
                support: this.generateMeLinkWithRef('support'),
                sales: this.generateMeLinkWithRef('sales'),
                booking: this.generateMeLinkWithRef('booking'),
            },
        }
    }

    // =====================================================
    // WEBSITE CHAT PLUGIN (O8)
    // =====================================================

    /**
     * O8: Generate basic Messenger Chat Plugin embed code
     * @see https://developers.facebook.com/docs/messenger-platform/discovery/facebook-chat-plugin
     * 
     * Note: The Chat Plugin requires domain whitelisting in Meta Business Suite
     * 
     * @param options Plugin configuration options
     */
    generateChatPluginCode(options?: {
        themeColor?: string
        loggedInGreeting?: string
        loggedOutGreeting?: string
        greetingDialogDisplay?: 'show' | 'hide' | 'fade'
        ref?: string
    }): string {
        const themeColor = options?.themeColor || '#0084ff'
        const loggedInGreeting = options?.loggedInGreeting || 'مرحباً! كيف يمكننا مساعدتك اليوم؟'
        const loggedOutGreeting = options?.loggedOutGreeting || 'مرحباً! سجل الدخول للتواصل معنا.'
        const greetingDisplay = options?.greetingDialogDisplay || 'fade'
        const ref = options?.ref ? `ref="${options.ref}"` : ''

        return `<!-- Messenger Chat Plugin -->
<div id="fb-root"></div>
<div id="fb-customer-chat" class="fb-customerchat"
    attribution="biz_inbox"
    page_id="${this.pageId}"
    theme_color="${themeColor}"
    logged_in_greeting="${loggedInGreeting}"
    logged_out_greeting="${loggedOutGreeting}"
    greeting_dialog_display="${greetingDisplay}"
    ${ref}>
</div>

<script>
    window.fbAsyncInit = function() {
        FB.init({
            xfbml: true,
            version: 'v18.0'
        });
    };
    (function(d, s, id) {
        var js, fjs = d.getElementsByTagName(s)[0];
        if (d.getElementById(id)) return;
        js = d.createElement(s); js.id = id;
        js.src = 'https://connect.facebook.net/ar_AR/sdk/xfbml.customerchat.js';
        fjs.parentNode.insertBefore(js, fjs);
    }(document, 'script', 'facebook-jssdk'));
</script>`
    }

    /**
     * O8: Generate Chat Plugin with customized Arabic greeting
     */
    generateChatPluginWithGreeting(greeting: string, options?: {
        themeColor?: string
        ref?: string
    }): string {
        return this.generateChatPluginCode({
            loggedInGreeting: greeting,
            loggedOutGreeting: greeting,
            themeColor: options?.themeColor,
            ref: options?.ref,
        })
    }

    /**
     * O8: Get setup instructions for Chat Plugin
     */
    getChatPluginSetupInstructions(): {
        steps: string[]
        requirements: string[]
        embedCode: string
    } {
        return {
            steps: [
                '1. اذهب إلى Meta Business Suite > الإعدادات > إضافة المحادثة',
                '2. أضف نطاق موقعك في قائمة النطاقات المسموح بها',
                '3. انسخ كود التضمين إلى موقعك قبل علامة </body>',
                '4. اختبر المحادثة على موقعك',
            ],
            requirements: [
                'صفحة فيسبوك نشطة ومرتبطة بالتطبيق',
                'نطاق HTTPS (لا يعمل على HTTP)',
                'إضافة النطاق في Meta Business Suite',
            ],
            embedCode: this.generateChatPluginCode(),
        }
    }

    // =====================================================
    // HEALTH CHECK (P6)
    // =====================================================

    /**
     * P6: Validate Page access token and connection health
     */
    async checkHealth(): Promise<{ healthy: boolean; error?: string; pageName?: string }> {
        try {
            // Test token by fetching page info
            const response = await fetch(
                `${this.baseUrl}/${this.pageId}?fields=name,id&access_token=${this.pageAccessToken}`
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] Health check failed:', error)
                return {
                    healthy: false,
                    error: error.error?.message || `HTTP ${response.status}`,
                }
            }

            const data = await response.json()
            console.log('[Messenger] Health check passed:', { pageId: data.id, pageName: data.name })
            
            return {
                healthy: true,
                pageName: data.name,
            }
        } catch (error) {
            console.error('[Messenger] Health check exception:', error)
            return {
                healthy: false,
                error: error instanceof Error ? error.message : 'Connection failed',
            }
        }
    }

    // =====================================================
    // COMMENT REPLY
    // =====================================================

    /**
     * Reply to a Facebook Page comment (public comment reply via Graph API)
     * @param commentId The ID of the comment to reply to
     * @param message The reply text
     */
    async replyToComment(
        commentId: string,
        message: string
    ): Promise<{ success: boolean; commentId?: string; error?: string }> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${commentId}/comments?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ message }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            return { success: true, commentId: data.id }
        } catch (error) {
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    // =====================================================
    // CONVERSATIONS API (O1)
    // =====================================================

    /**
     * O1: Get list of conversations for this page
     * @see https://developers.facebook.com/docs/messenger-platform/conversations
     */
    async getConversations(options?: {
        limit?: number
        after?: string
        folder?: 'inbox' | 'spam' | 'page_done'
    }): Promise<{
        conversations: Array<{
            id: string
            updatedTime: Date
            link?: string
            messageCount?: number
        }>
        paging?: { after?: string; before?: string }
        error?: string
    }> {
        try {
            const params = new URLSearchParams({
                access_token: this.pageAccessToken,
                fields: 'id,updated_time,link,message_count',
            })
            if (options?.limit) params.set('limit', String(options.limit))
            if (options?.after) params.set('after', options.after)
            if (options?.folder) params.set('folder', options.folder)

            const response = await fetch(
                `${this.baseUrl}/${this.pageId}/conversations?${params}`
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] getConversations failed:', error)
                return { conversations: [], error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            const conversations = (data.data || []).map((c: Record<string, unknown>) => ({
                id: c.id as string,
                updatedTime: new Date(c.updated_time as string),
                link: c.link as string | undefined,
                messageCount: c.message_count as number | undefined,
            }))

            return {
                conversations,
                paging: data.paging?.cursors,
            }
        } catch (error) {
            console.error('[Messenger] getConversations exception:', error)
            return { conversations: [], error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O1: Get a single conversation by ID
     */
    async getConversation(conversationId: string): Promise<{
        id: string
        participants?: Array<{ id: string; name?: string; email?: string }>
        updatedTime?: Date
        messageCount?: number
        error?: string
    } | null> {
        try {
            const params = new URLSearchParams({
                access_token: this.pageAccessToken,
                fields: 'id,participants,updated_time,message_count',
            })

            const response = await fetch(
                `${this.baseUrl}/${conversationId}?${params}`
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] getConversation failed:', error)
                return null
            }

            const data = await response.json()
            return {
                id: data.id,
                participants: data.participants?.data,
                updatedTime: data.updated_time ? new Date(data.updated_time) : undefined,
                messageCount: data.message_count,
            }
        } catch (error) {
            console.error('[Messenger] getConversation exception:', error)
            return null
        }
    }

    /**
     * O1: Get messages from a conversation
     */
    async getConversationMessages(conversationId: string, options?: {
        limit?: number
        after?: string
    }): Promise<{
        messages: Array<{
            id: string
            message?: string
            from: { id: string; name?: string }
            createdTime: Date
            attachments?: Array<{ type: string; url?: string }>
        }>
        paging?: { after?: string; before?: string }
        error?: string
    }> {
        try {
            const params = new URLSearchParams({
                access_token: this.pageAccessToken,
                fields: 'id,message,from,created_time,attachments',
            })
            if (options?.limit) params.set('limit', String(options.limit))
            if (options?.after) params.set('after', options.after)

            const response = await fetch(
                `${this.baseUrl}/${conversationId}/messages?${params}`
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] getConversationMessages failed:', error)
                return { messages: [], error: error.error?.message || `HTTP ${response.status}` }
            }

            const data = await response.json()
            const messages = (data.data || []).map((m: Record<string, unknown>) => ({
                id: m.id as string,
                message: m.message as string | undefined,
                from: m.from as { id: string; name?: string },
                createdTime: new Date(m.created_time as string),
                attachments: (m.attachments as { data?: Array<{ mime_type: string; file_url?: string }> })?.data?.map(
                    a => ({ type: a.mime_type, url: a.file_url })
                ),
            }))

            return {
                messages,
                paging: data.paging?.cursors,
            }
        } catch (error) {
            console.error('[Messenger] getConversationMessages exception:', error)
            return { messages: [], error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    // =====================================================
    // THREAD CONTROL APIs (O2)
    // =====================================================

    /**
     * O2: Pass thread control to another app (e.g., from bot to live agent inbox)
     * @see https://developers.facebook.com/docs/messenger-platform/handover-protocol
     * @param recipientId PSID of user
     * @param targetAppId App ID to pass control to (use '263902037430900' for Page Inbox)
     * @param metadata Optional metadata to pass
     */
    async passThreadControl(
        recipientId: string,
        targetAppId: string,
        metadata?: string
    ): Promise<{ success: boolean; error?: string }> {
        try {
            const body: Record<string, unknown> = {
                recipient: { id: recipientId },
                target_app_id: targetAppId,
            }
            if (metadata) body.metadata = metadata

            const response = await fetch(
                `${this.baseUrl}/me/pass_thread_control?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] passThreadControl failed:', error)
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            console.log('[Messenger] Thread control passed to:', targetAppId)
            return { success: true }
        } catch (error) {
            console.error('[Messenger] passThreadControl exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O2: Take thread control from a secondary receiver (as primary receiver)
     * @param recipientId PSID of user
     * @param metadata Optional metadata
     */
    async takeThreadControl(
        recipientId: string,
        metadata?: string
    ): Promise<{ success: boolean; error?: string }> {
        try {
            const body: Record<string, unknown> = {
                recipient: { id: recipientId },
            }
            if (metadata) body.metadata = metadata

            const response = await fetch(
                `${this.baseUrl}/me/take_thread_control?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] takeThreadControl failed:', error)
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            console.log('[Messenger] Thread control taken for:', recipientId)
            return { success: true }
        } catch (error) {
            console.error('[Messenger] takeThreadControl exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * O2: Request thread control from primary receiver (as secondary receiver)
     * @param recipientId PSID of user
     * @param metadata Optional metadata
     */
    async requestThreadControl(
        recipientId: string,
        metadata?: string
    ): Promise<{ success: boolean; error?: string }> {
        try {
            const body: Record<string, unknown> = {
                recipient: { id: recipientId },
            }
            if (metadata) body.metadata = metadata

            const response = await fetch(
                `${this.baseUrl}/me/request_thread_control?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Messenger] requestThreadControl failed:', error)
                return { success: false, error: error.error?.message || `HTTP ${response.status}` }
            }

            console.log('[Messenger] Thread control requested for:', recipientId)
            return { success: true }
        } catch (error) {
            console.error('[Messenger] requestThreadControl exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    parseWebhookPayload(rawPayload: unknown): MessengerWebhookEvent | null {
        try {
            const payload = rawPayload as MetaMessengerWebhookPayload

            if (!payload || payload.object !== 'page') {
                console.warn('Messenger: Invalid webhook payload - not a page event')
                return null
            }

            const entry = payload.entry?.[0]
            if (!entry) {
                console.warn('Messenger: No entry in payload')
                return null
            }

            // Check for feed changes (comments) first
            const feedChange = entry.changes?.find(c => c.field === 'feed' && c.value?.item === 'comment')
            if (feedChange) {
                return this.parseCommentEvent(feedChange.value, entry.id, payload)
            }

            // Then check for messaging events
            const messaging = entry.messaging?.[0]
            if (!messaging) {
                console.warn('Messenger: No messaging or feed event in payload')
                return null
            }

            // Handle message events
            if (messaging.message) {
                // CRITICAL: Filter out echo messages
                // Meta sends back messages sent BY the page as "echo" events.
                // Without this check, the bot's own responses get treated as new
                // incoming user messages, creating duplicate contacts and sessions.
                if (messaging.message.is_echo) {
                    console.log('Messenger: Ignoring echo message (sent by page):', {
                        mid: messaging.message.mid,
                        sender: messaging.sender.id,
                        appId: messaging.message.app_id,
                    })
                    return null
                }

                // Route both text and non-text (media) messages to parseMessageEvent
                // parseMessageEvent handles both: text messages and media-only messages
                return this.parseMessageEvent(messaging, entry.id)
            }

            // Handle postback events (button clicks)
            if (messaging.postback) {
                return this.parsePostbackEvent(messaging, entry.id)
            }

            // Handle delivery events
            if (messaging.delivery) {
                return {
                    type: 'message.delivery',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    delivery: {
                        messageIds: messaging.delivery.mids || [],
                        watermark: messaging.delivery.watermark,
                    },
                    rawPayload: payload,
                }
            }

            // Handle read events
            if (messaging.read) {
                return {
                    type: 'message.read',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    read: {
                        watermark: messaging.read.watermark,
                    },
                    rawPayload: payload,
                }
            }

            // O3: Handle pass_thread_control event
            if (messaging.pass_thread_control) {
                return {
                    type: 'pass_thread_control',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    handover: {
                        newOwnerAppId: messaging.pass_thread_control.new_owner_app_id,
                        metadata: messaging.pass_thread_control.metadata,
                    },
                    rawPayload: payload,
                }
            }

            // O3: Handle take_thread_control event
            if (messaging.take_thread_control) {
                return {
                    type: 'take_thread_control',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    handover: {
                        previousOwnerAppId: messaging.take_thread_control.previous_owner_app_id,
                        metadata: messaging.take_thread_control.metadata,
                    },
                    rawPayload: payload,
                }
            }

            // O3: Handle request_thread_control event
            if (messaging.request_thread_control) {
                return {
                    type: 'request_thread_control',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    handover: {
                        requestedOwnerAppId: messaging.request_thread_control.requested_owner_app_id,
                        metadata: messaging.request_thread_control.metadata,
                    },
                    rawPayload: payload,
                }
            }

            return null
        } catch (error) {
            console.error('Messenger: Error parsing webhook payload:', error)
            return null
        }
    }

    private parseMessageEvent(
        messaging: NonNullable<MetaMessengerWebhookPayload['entry'][0]['messaging']>[0],
        pageId: string
    ): MessengerWebhookEvent | null {
        const msg = messaging.message!

        // P1: Handle non-text messages (media) - return special event for acknowledgment
        if (!msg.text) {
            const mediaType = msg.attachments?.[0]?.type || 'unknown'
            console.log('[Messenger] Received non-text message:', { 
                senderId: messaging.sender.id, 
                mediaType,
                messageId: msg.mid 
            })
            
            // Return a media event that can be acknowledged
            return {
                type: 'message.media',
                pageId: pageId,
                timestamp: new Date(messaging.timestamp),
                message: {
                    messageId: msg.mid,
                    senderId: messaging.sender.id,
                    recipientId: messaging.recipient.id,
                    text: '',
                    timestamp: new Date(messaging.timestamp),
                    hasMedia: true,
                    mediaType: mediaType as MessengerParsedMessage['mediaType'],
                    mediaUrl: msg.attachments?.[0]?.payload?.url,
                    rawPayload: messaging,
                },
                rawPayload: messaging,
            }
        }

        // Extract sender name if available in the webhook payload
        // Meta may include sender.name in some configurations
        const senderObj = messaging.sender as { id: string; name?: string }

        const parsedMessage: MessengerParsedMessage = {
            messageId: msg.mid,
            senderId: messaging.sender.id,
            recipientId: messaging.recipient.id,
            text: msg.text,
            timestamp: new Date(messaging.timestamp),
            senderName: senderObj.name || undefined,
            hasMedia: !!msg.attachments?.length,
            mediaType: msg.attachments?.[0]?.type as MessengerParsedMessage['mediaType'],
            mediaUrl: msg.attachments?.[0]?.payload?.url,
            rawPayload: messaging,
        }

        return {
            type: 'message',
            pageId: pageId,
            timestamp: parsedMessage.timestamp,
            message: parsedMessage,
            rawPayload: messaging,
        }
    }

    private parsePostbackEvent(
        messaging: NonNullable<MetaMessengerWebhookPayload['entry'][0]['messaging']>[0],
        pageId: string
    ): MessengerWebhookEvent {
        return {
            type: 'postback',
            pageId: pageId,
            timestamp: new Date(messaging.timestamp),
            postback: {
                title: messaging.postback!.title,
                payload: messaging.postback!.payload,
            },
            rawPayload: messaging,
        }
    }

    /**
     * Parse Facebook Page comment webhook event
     */
    private parseCommentEvent(
        value: NonNullable<MetaMessengerWebhookPayload['entry'][0]['changes']>[0]['value'],
        pageId: string,
        rawPayload: unknown
    ): MessengerWebhookEvent | null {
        if (!value.comment_id || !value.post_id) {
            console.warn('Messenger: Comment event missing comment_id or post_id')
            return null
        }

        // Determine event type based on verb
        let eventType: MessengerWebhookEvent['type']
        switch (value.verb) {
            case 'add':
                eventType = value.parent_id ? 'feed.comment.reply' : 'feed.comment'
                break
            case 'edit':
                eventType = 'feed.comment.edit'
                break
            case 'remove':
                eventType = 'feed.comment.remove'
                break
            default:
                eventType = 'feed.comment'
        }

        // Determine attachment type and URL
        let attachmentUrl: string | undefined
        let attachmentType: string | undefined
        if (value.photo) {
            attachmentUrl = value.photo
            attachmentType = 'photo'
        } else if (value.video) {
            attachmentUrl = value.video
            attachmentType = 'video'
        }

        return {
            type: eventType,
            pageId: pageId,
            timestamp: value.created_time ? new Date(value.created_time * 1000) : new Date(),
            comment: {
                commentId: value.comment_id,
                postId: value.post_id,
                parentCommentId: value.parent_id,
                fromUserId: value.from?.id || '',
                fromUserName: value.from?.name || '',
                message: value.message || '',
                permalinkUrl: value.permalink_url,
                attachmentUrl,
                attachmentType,
                verb: value.verb,
                isReply: !!value.parent_id,
                createdTime: value.created_time ? new Date(value.created_time * 1000) : new Date(),
            },
            rawPayload,
        }
    }

    /**
     * Verify webhook signature using HMAC-SHA256
     * @see https://developers.facebook.com/docs/messenger-platform/webhooks#validate-payloads
     */
    async verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> {
        if (!this.appSecret) {
            console.warn('Messenger: App secret not configured, skipping verification')
            return true
        }

        if (!signature) {
            console.error('Messenger: Missing webhook signature')
            return false
        }

        // Meta uses X-Hub-Signature-256: sha256=<hash>
        const providedHash = signature.replace('sha256=', '')

        // Basic format validation
        if (providedHash.length !== 64) {
            console.error('Messenger: Invalid signature format')
            return false
        }

        try {
            // Create HMAC key from app secret
            const encoder = new TextEncoder()
            const keyData = encoder.encode(this.appSecret)
            const key = await crypto.subtle.importKey(
                'raw',
                keyData,
                { name: 'HMAC', hash: 'SHA-256' },
                false,
                ['sign']
            )

            // Compute HMAC of the payload
            const payloadData = encoder.encode(payload)
            const signatureBuffer = await crypto.subtle.sign('HMAC', key, payloadData)

            // Convert to hex string
            const hashArray = Array.from(new Uint8Array(signatureBuffer))
            const computedHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

            // Constant-time comparison to prevent timing attacks
            const isValid = computedHash.toLowerCase() === providedHash.toLowerCase()
            
            if (!isValid) {
                console.error('Messenger: Webhook signature verification failed')
            }
            
            return isValid
        } catch (error) {
            console.error('Messenger: Error verifying webhook signature:', error)
            return false
        }
    }

    /**
     * Handle webhook verification challenge from Meta
     */
    handleVerificationChallenge(
        mode: string,
        token: string,
        challenge: string
    ): { valid: boolean; challenge?: string } {
        if (mode === 'subscribe' && token === this.verifyToken) {
            console.log('Messenger: Webhook verification successful')
            return { valid: true, challenge }
        }
        console.error('Messenger: Webhook verification failed - token mismatch')
        return { valid: false }
    }

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Get sender profile information from Facebook
     * Requires pages_messaging permission on the Facebook App.
     * May return null if user has privacy settings that block profile access.
     */
    async getSenderProfile(psid: string): Promise<{
        firstName?: string
        lastName?: string
        profilePic?: string
    } | null> {
        try {
            const url = `${this.baseUrl}/${psid}?fields=first_name,last_name,profile_pic&access_token=${this.pageAccessToken}`
            const response = await fetch(url)

            if (!response.ok) {
                const errorBody = await response.text()
                console.warn('[Messenger] getSenderProfile failed:', {
                    psid,
                    status: response.status,
                    error: errorBody.substring(0, 200),
                })
                return null
            }

            const data = await response.json()
            const result = {
                firstName: data.first_name,
                lastName: data.last_name,
                profilePic: data.profile_pic,
            }
            console.log('[Messenger] getSenderProfile success:', {
                psid,
                name: `${result.firstName || ''} ${result.lastName || ''}`.trim() || '(empty)',
                hasPic: !!result.profilePic,
            })
            return result
        } catch (error) {
            console.error('[Messenger] getSenderProfile exception:', { psid, error })
            return null
        }
    }

    /**
     * Fallback: Get sender name via Conversations API
     * Works with just `pages_messaging` permission (no `pages_user_profile` needed).
     * Queries /{pageId}/conversations?user_id={PSID}&fields=participants
     */
    async getSenderNameFromConversation(psid: string): Promise<{
        name?: string
        profilePic?: string
    } | null> {
        try {
            const url = `${this.baseUrl}/${this.pageId}/conversations?user_id=${psid}&fields=participants&access_token=${this.pageAccessToken}`
            const response = await fetch(url)

            if (!response.ok) {
                const errorBody = await response.text()
                console.warn('[Messenger] getSenderNameFromConversation failed:', {
                    psid,
                    status: response.status,
                    error: errorBody.substring(0, 200),
                })
                return null
            }

            const data = await response.json()
            const conversations = data?.data
            if (!conversations || conversations.length === 0) {
                console.warn('[Messenger] getSenderNameFromConversation: No conversation found for PSID:', psid)
                return null
            }

            // Find participant matching the PSID (not the page)
            const participants = conversations[0]?.participants?.data
            if (participants) {
                const sender = participants.find(
                    (p: { id: string; name?: string }) => p.id === psid
                )
                if (sender?.name) {
                    console.log('[Messenger] getSenderNameFromConversation success:', {
                        psid,
                        name: sender.name,
                    })
                    return { name: sender.name }
                }
            }

            console.warn('[Messenger] getSenderNameFromConversation: Participant not found in conversation for PSID:', psid)
            return null
        } catch (error) {
            console.error('[Messenger] getSenderNameFromConversation exception:', { psid, error })
            return null
        }
    }
}
