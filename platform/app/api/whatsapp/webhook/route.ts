// ============================================================
// GET / POST /api/whatsapp/webhook
// Official Meta WhatsApp Cloud API webhook endpoint
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import {
  isWhatsAppCloudConfigured,
  processInboundWhatsAppMessage,
  verifyWhatsAppSignature,
} from '@/lib/whatsapp/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const mode = sp.get('hub.mode')
  const token = sp.get('hub.verify_token')
  const challenge = sp.get('hub.challenge')
  const expected = (process.env.WHATSAPP_VERIFY_TOKEN || '').trim()

  if (mode === 'subscribe' && expected && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 })
  }
  return NextResponse.json({ error: 'Verification failed' }, { status: 403 })
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const sig = request.headers.get('x-hub-signature-256') || ''

  if (!verifyWhatsAppSignature(rawBody, sig)) {
    return NextResponse.json({ error: 'Invalid Meta webhook signature' }, { status: 401 })
  }

  let payload: any
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL ||
    `${request.nextUrl.protocol}//${request.nextUrl.host}`

  const entries = Array.isArray(payload?.entry) ? payload.entry : []
  const results: unknown[] = []

  for (const entry of entries) {
    const changes = Array.isArray(entry?.changes) ? entry.changes : []
    for (const ch of changes) {
      const value = ch?.value
      const contacts = Array.isArray(value?.contacts) ? value.contacts : []
      const messages = Array.isArray(value?.messages) ? value.messages : []

      for (const msg of messages) {
        const fromPhone = String(msg?.from || '')
        if (!fromPhone) continue
        const wamid = String(msg?.id || '')
        const contactName = String(contacts[0]?.profile?.name || 'WhatsApp Guest')
        const isAudio = msg?.type === 'audio'
        const textBody = isAudio
          ? String(msg?.audio?.caption || '')
          : String(msg?.text?.body || '')

        const res = await processInboundWhatsAppMessage({
          wamid,
          fromPhone,
          customerName: contactName,
          msgType: isAudio ? 'audio' : 'text',
          textBody,
          origin,
        })
        results.push(res)
      }
    }
  }

  return NextResponse.json({
    received: true,
    configured: isWhatsAppCloudConfigured(),
    status: isWhatsAppCloudConfigured() ? 'active' : 'pending_configuration',
    processed: results.length,
    results,
  })
}
