/**
 * Security utilities for landing page components
 * Provides URL validation and HTML sanitization
 */

/**
 * Allowed URL protocols for links
 */
const ALLOWED_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:']

/**
 * Validate URL to prevent XSS via javascript: or data: URLs
 * @param url - URL string to validate
 * @returns true if URL is safe, false otherwise
 */
export function isValidUrl(url: string | null | undefined): boolean {
    if (!url || typeof url !== 'string') return false
    
    const trimmed = url.trim()
    
    // Allow relative URLs (starting with / or #)
    if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
        return true
    }
    
    // Allow anchor links within page
    if (trimmed.startsWith('#')) {
        return true
    }
    
    try {
        const parsed = new URL(trimmed)
        return ALLOWED_PROTOCOLS.includes(parsed.protocol)
    } catch {
        // If URL parsing fails, check if it looks like a relative path
        return !trimmed.includes(':') || trimmed.startsWith('/')
    }
}

/**
 * Sanitize URL - returns safe URL or fallback
 * @param url - URL to sanitize
 * @param fallback - Fallback URL if invalid (default: '#')
 * @returns Safe URL string
 */
export function sanitizeUrl(url: string | null | undefined, fallback = '#'): string {
    if (isValidUrl(url)) {
        return url!.trim()
    }
    return fallback
}

/**
 * Basic HTML tag whitelist for sanitization
 */
const ALLOWED_TAGS = [
    'p', 'br', 'b', 'i', 'u', 'strong', 'em', 'span', 'div',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li',
    'a', 'img',
    'blockquote', 'pre', 'code',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
]

/**
 * Allowed attributes per tag
 */
const ALLOWED_ATTRIBUTES: Record<string, string[]> = {
    '*': ['class', 'style', 'id'],
    'a': ['href', 'target', 'rel', 'title'],
    'img': ['src', 'alt', 'width', 'height', 'loading'],
    'td': ['colspan', 'rowspan'],
    'th': ['colspan', 'rowspan'],
}

/**
 * Simple HTML sanitizer (for basic use cases)
 * For production, consider using DOMPurify library
 * @param html - HTML string to sanitize
 * @returns Sanitized HTML string
 */
export function sanitizeHtml(html: string | null | undefined): string {
    if (!html || typeof html !== 'string') return ''
    
    // Remove script tags and their content
    let sanitized = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    
    // Remove event handlers (onclick, onerror, etc.)
    sanitized = sanitized.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '')
    sanitized = sanitized.replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '')
    
    // Remove javascript: URLs
    sanitized = sanitized.replace(/javascript\s*:/gi, '')
    
    // Remove data: URLs (potential XSS vector)
    sanitized = sanitized.replace(/data\s*:/gi, '')
    
    // Remove vbscript: URLs
    sanitized = sanitized.replace(/vbscript\s*:/gi, '')
    
    // Remove style tags
    sanitized = sanitized.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    
    // Remove iframe, object, embed tags
    sanitized = sanitized.replace(/<(iframe|object|embed|form|input|button)[^>]*>.*?<\/\1>/gi, '')
    sanitized = sanitized.replace(/<(iframe|object|embed|form|input|button)[^>]*\/?>/gi, '')
    
    return sanitized.trim()
}

/**
 * Escape HTML entities to prevent XSS
 * Use this for text content that should not contain HTML
 * @param text - Text to escape
 * @returns Escaped text safe for HTML rendering
 */
export function escapeHtml(text: string | null | undefined): string {
    if (!text || typeof text !== 'string') return ''
    
    const htmlEntities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '/': '&#x2F;',
        '`': '&#x60;',
        '=': '&#x3D;',
    }
    
    return text.replace(/[&<>"'`=/]/g, char => htmlEntities[char] || char)
}

/**
 * Validate and sanitize image URL
 * @param url - Image URL to validate
 * @returns Safe image URL or empty string
 */
export function sanitizeImageUrl(url: string | null | undefined): string {
    if (!url || typeof url !== 'string') return ''
    
    const trimmed = url.trim()
    
    // Allow relative URLs
    if (trimmed.startsWith('/')) {
        return trimmed
    }
    
    try {
        const parsed = new URL(trimmed)
        
        // Only allow http/https for images
        if (!['http:', 'https:'].includes(parsed.protocol)) {
            return ''
        }
        
        // Basic check for image-like extensions (optional)
        const path = parsed.pathname.toLowerCase()
        const imageExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.avif', '.ico']
        const hasImageExtension = imageExtensions.some(ext => path.endsWith(ext))
        
        // Allow URLs without extension (could be dynamic image servers)
        return trimmed
    } catch {
        return ''
    }
}

/**
 * Create safe link props for <a> tags
 * Adds appropriate rel attributes for external links
 * @param href - Link URL
 * @param isExternal - Whether link is external (optional, auto-detected if not provided)
 * @returns Object with safe href, target, and rel attributes
 */
export function getSafeLinkProps(
    href: string | null | undefined,
    isExternal?: boolean
): { href: string; target?: string; rel?: string } {
    const safeHref = sanitizeUrl(href)
    
    // Detect if external
    const external = isExternal ?? (
        safeHref.startsWith('http://') || 
        safeHref.startsWith('https://') ||
        safeHref.startsWith('mailto:') ||
        safeHref.startsWith('tel:')
    )
    
    if (external && !safeHref.startsWith('mailto:') && !safeHref.startsWith('tel:')) {
        return {
            href: safeHref,
            target: '_blank',
            rel: 'noopener noreferrer',
        }
    }
    
    return { href: safeHref }
}
