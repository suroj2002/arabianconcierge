// ============================================================
// Signed 3-Minute Broker Trial Links & Activity Tracker Store
//  - HMAC-SHA256 signed tokens prevent forging or changing ?brand= for free minutes
//  - Server-authoritative second counter (default 180s = 3 minutes)
//  - Anti-parallel call lock prevents opening multiple tabs to exceed 3 min
//  - Tracks every broker step (opened -> catalog -> chat -> voice -> booking -> sandbox admin)
// ============================================================
import crypto from 'crypto'
import { isBlobConfigured, readBlobJson, writeBlobJson } from '@/lib/blob-kv'
import type { Lang, MarketId, NicheId } from '@/lib/types/database'

export const TRIAL_LINKS_BLOB_PATH = 'state/trial_links_v1.json'
export const DEFAULT_TRIAL_VOICE_SEC = 180 // 3 minutes strictly
const LIVE_NOW_WINDOW_MS = 90 * 1000 // 90s since last heartbeat = "Live now"
const CALL_LOCK_WINDOW_MS = 45 * 1000 // renewed / released on call-end

export type TrialStepCode =
  | 'opened'
  | 'catalog_variant'
  | 'ai_chat_open'
  | 'ai_chat_sent'
  | 'voice_open'
  | 'voice_call'
  | 'booking_open'
  | 'booking_payment'
  | 'sandbox_admin'
  | 'heartbeat'
  | 'leave'

export interface TrialActivityEvent {
  step: Exclude<TrialStepCode, 'heartbeat' | 'leave'>
  detail?: string
  at: string
}

export type TrialTierType =
  | 'public_voice_180s'
  | 'admin_sandbox_24h'
  | 'personalized_demo_7d'
  | 'business_pilot_14d'

export interface TrialLinkRecord {
  id: string
  sig: string
  trial_tier?: TrialTierType
  brand_name: string
  niche: NicheId
  market: MarketId
  whatsapp: string
  lang: Lang
  voice_limit_sec: number
  voice_used_sec: number
  admin_expires_at?: string | null
  chat_limit?: number
  chat_used?: number
  demo_booking_limit?: number
  demo_bookings_used?: number
  active_call_id?: string | null
  active_call_lock_until?: string | null
  deducted_call_ids: string[]
  status: 'active' | 'revoked'
  created_at: string
  first_opened_at: string | null
  last_seen_at: string | null
  total_dwell_sec: number
  device: 'mobile' | 'desktop' | null
  last_lang: Lang | null
  last_step: Exclude<TrialStepCode, 'heartbeat' | 'leave'> | null
  last_step_detail: string | null
  steps_visited: string[]
  first_open_notified: boolean
  events: TrialActivityEvent[]
}

export type TrialDerivedStatus =
  | 'revoked'
  | 'not_opened'
  | 'exhausted'
  | 'live_now'
  | 'stopped'

export interface TrialLinkView extends TrialLinkRecord {
  remaining_sec: number
  derived_status: TrialDerivedStatus
  share_path: string
}

let memoryTrials: TrialLinkRecord[] | null = null

function getTrialSecret(): string {
  return (
    process.env.TRIAL_LINK_SECRET ||
    process.env.ADMIN_AUTH_SECRET ||
    process.env.TELEGRAM_VERIFY_SECRET ||
    process.env.VOICE_WEBHOOK_SECRET ||
    process.env.ADMIN_PASSWORD ||
    'ac-trial-local-fallback-key'
  )
}

export function signTrialId(trialId: string): string {
  return crypto
    .createHmac('sha256', getTrialSecret())
    .update(`trial:${trialId}`)
    .digest('hex')
    .slice(0, 24)
}

