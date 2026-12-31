import { NextRequest, NextResponse } from 'next/server'
import { getServerVoiceBalance } from '@/lib/instance-config'
import { getTrialVoiceStatus } from '@/lib/trial-links-store'

export const dynamic = 'force-dynamic'

/**
 * Returns ONLY public client-safe WebRTC identifiers (never exposes VAPI_API_KEY).
 *  - When ?trial=...&tsig=... is provided: enforces that signed link's exact
 *    3-minute (180s) server counter and anti-parallel lock.
 *  - Otherwise: enforces strict 0-minute global prepaid balance hard cutoff.
 */
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams
  const trialId = sp.get('trial')?.trim() || ''
  const tsig = sp.get('tsig')?.trim() || ''

  const publicKey = (process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY || '').trim()
  const assistantId = (
    process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID ||
    process.env.VAPI_ASSISTANT_ID ||
    ''
  ).trim()

  if (trialId || tsig) {
    const status = await getTrialVoiceStatus(trialId, tsig)
    if (!status.valid || status.revoked || status.remainingSec <= 0) {
      return NextResponse.json({
        enabled: false,
        balanceExhausted: true,
        isTrial: true,
        remainingMinutes: 0,
        remainingSeconds: 0,
        maxDurationSeconds: 0,
        publicKey: '',
        assistantId: '',
      })
    }
    if (status.parallelLocked) {
      return NextResponse.json({
        enabled: false,
        balanceExhausted: false,
        parallelLocked: true,
        isTrial: true,
        remainingMinutes: Math.ceil(status.remainingSec / 60),
        remainingSeconds: status.remainingSec,
        maxDurationSeconds: status.remainingSec,
        publicKey: '',
        assistantId: '',
      })
    }
    return NextResponse.json({
      enabled: Boolean(publicKey && assistantId),
      balanceExhausted: false,
      isTrial: true,
      remainingMinutes: Math.ceil(status.remainingSec / 60),
      remainingSeconds: status.remainingSec,
      maxDurationSeconds: Math.min(240, status.remainingSec),
      publicKey,
      assistantId,
    })
  }

  const balance = await getServerVoiceBalance()
  if (balance.exhausted) {
    return NextResponse.json({
      enabled: false,
      balanceExhausted: true,
      remainingMinutes: 0,
      remainingSeconds: 0,
      maxDurationSeconds: 0,
      publicKey: '',
      assistantId: '',
    })
  }

  const maxDurationSeconds = balance.enforcePrepaid
    ? Math.min(240, Math.max(30, balance.remainingMinutes * 60))
    : 240

  return NextResponse.json({
    enabled: Boolean(publicKey && assistantId),
    balanceExhausted: false,
    remainingMinutes: balance.remainingMinutes,
    remainingSeconds: balance.remainingMinutes * 60,
    maxDurationSeconds,
    publicKey,
    assistantId,
  })
}
