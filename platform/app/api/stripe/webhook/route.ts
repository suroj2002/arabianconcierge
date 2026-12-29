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
import { getRuntimeSettings } from '@/lib/runtime-settings'
import {
  confirmBlobStripePayment,
  releaseUnpaidBlobHold,
} from '@/lib/admin-state-store'

export const dynamic = 'force-dynamic'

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
    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      const s = event.data.object as Stripe.Checkout.Session
      if (s.metadata?.booking_id && s.payment_status === 'paid') {
        const piId =
          typeof s.payment_intent === 'string'
            ? s.payment_intent
            : s.payment_intent?.id || null
        const confirmed = await confirmBlobStripePayment({
          bookingId: s.metadata.booking_id,
          sessionId: s.id,
          paymentIntentId: piId,
          paidAmountCents: s.amount_total,
          paidCurrency: s.currency,
        })
        if (confirmed.ok && !confirmed.alreadyPaid && confirmed.booking) {
          const runtimeCfg = await getRuntimeSettings()
          const b = confirmed.booking
          await sendTelegramNotification({
            type: 'booking_confirmed',
            operatorId: 'live-pitch',
            operatorBrand: b.operator_brand || runtimeCfg.brand_name || 'Arabian Concierge',
            operatorWhatsApp: b.operator_whatsapp || runtimeCfg.whatsapp || '',
            operatorTelegramChatId: runtimeCfg.telegram_chat_id || null,
            booking: {
              id: b.id,
              itemName: b.items?.name || b.item_id,
              variantLabel: b.variant_label || null,
              customerName: b.customer_name,
              customerPhone: b.customer_phone,
              startDate: b.start_date,
              startTime: b.start_time,
              totalCents: b.total_cents,
              depositCents: b.deposit_cents,
              currency: b.currency,
              paymentType: 'deposit',
              extraInfo: b.extra_info || null,
              paymentReference: piId ? `Stripe ${piId}` : `Stripe ${s.id}`,
            },
          })
        }
      }
    } else if (event.type === 'payment_intent.succeeded') {
      const pi = event.data.object as Stripe.PaymentIntent
      if (pi.metadata?.booking_id) {
        const confirmed = await confirmBlobStripePayment({
          bookingId: pi.metadata.booking_id,
          paymentIntentId: pi.id,
          paidAmountCents: pi.amount_received ?? pi.amount,
          paidCurrency: pi.currency,
        })
        if (confirmed.ok && !confirmed.alreadyPaid && confirmed.booking) {
          const runtimeCfg = await getRuntimeSettings()
          const b = confirmed.booking
          await sendTelegramNotification({
            type: 'booking_confirmed',
            operatorId: 'live-pitch',
            operatorBrand: b.operator_brand || runtimeCfg.brand_name || 'Arabian Concierge',
            operatorWhatsApp: b.operator_whatsapp || runtimeCfg.whatsapp || '',
            operatorTelegramChatId: runtimeCfg.telegram_chat_id || null,
            booking: {
              id: b.id,
              itemName: b.items?.name || b.item_id,
              variantLabel: b.variant_label || null,
              customerName: b.customer_name,
              customerPhone: b.customer_phone,
              startDate: b.start_date,
              startTime: b.start_time,
              totalCents: b.total_cents,
              depositCents: b.deposit_cents,
              currency: b.currency,
              paymentType: 'deposit',
              extraInfo: b.extra_info || null,
              paymentReference: `Stripe ${pi.id}`,
            },
          })
        }
      }
    } else if (event.type === 'checkout.session.expired') {
      const s = event.data.object as Stripe.Checkout.Session
      if (s.metadata?.booking_id) {
        await releaseUnpaidBlobHold(s.metadata.booking_id)
      }
    } else if (event.type === 'payment_intent.payment_failed') {
      const pi = event.data.object as Stripe.PaymentIntent
      if (pi.metadata?.booking_id) {
        await releaseUnpaidBlobHold(pi.metadata.booking_id)
      }
    }
    return NextResponse.json({ received: true })
  }

  const supabase = createServiceClient()

  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleCheckoutSessionCompleted(supabase, session)
        break
      }
      case 'checkout.session.expired': {
        const session = event.data.object as Stripe.Checkout.Session
        await handleCheckoutSessionExpired(supabase, session)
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
    .select('payment_status, deposit_cents, total_cents, currency')
    .eq('id', bookingId)
    .single()

  if (!existingBooking) return
  if (existingBooking.payment_status === 'deposit_paid' || existingBooking.payment_status === 'full_paid') {
    return
  }

  // Async payment methods can complete a session before funds settle:
  // only confirm when Stripe reports the session paid. The later
  // payment_intent.succeeded event confirms async deposits (handler below).
  if (session.payment_status && session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') {
    return
  }

  // Verify the charged amount/currency match the booking before locking anything.
  // A mismatch means tampering or a stale session — audit it, do NOT confirm, wait for manual review.
  const expectedCents = paymentType === 'full' ? existingBooking.total_cents : existingBooking.deposit_cents
  const chargedCents = session.amount_total ?? 0
  const chargedCurrency = (session.currency || '').toUpperCase()
  const expectedCurrency = String(existingBooking.currency || '').toUpperCase()
  if (expectedCents && chargedCents && chargedCents !== expectedCents) {
    console.error(`Stripe amount mismatch booking=${bookingId} expected=${expectedCents} charged=${chargedCents} ${chargedCurrency}`)
    await supabase.from('audit_logs').insert({
      booking_id: bookingId,
      action: 'payment_amount_mismatch',
      new_data: { provider: 'stripe', expected_cents: expectedCents, charged_cents: chargedCents, charged_currency: chargedCurrency, expected_currency: expectedCurrency },
    })
    return
  }
  if (expectedCurrency && chargedCurrency && chargedCurrency !== expectedCurrency) {
    console.error(`Stripe currency mismatch booking=${bookingId} expected=${expectedCurrency} charged=${chargedCurrency}`)
    await supabase.from('audit_logs').insert({
      booking_id: bookingId,
      action: 'payment_currency_mismatch',
      new_data: { provider: 'stripe', expected_cents: expectedCents, charged_cents: chargedCents, charged_currency: chargedCurrency, expected_currency: expectedCurrency },
    })
    return
  }

  const paymentIntentId = String(session.payment_intent || session.id)
  const amountCents = chargedCents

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

  await notifyBookingConfirmed(supabase, bookingId, paymentType)
}

