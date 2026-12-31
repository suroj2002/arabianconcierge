// ============================================================
// Payment Gateways: Direct Operator Stripe + Ziina UAE API
// ============================================================
import Stripe from 'stripe'
import { getCurrencyDivisor } from '@/lib/utils/price'

export function isStripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY || ''
  return Boolean(key) && key.startsWith('sk_') && !key.endsWith('...') && key !== 'sk_test_placeholder_for_build_only'
}

export function isZiinaConfigured(): boolean {
  const key = process.env.ZIINA_API_KEY || ''
  return Boolean(key) && !key.endsWith('...')
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_placeholder_for_build_only', {
  apiVersion: '2024-06-20',
  typescript: true,
})

function normalizeStripeMinorAmount(amountCents: number, currency: string): number {
  const cur = currency.toUpperCase()
  if (getCurrencyDivisor(cur) === 1000) {
    // Stripe requires 3-decimal currencies (OMR, KWD, BHD) to be divisible by 10
    return Math.max(100, Math.round(amountCents / 10) * 10)
  }
  return Math.max(50, Math.round(amountCents))
}

export async function createBookingCheckoutSession(params: {
  bookingId: string
  operatorId: string
  itemName: string
  itemDescription: string
  amountCents: number
  currency: string
  successUrl: string
  cancelUrl: string
  customerEmail?: string
  stripeAccountId?: string
  applicationFeePercent?: number
}): Promise<Stripe.Checkout.Session> {
  const {
    bookingId,
    operatorId,
    itemName,
    itemDescription,
    amountCents,
    currency,
    successUrl,
    cancelUrl,
    customerEmail,
    stripeAccountId,
    applicationFeePercent = 0,
  } = params

  const safeAmount = normalizeStripeMinorAmount(amountCents, currency)

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: 'payment',
    line_items: [
      {
        price_data: {
          currency: currency.toLowerCase(),
          unit_amount: safeAmount,
          product_data: {
            name: `${itemName} — 20% Reservation Lock`,
            description: itemDescription,
            metadata: {
              booking_id: bookingId,
              operator_id: operatorId,
              type: 'deposit',
            },
          },
        },
        quantity: 1,
      },
    ],
    metadata: {
      booking_id: bookingId,
      operator_id: operatorId,
      type: 'deposit',
      payment_flow: 'flow_a_broker',
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
    payment_intent_data: {
      metadata: {
        booking_id: bookingId,
        operator_id: operatorId,
        type: 'deposit',
        payment_flow: 'flow_a_broker',
      },
    },
    customer_email: customerEmail || undefined,
  }

  // Optional Connect transfer ONLY if operator explicitly configured a Connected Account
  if (stripeAccountId && stripeAccountId.startsWith('acct_')) {
    if (applicationFeePercent > 0) {
      sessionParams.payment_intent_data!.application_fee_amount = Math.round(
        safeAmount * (applicationFeePercent / 100)
      )
    }
    sessionParams.payment_intent_data!.transfer_data = {
      destination: stripeAccountId,
    }
  }

  return stripe.checkout.sessions.create(sessionParams, {
    idempotencyKey: `booking_${bookingId}`,
  })
}

/** Public-safe payment availability flags (never exposes keys). Used to show/hide online card options in the UI. */
export function getPublicPaymentConfig(): { stripeEnabled: boolean; ziinaEnabled: boolean } {
  return {
    stripeEnabled: isStripeConfigured(),
    ziinaEnabled: isZiinaConfigured(),
  }
}

/** Refund a Stripe PaymentIntent (deposit or full). Idempotent per booking. */
export async function refundStripePayment(params: {
  bookingId: string
  paymentIntentId: string
  amountCents?: number
  reason?: 'requested_by_customer' | 'fraudulent' | 'duplicate'
}): Promise<Stripe.Refund> {
  return stripe.refunds.create(
    {
      payment_intent: params.paymentIntentId,
      ...(params.amountCents ? { amount: Math.round(params.amountCents) } : {}),
      reason: params.reason || 'requested_by_customer',
      metadata: { booking_id: params.bookingId },
    },
    { idempotencyKey: `refund_${params.bookingId}` }
  )
}

// Ziina UAE Hosted Payment Intent (Direct to Operator's UAE Bank Account)
export async function createZiinaPaymentIntent(params: {
  bookingId: string
  itemName: string
  amountCents: number
  currency: string
  successUrl: string
  cancelUrl: string
  apiKey?: string
}): Promise<{ id: string; redirectUrl: string }> {
  const token = params.apiKey || process.env.ZIINA_API_KEY!
  const res = await fetch('https://api-v2.ziina.com/api/payment_intent', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: Math.round(params.amountCents),
      currency_code: params.currency.toUpperCase(),
      message: `${params.itemName} — 20% Reservation Lock (#${params.bookingId.slice(0, 8)})`,
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      failure_url: params.cancelUrl,
      test: token.includes('test') || process.env.ZIINA_TEST_MODE === 'true',
      // operation_id is Ziina's client-generated idempotency key. We use the booking UUID,
      // so the webhook can always correlate a paid intent back to its booking even if the
      // DB update of stripe_session_id raced with the webhook delivery.
      operation_id: params.bookingId,
      // Intent expires in 30 minutes (Unix ms, per Ziina docs).
      expiry: String(Date.now() + 30 * 60 * 1000),
    }),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => 'Ziina error')
    throw new Error(`Ziina API failed: ${errText}`)
  }

  const raw = await res.json()
  const data = raw?.data && typeof raw.data === 'object' ? raw.data : raw
  const redirectUrl = data?.redirect_url || data?.embedded_url
  if (!data?.id || !redirectUrl) {
    throw new Error('Ziina API failed: missing redirect_url in response')
  }
  return {
    id: data.id,
    redirectUrl,
  }
}

export function verifyWebhookSignature(
  payload: string | Buffer,
  signature: string,
  secret: string
): Stripe.Event {
  return stripe.webhooks.constructEvent(payload, signature, secret)
}

export function formatStripeAmount(amountCents: number, currency: string): string {
  const divisor = getCurrencyDivisor(currency)
  return (amountCents / divisor).toFixed(divisor === 1000 ? 3 : divisor === 1 ? 0 : 2)
}