export function verifyTrialSignature(trialId: string, sig: string): boolean {
  if (!trialId || !sig || !/^tr_[a-z0-9]{6,20}$/i.test(trialId)) return false
  const expected = signTrialId(trialId)
  try {
    const a = Buffer.from(expected, 'utf8')
    const b = Buffer.from(sig.trim(), 'utf8')
    return a.length === b.length && crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}

export async function getTrialLinks(): Promise<TrialLinkRecord[]> {
  if (isBlobConfigured()) {
    const stored = await readBlobJson<TrialLinkRecord[]>(TRIAL_LINKS_BLOB_PATH)
    if (Array.isArray(stored)) {
      memoryTrials = stored
      return stored
    }
  }
  return memoryTrials || []
}

async function saveTrialLinks(rows: TrialLinkRecord[]): Promise<void> {
  const capped = rows.slice(0, 300)
  memoryTrials = capped
  if (isBlobConfigured()) {
    await writeBlobJson(TRIAL_LINKS_BLOB_PATH, capped)
  }
}

export function buildTrialSharePath(rec: TrialLinkRecord): string {
  const qs = new URLSearchParams()
  qs.set('market', rec.market)
  qs.set('brand', rec.brand_name)
  const waDigits = rec.whatsapp.replace(/\D/g, '')
  if (waDigits) qs.set('wa', waDigits)
  qs.set('lang', rec.lang)
  qs.set('trial', rec.id)
  qs.set('tsig', rec.sig)
  return `/${rec.niche}?${qs.toString()}`
}

export function toTrialLinkView(rec: TrialLinkRecord): TrialLinkView {
  const remaining_sec = Math.max(0, Math.round(rec.voice_limit_sec - rec.voice_used_sec))
  let derived_status: TrialDerivedStatus = 'not_opened'
  if (rec.status === 'revoked') {
    derived_status = 'revoked'
  } else if (!rec.first_opened_at) {
    derived_status = 'not_opened'
  } else if (remaining_sec <= 0) {
    derived_status = 'exhausted'
  } else if (rec.last_seen_at && Date.now() - Date.parse(rec.last_seen_at) <= LIVE_NOW_WINDOW_MS) {
    derived_status = 'live_now'
  } else {
    derived_status = 'stopped'
  }
  return {
    ...rec,
    remaining_sec,
    derived_status,
    share_path: buildTrialSharePath(rec),
  }
}

export async function createTrialLink(input: {
  brand_name: string
  niche: NicheId
  market: MarketId
  whatsapp: string
  lang: Lang
  voice_limit_sec?: number
  trial_tier?: TrialTierType
}): Promise<TrialLinkView> {
  const existing = await getTrialLinks()
  const rand = crypto.randomBytes(4).toString('hex')
  const id = `tr_${rand}`
  const sig = signTrialId(id)
  const limit = Math.max(60, Math.min(3600, Math.round(input.voice_limit_sec || DEFAULT_TRIAL_VOICE_SEC)))
  const tier: TrialTierType = input.trial_tier || 'public_voice_180s'
  const adminHours =
    tier === 'business_pilot_14d'
      ? 14 * 24
      : tier === 'personalized_demo_7d'
      ? 7 * 24
      : 24

  const record: TrialLinkRecord = {
    id,
    sig,
    trial_tier: tier,
    brand_name: input.brand_name.trim().slice(0, 80) || 'VIP Broker Demo',
    niche: input.niche,
    market: input.market,
    whatsapp: input.whatsapp.replace(/[^\d+]/g, '').slice(0, 20),
    lang: input.lang,
    voice_limit_sec: limit,
    voice_used_sec: 0,
    admin_expires_at: new Date(Date.now() + adminHours * 3600 * 1000).toISOString(),
    chat_limit: tier === 'business_pilot_14d' ? 200 : tier === 'personalized_demo_7d' ? 80 : 30,
    chat_used: 0,
    demo_booking_limit: tier === 'business_pilot_14d' ? 25 : 10,
    demo_bookings_used: 0,
    active_call_id: null,
    active_call_lock_until: null,
    deducted_call_ids: [],
    status: 'active',
    created_at: new Date().toISOString(),
    first_opened_at: null,
    last_seen_at: null,
    total_dwell_sec: 0,
    device: null,
    last_lang: null,
    last_step: null,
    last_step_detail: null,
    steps_visited: [],
    first_open_notified: false,
    events: [],
  }

  await saveTrialLinks([record, ...existing])
  return toTrialLinkView(record)
}

export async function findValidTrialLink(
  trialId?: string | null,
  sig?: string | null
): Promise<TrialLinkRecord | null> {
  if (!trialId || !sig) return null
  if (!verifyTrialSignature(trialId, sig)) return null
  const rows = await getTrialLinks()
  const found = rows.find((r) => r.id === trialId && r.sig === sig.trim())
  return found || null
}

export async function getTrialVoiceStatus(
  trialId?: string | null,
  sig?: string | null
): Promise<{
  valid: boolean
  revoked: boolean
  remainingSec: number
  limitSec: number
  usedSec: number
  parallelLocked: boolean
  record: TrialLinkRecord | null
}> {
  const rec = await findValidTrialLink(trialId, sig)
  if (!rec) {
    return {
      valid: false,
      revoked: false,
      remainingSec: 0,
      limitSec: 0,
      usedSec: 0,
      parallelLocked: false,
      record: null,
    }
  }
  const remainingSec = Math.max(0, Math.round(rec.voice_limit_sec - rec.voice_used_sec))
  const lockMs = rec.active_call_lock_until ? Date.parse(rec.active_call_lock_until) : 0
  const parallelLocked = Boolean(lockMs && lockMs > Date.now())
  return {
    valid: true,
    revoked: rec.status === 'revoked',
    remainingSec,
    limitSec: rec.voice_limit_sec,
    usedSec: rec.voice_used_sec,
    parallelLocked,
    record: rec,
  }
}

export async function acquireTrialCallLock(
  trialId: string,
  sig: string,
  callId: string
): Promise<{ ok: boolean; remainingSec: number; reason?: string }> {
  const rows = await getTrialLinks()
  const idx = rows.findIndex((r) => r.id === trialId && r.sig === sig.trim())
  if (idx < 0) return { ok: false, remainingSec: 0, reason: 'invalid_trial' }

  const rec = rows[idx]
  if (rec.status === 'revoked') return { ok: false, remainingSec: 0, reason: 'revoked' }
  const remainingSec = Math.max(0, Math.round(rec.voice_limit_sec - rec.voice_used_sec))
  if (remainingSec <= 0) return { ok: false, remainingSec: 0, reason: 'exhausted' }

  const lockMs = rec.active_call_lock_until ? Date.parse(rec.active_call_lock_until) : 0
  if (lockMs && lockMs > Date.now() && rec.active_call_id && rec.active_call_id !== callId) {
    return { ok: false, remainingSec, reason: 'parallel_active' }
  }

  const nextRec: TrialLinkRecord = {
    ...rec,
    active_call_id: callId,
    active_call_lock_until: new Date(Date.now() + CALL_LOCK_WINDOW_MS).toISOString(),
    last_seen_at: new Date().toISOString(),
  }
  const nextRows = [...rows]
  nextRows[idx] = nextRec
  await saveTrialLinks(nextRows)
  return { ok: true, remainingSec }
}

export async function finishTrialVoiceCall(params: {
  trialId: string
  sig: string
  callId?: string | null
  durationSec: number
}): Promise<{ ok: boolean; remainingSec: number; usedSec: number }> {
  const rows = await getTrialLinks()
  const idx = rows.findIndex((r) => r.id === params.trialId && r.sig === params.sig.trim())
  if (idx < 0) return { ok: false, remainingSec: 0, usedSec: 0 }

  const rec = rows[idx]
  const cleanCallId = (params.callId || '').trim()
  const alreadyDeducted = cleanCallId ? rec.deducted_call_ids.includes(cleanCallId) : false

  const addSec = alreadyDeducted ? 0 : Math.max(0, Math.min(rec.voice_limit_sec, Math.round(params.durationSec || 0)))
  const nextUsed = Math.min(rec.voice_limit_sec, rec.voice_used_sec + addSec)
  const nowIso = new Date().toISOString()

  const detail = addSec > 0 ? `${addSec}s (${Math.max(0, rec.voice_limit_sec - nextUsed)}s left)` : undefined
  const shouldLogEvent = addSec > 0
  const nextEvents = shouldLogEvent
    ? [{ step: 'voice_call' as const, detail, at: nowIso }, ...rec.events].slice(0, 40)
    : rec.events

  const nextSteps = shouldLogEvent && !rec.steps_visited.includes('voice_call')
    ? [...rec.steps_visited, 'voice_call']
    : rec.steps_visited

  const nextRec: TrialLinkRecord = {
    ...rec,
    voice_used_sec: nextUsed,
    active_call_id: null,
    active_call_lock_until: null,
    deducted_call_ids:
      cleanCallId && !alreadyDeducted
        ? [cleanCallId, ...rec.deducted_call_ids].slice(0, 100)
        : rec.deducted_call_ids,
    last_seen_at: nowIso,
    last_step: shouldLogEvent ? 'voice_call' : rec.last_step,
    last_step_detail: shouldLogEvent ? detail || rec.last_step_detail : rec.last_step_detail,
    steps_visited: nextSteps,
    events: nextEvents,
  }

  const nextRows = [...rows]
  nextRows[idx] = nextRec
  await saveTrialLinks(nextRows)
  return {
    ok: true,
    remainingSec: Math.max(0, nextRec.voice_limit_sec - nextRec.voice_used_sec),
    usedSec: nextRec.voice_used_sec,
  }
}

export async function recordTrialEvent(params: {
  trialId: string
  sig: string
  step: TrialStepCode
  detail?: string
  device?: 'mobile' | 'desktop'
  lang?: Lang
  dwellAddSec?: number
}): Promise<{ ok: boolean; isFirstOpen: boolean; record?: TrialLinkRecord }> {
  const rows = await getTrialLinks()
  const idx = rows.findIndex((r) => r.id === params.trialId && r.sig === params.sig.trim())
  if (idx < 0) return { ok: false, isFirstOpen: false }

  const rec = rows[idx]
  const nowIso = new Date().toISOString()
  const isFirstOpen = !rec.first_opened_at
  const addDwell = Math.max(0, Math.min(60, Math.round(params.dwellAddSec || 0)))
  const cleanDetail = params.detail ? params.detail.trim().slice(0, 120) : undefined

  const isSemanticStep = params.step !== 'heartbeat' && params.step !== 'leave'
  const nextSteps =
    isSemanticStep && !rec.steps_visited.includes(params.step)
      ? [...rec.steps_visited, params.step]
      : rec.steps_visited

  // Avoid spamming identical consecutive events within 15 seconds
  const prevTop = rec.events[0]
  const dupRecent =
    isSemanticStep &&
    prevTop &&
    prevTop.step === params.step &&
    prevTop.detail === cleanDetail &&
    Date.now() - Date.parse(prevTop.at) < 15000

  const nextEvents =
    isSemanticStep && !dupRecent
      ? [{ step: params.step as Exclude<TrialStepCode, 'heartbeat' | 'leave'>, detail: cleanDetail, at: nowIso }, ...rec.events].slice(0, 40)
      : rec.events

  const nextRec: TrialLinkRecord = {
    ...rec,
    first_opened_at: rec.first_opened_at || nowIso,
    last_seen_at: nowIso,
    total_dwell_sec: rec.total_dwell_sec + addDwell,
    device: params.device || rec.device,
    last_lang: params.lang || rec.last_lang,
    last_step: isSemanticStep ? (params.step as Exclude<TrialStepCode, 'heartbeat' | 'leave'>) : rec.last_step || 'opened',
    last_step_detail: isSemanticStep ? cleanDetail || rec.last_step_detail : rec.last_step_detail,
    steps_visited: nextSteps,
    first_open_notified: rec.first_open_notified || isFirstOpen,
    events: nextEvents,
  }

  const nextRows = [...rows]
  nextRows[idx] = nextRec
  await saveTrialLinks(nextRows)
  return { ok: true, isFirstOpen: isFirstOpen && !rec.first_open_notified, record: nextRec }
}

export async function updateTrialAdminAction(params: {
  id: string
  action: 'grant_3min' | 'revoke' | 'restore' | 'delete'
}): Promise<TrialLinkView[] | null> {
  const rows = await getTrialLinks()
  const idx = rows.findIndex((r) => r.id === params.id)
  if (idx < 0) return null

  let nextRows: TrialLinkRecord[]
  if (params.action === 'delete') {
    nextRows = rows.filter((r) => r.id !== params.id)
  } else {
    nextRows = [...rows]
    const rec = nextRows[idx]
    if (params.action === 'grant_3min') {
      nextRows[idx] = {
        ...rec,
        status: 'active',
        voice_limit_sec: rec.voice_limit_sec + DEFAULT_TRIAL_VOICE_SEC,
        active_call_lock_until: null,
        active_call_id: null,
      }
    } else if (params.action === 'revoke') {
      nextRows[idx] = {
        ...rec,
        status: 'revoked',
        active_call_lock_until: null,
        active_call_id: null,
      }
    } else if (params.action === 'restore') {
      nextRows[idx] = { ...rec, status: 'active' }
    }
  }

  await saveTrialLinks(nextRows)
  return nextRows.map(toTrialLinkView)
}
