// ============================================================
// GET  /api/admin/calls -> Load AI Voice Call logs, analytics & API integration readiness
// POST /api/admin/calls -> Vapi/Retell webhook receiver OR admin outcome update
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { recordServerVoiceUsage } from '@/lib/instance-config'
import { finishTrialVoiceCall, verifyTrialSignature } from '@/lib/trial-links-store'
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
  // Supports Vapi native header (x-vapi-secret), custom webhook header, OR authenticated admin session
  const webhookSecret = (process.env.VOICE_WEBHOOK_SECRET || '').trim()
  const incomingSecret = (
    request.headers.get('x-vapi-secret') ||
    request.headers.get('x-voice-webhook-secret') ||
    ''
  ).trim()
  const isWebhook = Boolean(webhookSecret && incomingSecret && incomingSecret === webhookSecret)

  if (!isWebhook) {
    const authed = await isAdminAuthenticated()
    if (!authed) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
  }

  try {
    const body = await request.json()

    // Acknowledge non-final Vapi server events cleanly with 200 OK
    if (body?.message?.type && body.message.type !== 'end-of-call-report') {
      return NextResponse.json({ success: true, received: body.message.type })
    }

    // Normalize Vapi end-of-call-report webhook with real MP3 recording URL & AI summary!
    if (body?.message?.type === 'end-of-call-report') {
      const msg = body.message
      const vars =
        msg.call?.assistantOverrides?.variableValues ||
        msg.assistantOverrides?.variableValues ||
        msg.call?.metadata ||
        {}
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
      const isWebCall = msg.call?.type === 'webCall'
      const resolvedLang = (['en', 'ru', 'ar'].includes(vars.lang) ? vars.lang : 'en') as Lang
      const recordingUrl =
        msg.artifact?.recordingUrl ||
        msg.artifact?.stereoRecordingUrl ||
        msg.recordingUrl ||
        null

      const vapiRecord: VoiceCallRecord = {
        id: String(msg.call?.id || `vapi-${Date.now()}`),
        customer_name: String(
          msg.call?.customer?.name || (isWebCall ? 'Live WebRTC Voice Guest' : 'VIP Caller')
        ),
        customer_phone: isWebCall
          ? 'WebRTC Live Audio'
          : String(msg.call?.customer?.number || '+971500000000'),
        item_name: String(vars.flagshipName || vars.item_name || 'VIP Fleet Inquiry'),
        lang: resolvedLang,
        direction: isWebCall
          ? 'web_voice'
          : msg.call?.type === 'inboundPhoneCall'
          ? 'inbound'
          : 'outbound_callback',
        outcome: classified.outcome,
        rejection_reason: classified.rejection_reason,
        duration_sec: Math.max(5, Math.round(Number(msg.durationSeconds || 45))),
        deposit_cents: Number(vars.deposit_cents || 0),
        total_cents: Number(vars.total_cents || 0),
        currency: (['AED', 'SAR', 'QAR', 'OMR'].includes(vars.currency) ? vars.currency : 'AED') as
          | 'AED'
          | 'SAR'
          | 'QAR'
          | 'OMR',
        recording_url: recordingUrl,
        ai_summary: String(
          msg.analysis?.summary ||
            `Live Vapi voice consultation (${rawTurns.length} turns${recordingUrl ? ', MP3 recorded' : ''}).`
        ),
        transcript: rawTurns,
        created_at: new Date().toISOString(),
      }
      const calls = await appendVoiceCall(vapiRecord)
      const vTrialId = String(vars.trialId || '').trim()
      const vTsig = String(vars.tsig || '').trim()
      if (vTrialId && vTsig && verifyTrialSignature(vTrialId, vTsig)) {
        await finishTrialVoiceCall({
          trialId: vTrialId,
          sig: vTsig,
          callId: vapiRecord.id,
          durationSec: vapiRecord.duration_sec,
        })
      } else {
        await recordServerVoiceUsage(vapiRecord.id, vapiRecord.duration_sec)
      }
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
