import { NextResponse } from 'next/server'
import { getServerVoiceBalance } from '@/lib/instance-config'

export const dynamic = 'force-dynamic'

/**
 * Returns ONLY public client-safe WebRTC identifiers (never exposes VAPI_API_KEY).
 * Enforces strict 0-minute server-side hard cutoff: when prepaid balance is 0,
 * Vapi public credentials are withheld so zero API minutes can be spent.
 */
export async function GET() {
  const balance = await getServerVoiceBalance()
  if (balance.exhausted) {
    return NextResponse.json({
      enabled: false,
      balanceExhausted: true,
      remainingMinutes: 0,
      maxDurationSeconds: 0,
      publicKey: '',
      assistantId: '',
    })
  }

  const publicKey = (process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY || '').trim()
  const assistantId = (
    process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID ||
    process.env.VAPI_ASSISTANT_ID ||
    ''
  ).trim()

  const maxDurationSeconds = balance.enforcePrepaid
    ? Math.min(240, Math.max(30, balance.remainingMinutes * 60))
    : 240

  return NextResponse.json({
    enabled: Boolean(publicKey && assistantId),
    balanceExhausted: false,
    remainingMinutes: balance.remainingMinutes,
    maxDurationSeconds,
    publicKey,
    assistantId,
  })
}
