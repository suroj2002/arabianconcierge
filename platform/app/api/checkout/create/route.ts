// ============================================================
// POST /api/checkout/create - Unified Checkout & Slot Lock endpoint
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { executeBookingRequest } from '@/lib/booking-engine'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const hdrs = headers()
    const origin =
      hdrs.get('origin') ||
      process.env.NEXT_PUBLIC_APP_URL ||
      request.nextUrl.origin

    const result = await executeBookingRequest({
      body,
      origin,
      userAgent: hdrs.get('user-agent'),
      referer: hdrs.get('referer'),
      ip: hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
    })

    return NextResponse.json(result.payload, { status: result.status })
  } catch (error) {
    console.error('POST /api/checkout/create error:', error)
    return NextResponse.json(
      { success: false, error: 'Unable to create checkout session right now' },
      { status: 500 }
    )
  }
}
