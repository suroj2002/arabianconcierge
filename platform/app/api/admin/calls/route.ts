// ============================================================
// GET  /api/admin/calls -> Load AI Voice Call logs, analytics & API integration readiness
// POST /api/admin/calls -> Vapi/Retell webhook receiver OR admin outcome update
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  appendVoiceCall,
  classifyCallOutcomeFromText,
  computeCallAnalytics,
  getVoiceCalls,
  type CallOutcome,
  type RejectionReasonCode,
  type TranscriptTurn,
  type VoiceCallRecord,
} from '@/lib/voice-calls-store'
import type { Lang } from '@/lib/types/database'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const calls = await getVoiceCalls()
  const analytics = computeCallAnalytics(calls, calls[0]?.currency || 'AED')

  const apiReadiness = {
    geminiLive: Boolean(process.env.GEMINI_API_KEY),
    vapiVoice: Boolean(process.env.VAPI_API_KEY),
    elevenLabs: Boolean(process.env.ELEVENLABS_API_KEY),
    twilioTelephony: Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN),
    whatsappCloud: Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
    nowPaymentsCrypto: Boolean(process.env.NOWPAYMENTS_API_KEY),
  }

  return NextResponse.json({
    success: true,
    data: {
      calls,
      analytics,
      apiReadiness,
    },
  })
}

export async function POST(request: NextRequest) {
  // Supports EITHER Vapi/Retell webhook secret OR authenticated admin session
  const webhookSecret = process.env.VOICE_WEBHOOK_SECRET || ''
  const incomingSecret = request.headers.get('x-voice-webhook-secret') || ''
  const isWebhook = Boolean(webhookSecret && incomingSecret === webhookSecret)

  if (!isWebhook) {
    const authed = await isAdminAuthenticated()
    if (!authed) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    const body = await request.json()

    // Normalize Vapi end-of-call-report webhook automatically when connected later!
    if (body?.message?.type === 'end-of-call-report') {
      const msg = body.message
      const rawTurns: TranscriptTurn[] = Array.isArray(msg.artifact?.messages)
        ? msg.artifact.messages
            .filter((m: any) => m?.role === 'assistant' || m?.role === 'user' || m?.role === 'bot')
            .map((m: any, idx: number) => ({
              speaker: m.role === 'user' ? 'client' : 'ai',
              text: String(m.message || m.content || '').trim(),
              time: `00:${String(Math.min(59, idx * 9 + 2)).padStart(2, '0')}`,
            }))
            .filter((t: TranscriptTurn) => Boolean(t.text))
        : []

      const classified = classifyCallOutcomeFromText(rawTurns)
      const vapiRecord: VoiceCallRecord = {
        id: String(msg.call?.id || `vapi-${Date.now()}`),
        customer_name: String(msg.call?.customer?.name || 'VIP Caller'),
        customer_phone: String(msg.call?.customer?.number || '+971500000000'),
        item_name: String(msg.call?.metadata?.item_name || 'VIP Fleet Inquiry'),
        lang: (['en', 'ru', 'ar'].includes(msg.call?.metadata?.lang) ? msg.call.metadata.lang : 'en') as Lang,
        direction: msg.call?.type === 'inboundPhoneCall' ? 'inbound' : 'outbound_callback',
        outcome: classified.outcome,
        rejection_reason: classified.rejection_reason,
        duration_sec: Math.round(Number(msg.durationSeconds || 60)),
        deposit_cents: Number(msg.call?.metadata?.deposit_cents || 0),
        total_cents: Number(msg.call?.metadata?.total_cents || 0),
        currency: msg.call?.metadata?.currency || 'AED',
        recording_url: msg.artifact?.recordingUrl || msg.recordingUrl || null,
        ai_summary: String(msg.analysis?.summary || 'Live AI phone consultation completed.'),
        transcript: rawTurns,
        created_at: new Date().toISOString(),
      }
      const calls = await appendVoiceCall(vapiRecord)
      return NextResponse.json({
        success: true,
        data: { calls, analytics: computeCallAnalytics(calls) },
      })
    }

    // Manual outcome / status update from /admin
    if (body?.id && body?.outcome) {
      const existing = await getVoiceCalls()
      const target = existing.find((c) => c.id === body.id)
      if (!target) {
        return NextResponse.json({ success: false, error: 'Call not found' }, { status: 404 })
      }
      const updated: VoiceCallRecord = {
        ...target,
        outcome: body.outcome as CallOutcome,
        rejection_reason:
          body.outcome === 'rejected'
            ? ((body.rejection_reason as RejectionReasonCode) || target.rejection_reason || 'price_high')
            : null,
      }
      const calls = await appendVoiceCall(updated)
      return NextResponse.json({
        success: true,
        data: { calls, analytics: computeCallAnalytics(calls) },
      })
    }

    return NextResponse.json({ success: false, error: 'Invalid payload' }, { status: 400 })
  } catch (err) {
    console.error('Admin calls API error:', err)
    return NextResponse.json({ success: false, error: 'Server error' }, { status: 500 })
  }
}