async function notifyBookingConfirmed(
  supabase: ReturnType<typeof createServiceClient>,
  bookingId: string,
  paymentType: 'deposit' | 'full'
) {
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

async function handleCheckoutSessionExpired(
  supabase: ReturnType<typeof createServiceClient>,
  session: Stripe.Checkout.Session
) {
  const bookingId = session.metadata?.booking_id
  if (!bookingId) return

  const { data: booking } = await supabase
    .from('bookings')
    .select('payment_status, operator_id')
    .eq('id', bookingId)
    .single()

  // Only release still-pending checkouts; a paid booking must never be touched here.
  if (!booking || booking.payment_status !== 'pending') return

  const { error } = await supabase.rpc('cancel_booking', {
    p_booking_id: bookingId,
    p_reason: 'Stripe checkout session expired',
    p_operator_id: booking.operator_id,
  })
  if (error) console.error('Failed to release expired Stripe checkout:', error)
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

  // Deposit path: async payment methods fire payment_intent.succeeded AFTER
  // checkout.session.completed (which arrives with payment_status=unpaid and
  // is skipped above). Confirm here so delayed deposits still lock the slot.
  const effectiveType: 'deposit' | 'full' = paymentType || 'deposit'
  if (effectiveType === 'deposit') {
    const { data: booking } = await supabase
      .from('bookings')
      .select('payment_status')
      .eq('id', bookingId)
      .single()

    if (booking && (booking.payment_status === 'pending' || booking.payment_status === 'awaiting_verification')) {
      const { error } = await supabase.rpc('confirm_booking_payment', {
        p_booking_id: bookingId,
        p_payment_intent_id: paymentIntent.id,
        p_amount_cents: paymentIntent.amount_received ?? paymentIntent.amount,
        p_payment_type: 'deposit',
      })
      if (error) {
        console.error('Failed to confirm async deposit payment:', error)
        throw error
      }
      await notifyBookingConfirmed(supabase, bookingId, 'deposit')
    }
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
