// ============================================================
// GET  /api/admin/billing -> Returns authoritative server voice/token usage & top-up rails
// POST /api/admin/billing -> Platform owner master grant / pause override
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  getInstanceBillingState,
  getServerVoiceBalance,
  saveInstanceBillingState,
} from '@/lib/instance-config'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const [state, balance] = await Promise.all([
    getInstanceBillingState(),
    getServerVoiceBalance(),
  ])

  const checkoutLinks = {
    pack_100: process.env.NEXT_PUBLIC_PADDLE_PACK_100_URL || process.env.PADDLE_PACK_100_URL || null,
    pack_500: process.env.NEXT_PUBLIC_PADDLE_PACK_500_URL || process.env.PADDLE_PACK_500_URL || null,
    pack_1500: process.env.NEXT_PUBLIC_PADDLE_PACK_1500_URL || process.env.PADDLE_PACK_1500_URL || null,
    subscription:
      process.env.NEXT_PUBLIC_PADDLE_SUBSCRIPTION_URL || process.env.PADDLE_SUBSCRIPTION_URL || null,
  }

  const platformUsdtWallet = (process.env.PLATFORM_USDT_TRC20_WALLET || '').trim() || null

  return NextResponse.json({
    success: true,
    data: {
      status: state.status,
      plan_mode: state.plan_mode,
      balance,
      checkoutLinks,
      platformUsdtWallet,
    },
  })
}

export async function POST(request: NextRequest) {
  const masterKeyEnv = (process.env.PLATFORM_MASTER_KEY || '').trim()
  const incomingMasterKey = (request.headers.get('x-platform-master-key') || '').trim()
  const isPlatformOwnerKey = Boolean(
    masterKeyEnv && incomingMasterKey && masterKeyEnv === incomingMasterKey
  )

  if (!isPlatformOwnerKey) {
    const authed = await isAdminAuthenticated()
    if (!authed) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
  }

  const body = await request.json().catch(() => null)
  const current = await getInstanceBillingState()

  // Only platform owner with PLATFORM_MASTER_KEY can remotely credit bonus minutes without payment
  let nextCredited = current.credited_voice_minutes
  if (isPlatformOwnerKey && Number.isFinite(Number(body?.grantMinutes))) {
    nextCredited = Math.max(0, current.credited_voice_minutes + Math.round(Number(body.grantMinutes)))
  }

  const nextStatus =
    body?.status === 'paused'
      ? 'paused'
      : body?.status === 'active'
      ? 'active'
      : current.status

  await saveInstanceBillingState({
    ...current,
    status: nextStatus,
    credited_voice_minutes: nextCredited,
  })

  const balance = await getServerVoiceBalance()
  return NextResponse.json({
    success: true,
    data: { status: nextStatus, balance },
  })
}
