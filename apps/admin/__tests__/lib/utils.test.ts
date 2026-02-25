import { 
  cn, 
  formatDate, 
  formatDateTime, 
  formatRelativeTime,
  truncate,
  capitalize,
  slugify,
  formatNumber,
  formatCurrency,
  formatFileSize,
  isValidEmail,
  isValidUrl,
  getStatusColor,
  getPriorityColor,
  generateTicketNumber,
  parseTicketNumber
} from '@/lib/utils'

describe('Utils Library', () => {
  describe('cn function', () => {
    it('merges class names correctly', () => {
      expect(cn('btn', 'btn-primary')).toBe('btn btn-primary')
    })

    it('handles conditional classes', () => {
      expect(cn('btn', true && 'active', false && 'disabled')).toBe('btn active')
    })

    it('handles Tailwind conflicts', () => {
      expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4')
    })
  })

  describe('Date formatting functions', () => {
    const testDate = new Date('2024-01-15T10:30:00Z')

    it('formats date correctly', () => {
      const formatted = formatDate(testDate, 'yyyy-MM-dd')
      expect(formatted).toBe('2024-01-15')
    })

    it('formats datetime correctly', () => {
      const formatted = formatDateTime(testDate)
      expect(formatted).toMatch(/Jan 15, 2024/)
    })

    it('handles invalid dates', () => {
      expect(formatDate('invalid')).toBe('Invalid date')
    })

    it('formats relative time', () => {
      const now = new Date()
      const past = new Date(now.getTime() - 60000) // 1 minute ago
      const formatted = formatRelativeTime(past)
      expect(formatted).toMatch(/ago/)
    })
  })

  describe('String utilities', () => {
    it('truncates text correctly', () => {
      const longText = 'This is a very long text that should be truncated'
      expect(truncate(longText, 20)).toBe('This is a very long...')
    })

    it('does not truncate short text', () => {
      const shortText = 'Short text'
      expect(truncate(shortText, 20)).toBe('Short text')
    })

    it('capitalizes text correctly', () => {
      expect(capitalize('hello world')).toBe('Hello world')
      expect(capitalize('HELLO')).toBe('Hello')
      expect(capitalize('')).toBe('')
    })

    it('creates valid slugs', () => {
      expect(slugify('Hello World!')).toBe('hello-world')
      expect(slugify('Test & Special Characters')).toBe('test-special-characters')
      expect(slugify('  Multiple   Spaces  ')).toBe('multiple-spaces')
    })
  })

  describe('Number formatting', () => {
    it('formats numbers with commas', () => {
      expect(formatNumber(1234567)).toBe('1,234,567')
    })

    it('formats currency correctly', () => {
      expect(formatCurrency(1234.56)).toBe('$1,234.56')
      expect(formatCurrency(1234.56, 'EUR')).toMatch(/1,234.56/)
    })

    it('formats file sizes correctly', () => {
      expect(formatFileSize(0)).toBe('0 Bytes')
      expect(formatFileSize(1024)).toBe('1 KB')
      expect(formatFileSize(1048576)).toBe('1 MB')
      expect(formatFileSize(1073741824)).toBe('1 GB')
    })
  })

  describe('Validation utilities', () => {
    it('validates emails correctly', () => {
      expect(isValidEmail('test@example.com')).toBe(true)
      expect(isValidEmail('user@domain.co.uk')).toBe(true)
      expect(isValidEmail('invalid-email')).toBe(false)
      expect(isValidEmail('test@')).toBe(false)
      expect(isValidEmail('@example.com')).toBe(false)
    })

    it('validates URLs correctly', () => {
      expect(isValidUrl('https://example.com')).toBe(true)
      expect(isValidUrl('http://localhost:3000')).toBe(true)
      expect(isValidUrl('ftp://files.example.com')).toBe(true)
      expect(isValidUrl('invalid-url')).toBe(false)
      expect(isValidUrl('example.com')).toBe(false)
    })
  })

  describe('HSA specific utilities', () => {
    it('returns correct status colors', () => {
      expect(getStatusColor('open')).toBe('blue')
      expect(getStatusColor('in_progress')).toBe('yellow')
      expect(getStatusColor('in-progress')).toBe('yellow')
      expect(getStatusColor('resolved')).toBe('green')
      expect(getStatusColor('closed')).toBe('gray')
      expect(getStatusColor('unknown')).toBe('gray')
    })

    it('returns correct priority colors', () => {
      expect(getPriorityColor('critical')).toBe('red')
      expect(getPriorityColor('CRITICAL')).toBe('red')
      expect(getPriorityColor('high')).toBe('orange')
      expect(getPriorityColor('medium')).toBe('yellow')
      expect(getPriorityColor('low')).toBe('green')
      expect(getPriorityColor('unknown')).toBe('gray')
    })

    it('generates valid ticket numbers', () => {
      const ticketNumber = generateTicketNumber()
      expect(ticketNumber).toMatch(/^T-\d+-\d{3}$/)
      
      const customPrefix = generateTicketNumber('HSA')
      expect(customPrefix).toMatch(/^HSA-\d+-\d{3}$/)
    })

    it('parses ticket numbers correctly', () => {
      const ticketNumber = 'T-1640995200000-123'
      const parsed = parseTicketNumber(ticketNumber)
      
      expect(parsed).toBeTruthy()
      expect(parsed?.prefix).toBe('T')
      expect(parsed?.sequence).toBe('123')
      expect(parsed?.timestamp).toBe(1640995200000)
      expect(parsed?.date).toBeInstanceOf(Date)
    })

    it('handles invalid ticket numbers', () => {
      expect(parseTicketNumber('invalid')).toBe(null)
      expect(parseTicketNumber('T-123')).toBe(null)
    })
  })

  describe('Array utilities', () => {
    const testArray = [
      { id: 1, category: 'A', value: 10 },
      { id: 2, category: 'B', value: 20 },
      { id: 3, category: 'A', value: 15 },
    ]

    // Note: groupBy, sortBy, etc. would need to be imported if implemented
    // These are placeholder tests for when those functions are added
  })

  describe('Error handling', () => {
    it('handles storage operations gracefully', () => {
      // Mock localStorage to throw an error
      const originalLocalStorage = global.localStorage
      delete (global as { localStorage?: Storage }).localStorage
      
      // Test functions that use localStorage
      // This would test getLocalStorage, setLocalStorage if they exist
      
      // Restore localStorage
      global.localStorage = originalLocalStorage
    })
  })
})
