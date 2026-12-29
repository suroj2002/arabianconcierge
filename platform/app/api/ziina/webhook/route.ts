// ============================================================
// POST /api/ziina/webhook
// Direct UAE Ziina Signed Webhook (Locks Slot Atomically on Bank Settlement)
//
// Ziina docs: webhook body is { event, data } where data is the payment
// intent { id, amount (base units), currency_code, status, operation_id }.
// Header X-Hmac-Signature is hex HMAC-SHA256 of the raw body keyed with the
// webhook secret configured via POST https://api-v2.ziina.com/api/webhook.
// We send operation_id = booking UUID at intent creation, so a webhook can
// always be correlated back to its booking even if stripe_session_id raced.
// ============================================================
import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { sendTelegramNotification } from '@/lib/telegram/server'
import { updateBookingInAdminBlob } from '@/lib/admin-state-store'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const signature = (headers().get('x-hmac-signature') || '').trim().toLowerCase()
  const secret = process.env.ZIINA_WEBHOOK_SECRET || ''

  if (secret && !secret.endsWith('...')) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
    if (!signature || !timingSafeEqualHex(signature, expected)) {
      return NextResponse.json({ error: 'Invalid Ziina webhook signature' }, { status: 401 })
    }
  } else {
    console.warn('Ziina webhook received but ZIINA_WEBHOOK_SECRET is not configured — signature not verified')
  }

  if (!isServiceSupabaseConfigured()) {
    try {
      const payload = JSON.parse(rawBody)
      const intent = payload?.data || payload
      const opId = intent?.operation_id as string | undefined
      if (opId && intent?.status === 'completed') {
        await updateBookingInAdminBlob(opId, { payment_status: 'deposit_paid' })
      } else if (opId && (intent?.status === 'failed' || intent?.status === 'canceled')) {
        await updateBookingInAdminBlob(opId, { payment_status: 'cancelled' })
      }
    } catch {}
    return NextResponse.json({ received: true })
  }

  try {
    const payload = JSON.parse(rawBody)
    const eventName: string = payload?.event || ''
    const intent = payload?.data || payload
    const intentId = intent?.id
    const status = intent?.status // 'completed' | 'failed' | 'canceled' | ...
    const operationId = intent?.operation_id as string | undefined

    if (!intentId && !operationId) {
      return NextResponse.json({ received: true })
    }

    const supabase = createServiceClient()

    // Correlate: first by stored Ziina intent id, then by operation_id (= booking UUID we sent).
    let booking: any = null
    if (intentId) {
      const { data } = await supabase
        .from('bookings')
        .select(`*, items (name, operator_id), operators (brand_name, whatsapp, telegram_chat_id)`)
        .eq('stripe_session_id', intentId)
        .maybeSingle()
      booking = data
    }
    if (!booking && operationId && UUID_RE.test(operationId)) {
      const { data } = await supabase
        .from('bookings')
        .select(`*, items (name, operator_id), operators (brand_name, whatsapp, telegram_chat_id)`)
        .eq('id', operationId)
        .maybeSingle()
      booking = data
    }

    // Refund lifecycle: mark the booking refunded once Ziina reports the refund completed.
    if (eventName === 'refund.status.updated') {
      if (booking && (status === 'completed' || status === 'succeeded')) {
        await supabase
          .from('bookings')
          .update({ payment_status: 'refunded', refunded_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq('id', booking.id)
        await supabase.from('availability_blocks').delete().eq('booking_id', booking.id)
      }
      return NextResponse.json({ received: true })
    }

    if (!booking) {
      return NextResponse.json({ received: true })
    }

    if (status === 'completed' && booking.payment_status !== 'deposit_paid' && booking.payment_status !== 'full_paid') {
      // Verify the paid amount matches the expected 20% deposit before locking.
      const paidAmount = typeof intent?.amount === 'number' ? intent.amount : null
      if (paidAmount !== null && booking.deposit_cents && paidAmount !== booking.deposit_cents) {
        console.error(`Ziina amount mismatch booking=${booking.id} expected=${booking.deposit_cents} paid=${paidAmount}`)
        await supabase.from('audit_logs').insert({
          booking_id: booking.id,
          action: 'payment_amount_mismatch',
          new_data: { provider: 'ziina', expected_cents: booking.deposit_cents, charged_cents: paidAmount, intent_id: intentId },
        })
        return NextResponse.json({ received: true })
      }

      const { error } = await supabase.rpc('confirm_booking_payment', {
        p_booking_id: booking.id,
        p_payment_intent_id: `ziina_${intentId || operationId}`,
        p_amount_cents: paidAmount ?? booking.deposit_cents,
        p_payment_type: 'deposit',
      })
      if (error) {
        console.error('Failed to confirm Ziina booking payment:', error)
        throw error
      }

      await sendTelegramNotification({
        type: 'booking_confirmed',
        operatorId: (booking.items as any).operator_id,
        operatorBrand: (booking.operators as any).brand_name,
        operatorWhatsApp: (booking.operators as any).whatsapp,
        operatorTelegramChatId: (booking.operators as any).telegram_chat_id,
        booking: {
          id: booking.id,
          itemName: (booking.items as any).name,
          customerName: booking.customer_name,
          customerPhone: booking.customer_phone,
          startDate: booking.start_date,
          startTime: booking.start_time,
          totalCents: booking.total_cents,
          depositCents: booking.deposit_cents,
          currency: booking.currency,
          paymentType: 'deposit',
          extraInfo: booking.extra_info,
          variantLabel: (booking.metadata as any)?.variant_label || null,
          paymentReference: (booking.metadata as any)?.payment_reference || null,
          aiChatSummary: (booking.metadata as any)?.ai_chat_summary || null,
        },
      })
    }

    if ((status === 'failed' || status === 'canceled') && (booking.payment_status === 'pending' || booking.payment_status === 'awaiting_verification')) {
      await supabase
        .from('bookings')
        .update({ payment_status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', booking.id)
      await supabase.from('availability_blocks').delete().eq('booking_id', booking.id).eq('reason', 'hold')
      await supabase.from('audit_logs').insert({
        booking_id: booking.id,
        action: 'payment_failed',
        new_data: { provider: 'ziina', intent_id: intentId, status },
      })
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('Ziina webhook error:', err)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
