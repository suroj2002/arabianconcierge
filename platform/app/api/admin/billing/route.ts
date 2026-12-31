// ============================================================
// GET  /api/admin/billing -> Returns instance billing state & configured Paddle checkout URLs
// POST /api/admin/billing -> Master Admin manual status override (active / paused)
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import {
  getInstanceBillingState,
  saveInstanceBillingState,
} from '@/lib/instance-config'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const state = await getInstanceBillingState()
  const checkoutLinks = {
    pack_100: process.env.NEXT_PUBLIC_PADDLE_PACK_100_URL || process.env.PADDLE_PACK_100_URL || null,
    pack_500: process.env.NEXT_PUBLIC_PADDLE_PACK_500_URL || process.env.PADDLE_PACK_500_URL || null,
    pack_1500: process.env.NEXT_PUBLIC_PADDLE_PACK_1500_URL || process.env.PADDLE_PACK_1500_URL || null,
    subscription:
      process.env.NEXT_PUBLIC_PADDLE_SUBSCRIPTION_URL || process.env.PADDLE_SUBSCRIPTION_URL || null,
  }

  return NextResponse.json({
    success: true,
    data: {
      status: state.status,
      plan_mode: state.plan_mode,
      credited_voice_minutes: state.credited_voice_minutes,
      checkoutLinks,
    },
  })
}

export async function POST(request: NextRequest) {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const nextStatus = body?.status === 'paused' ? 'paused' : 'active'
  const current = await getInstanceBillingState()
  await saveInstanceBillingState({
    ...current,
    status: nextStatus,
  })

  return NextResponse.json({ success: true, data: { status: nextStatus } })
}
