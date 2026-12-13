// ============================================================
// POST /api/ziina/webhook
// Direct UAE Ziina Signed Webhook (Locks Slot Atomically on Bank Settlement)
// ============================================================
import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { sendTelegramNotification } from '@/lib/telegram/server'

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  const signature = headers().get('x-hmac-signature') || ''
  const secret = process.env.ZIINA_WEBHOOK_SECRET || ''

  if (secret && !secret.endsWith('...')) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
    if (!signature || signature !== expected) {
      return NextResponse.json({ error: 'Invalid Ziina webhook signature' }, { status: 401 })
    }
  }

  if (!isServiceSupabaseConfigured()) {
    return NextResponse.json({ received: true })
  }

  try {
    const payload = JSON.parse(rawBody)
    const intent = payload?.data || payload
    const intentId = intent?.id
    const status = intent?.status // 'completed' | 'failed' | 'canceled'

    if (!intentId) {
      return NextResponse.json({ received: true })
    }

    const supabase = createServiceClient()
    const { data: booking } = await supabase
      .from('bookings')
      .select(`
        *,
        items (name, operator_id),
        operators (brand_name, whatsapp, telegram_chat_id)
      `)
      .eq('stripe_session_id', intentId)
      .single()

    if (!booking) {
      return NextResponse.json({ received: true })
    }

    if (status === 'completed' && booking.payment_status !== 'deposit_paid') {
      await supabase.rpc('confirm_booking_payment', {
        p_booking_id: booking.id,
        p_payment_intent_id: `ziina_${intentId}`,
        p_amount_cents: booking.deposit_cents,
        p_payment_type: 'deposit',
      })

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

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('Ziina webhook error:', err)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
