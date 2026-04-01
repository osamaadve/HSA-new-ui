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

// ─── HTML Pixel Printing (Arabic RTL support) ───────────────────────────────
// POS80 thermal printers can't render Arabic in raw ESC/POS mode.
// QZ Tray's "pixel" mode renders HTML as an image, supporting any language.

interface TenantPrintData {
  name: string
  subdomain: string
  status: string
  subscription_tier: string
  user_count?: number
  created_at: string
}

const STATUS_AR: Record<string, string> = {
  active: 'نشط',
  suspended: 'معلّق',
  inactive: 'غير نشط',
  archived: 'مؤرشف',
}

const STATUS_COLORS: Record<string, string> = {
  active: '#16a34a',
  suspended: '#dc2626',
  inactive: '#6b7280',
  archived: '#9333ea',
}

const TIER_AR: Record<string, string> = {
  free: 'مجاني',
  basic: 'أساسي',
  premium: 'متقدم',
  enterprise: 'مؤسسات',
}

/**
 * Build an HTML receipt for the tenants list, styled for POS80 (80mm ≈ 302px at 203dpi).
 */
export function formatTenantsHTML(tenants: TenantPrintData[]): string {
  const now = new Date()
  const dateStr = now.toLocaleDateString('ar-SA', { year: 'numeric', month: 'short', day: 'numeric' })
  const timeStr = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' })

  const activeCount = tenants.filter(t => t.status === 'active').length
  const suspendedCount = tenants.filter(t => t.status === 'suspended').length

  const rows = tenants.map((t, i) => {
    const statusAr = STATUS_AR[t.status] || t.status
    const statusColor = STATUS_COLORS[t.status] || '#374151'
    const tierAr = TIER_AR[t.subscription_tier] || t.subscription_tier || '-'

    return `
      <tr style="border-bottom: 1px dashed #d1d5db;">
        <td style="padding: 4px 2px; text-align: center; color: #6b7280; font-size: 11px;">${i + 1}</td>
        <td style="padding: 4px 4px;">
          <div style="font-weight: 600; font-size: 12px; margin-bottom: 1px;">${escapeHtml(t.name)}</div>
          <div style="font-size: 10px; color: #9ca3af; direction: ltr; text-align: right;">${escapeHtml(t.subdomain)}</div>
        </td>
        <td style="padding: 4px 2px; text-align: center; font-size: 11px;">${tierAr}</td>
        <td style="padding: 4px 2px; text-align: center;">
          <span style="font-size: 10px; font-weight: 600; color: ${statusColor};">${statusAr}</span>
        </td>
      </tr>`
  }).join('')

  return `<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
      width: 302px;
      color: #1f2937;
      direction: rtl;
      padding: 8px;
    }
    .header {
      text-align: center;
      padding-bottom: 8px;
      border-bottom: 2px solid #000;
      margin-bottom: 6px;
    }
    .header h1 {
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 2px;
    }
    .header h2 {
      font-size: 13px;
      font-weight: 600;
      color: #4b5563;
    }
    .header .date {
      font-size: 10px;
      color: #6b7280;
      margin-top: 3px;
    }
    .summary {
      display: flex;
      justify-content: space-around;
      padding: 6px 0;
      border-bottom: 1px solid #000;
      margin-bottom: 4px;
      font-size: 11px;
    }
    .summary .item {
      text-align: center;
    }
    .summary .num {
      font-size: 16px;
      font-weight: 700;
    }
    .summary .label {
      font-size: 9px;
      color: #6b7280;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    thead th {
      font-size: 10px;
      font-weight: 700;
      padding: 4px 2px;
      border-bottom: 1px solid #000;
      color: #374151;
    }
    .footer {
      text-align: center;
      border-top: 2px solid #000;
      padding-top: 6px;
      margin-top: 6px;
      font-size: 10px;
      color: #6b7280;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>HSA Admin</h1>
    <h2>تقرير المستأجرين</h2>
    <div class="date">${dateStr} - ${timeStr}</div>
  </div>

  <div class="summary">
    <div class="item">
      <div class="num">${tenants.length}</div>
      <div class="label">الإجمالي</div>
    </div>
    <div class="item">
      <div class="num" style="color: #16a34a;">${activeCount}</div>
      <div class="label">نشط</div>
    </div>
    <div class="item">
      <div class="num" style="color: #dc2626;">${suspendedCount}</div>
      <div class="label">معلّق</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width: 24px;">#</th>
        <th style="text-align: right;">الاسم</th>
        <th style="width: 54px;">الباقة</th>
        <th style="width: 48px;">الحالة</th>
      </tr>
    </thead>
    <tbody>
      ${rows}
    </tbody>
  </table>

  <div class="footer">
    <div>طُبع: ${now.toLocaleString('ar-SA')}</div>
    <div style="margin-top: 2px;">HSA System - لوحة التحكم</div>
  </div>
</body>
</html>`
}

