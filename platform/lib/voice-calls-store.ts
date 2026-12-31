// ============================================================
// Omnichannel AI Voice Calls & Sales Rejection Analytics Store
// - API-Ready Contract: matches schema_v5_ai_sales.sql & Vapi/Retell webhooks 1:1
// - Persists globally in private Dubai Vercel Blob (state/voice_calls_v1.json)
//   so live browser voice sessions, 15s callback requests, and future Vapi/Twilio
//   phone calls populate the exact same /admin charts & audio player with ZERO UI rework.
// ============================================================
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'
import type { Lang } from '@/lib/types/database'

export type CallDirection = 'inbound' | 'outbound_callback' | 'web_voice'
export type CallOutcome = 'purchased' | 'rejected' | 'thinking' | 'callback_queued'
export type RejectionReasonCode =
  | 'price_high'
  | 'security_deposit'
  | 'date_unavailable'
  | 'booked_elsewhere'
  | 'just_browsing'

export interface TranscriptTurn {
  speaker: 'ai' | 'client'
  text: string
  time: string
}

export interface VoiceCallRecord {
  id: string
  customer_name: string
  customer_phone: string
  item_name: string
  lang: Lang
  direction: CallDirection
  outcome: CallOutcome
  rejection_reason: RejectionReasonCode | null
  duration_sec: number
  deposit_cents: number
  total_cents: number
  currency: 'AED' | 'SAR' | 'QAR' | 'OMR'
  recording_url: string | null
  ai_summary: string
  transcript: TranscriptTurn[]
  created_at: string
  is_sample?: boolean
}

export interface CallAnalyticsSummary {
  totalCalls: number
  purchasedCount: number
  rejectedCount: number
  thinkingCount: number
  conversionRatePct: number
  capturedDepositCents: number
  capturedRevenueCents: number
  currency: string
  funnel: {
    contacted: number
    engaged: number
    paymentLinkSent: number
    purchased: number
  }
  rejectionBreakdown: Array<{
    reason: RejectionReasonCode
    count: number
    pct: number
  }>
  dailySeries: Array<{
    dayLabel: string
    calls: number
    purchased: number
    rejected: number
  }>
}

const CALLS_BLOB_PATH = 'state/voice_calls_v2.json'
let memoryCalls: VoiceCallRecord[] | null = null

export function getSeedVoiceCalls(): VoiceCallRecord[] {
  return []
}

export async function getVoiceCalls(): Promise<VoiceCallRecord[]> {
  if (isBlobConfigured()) {
    const stored = await readBlobJson<VoiceCallRecord[]>(CALLS_BLOB_PATH)
    if (Array.isArray(stored)) {
      const realOnly = stored.filter((c) => !c.is_sample && !/^vc-90[1-8][a-h]$/.test(c.id))
      memoryCalls = realOnly
      return realOnly
    }
  }
  if (memoryCalls) {
    return memoryCalls
  }
  memoryCalls = []
  return []
}

export async function appendVoiceCall(record: VoiceCallRecord): Promise<VoiceCallRecord[]> {
  const existing = await getVoiceCalls()
  const updated = [record, ...existing.filter((c) => c.id !== record.id)].slice(0, 120)
  memoryCalls = updated
  if (isBlobConfigured()) {
    await writeBlobJson(CALLS_BLOB_PATH, updated)
  }
  return updated
}

