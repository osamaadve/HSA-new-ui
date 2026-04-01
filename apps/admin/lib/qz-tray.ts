/**
 * QZ Tray Integration Utility
 * 
 * Handles connection, security handshake, and printing via QZ Tray.
 * 
 * Flow:
 * 1. Browser creates a hash of the print data
 * 2. Hash is sent to /api/qz/sign-message for signing with private key
 * 3. Signed hash + print data sent to local QZ Tray via localhost websocket
 * 4. QZ Tray verifies signature and sends job to the physical printer
 * 
 * Setup required:
 * - Place digital-certificate.txt in /public/
 * - Place private-key.pem in /private/qz/
 * - Install QZ Tray on client machines with override.crt
 * 
 * IMPORTANT: qz-tray is browser-only (uses WebSocket). We use dynamic import
 * to prevent it from loading during Next.js SSR.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let qzInstance: any = null
let isInitialized = false

/**
 * Lazily load the qz-tray module (browser-only).
 */
async function getQZ() {
  if (typeof window === 'undefined') {
    throw new Error('QZ Tray can only be used in the browser.')
  }

  if (!qzInstance) {
    const qzModule = await import('qz-tray')
    qzInstance = qzModule.default || qzModule
  }

  return qzInstance
}

/**
 * Initialize QZ Tray security (certificate + signature).
 * Safe to call multiple times — only runs once.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function initSecurity(qz: any) {
  if (isInitialized) return
  isInitialized = true

  // Enforce SHA-512 to match our API route
  qz.security.setSignatureAlgorithm('SHA512')

  // Fetch the public certificate from the Next.js public folder
  qz.security.setCertificatePromise((resolve: (cert: string | Promise<string>) => void, reject: (reason?: unknown) => void) => {
    fetch('/digital-certificate.txt', {
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain' },
    })
      .then((response: Response) => {
        if (response.ok) {
          return response.text()
        }
        throw new Error('Failed to fetch QZ certificate from /digital-certificate.txt — make sure the file exists in public/')
      })
      .then(resolve)
      .catch(reject)
  })

  // Fetch the signature from the Next.js API route
  qz.security.setSignaturePromise((toSign: string) => {
    return (resolve: (sig: string | Promise<string>) => void, reject: (reason?: unknown) => void) => {
      fetch(`/api/qz/sign-message?request=${encodeURIComponent(toSign)}`, {
        cache: 'no-store',
        headers: { 'Content-Type': 'text/plain' },
      })
        .then((response: Response) => {
          if (response.ok) {
            return response.text()
          }
          throw new Error(`Failed to sign QZ message (HTTP ${response.status}). Check server logs.`)
        })
        .then(resolve)
        .catch(reject)
    }
  })
}

/**
 * Connect to QZ Tray. Re-uses existing connection if active.
 */
export async function connectQZ(): Promise<void> {
  const qz = await getQZ()
  initSecurity(qz)

  if (qz.websocket.isActive()) {
    return
  }

  try {
    await qz.websocket.connect()
  } catch (err) {
    // Provide a helpful error message
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('CLOSE_EVENT') || msg.includes('Unable to connect')) {
      throw new Error(
        'تعذر الاتصال بـ QZ Tray. تأكد من:\n' +
        '1. تطبيق QZ Tray يعمل (أيقونة خضراء في شريط المهام)\n' +
        '2. ملف override.crt موجود في مجلد QZ Tray\n' +
        '3. تم إعادة تشغيل QZ Tray بعد وضع الشهادة'
      )
    }
    throw err
  }
}

/**
 * Disconnect from QZ Tray gracefully.
 */
export async function disconnectQZ(): Promise<void> {
  const qz = await getQZ()
  if (qz.websocket.isActive()) {
    await qz.websocket.disconnect()
  }
}

/**
 * Get the default printer name, or null if none found.
 */
export async function getDefaultPrinter(): Promise<string | null> {
  try {
    const qz = await getQZ()
    const printer = await qz.printers.getDefault()
    return printer ?? null
  } catch {
    return null
  }
}

/**
 * Get all available printers.
 */
export async function listPrinters(): Promise<string[]> {
  try {
    const qz = await getQZ()
    const printers = await qz.printers.find()
    return Array.isArray(printers) ? printers : [printers]
  } catch {
    return []
  }
}

// ─── POS80 ESC/POS helpers ──────────────────────────────────────────────────

const ESC = '\x1B'
const GS = '\x1D'