/**
 * Escape HTML special characters.
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Render HTML string to a base64 PNG image using a hidden iframe + canvas.
 * This runs entirely in the browser and supports Arabic/RTL text.
 */
async function htmlToBase64Image(html: string, width: number = 384): Promise<string> {
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe')
    iframe.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;pointer-events:none;'
    iframe.width = String(width)
    document.body.appendChild(iframe)

    const cleanup = () => {
      try { document.body.removeChild(iframe) } catch { /* noop */ }
    }

    // Timeout safety
    const timeout = setTimeout(() => {
      cleanup()
      reject(new Error('HTML to image render timed out'))
    }, 10000)

    iframe.onload = async () => {
      try {
        const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document
        if (!iframeDoc) throw new Error('Cannot access iframe document')

        // Wait for fonts/rendering to settle
        await new Promise(r => setTimeout(r, 500))

        const body = iframeDoc.body
        const scrollHeight = body.scrollHeight
        const scrollWidth = width

        // Use html2canvas-style approach: draw to canvas via SVG foreignObject
        const svgData = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${scrollWidth}" height="${scrollHeight}">
            <foreignObject width="100%" height="100%">
              ${new XMLSerializer().serializeToString(iframeDoc.documentElement)}
            </foreignObject>
          </svg>`

        const svgBlob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' })
        const url = URL.createObjectURL(svgBlob)

        const img = new Image()
        img.onload = () => {
          const canvas = document.createElement('canvas')
          canvas.width = scrollWidth
          canvas.height = scrollHeight

          const ctx = canvas.getContext('2d')!
          // White background (thermal printers invert otherwise)
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          ctx.drawImage(img, 0, 0)

          URL.revokeObjectURL(url)
          clearTimeout(timeout)
          cleanup()

          const base64 = canvas.toDataURL('image/png')
          resolve(base64)
        }
        img.onerror = () => {
          URL.revokeObjectURL(url)
          clearTimeout(timeout)
          cleanup()
          reject(new Error('Failed to render SVG to image'))
        }
        img.src = url
      } catch (err) {
        clearTimeout(timeout)
        cleanup()
        reject(err)
      }
    }

    // Write HTML content into iframe
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document
    if (iframeDoc) {
      iframeDoc.open()
      iframeDoc.write(html)
      iframeDoc.close()
    } else {
      clearTimeout(timeout)
      cleanup()
      reject(new Error('Cannot write to iframe'))
    }
  })
}

/**
 * Print the tenants list on the default POS80 printer.
 * Renders HTML as an image in the browser, then sends as raw ESC/POS raster data.
 * Supports Arabic, RTL, and any Unicode text.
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

  // Build HTML receipt and render to image
  const html = formatTenantsHTML(tenants)
  const base64Image = await htmlToBase64Image(html, 384)

  // Configure for raw printing
  const config = qz.configs.create(printer)

  // Send image as raw ESC/POS raster
  const data = [{
    type: 'raw' as const,
    format: 'image' as const,
    data: base64Image,
    options: {
      language: 'ESCPOS',
      dotDensity: 'double',
    },
  }]

  await qz.print(config, data)
}
