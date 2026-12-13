// ============================================================
// POST /api/stripe/webhook
// Handle Stripe webhook events (Atomic Source of Truth for Mode A payments)
// ============================================================
import { NextRequest, NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { headers } from 'next/headers'
import { createServiceClient, isServiceSupabaseConfigured } from '@/lib/supabase/server'
import { verifyWebhookSignature } from '@/lib/stripe/server'
import { sendTelegramNotification } from '@/lib/telegram/server'

export async function POST(request: NextRequest) {
  const body = await request.text()
  const signature = headers().get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

  if (!signature || !webhookSecret || webhookSecret.endsWith('...')) {
    return NextResponse.json({ error: 'Missing Stripe signature or webhook secret' }, { status: 400 })
  }

  let event: Stripe.Event
  try {
    event = verifyWebhookSignature(body, signature, webhookSecret)
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  if (!isServiceSupabaseConfigured()) {
    return NextResponse.json({ received: true })
  }

  const supabase = createServiceClient()

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleCheckoutSessionCompleted(supabase, session)
        break
      }
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        await handlePaymentIntentSucceeded(supabase, paymentIntent)
        break
      }
      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        await handlePaymentIntentFailed(supabase, paymentIntent)
        break
      }
      case 'account.updated': {
        const account = event.data.object as Stripe.Account
        await handleAccountUpdated(supabase, account)
        break
      }
      default:
        break
    }

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook handler error:', error)
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 })
  }
}

async function handleCheckoutSessionCompleted(
  supabase: ReturnType<typeof createServiceClient>,
  session: Stripe.Checkout.Session
) {
  const bookingId = session.metadata?.booking_id
  const paymentType = (session.metadata?.type as 'deposit' | 'full' | undefined) || 'deposit'
  if (!bookingId) return

  const { data: existingBooking } = await supabase
    .from('bookings')
    .select('payment_status')
    .eq('id', bookingId)
    .single()

  if (!existingBooking) return
  if (existingBooking.payment_status === 'deposit_paid' || existingBooking.payment_status === 'full_paid') {
    return
  }

  const paymentIntentId = String(session.payment_intent || session.id)
  const amountCents = session.amount_total ?? 0

  const { error } = await supabase.rpc('confirm_booking_payment', {
    p_booking_id: bookingId,
    p_payment_intent_id: paymentIntentId,
    p_amount_cents: amountCents,
    p_payment_type: paymentType,
  })

  if (error) {
    console.error('Failed to confirm booking payment:', error)
    throw error
  }

  const { data: booking } = await supabase
    .from('bookings')
    .select(`
      *,
      items (name, operator_id),
      operators (brand_name, whatsapp, telegram_chat_id)
    `)
    .eq('id', bookingId)
    .single()

  if (booking) {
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
        paymentType,
        extraInfo: booking.extra_info,
        variantLabel: (booking.metadata as any)?.variant_label || null,
        paymentReference: (booking.metadata as any)?.payment_reference || null,
        aiChatSummary: (booking.metadata as any)?.ai_chat_summary || null,
      },
    })
  }
}

async function handlePaymentIntentSucceeded(
  supabase: ReturnType<typeof createServiceClient>,
  paymentIntent: Stripe.PaymentIntent
) {
  const bookingId = paymentIntent.metadata?.booking_id
  const paymentType = paymentIntent.metadata?.type as 'deposit' | 'full' | undefined
  if (!bookingId) return

  if (paymentType === 'full') {
    await supabase
      .from('bookings')
      .update({
        payment_status: 'full_paid',
        stripe_payment_intent_id: paymentIntent.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', bookingId)
      .eq('payment_status', 'deposit_paid')
  }

  await supabase.from('audit_logs').insert({
    booking_id: bookingId,
    action: 'payment_intent_succeeded',
    new_data: {
      payment_intent_id: paymentIntent.id,
      amount_cents: paymentIntent.amount,
      payment_type: paymentType,
    },
  })
}

async function handlePaymentIntentFailed(
  supabase: ReturnType<typeof createServiceClient>,
  paymentIntent: Stripe.PaymentIntent
) {
  const bookingId = paymentIntent.metadata?.booking_id
  if (!bookingId) return

  await supabase
    .from('bookings')
    .update({
      payment_status: 'failed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', bookingId)
    .in('payment_status', ['pending', 'awaiting_verification'])

  await supabase.from('audit_logs').insert({
    booking_id: bookingId,
    action: 'payment_intent_failed',
    new_data: {
      payment_intent_id: paymentIntent.id,
      error: paymentIntent.last_payment_error?.message,
    },
  })
}

async function handleAccountUpdated(
  supabase: ReturnType<typeof createServiceClient>,
  account: Stripe.Account
) {
  const operatorId = account.metadata?.operator_id
  if (!operatorId) return

  const { charges_enabled, payouts_enabled, details_submitted } = account
  await supabase
    .from('operators')
    .update({
      stripe_onboarding_complete: Boolean(charges_enabled && payouts_enabled && details_submitted),
      updated_at: new Date().toISOString(),
    })
    .eq('id', operatorId)
    .eq('stripe_account_id', account.id)
}
