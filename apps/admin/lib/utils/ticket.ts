/**
 * Ticket utility functions
 * 
 * Standardized helpers for ticket formatting and operations
 */

/**
 * Format a ticket number into the standardized display format
 * @param num - Ticket number (integer or string)
 * @returns Formatted ticket number like "TKT-000001"
 */
export function formatTicketNumber(num: number | string): string {
  const n = typeof num === 'string' 
    ? parseInt(num.replace(/\D/g, ''), 10) 
    : num
  
  if (isNaN(n)) {
    return 'TKT-??????'
  }
  
  return `TKT-${n.toString().padStart(6, '0')}`
}

/**
 * Parse a formatted ticket number back to the raw number
 * @param formatted - Formatted ticket number like "TKT-000001"
 * @returns Raw ticket number as integer
 */
export function parseTicketNumber(formatted: string): number {
  const match = formatted.match(/TKT-(\d+)/i)
  return match ? parseInt(match[1], 10) : 0
}

/**
 * Get status display name in Arabic
 */
export function getStatusDisplayName(status: string): string {
  const statusMap: Record<string, string> = {
    'open': 'مفتوح',
    'in_progress': 'قيد المعالجة',
    'pending': 'في الانتظار',
    'resolved': 'تم الحل',
    'closed': 'مغلق'
  }
  return statusMap[status] || status
}

/**
 * Get status color class
 */
export function getStatusColor(status: string): string {
  const colorMap: Record<string, string> = {
    'open': 'bg-blue-100 text-blue-800',
    'in_progress': 'bg-yellow-100 text-yellow-800',
    'pending': 'bg-orange-100 text-orange-800',
    'resolved': 'bg-green-100 text-green-800',
    'closed': 'bg-gray-100 text-gray-800'
  }
  return colorMap[status] || 'bg-gray-100 text-gray-800'
}

/**
 * Check if a status transition is valid
 */
export function isValidStatusTransition(from: string, to: string): boolean {
  if (from === to) return true
  if (from === 'closed') return false
  
  const validTransitions: Record<string, string[]> = {
    'open': ['in_progress', 'pending', 'resolved', 'closed'],
    'in_progress': ['open', 'pending', 'resolved', 'closed'],
    'pending': ['open', 'in_progress', 'resolved', 'closed'],
    'resolved': ['in_progress', 'closed']
  }
  
  return validTransitions[from]?.includes(to) ?? false
}
