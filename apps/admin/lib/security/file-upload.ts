// =====================================================
// FILE UPLOAD SECURITY
// =====================================================
// Validates file uploads to prevent security vulnerabilities
// =====================================================

/**
 * Allowed file types by category
 */
export const ALLOWED_FILE_TYPES = {
  images: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'],
  documents: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'text/plain',
    'text/csv'
  ],
  archives: [
    'application/zip',
    'application/x-zip-compressed',
    'application/x-rar-compressed',
    'application/x-7z-compressed'
  ]
} as const

/**
 * File size limits (in bytes)
 */
export const FILE_SIZE_LIMITS = {
  image: 5 * 1024 * 1024,      // 5MB
  document: 10 * 1024 * 1024,  // 10MB
  archive: 50 * 1024 * 1024,   // 50MB
  default: 10 * 1024 * 1024    // 10MB
} as const

/**
 * Dangerous file extensions that should never be allowed
 */
const DANGEROUS_EXTENSIONS = [
  'exe', 'bat', 'cmd', 'com', 'pif', 'scr', 'vbs', 'js', 'jar',
  'msi', 'app', 'deb', 'rpm', 'dmg', 'pkg', 'sh', 'bash', 'ps1'
]

/**
 * Magic numbers (file signatures) for common file types
 * Used to verify actual file type regardless of extension
 */
const FILE_SIGNATURES: Record<string, number[][]> = {
  'image/jpeg': [[0xFF, 0xD8, 0xFF]],
  'image/png': [[0x89, 0x50, 0x4E, 0x47]],
  'image/gif': [[0x47, 0x49, 0x46, 0x38]],
  'application/pdf': [[0x25, 0x50, 0x44, 0x46]],
  'application/zip': [[0x50, 0x4B, 0x03, 0x04], [0x50, 0x4B, 0x05, 0x06]],
}

/**
 * Validate file type against allowed types
 */
export function validateFileType(
  mimeType: string,
  allowedTypes: string[] = [...ALLOWED_FILE_TYPES.images, ...ALLOWED_FILE_TYPES.documents]
): boolean {
  return allowedTypes.includes(mimeType)
}

/**
 * Validate file size
 */
export function validateFileSize(
  fileSize: number,
  maxSize: number = FILE_SIZE_LIMITS.default
): { valid: boolean; error?: string } {
  if (fileSize === 0) {
    return { valid: false, error: 'File is empty' }
  }
  
  if (fileSize > maxSize) {
    const maxSizeMB = (maxSize / (1024 * 1024)).toFixed(2)
    return { 
      valid: false, 
      error: `File size exceeds maximum allowed size of ${maxSizeMB}MB` 
    }
  }
  
  return { valid: true }
}

/**
 * Validate file extension
 */
export function validateFileExtension(filename: string): { valid: boolean; error?: string } {
  const extension = filename.split('.').pop()?.toLowerCase()
  
  if (!extension) {
    return { valid: false, error: 'File has no extension' }
  }
  
  if (DANGEROUS_EXTENSIONS.includes(extension)) {
    return { valid: false, error: 'File type not allowed for security reasons' }
  }
  
  return { valid: true }
}

/**
 * Verify file signature (magic numbers)
 * Prevents file type spoofing
 */
export async function verifyFileSignature(
  file: File,
  expectedMimeType: string
): Promise<boolean> {
  try {
    const signatures = FILE_SIGNATURES[expectedMimeType]
    if (!signatures) {
      // If we don't have signature verification for this type, skip
      return true
    }

    const arrayBuffer = await file.arrayBuffer()
    const bytes = new Uint8Array(arrayBuffer).slice(0, 8)

    // Check if file starts with any of the expected signatures
    return signatures.some(signature => 
      signature.every((byte, index) => bytes[index] === byte)
    )
  } catch (error) {
    console.error('Error verifying file signature:', error)
    return false
  }
}

/**
 * Sanitize filename to prevent path traversal attacks
 */
export function sanitizeFilename(filename: string): string {
  // Remove path separators and null bytes
  let sanitized = filename.replace(/[\/\\:\x00]/g, '_')
  
  // Remove leading dots (hidden files)
  sanitized = sanitized.replace(/^\.+/, '')
  
  // Limit length
  const maxLength = 255
  if (sanitized.length > maxLength) {
    const ext = sanitized.split('.').pop()
    const nameWithoutExt = sanitized.substring(0, sanitized.lastIndexOf('.'))
    const truncatedName = nameWithoutExt.substring(0, maxLength - (ext?.length || 0) - 1)
    sanitized = ext ? `${truncatedName}.${ext}` : truncatedName
  }
  
  // Remove any remaining special characters except - _ .
  sanitized = sanitized.replace(/[^\w\-\.]/g, '_')
  
  return sanitized
}

/**
 * Generate secure random filename
 */
