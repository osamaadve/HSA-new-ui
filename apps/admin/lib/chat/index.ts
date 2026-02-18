/**
 * Chat Utilities Index
 * 
 * Exports formatters and helpers for service/product display in chat
 */

// Formatters
export {
    // WhatsApp/Messenger formatters
    formatServiceForWhatsApp,
    formatProductForWhatsApp,
    formatServiceListForWhatsApp,
    formatProductListForWhatsApp,
    // Markdown formatters (web chat)
    formatServiceForMarkdown,
    formatProductForMarkdown,
    // Rich card converters
    serviceToRichCard,
    productToRichCard,
    // Detection helpers
    extractServiceMentions,
    extractProductMentions,
} from "./formatters"

// Types
export type {
    ServiceForChat,
    ProductForChat,
    RichCardData,
} from "./formatters"
