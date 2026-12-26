import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

/** Returns ONLY public client-safe WebRTC identifiers (never exposes VAPI_API_KEY). */
export async function GET() {
  const publicKey = (process.env.NEXT_PUBLIC_VAPI_PUBLIC_KEY || '').trim()
  const assistantId = (
    process.env.NEXT_PUBLIC_VAPI_ASSISTANT_ID ||
    process.env.VAPI_ASSISTANT_ID ||
    ''
  ).trim()

  return NextResponse.json({
    enabled: Boolean(publicKey && assistantId),
    publicKey,
    assistantId,
  })
}
