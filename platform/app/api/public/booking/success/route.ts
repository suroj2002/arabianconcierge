// ============================================================
// GET /api/public/booking/success - Verify checkout session / booking status
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { stripe, isStripeConfigured } from '@/lib/stripe/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const sessionId = sp.get('session_id')
    const bookingId = sp.get('booking_id')

    if (!bookingId) {
      return NextResponse.json({ success: false, error: 'Missing booking_id' }, { status: 400 })
    }

    let stripePaid = false
    let stripeAmount: number | null = null
    let stripeCurrency: string | null = null

    if (sessionId && isStripeConfigured()) {
      const session = await stripe.checkout.sessions.retrieve(sessionId)
      if (session && session.metadata?.booking_id === bookingId && session.payment_status === 'paid') {
        stripePaid = true
        stripeAmount = session.amount_total
        stripeCurrency = session.currency
      }
    }

    if (isServiceSupabaseConfigured()) {
      const supabase = createServiceClient()
      const { data: booking } = await supabase
        .from('bookings')
        .select(`
          *,
          items (name, tag),
          operators (brand_name, whatsapp)
        `)
        .eq('id', bookingId)
        .single()

      if (booking) {
        const isPaid =
          stripePaid ||
          booking.payment_status === 'deposit_paid' ||
          booking.payment_status === 'full_paid'

        const opWa = (booking.operators as any)?.whatsapp?.replace(/\D/g, '') || ''
        const itemName = (booking.items as any)?.name || 'VIP Reservation'
        const refCode = booking.id.slice(0, 8).toUpperCase()

        return NextResponse.json({
          success: true,
          data: {
            status: isPaid ? 'paid' : booking.payment_status,
            amount: stripeAmount ?? booking.deposit_cents,
            currency: (stripeCurrency || booking.currency).toUpperCase(),
            booking: {
              id: booking.id,
              refCode,
              itemName,
              customerName: booking.customer_name,
              startDate: booking.start_date,
              startTime: booking.start_time,
              totalCents: booking.total_cents,
              depositCents: booking.deposit_cents,
              currency: booking.currency,
              whatsappUrl: opWa
                ? `https://wa.me/${opWa}?text=${encodeURIComponent(
                    `Hello! My reservation (#${refCode}) for ${itemName} on ${booking.start_date} at ${booking.start_time} is confirmed.`
                  )}`
                : null,
            },
          },
        })
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        status: stripePaid ? 'paid' : 'confirmed',
        booking: {
          id: bookingId,
          refCode: bookingId.slice(0, 8).toUpperCase(),
        },
      },
    })
  } catch (error) {
    console.error('Booking success verification error:', error)
    return NextResponse.json({ success: false, error: 'Verification failed' }, { status: 500 })
  }
}
