// ============================================================
// Modular Instance Configuration, Optional Subscription &
// Authoritative Server-Side Prepaid Voice Balance Store
// ============================================================
import { readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export type ModuleId = 'booking' | 'chat' | 'voice' | 'crypto'

export interface DailyVoiceUsageBucket {
  date: string
  minutes: number
}

export interface InstanceBillingState {
  status: 'active' | 'paused'
  plan_mode: 'optional' | 'subscription'
  active_plan_id?: string | null
  included_plan_minutes: number
  used_plan_minutes: number
  grace_until?: string | null
  paddle_subscription_id?: string | null
  paddle_customer_id?: string | null
  credited_voice_minutes: number
  used_voice_minutes: number
  used_chat_tokens: number
  deducted_call_ids: string[]
  processed_transaction_ids: string[]
  usage_history: DailyVoiceUsageBucket[]
  updated_at: string
}

export const INSTANCE_BILLING_BLOB_PATH = 'state/instance_billing_v2.json'

let memoryBillingState: InstanceBillingState | null = null

export function parseEnabledModules(raw?: string | null): Record<ModuleId, boolean> {
  const source = (raw || process.env.NEXT_PUBLIC_ENABLED_MODULES || '').trim().toLowerCase()
  if (!source || source === 'all' || source === '*') {
    return { booking: true, chat: true, voice: true, crypto: true }
  }
  const parts = new Set(
    source
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  )
  return {
    booking: parts.has('booking'),
    chat: parts.has('chat'),
    voice: parts.has('voice'),
    crypto: parts.has('crypto'),
  }
}

export async function getInstanceBillingState(): Promise<InstanceBillingState> {
  const envStatus = (process.env.INSTANCE_STATUS || 'active').toLowerCase()
  const envPlanMode =
    (process.env.SUBSCRIPTION_MODE || 'optional').toLowerCase() === 'subscription'
      ? 'subscription'
      : 'optional'

  const blob = await readBlobJson<InstanceBillingState>(INSTANCE_BILLING_BLOB_PATH)
  const base = blob || memoryBillingState

  if (base) {
    const normalized: InstanceBillingState = {
      ...base,
      status: envStatus === 'paused' ? 'paused' : base.status || 'active',
      plan_mode: base.plan_mode || envPlanMode,
      active_plan_id: base.active_plan_id || null,
      included_plan_minutes: Math.max(0, Number(base.included_plan_minutes || 0)),
      used_plan_minutes: Math.max(0, Number(base.used_plan_minutes || 0)),
      grace_until: base.grace_until || null,
      credited_voice_minutes: Math.max(0, Number(base.credited_voice_minutes || 0)),
      used_voice_minutes: Math.max(0, Number(base.used_voice_minutes || 0)),
      used_chat_tokens: Math.max(0, Number(base.used_chat_tokens || 0)),
      deducted_call_ids: Array.isArray(base.deducted_call_ids) ? base.deducted_call_ids : [],
      processed_transaction_ids: Array.isArray(base.processed_transaction_ids)
        ? base.processed_transaction_ids
        : [],
      usage_history: Array.isArray(base.usage_history) ? base.usage_history : [],
      updated_at: base.updated_at || new Date().toISOString(),
    }
    memoryBillingState = normalized
    return normalized
  }

  const fresh: InstanceBillingState = {
    status: envStatus === 'paused' ? 'paused' : 'active',
    plan_mode: envPlanMode,
    active_plan_id: null,
    included_plan_minutes: 0,
    used_plan_minutes: 0,
    grace_until: null,
    credited_voice_minutes: 0,
    used_voice_minutes: 0,
    used_chat_tokens: 0,
    deducted_call_ids: [],
    processed_transaction_ids: [],
    usage_history: [],
    updated_at: new Date().toISOString(),
  }
  memoryBillingState = fresh
  return fresh
}

export async function saveInstanceBillingState(next: InstanceBillingState): Promise<boolean> {
  const sanitized: InstanceBillingState = {
    ...next,
    credited_voice_minutes: Math.max(0, Math.round(next.credited_voice_minutes || 0)),
    used_voice_minutes: Math.max(0, Math.round(next.used_voice_minutes || 0)),
    used_chat_tokens: Math.max(0, Math.round(next.used_chat_tokens || 0)),
    deducted_call_ids: (next.deducted_call_ids || []).slice(0, 400),
    processed_transaction_ids: (next.processed_transaction_ids || []).slice(0, 400),
    usage_history: (next.usage_history || []).slice(-30),
    updated_at: new Date().toISOString(),
  }
  memoryBillingState = sanitized
  return writeBlobJson(INSTANCE_BILLING_BLOB_PATH, sanitized)
}

export interface ServerVoiceBalanceSummary {
  totalMinutes: number
  usedMinutes: number
  remainingMinutes: number
  dailyAvgMinutes: number
  usedChatTokens: number
  enforcePrepaid: boolean
  exhausted: boolean
}

export async function getServerVoiceBalance(): Promise<ServerVoiceBalanceSummary> {
  const state = await getInstanceBillingState()
  const initialEnvMinutes = Math.max(0, Math.round(Number(process.env.INITIAL_VOICE_MINUTES || 0)))
  const byokUnlimited = (process.env.BYOK_UNLIMITED_VOICE || '').toLowerCase() === 'true'
  const enforcePrepaid = !byokUnlimited && (process.env.PREPAID_VOICE_ENFORCE || 'true').toLowerCase() !== 'false'

  const totalMinutes = initialEnvMinutes + state.credited_voice_minutes + state.included_plan_minutes
  const usedMinutes = state.used_voice_minutes + state.used_plan_minutes
  const remainingMinutes = Math.max(0, totalMinutes - usedMinutes)

  // Compute trailing 7-day daily average strictly from real recorded usage (0 when no calls yet)
  const cutoffDate = new Date(Date.now() - 7 * 86400 * 1000).toISOString().slice(0, 10)
  const last7Total = state.usage_history
    .filter((b) => b.date >= cutoffDate)
    .reduce((acc, b) => acc + (b.minutes || 0), 0)
  const activeDays = Math.max(
    1,
    state.usage_history.filter((b) => b.date >= cutoffDate && b.minutes > 0).length
  )
  const dailyAvgMinutes = last7Total > 0 ? Math.max(1, Math.round(last7Total / activeDays)) : 0

  return {
    totalMinutes,
    usedMinutes,
    remainingMinutes,
    dailyAvgMinutes,
    usedChatTokens: state.used_chat_tokens,
    enforcePrepaid,
    exhausted: enforcePrepaid && remainingMinutes <= 0,
  }
}

export async function recordServerVoiceUsage(callId: string, durationSec: number): Promise<void> {
  if (!callId || durationSec <= 0) return
  try {
    const state = await getInstanceBillingState()
    if (state.deducted_call_ids.includes(callId)) return

    const billedMin = Math.max(1, Math.ceil(durationSec / 60))
    const today = new Date().toISOString().slice(0, 10)
    const nextHistory = [...state.usage_history]
    const existingIdx = nextHistory.findIndex((b) => b.date === today)
    if (existingIdx >= 0) {
      nextHistory[existingIdx] = {
        date: today,
        minutes: nextHistory[existingIdx].minutes + billedMin,
      }
    } else {
      nextHistory.push({ date: today, minutes: billedMin })
    }

    const planRem = Math.max(0, state.included_plan_minutes - state.used_plan_minutes)
    const fromPlan = Math.min(planRem, billedMin)
    const fromPrepaid = billedMin - fromPlan

    await saveInstanceBillingState({
      ...state,
      used_plan_minutes: state.used_plan_minutes + fromPlan,
      used_voice_minutes: state.used_voice_minutes + fromPrepaid,
      deducted_call_ids: [callId, ...state.deducted_call_ids],
      usage_history: nextHistory,
    })
  } catch (err) {
    console.error('recordServerVoiceUsage error:', err)
  }
}

export async function recordServerChatTokens(tokensToAdd: number): Promise<void> {
  if (!Number.isFinite(tokensToAdd) || tokensToAdd <= 0) return
  try {
    const state = await getInstanceBillingState()
    await saveInstanceBillingState({
      ...state,
      used_chat_tokens: state.used_chat_tokens + Math.round(tokensToAdd),
    })
  } catch (err) {
    console.error('recordServerChatTokens error:', err)
  }
}