const CMD = {
  INIT: ESC + '@',                    // Initialize printer
  BOLD_ON: ESC + 'E' + '\x01',       // Bold on
  BOLD_OFF: ESC + 'E' + '\x00',      // Bold off
  ALIGN_CENTER: ESC + 'a' + '\x01',  // Center align
  ALIGN_LEFT: ESC + 'a' + '\x00',    // Left align
  ALIGN_RIGHT: ESC + 'a' + '\x02',   // Right align
  FONT_NORMAL: ESC + '!' + '\x00',   // Normal size
  FONT_DOUBLE_H: ESC + '!' + '\x10', // Double height
  FONT_DOUBLE_W: ESC + '!' + '\x20', // Double width
  FONT_DOUBLE: ESC + '!' + '\x30',   // Double width + height
  CUT: GS + 'V' + '\x00',           // Full cut
  PARTIAL_CUT: GS + 'V' + '\x01',   // Partial cut
  FEED_3: ESC + 'd' + '\x03',       // Feed 3 lines
}

const LINE_WIDTH = 42 // POS80 standard character width

function pad(text: string, width: number, align: 'left' | 'right' | 'center' = 'left'): string {
  // Truncate if too long
  if (text.length > width) return text.substring(0, width)
  const diff = width - text.length
  if (align === 'right') return ' '.repeat(diff) + text
  if (align === 'center') {
    const left = Math.floor(diff / 2)
    return ' '.repeat(left) + text + ' '.repeat(diff - left)
  }
  return text + ' '.repeat(diff)
}

function separator(char = '-'): string {
  return char.repeat(LINE_WIDTH)
}

interface TenantPrintData {
  name: string
  subdomain: string
  status: string
  subscription_tier: string
  user_count?: number
  created_at: string
}

/**
 * Format the tenants list as ESC/POS raw commands for a POS80 thermal printer.
 */
export function formatTenantsReceipt(tenants: TenantPrintData[]): string[] {
  const lines: string[] = []

  // Initialize
  lines.push(CMD.INIT)

  // Header
  lines.push(CMD.ALIGN_CENTER)
  lines.push(CMD.FONT_DOUBLE)
  lines.push('HSA Admin')
  lines.push(CMD.FONT_NORMAL)
  lines.push(CMD.BOLD_ON)
  lines.push('Tenants Report')
  lines.push(CMD.BOLD_OFF)
  lines.push(new Date().toLocaleString('ar-SA', { dateStyle: 'short', timeStyle: 'short' }))
  lines.push(separator('='))

  // Summary
  lines.push(CMD.ALIGN_LEFT)
  lines.push(CMD.BOLD_ON)
  const activeCount = tenants.filter(t => t.status === 'active').length
  const suspendedCount = tenants.filter(t => t.status === 'suspended').length
  lines.push(`Total: ${tenants.length}  Active: ${activeCount}  Suspended: ${suspendedCount}`)
  lines.push(CMD.BOLD_OFF)
  lines.push(separator('='))

  // Column header
  lines.push(CMD.BOLD_ON)
  lines.push(
    pad('#', 3) +
    pad('Name', 18) +
    pad('Plan', 10) +
    pad('Status', 11, 'right')
  )
  lines.push(CMD.BOLD_OFF)
  lines.push(separator('-'))

  // Rows
  tenants.forEach((tenant, index) => {
    const num = String(index + 1)
    const name = tenant.name.length > 16 ? tenant.name.substring(0, 15) + '.' : tenant.name
    const plan = (tenant.subscription_tier || '-').substring(0, 9)
    const statusMap: Record<string, string> = {
      active: 'Active',
      suspended: 'Suspended',
      inactive: 'Inactive',
      archived: 'Archived',
    }
    const status = statusMap[tenant.status] || tenant.status

    lines.push(
      pad(num, 3) +
      pad(name, 18) +
      pad(plan, 10) +
      pad(status, 11, 'right')
    )

    // Subdomain on second line
    lines.push('   ' + tenant.subdomain)

    if (index < tenants.length - 1) {
      lines.push(separator('.'))
    }
  })

  // Footer
  lines.push(separator('='))
  lines.push(CMD.ALIGN_CENTER)
  lines.push(`Printed: ${new Date().toLocaleString()}`)
  lines.push('HSA System - Admin Dashboard')
  lines.push(CMD.FEED_3)
  lines.push(CMD.PARTIAL_CUT)

  return lines
}

/**
 * Print the tenants list on the default POS80 printer.
 * Connects to QZ Tray if not already connected.
 */
export async function printTenantsList(tenants: TenantPrintData[]): Promise<void> {
  // Ensure connection
  await connectQZ()

  const qz = await getQZ()

  // Find default printer
  const printer = await getDefaultPrinter()
  if (!printer) {
    throw new Error('No default printer found. Please set a default printer in your system settings.')
  }

  // Build ESC/POS receipt data
  const receiptLines = formatTenantsReceipt(tenants)

  // Configure for raw printing (ESC/POS)
  const config = qz.configs.create(printer, {
    encoding: 'UTF-8',
  })

  // Send raw data
  const data = receiptLines.map((line: string) => ({
    type: 'raw' as const,
    format: 'plain' as const,
    data: line + '\n',
  }))

  await qz.print(config, data)
}
