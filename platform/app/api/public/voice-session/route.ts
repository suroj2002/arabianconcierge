// ============================================================
// POST /api/public/voice-session
// 1. Instant 15-Second AI Callback Request:
//    - Triggers real Vapi + Twilio outbound call immediately when VAPI_API_KEY +
//      VAPI_PHONE_NUMBER_ID are present in env (zero UI rework later!)
//    - Always records the lead & callback into voice_calls_v1.json + sends Telegram alert!
// 2. Live Browser Voice AI Session Logger:
//    - Classifies purchase vs. rejection reason from spoken transcript and logs into
//      /admin Audio Calls & Analytics Charts immediately!
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { ratelimit } from '@/lib/ratelimit'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import { getServerVoiceBalance, recordServerVoiceUsage } from '@/lib/instance-config'
import { finishTrialVoiceCall, getTrialVoiceStatus } from '@/lib/trial-links-store'
import {
  appendVoiceCall,
  classifyCallOutcomeFromText,
  getVoiceCalls,
  type TranscriptTurn,
  type VoiceCallRecord,
} from '@/lib/voice-calls-store'
import type { Lang } from '@/lib/types/database'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const rl = await ratelimit.limit(`voice:${ip}`)
    if (!rl.success) {
      return NextResponse.json(
        { success: false, error: 'Please wait a moment before starting another call.' },
        { status: 429 }
      )
    }

    const body = await request.json()
    const mode = body?.mode === 'web_voice_log' ? 'web_voice_log' : 'callback_request'
    const lang: Lang = body?.lang === 'ru' || body?.lang === 'ar' ? body.lang : 'en'
    const itemName = String(body?.itemName || 'VIP Flagship Fleet').slice(0, 140)
    const currency = (['AED', 'SAR', 'QAR', 'OMR'].includes(body?.currency) ? body.currency : 'AED') as
      | 'AED'
      | 'SAR'
      | 'QAR'
      | 'OMR'
    const trialId = body?.trialId ? String(body.trialId).trim() : ''
    const tsig = body?.tsig ? String(body.tsig).trim() : ''
    const trialStatus = trialId && tsig ? await getTrialVoiceStatus(trialId, tsig) : null
    const hasValidTrial = Boolean(trialStatus?.valid && !trialStatus.revoked && trialStatus.remainingSec > 0)
    const totalCents = Math.max(0, Number(body?.totalCents || 0))
    const depositCents = Math.max(0, Number(body?.depositCents || Math.round(totalCents * 0.2)))

    if (mode === 'callback_request') {
      const voiceBalance = await getServerVoiceBalance()
      if (voiceBalance.exhausted && !hasValidTrial) {
        return NextResponse.json(
          {
            success: false,
            code: 'VOICE_BALANCE_ZERO',
            error:
              lang === 'ru'
                ? 'Голосовая линия AI сейчас недоступна (баланс минут: 0). Пожалуйста, забронируйте онлайн или напишите в WhatsApp.'
                : lang === 'ar'
                ? 'الخط الصوتي للذكاء الاصطناعي متوقف حالياً (رصيد الدقائق: 0). يرجى الحجز مباشرة أو التواصل عبر واتساب.'
                : 'Live Voice AI callback is currently paused (0 minutes remaining). Please reserve online or message on WhatsApp.',
          },
          { status: 402 }
        )
      }

      const customerName = String(body?.customerName || 'VIP Guest').trim().slice(0, 90)
      const rawPhone = String(body?.customerPhone || '').trim()
      const digits = rawPhone.replace(/\D/g, '')
      if (digits.length < 7 || digits.length > 15) {
        return NextResponse.json({ success: false, error: 'Invalid phone number' }, { status: 400 })
      }
      const phoneE164 = `+${digits}`

      // Anti-Bot & Credit Drain Shield: max 2 outbound callback requests per phone number per 24h
      const recentCalls = await getVoiceCalls()
      const cutoffMs = Date.now() - 24 * 60 * 60 * 1000
      const samePhoneToday = recentCalls.filter(
        (c) =>
          c.direction === 'outbound_callback' &&
          c.customer_phone.replace(/\D/g, '') === digits &&
          new Date(c.created_at).getTime() >= cutoffMs
      ).length
      if (samePhoneToday >= 2) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Daily callback limit reached for this phone number (max 2 per 24h). Please use Live Browser Voice or WhatsApp.',
          },
          { status: 429 }
        )
      }

      // Automatic Live Vapi Outbound Dialer when VAPI_API_KEY + VAPI_PHONE_NUMBER_ID are configured!
      let liveDialTriggered = false
      const vapiKey = (process.env.VAPI_API_KEY || '').trim()
      const vapiPhoneId = (process.env.VAPI_PHONE_NUMBER_ID || '').trim()
      const vapiAssistantId = (process.env.VAPI_ASSISTANT_ID || '').trim()

      if (vapiKey && vapiPhoneId && vapiAssistantId) {
        try {
          const dialRes = await fetch('https://api.vapi.ai/call/phone', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${vapiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              phoneNumberId: vapiPhoneId,
              assistantId: vapiAssistantId,
              customer: {
                number: phoneE164,
                name: customerName,
              },
              metadata: {
                item_name: itemName,
                lang,
                currency,
                total_cents: totalCents,
                deposit_cents: depositCents,
              },
            }),
          })
          liveDialTriggered = dialRes.ok
        } catch (err) {
          console.error('Vapi outbound dial error:', err)
        }
      }

      const greetingByLang: Record<Lang, string> = {
        en: `Hello ${customerName}, our 24/7 Executive AI Desk received your 15-second callback request for ${itemName}. Checking live slot availability now.`,
        ru: `Здравствуйте, ${customerName}! VIP AI-консьерж получил ваш запрос на обратный звонок по ${itemName}. Проверяем свободный слот.`,
        ar: `مرحباً ${customerName}، استلم المساعد الذكي طلب الاتصال الفوري بخصوص ${itemName}. جارٍ تأكيد التوفر المباشر.`,
      }

      const record: VoiceCallRecord = {
        id: `cb-${Date.now().toString(36)}`,
        customer_name: customerName,
        customer_phone: phoneE164,
        item_name: itemName,
        lang,
        direction: 'outbound_callback',
        outcome: 'callback_queued',
        rejection_reason: null,
        duration_sec: 15,
        deposit_cents: depositCents,
        total_cents: totalCents,
        currency,
        recording_url: null,
        ai_summary: liveDialTriggered
          ? `Live Vapi AI outbound call dialed to ${phoneE164} regarding ${itemName}.`
          : `Client requested instant callback to ${phoneE164} for ${itemName} (${lang.toUpperCase()}). Ready for live Vapi/Twilio auto-dial or immediate WhatsApp/phone follow-up.`,
        transcript: [
          {
            speaker: 'ai',
            time: '00:01',
            text: greetingByLang[lang],
          },
        ],
        created_at: new Date().toISOString(),
      }

      await appendVoiceCall(record)
      if (liveDialTriggered) {
        if (hasValidTrial) {
          await finishTrialVoiceCall({ trialId, sig: tsig, callId: record.id, durationSec: 15 })
        } else {
          await recordServerVoiceUsage(record.id, 15)
        }
      }

      // Notify operator via Telegram immediately if configured!
      const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim()
      const runtimeCfg = await getRuntimeSettings()
      const chatId = (runtimeCfg.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || '').trim()
      if (botToken && chatId) {
        const tgMsg =
          `📞 *INSTANT AI CALLBACK REQUEST*\n` +
          `👤 *Client:* ${customerName}\n` +
          `📱 *Phone:* ${phoneE164}\n` +
          `🚘 *Model:* ${itemName}\n` +
          `🌐 *Lang:* ${lang.toUpperCase()}\n` +
          `⚡ *Auto-Dial:* ${liveDialTriggered ? 'LIVE VAPI CALLING NOW' : 'Logged in /admin Call Center'}`
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: tgMsg }),
        }).catch(() => {})
      }

      return NextResponse.json({
        success: true,
        data: {
          callId: record.id,
          liveDialTriggered,
        },
      })
    }

    // Mode 2: Log a Live Browser Voice AI session into /admin Call Center!
    const rawTurns = Array.isArray(body?.transcript) ? body.transcript : []
    const transcript: TranscriptTurn[] = rawTurns
      .slice(0, 24)
      .map((t: any, idx: number) => ({
        speaker: t?.speaker === 'client' ? 'client' : 'ai',
        text: String(t?.text || '').trim().slice(0, 500),
        time: String(t?.time || `00:${String(Math.min(59, idx * 7 + 2)).padStart(2, '0')}`),
      }))
      .filter((t: TranscriptTurn) => Boolean(t.text))

    if (transcript.length === 0) {
      return NextResponse.json({ success: false, error: 'Empty transcript' }, { status: 400 })
    }

    const classified = classifyCallOutcomeFromText(transcript)
    const durationSec = Math.max(12, Math.min(900, Number(body?.durationSec || transcript.length * 9)))
    const customerName = String(body?.customerName || 'Live Web Voice Guest').trim().slice(0, 80)
    const customerPhone = String(body?.customerPhone || 'Web Microphone Session').trim().slice(0, 40)

    const record: VoiceCallRecord = {
      id: String(body?.sessionId || `wv-${Date.now().toString(36)}`),
      customer_name: customerName,
      customer_phone: customerPhone,
      item_name: itemName,
      lang,
      direction: 'web_voice',
      outcome: classified.outcome,
      rejection_reason: classified.rejection_reason,
      duration_sec: durationSec,
      deposit_cents: classified.outcome === 'purchased' ? depositCents : 0,
      total_cents: totalCents,
      currency,
      recording_url: null,
      ai_summary: `Live browser voice consultation (${transcript.length} turns, ${lang.toUpperCase()}) on ${itemName}. Auto-classified as ${classified.outcome}${classified.rejection_reason ? ` (${classified.rejection_reason})` : ''}.`,
      transcript,
      created_at: new Date().toISOString(),
    }

    await appendVoiceCall(record)
    if (hasValidTrial) {
      await finishTrialVoiceCall({ trialId, sig: tsig, callId: record.id, durationSec })
    } else {
      await recordServerVoiceUsage(record.id, durationSec)
    }

    return NextResponse.json({
      success: true,
      data: {
        callId: record.id,
        outcome: record.outcome,
        rejectionReason: record.rejection_reason,
      },
    })
  } catch (err) {
    console.error('Voice session route error:', err)
    return NextResponse.json({ success: false, error: 'Voice service error' }, { status: 500 })
  }
}
