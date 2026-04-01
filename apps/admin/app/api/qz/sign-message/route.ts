import { NextRequest, NextResponse } from 'next/server'
import * as crypto from 'crypto'
import * as fs from 'fs'
import * as path from 'path'

/**
 * GET /api/qz/sign-message
 * Signs a QZ Tray print request hash using the private key (SHA-512).
 * Returns the base64-encoded signature as plain text.
 *
 * Key resolution order:
 * 1. QZ_PRIVATE_KEY env var (works on Vercel / any hosted platform)
 * 2. Local file at private/qz/private-key.pem (local dev fallback)
 */
function getPrivateKey(): string | null {
  // 1. Environment variable (production / hosted)
  //    Store the full PEM content with literal "\n" — we convert them back.
  const envKey = process.env.QZ_PRIVATE_KEY
  if (envKey) {
    return envKey.replace(/\\n/g, '\n')
  }

  // 2. Local file fallback (development)
  const keyPath = path.join(process.cwd(), 'private', 'qz', 'private-key.pem')
  if (fs.existsSync(keyPath)) {
    return fs.readFileSync(keyPath, 'utf-8')
  }

  return null
}

export async function GET(request: NextRequest) {
  const toSign = request.nextUrl.searchParams.get('request')

  if (!toSign) {
    return new NextResponse('No request provided', { status: 400 })
  }

  const privateKeyPem = getPrivateKey()

  if (!privateKeyPem) {
    console.error('QZ Tray private key not found. Set QZ_PRIVATE_KEY env var or place private-key.pem in private/qz/')
    return new NextResponse('Private key not found', { status: 500 })
  }

  try {
    const sign = crypto.createSign('SHA512')
    sign.update(toSign)
    sign.end()

    const signature = sign.sign(privateKeyPem, 'base64')

    return new NextResponse(signature, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })
  } catch (err) {
    console.error('Error signing QZ message:', err)
    return new NextResponse('Error signing message', { status: 500 })
  }
}
