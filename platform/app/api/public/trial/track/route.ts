// ============================================================
// POST /api/public/trial/track
// Strictly validated by HMAC-signed (trialId, tsig).
// Logs broker demo exploration steps, dwell time, and sends ONE Telegram
// alert when a broker opens their personal trial link for the first time.
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'
import {
  acquireTrialCallLock,
  finishTrialVoiceCall,
  recordTrialEvent,
  verifyTrialSignature,
  type TrialStepCode,
} from '@/lib/trial-links-store'
import type { Lang } from '@/lib/types/database'

export const dynamic = 'force-dynamic'

const ALLOWED_STEPS = new Set<TrialStepCode>([
  'opened',
  'catalog_variant',
  'ai_chat_open',
  'ai_chat_sent',
  'voice_open',
  'voice_call',
  'booking_open',
  'booking_payment',
  'sandbox_admin',
  'heartbeat',
  'leave',
])

export async function POST(request: NextRequest) {
  try {
    const raw = await request.text()
    const body = raw ? JSON.parse(raw) : {}
    const trialId = String(body?.trialId || '').trim()
    const tsig = String(body?.tsig || '').trim()

    if (!verifyTrialSignature(trialId, tsig)) {
      return NextResponse.json({ success: false, error: 'Invalid trial token' }, { status: 403 })
    }

    // Optional Voice Call lock / completion endpoints piggybacking the signed token
    if (body?.action === 'voice_lock') {
      const callId = String(body?.callId || `tv-${Date.now()}`).slice(0, 80)
      const res = await acquireTrialCallLock(trialId, tsig, callId)
      return NextResponse.json({ success: res.ok, data: res }, { status: res.ok ? 200 : 409 })
    }
    if (body?.action === 'voice_finish') {
      const res = await finishTrialVoiceCall({
        trialId,
        sig: tsig,
        callId: body?.callId ? String(body.callId).slice(0, 80) : null,
        durationSec: Number(body?.durationSec || 0),
      })
      return NextResponse.json({ success: res.ok, data: res })
    }

    const rawStep = String(body?.step || 'opened') as TrialStepCode
    const step: TrialStepCode = ALLOWED_STEPS.has(rawStep) ? rawStep : 'opened'
    const device = body?.device === 'mobile' ? 'mobile' : body?.device === 'desktop' ? 'desktop' : undefined
    const lang: Lang | undefined =
      body?.lang === 'ru' || body?.lang === 'ar' || body?.lang === 'en' ? body.lang : undefined
    const dwellAddSec = Number(body?.dwellAddSec || 0)
    const detail = body?.detail ? String(body.detail).slice(0, 120) : undefined

    const res = await recordTrialEvent({
      trialId,
      sig: tsig,
      step,
      detail,
      device,
      lang,
      dwellAddSec,
    })

    if (!res.ok) {
      return NextResponse.json({ success: false, error: 'Trial link not found' }, { status: 404 })
    }

    // Notify owner ONCE on Telegram when this broker opens their link for the first time
    if (res.isFirstOpen && res.record) {
      const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim()
      const runtimeCfg = await getRuntimeSettings()
      const chatId = (runtimeCfg.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || '').trim()
      if (botToken && chatId) {
        const r = res.record
        const msg =
          `👀 *BROKER OPENED TRIAL LINK*\n` +
          `🏢 *Brand:* ${r.brand_name}\n` +
          `📂 *Niche:* ${r.niche.toUpperCase()} (${r.market.toUpperCase()})\n` +
          `📱 *Device:* ${(r.device || 'unknown').toUpperCase()} · *Lang:* ${(r.last_lang || r.lang).toUpperCase()}\n` +
          `⏱ *Trial Voice:* 3:00 min available`
        fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: msg, parse_mode: 'Markdown' }),
        }).catch(() => {})
      }
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ success: false, error: 'Bad request' }, { status: 400 })
  }
}
