import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { format, isValid, parseISO } from "date-fns"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format a date with date-fns
 * @param date - Date string or Date object
 * @param formatStr - Format string (default: 'yyyy-MM-dd')
 * @returns Formatted date string or 'Invalid date' if invalid
 */
export function formatDate(date: string | Date, formatStr: string = 'yyyy-MM-dd'): string {
  try {
    const dateObj = typeof date === 'string' ? parseISO(date) : date
    if (!isValid(dateObj)) {
      return 'Invalid date'
    }
    return format(dateObj, formatStr)
  } catch {
    return 'Invalid date'
  }
}

/**
 * Format a date as a relative time string (e.g., "2 hours ago", "3 days ago")
 */
export function formatRelativeTime(date: string | Date): string {
  const now = new Date()
  const then = new Date(date)
  const diffMs = now.getTime() - then.getTime()
  const diffSeconds = Math.floor(diffMs / 1000)
  const diffMinutes = Math.floor(diffSeconds / 60)
  const diffHours = Math.floor(diffMinutes / 60)
  const diffDays = Math.floor(diffHours / 24)
  const diffWeeks = Math.floor(diffDays / 7)
  const diffMonths = Math.floor(diffDays / 30)

  if (diffSeconds < 60) {
    return 'just now'
  } else if (diffMinutes < 60) {
    return `${diffMinutes} minute${diffMinutes !== 1 ? 's' : ''} ago`
  } else if (diffHours < 24) {
    return `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`
  } else if (diffDays < 7) {
    return `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`
  } else if (diffWeeks < 4) {
    return `${diffWeeks} week${diffWeeks !== 1 ? 's' : ''} ago`
  } else {
    return `${diffMonths} month${diffMonths !== 1 ? 's' : ''} ago`
  }
}

/**
 * Format a date and time string (e.g., "Dec 5, 2024 at 3:45 PM")
 */
export function formatDateTime(date: string | Date): string {
  const d = new Date(date)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  }).format(d)
}

/**
 * Truncate a string to a specified length
 * @param str - String to truncate
 * @param length - Maximum length
 * @returns Truncated string with ellipsis if needed
 */
export function truncate(str: string, length: number): string {
  if (str.length <= length) {
    return str
  }
  return str.slice(0, length).trimEnd() + '...'
}

/**
 * Capitalize the first letter of a string
 * @param str - String to capitalize
 * @returns Capitalized string
 */
export function capitalize(str: string): string {
  if (!str) return ''
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
}

/**
 * Convert a string to a URL-friendly slug
 * @param str - String to slugify
 * @returns Slugified string
 */
export function slugify(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Format a number with commas
 * @param num - Number to format
 * @returns Formatted number string
 */
export function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-US').format(num)
}

/**
 * Format a number as currency
 * @param amount - Amount to format
 * @param currency - Currency code (default: 'USD')
 * @returns Formatted currency string
 */
export function formatCurrency(amount: number, currency: string = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
  }).format(amount)
}

/**
 * Format bytes as human-readable file size
 * @param bytes - Number of bytes
 * @returns Formatted file size string
 */
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  
  return Math.round(bytes / Math.pow(k, i)) + ' ' + sizes[i]
}

/**
 * Validate email address
 * @param email - Email address to validate
 * @returns True if valid email
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return emailRegex.test(email)
}

/**
 * Validate URL
 * @param url - URL to validate
 * @returns True if valid URL
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url)
    return true
  } catch {
    return false
  }
}

/**
 * Get color for ticket status
 * @param status - Ticket status
 * @returns Color name
 */
export function getStatusColor(status: string): string {
  const normalizedStatus = status.toLowerCase().replace(/-/g, '_')
  
  const colorMap: Record<string, string> = {
    'open': 'blue',
    'in_progress': 'yellow',
    'pending': 'orange',
    'resolved': 'green',
    'closed': 'gray',
    'solved': 'green',
  }
  
  return colorMap[normalizedStatus] || 'gray'
}

/**
 * Get color for ticket priority
 * @param priority - Ticket priority
 * @returns Color name
 */
export function getPriorityColor(priority: string): string {
  const normalizedPriority = priority.toLowerCase()
  
  const colorMap: Record<string, string> = {
    'critical': 'red',
    'high': 'orange',
    'medium': 'yellow',
    'low': 'green',
  }
  
  return colorMap[normalizedPriority] || 'gray'
}

/**
 * Generate a unique ticket number
 * @param prefix - Ticket prefix (default: 'T')
 * @returns Generated ticket number
 */
export function generateTicketNumber(prefix: string = 'T'): string {
  const timestamp = Date.now()
  const sequence = Math.floor(Math.random() * 1000).toString().padStart(3, '0')
  return `${prefix}-${timestamp}-${sequence}`
}

/**
 * Parse a ticket number into its components
 * @param ticketNumber - Ticket number to parse
 * @returns Parsed ticket components or null if invalid
 */
export function parseTicketNumber(ticketNumber: string): { 
  prefix: string
  timestamp: number
  sequence: string
  date: Date
} | null {
  const match = ticketNumber.match(/^([A-Z]+)-(\d+)-(\d{3})$/)
  
  if (!match) {
    return null
  }
  
  const [, prefix, timestampStr, sequence] = match
  const timestamp = parseInt(timestampStr, 10)
  
  return {
    prefix,
    timestamp,
    sequence,
    date: new Date(timestamp),
  }
}
