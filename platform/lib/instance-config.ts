// ============================================================
// Modular Instance Configuration & Optional Subscription State
// Allows deploying dedicated per-broker engines with custom modules
// (booking, chat, voice, crypto) and optional hosted subscription control.
// Defaults to ALL modules enabled and 'active' status so existing deployments
// work 100% identically without extra env vars.
// ============================================================
import { readBlobJson, writeBlobJson } from '@/lib/blob-kv'

export type ModuleId = 'booking' | 'chat' | 'voice' | 'crypto'

export interface InstanceBillingState {
  status: 'active' | 'paused'
  plan_mode: 'optional' | 'subscription'
  paddle_subscription_id?: string | null
  paddle_customer_id?: string | null
  credited_voice_minutes: number
  processed_transaction_ids: string[]
  updated_at: string
}

export const INSTANCE_BILLING_BLOB_PATH = 'state/instance_billing_v1.json'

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
  if (blob) {
    return {
      ...blob,
      status: envStatus === 'paused' ? 'paused' : blob.status || 'active',
      plan_mode: blob.plan_mode || envPlanMode,
      credited_voice_minutes: Number(blob.credited_voice_minutes || 0),
      processed_transaction_ids: Array.isArray(blob.processed_transaction_ids)
        ? blob.processed_transaction_ids
        : [],
    }
  }

  return {
    status: envStatus === 'paused' ? 'paused' : 'active',
    plan_mode: envPlanMode,
    credited_voice_minutes: 0,
    processed_transaction_ids: [],
    updated_at: new Date().toISOString(),
  }
}

export async function saveInstanceBillingState(next: InstanceBillingState): Promise<boolean> {
  return writeBlobJson(INSTANCE_BILLING_BLOB_PATH, {
    ...next,
    processed_transaction_ids: (next.processed_transaction_ids || []).slice(0, 300),
    updated_at: new Date().toISOString(),
  })
}