export function generateSecureFilename(originalFilename: string): string {
  const extension = originalFilename.split('.').pop()?.toLowerCase() || ''
  const timestamp = Date.now()
  const randomString = Math.random().toString(36).substring(2, 15)
  
  return `${timestamp}_${randomString}.${extension}`
}

/**
 * Comprehensive file validation
 */
export async function validateFile(
  file: File,
  options: {
    allowedTypes?: string[]
    maxSize?: number
    verifySignature?: boolean
  } = {}
): Promise<{ 
  valid: boolean
  errors: string[]
  sanitizedFilename?: string
}> {
  const errors: string[] = []
  
  // Validate filename
  const filenameValidation = validateFileExtension(file.name)
  if (!filenameValidation.valid) {
    errors.push(filenameValidation.error!)
  }
  
  // Validate file type
  const allowedTypes = options.allowedTypes || [
    ...ALLOWED_FILE_TYPES.images,
    ...ALLOWED_FILE_TYPES.documents
  ]
  
  if (!validateFileType(file.type, allowedTypes)) {
    errors.push(`File type ${file.type} is not allowed`)
  }
  
  // Validate file size
  const sizeValidation = validateFileSize(
    file.size,
    options.maxSize || FILE_SIZE_LIMITS.default
  )
  if (!sizeValidation.valid) {
    errors.push(sizeValidation.error!)
  }
  
  // Verify file signature
  if (options.verifySignature !== false) {
    const signatureValid = await verifyFileSignature(file, file.type)
    if (!signatureValid) {
      errors.push('File signature does not match declared type (possible spoofing)')
    }
  }
  
  const sanitizedFilename = sanitizeFilename(file.name)
  
  return {
    valid: errors.length === 0,
    errors,
    sanitizedFilename
  }
}

/**
 * Scan file for malicious content (basic patterns)
 * For production, integrate with proper antivirus/malware scanning service
 */
export async function scanFileContent(file: File): Promise<{
  safe: boolean
  threats: string[]
}> {
  const threats: string[] = []
  
  try {
    // For text-based files, check for suspicious patterns
    if (file.type.startsWith('text/') || file.type.includes('xml') || file.type.includes('svg')) {
      const text = await file.text()
      
      // Check for script tags
      if (/<script[\s\S]*?>[\s\S]*?<\/script>/gi.test(text)) {
        threats.push('Script tag detected')
      }
      
      // Check for event handlers
      if (/on\w+\s*=\s*["'][\s\S]*?["']/gi.test(text)) {
        threats.push('Event handler detected')
      }
      
      // Check for data URIs
      if (/data:[\w\/]+;base64,/gi.test(text)) {
        threats.push('Base64 data URI detected')
      }
      
      // Check for iframe
      if (/<iframe[\s\S]*?>/gi.test(text)) {
        threats.push('Iframe tag detected')
      }
    }
    
    // For SVG files, additional checks
    if (file.type === 'image/svg+xml') {
      const text = await file.text()
      
      // Check for external references
      if (/href\s*=\s*["']https?:\/\//gi.test(text)) {
        threats.push('External reference in SVG')
      }
      
      // Check for embedded scripts
      if (/<script/gi.test(text)) {
        threats.push('Script in SVG file')
      }
    }
  } catch (error) {
    console.error('Error scanning file content:', error)
    threats.push('Unable to scan file content')
  }
  
  return {
    safe: threats.length === 0,
    threats
  }
}

/**
 * Complete file upload validation with all checks
 */
export async function validateUpload(
  file: File,
  options: {
    allowedTypes?: string[]
    maxSize?: number
    scanContent?: boolean
  } = {}
): Promise<{
  valid: boolean
  errors: string[]
  warnings: string[]
  secureFilename: string
}> {
  const errors: string[] = []
  const warnings: string[] = []
  
  // Basic validation
  const validation = await validateFile(file, {
    allowedTypes: options.allowedTypes,
    maxSize: options.maxSize,
    verifySignature: true
  })
  
  errors.push(...validation.errors)
  
  // Content scanning
  if (options.scanContent !== false) {
    const scanResult = await scanFileContent(file)
    if (!scanResult.safe) {
      errors.push(...scanResult.threats)
    }
  }
  
  // Generate secure filename
  const secureFilename = generateSecureFilename(validation.sanitizedFilename || file.name)
  
  // Check for suspicious patterns in filename
  const suspiciousPatterns = ['..', '~', '$', '`', '|', ';', '&']
  if (suspiciousPatterns.some(pattern => file.name.includes(pattern))) {
    warnings.push('Suspicious characters in filename (sanitized)')
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    secureFilename
  }
}

/**
 * Get max file size for file type
 */
export function getMaxFileSize(mimeType: string): number {
  if (mimeType.startsWith('image/')) return FILE_SIZE_LIMITS.image
  if (mimeType.startsWith('application/zip')) return FILE_SIZE_LIMITS.archive
  if (ALLOWED_FILE_TYPES.documents.some(type => type === mimeType)) return FILE_SIZE_LIMITS.document
  return FILE_SIZE_LIMITS.default
}
