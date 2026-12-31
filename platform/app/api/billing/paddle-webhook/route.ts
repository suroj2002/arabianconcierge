// ============================================================
// POST /api/billing/paddle-webhook
// Verifies Paddle Billing v2 HMAC-SHA256 signature (Paddle-Signature)
// and automatically:
//  1) Credits Voice AI minute packages (pack_100 / pack_500 / pack_1500)
//  2) Activates or pauses optional hosted subscriptions (ONLY when plan_mode === 'subscription')
// ============================================================
import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import {
  getInstanceBillingState,
  saveInstanceBillingState,
} from '@/lib/instance-config'

export const dynamic = 'force-dynamic'

const PACKAGE_MINUTES: Record<string, number> = {
  pack_100: 100,
  pack_500: 500,
  pack_1500: 1500,
}

function verifyPaddleSignature(rawBody: string, headerValue: string, secret: string): boolean {
  const parts = headerValue.split(';').map((p) => p.trim())
  let ts = ''
  const sigs: string[] = []

  for (const part of parts) {
    const [k, v] = part.split('=')
    if (k === 'ts' && v) ts = v
    if (k === 'h1' && v) sigs.push(v)
  }

  if (!ts || sigs.length === 0) return false
  const tsNum = Number(ts)
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${ts}:${rawBody}`, 'utf8')
    .digest('hex')
  const expectedBuf = Buffer.from(expectedHex, 'hex')

  for (const candidate of sigs) {
    try {
      const candBuf = Buffer.from(candidate, 'hex')
      if (candBuf.length === expectedBuf.length && crypto.timingSafeEqual(candBuf, expectedBuf)) {
        return true
      }
    } catch {}
  }
  return false
}

function resolveMinutesFromPayload(data: any): number {
  const customPkg = String(data?.custom_data?.package_id || '').trim()
  if (customPkg && PACKAGE_MINUTES[customPkg]) {
    return PACKAGE_MINUTES[customPkg]
  }
  const explicitMin = Number(data?.custom_data?.voice_minutes || 0)
  if (Number.isFinite(explicitMin) && explicitMin > 0 && explicitMin <= 50000) {
    return Math.round(explicitMin)
  }

  const items = Array.isArray(data?.items) ? data.items : []
  for (const item of items) {
    const priceId = String(item?.price?.id || item?.price_id || '').trim()
    if (!priceId) continue
    if (process.env.PADDLE_PRICE_PACK_100 && priceId === process.env.PADDLE_PRICE_PACK_100) return 100
    if (process.env.PADDLE_PRICE_PACK_500 && priceId === process.env.PADDLE_PRICE_PACK_500) return 500
    if (process.env.PADDLE_PRICE_PACK_1500 && priceId === process.env.PADDLE_PRICE_PACK_1500) return 1500
  }
  return 0
}

import { SAAS_PLANS } from '@/lib/saas-pricing'

function resolvePlanFromPayload(data: any): { planId: string; includedMinutes: number } | null {
  const customPlan = String(data?.custom_data?.plan_id || '').trim()
  if (customPlan) {
    const matched = SAAS_PLANS.find((p) => p.id === customPlan)
    if (matched) return { planId: matched.id, includedMinutes: matched.includedVoiceMinutes }
  }
  const items = Array.isArray(data?.items) ? data.items : []
  for (const item of items) {
    const priceId = String(item?.price?.id || item?.price_id || '').trim()
    if (!priceId) continue
    for (const plan of SAAS_PLANS) {
      const envVal = process.env[plan.paddlePriceEnvKey]
      if (envVal && envVal === priceId) {
        return { planId: plan.id, includedMinutes: plan.includedVoiceMinutes }
      }
    }
  }
  return null
}

export async function POST(request: NextRequest) {
  const secret = (process.env.PADDLE_WEBHOOK_SECRET || '').trim()
  const sigHeader = request.headers.get('paddle-signature') || ''
  const rawBody = await request.text()

  if (!secret || !sigHeader) {
    return NextResponse.json({ error: 'Missing Paddle webhook signature or secret' }, { status: 400 })
  }

  if (!verifyPaddleSignature(rawBody, sigHeader, secret)) {
    return NextResponse.json({ error: 'Invalid Paddle signature' }, { status: 401 })
  }

  let payload: any
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Malformed JSON' }, { status: 400 })
  }

  const eventType = String(payload?.event_type || '')
  const data = payload?.data || {}
  const state = await getInstanceBillingState()

  if (eventType === 'transaction.completed' || eventType === 'transaction.paid') {
    const txId = String(data?.id || '')
    if (txId && state.processed_transaction_ids.includes(txId)) {
      return NextResponse.json({ received: true, duplicate: true })
    }

    const addedMinutes = resolveMinutesFromPayload(data)
    const planGrant = resolvePlanFromPayload(data)
    const nextState = {
      ...state,
      status: 'active' as const,
      paddle_customer_id: String(data?.customer_id || state.paddle_customer_id || '') || null,
      paddle_subscription_id:
        String(data?.subscription_id || state.paddle_subscription_id || '') || null,
      ...(planGrant
        ? {
            active_plan_id: planGrant.planId,
            included_plan_minutes: planGrant.includedMinutes,
            used_plan_minutes: 0,
            grace_until: null,
          }
        : {}),
      // Prepaid purchased minutes are strictly additive and never expire on renewal
      credited_voice_minutes: state.credited_voice_minutes + addedMinutes,
      processed_transaction_ids: txId
        ? [txId, ...state.processed_transaction_ids]
        : state.processed_transaction_ids,
    }
    await saveInstanceBillingState(nextState)
    return NextResponse.json({ received: true, addedMinutes, planGrant: planGrant?.planId || null })
  }

  if (
    eventType === 'subscription.activated' ||
    eventType === 'subscription.resumed' ||
    (eventType === 'subscription.updated' &&
      ['active', 'trialing'].includes(String(data?.status || '')))
  ) {
    const planGrant = resolvePlanFromPayload(data)
    await saveInstanceBillingState({
      ...state,
      status: 'active',
      grace_until: null,
      ...(planGrant
        ? {
            active_plan_id: planGrant.planId,
            included_plan_minutes: planGrant.includedMinutes,
            used_plan_minutes: 0,
          }
        : {}),
      paddle_subscription_id: String(data?.id || state.paddle_subscription_id || '') || null,
      paddle_customer_id: String(data?.customer_id || state.paddle_customer_id || '') || null,
    })
    return NextResponse.json({ received: true, status: 'active' })
  }

  if (eventType === 'subscription.past_due') {
    const graceDays = Math.max(0, Number(process.env.SUBSCRIPTION_GRACE_DAYS || 3))
    const graceUntil = new Date(Date.now() + graceDays * 86400 * 1000).toISOString()
    await saveInstanceBillingState({
      ...state,
      grace_until: graceUntil,
    })
    return NextResponse.json({ received: true, graceUntil })
  }

  if (eventType === 'subscription.canceled' || eventType === 'subscription.paused') {
    // Only pause hosted instances configured with optional monthly subscription mode
    if (state.plan_mode === 'subscription') {
      await saveInstanceBillingState({
        ...state,
        status: 'paused',
      })
    }
    return NextResponse.json({ received: true, status: state.plan_mode === 'subscription' ? 'paused' : state.status })
  }

  return NextResponse.json({ received: true })
}