export function classifyCallOutcomeFromText(
  transcript: TranscriptTurn[]
): { outcome: CallOutcome; rejection_reason: RejectionReasonCode | null } {
  const clientText = transcript
    .filter((t) => t.speaker === 'client')
    .map((t) => t.text.toLowerCase())
    .join(' ')

  if (/expensive|too much|above budget|over budget|дорого|бюджет|غالي|مرتفع|فوق الميزانية/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'price_high' }
  }
  if (/no deposit|without deposit|security deposit|без залога|без депозита|بدون تأمين|بدون عربون/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'security_deposit' }
  }
  if (/already booked|another company|hotel transfer|уже взял|другой компании|حجزت من مكان آخر/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'booked_elsewhere' }
  }
  if (/pass for today|wrong date|not available tonight|не подходит время|الموعد غير مناسب/.test(clientText)) {
    return { outcome: 'rejected', rejection_reason: 'date_unavailable' }
  }
  if (/pay now|send link|send to whatsapp|book it|lock it|оплачу|кидай|бронируй|أرسل الرابط|أحجز/.test(clientText)) {
    return { outcome: 'purchased', rejection_reason: null }
  }
  if (transcript.length <= 2) {
    return { outcome: 'rejected', rejection_reason: 'just_browsing' }
  }
  return { outcome: 'thinking', rejection_reason: null }
}

export function computeCallAnalytics(
  calls: VoiceCallRecord[],
  currency = 'AED'
): CallAnalyticsSummary {
  const totalCalls = calls.length
  const purchased = calls.filter((c) => c.outcome === 'purchased')
  const rejected = calls.filter((c) => c.outcome === 'rejected')
  const thinking = calls.filter((c) => c.outcome === 'thinking' || c.outcome === 'callback_queued')

  const purchasedCount = purchased.length
  const rejectedCount = rejected.length
  const thinkingCount = thinking.length
  const conversionRatePct = totalCalls > 0 ? Math.round((purchasedCount / totalCalls) * 100) : 0

  const capturedDepositCents = purchased.reduce((acc, c) => acc + (c.deposit_cents || 0), 0)
  const capturedRevenueCents = purchased.reduce((acc, c) => acc + (c.total_cents || 0), 0)

  const reasonsOrder: RejectionReasonCode[] = [
    'price_high',
    'security_deposit',
    'date_unavailable',
    'booked_elsewhere',
    'just_browsing',
  ]
  const reasonCounts: Record<RejectionReasonCode, number> = {
    price_high: 0,
    security_deposit: 0,
    date_unavailable: 0,
    booked_elsewhere: 0,
    just_browsing: 0,
  }
  for (const r of rejected) {
    const code = r.rejection_reason || 'just_browsing'
    reasonCounts[code] = (reasonCounts[code] || 0) + 1
  }

  const rejectionBreakdown = reasonsOrder.map((reason) => {
    const count = reasonCounts[reason]
    const pct = rejectedCount > 0 ? Math.round((count / rejectedCount) * 100) : 0
    return { reason, count, pct }
  })

  // 7-day bucket series
  const days: Array<{ key: string; dayLabel: string; calls: number; purchased: number; rejected: number }> = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400 * 1000)
    const key = d.toISOString().slice(0, 10)
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' })
    days.push({ key, dayLabel, calls: 0, purchased: 0, rejected: 0 })
  }
  for (const c of calls) {
    const k = (c.created_at || '').slice(0, 10)
    const bucket = days.find((d) => d.key === k) || days[days.length - 1]
    if (bucket) {
      bucket.calls += 1
      if (c.outcome === 'purchased') bucket.purchased += 1
      if (c.outcome === 'rejected') bucket.rejected += 1
    }
  }

  const engaged = calls.filter((c) => c.duration_sec >= 25 || c.transcript.length >= 2).length
  const paymentLinkSent = purchasedCount + thinkingCount

  return {
    totalCalls,
    purchasedCount,
    rejectedCount,
    thinkingCount,
    conversionRatePct,
    capturedDepositCents,
    capturedRevenueCents,
    currency,
    funnel: {
      contacted: totalCalls,
      engaged: Math.max(engaged, paymentLinkSent),
      paymentLinkSent,
      purchased: purchasedCount,
    },
    rejectionBreakdown,
    dailySeries: days.map(({ dayLabel, calls: dc, purchased: dp, rejected: dr }) => ({
      dayLabel,
      calls: dc,
      purchased: dp,
      rejected: dr,
    })),
  }
}
