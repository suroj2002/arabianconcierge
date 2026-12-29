// ============================================================
// POST /api/admin/bookings/[id]/refund — Refund a paid booking & release slot
//  - Stripe bookings with a real PaymentIntent: refund via Stripe API first
//    (idempotent), only then release the slot in DB. Failure = no DB change.
//  - Ziina / payment-link / sandbox bookings: marked refunded manually
//    (operator returns money via Ziina dashboard / bank transfer).
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import { createClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { getAdminStateBlob, updateBookingInAdminBlob } from '@/lib/admin-state-store'
import { isStripeConfigured, refundStripePayment, stripe } from '@/lib/stripe/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { id } = params

    // Blob-backed Master Admin Mode (active when Supabase is not configured)
    if (!isServiceSupabaseConfigured()) {
      const authed = await isAdminAuthenticated()
      if (!authed) {
        return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
      }
      const state = await getAdminStateBlob()
      const needle = id.trim().toUpperCase()
      const booking = state?.bookings?.find(
        (b) => b.id.toUpperCase() === needle || b.id.slice(0, 8).toUpperCase() === needle
      )
      if (!booking) {
        return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 })
      }
      if (!['deposit_paid', 'full_paid'].includes(booking.payment_status)) {
        return NextResponse.json(
          { success: false, error: 'Only paid bookings can be refunded' },
          { status: 400 }
        )
      }

      let paymentIntentId = booking.stripe_payment_intent_id || ''
      if (
        !paymentIntentId &&
        booking.stripe_session_id?.startsWith('cs_') &&
        isStripeConfigured()
      ) {
        try {
          const s = await stripe.checkout.sessions.retrieve(booking.stripe_session_id)
          paymentIntentId =
            typeof s.payment_intent === 'string'
              ? s.payment_intent
              : s.payment_intent?.id || ''
        } catch (err) {
          console.error('Could not retrieve Stripe session for refund:', err)
        }
      }

      let refundId: string | null = null
      let refundMode: 'stripe' | 'manual' = 'manual'

      if (paymentIntentId.startsWith('pi_')) {
        if (!isStripeConfigured()) {
          return NextResponse.json(
            {
              success: false,
              error:
                'Stripe is not configured on this deployment — refund from Stripe dashboard first.',
            },
            { status: 503 }
          )
        }
        const amountCents =
          booking.payment_status === 'full_paid' ? booking.total_cents : booking.deposit_cents
        try {
          const refund = await refundStripePayment({
            bookingId: booking.id,
            paymentIntentId,
            amountCents,
          })
          refundId = refund.id
          refundMode = 'stripe'
        } catch (err) {
          console.error('Stripe refund failed (Blob mode):', err)
          return NextResponse.json(
            {
              success: false,
              error:
                'Stripe refund failed — booking was NOT changed. Check the Stripe dashboard.',
            },
            { status: 502 }
          )
        }
      }

      await updateBookingInAdminBlob(booking.id, {
        payment_status: 'refunded',
        stripe_payment_intent_id: paymentIntentId || booking.stripe_payment_intent_id || null,
      })

      return NextResponse.json({ success: true, data: { refundMode, refundId } })
    }

    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })

    const { data: operator } = await supabase.from('operators').select('id').eq('id', user.id).single()
    if (!operator) return NextResponse.json({ success: false, error: 'Not an operator' }, { status: 403 })

    const { data: booking } = await supabase
      .from('bookings')
      .select('id, payment_status, payment_method, stripe_payment_intent_id, deposit_cents, total_cents')
      .eq('id', id)
      .eq('operator_id', operator.id)
      .single()

    if (!booking) return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 })
    if (!['deposit_paid', 'full_paid'].includes(booking.payment_status)) {
      return NextResponse.json({ success: false, error: 'Only paid bookings can be refunded' }, { status: 400 })
    }

    const paymentIntentId = booking.stripe_payment_intent_id || ''
    const isStripePi = paymentIntentId.startsWith('pi_')
    let refundId: string | null = null
    let refundMode: 'stripe' | 'manual' = 'manual'

    if (isStripePi) {
      if (!isStripeConfigured()) {
        return NextResponse.json(
          { success: false, error: 'Stripe is not configured on this deployment — refund from the Stripe dashboard, then mark manually.' },
          { status: 503 }
        )
      }
      const amountCents = booking.payment_status === 'full_paid' ? booking.total_cents : booking.deposit_cents
      try {
        const refund = await refundStripePayment({ bookingId: booking.id, paymentIntentId, amountCents })
        refundId = refund.id
        refundMode = 'stripe'
      } catch (err) {
        console.error('Stripe refund failed:', err)
        return NextResponse.json(
          { success: false, error: 'Stripe refund failed — booking was NOT changed. Check the Stripe dashboard.' },
          { status: 502 }
        )
      }
    } else if (booking.payment_method === 'ziina') {
      // Ziina refunds are issued from the Ziina dashboard (or Refund API with the operator token);
      // this only records the refund + releases the slot.
      refundMode = 'manual'
    }

    // Release slot first (idempotent), then stamp refunded state/reason.
    await supabase.from('availability_blocks').delete().eq('booking_id', id)
    const { error: cancelError } = await supabase.rpc('cancel_booking', {
      p_booking_id: id,
      p_reason: 'Refunded by operator',
      p_operator_id: operator.id,
    })
    if (cancelError) throw cancelError

    await supabase
      .from('bookings')
      .update({
        payment_status: 'refunded',
        refunded_at: new Date().toISOString(),
        refund_reason: refundMode === 'stripe' ? `Stripe refund ${refundId}` : 'Manual refund (Ziina/bank) confirmed by operator',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)

    await supabase.from('audit_logs').insert({
      operator_id: operator.id,
      booking_id: id,
      action: 'booking_refunded',
      new_data: { mode: refundMode, refund_id: refundId, payment_method: booking.payment_method },
    })

    return NextResponse.json({ success: true, data: { refundMode, refundId } })
  } catch (error) {
    console.error('Admin booking refund error:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
