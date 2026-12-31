// ============================================================
// GET /api/admin/payment-readiness
// Non-secret diagnostic status for Flow A (Broker Deposits) & Flow B (SaaS Platform)
// Never reveals API keys, tokens, or secrets.
// ============================================================
import { NextResponse } from 'next/server'
import { isAdminAuthenticated } from '@/lib/admin-auth'
import { isStripeConfigured, isZiinaConfigured } from '@/lib/stripe/server'
import { getRuntimeSettings } from '@/lib/runtime-settings'

export const dynamic = 'force-dynamic'

export async function GET() {
  const authed = await isAdminAuthenticated()
  if (!authed) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  }

  const runtimeCfg = await getRuntimeSettings()
  const stripeKey = process.env.STRIPE_SECRET_KEY || ''
  const stripeConfigured = isStripeConfigured()
  const stripeMode = !stripeConfigured
    ? 'unconfigured'
    : stripeKey.startsWith('sk_live_')
    ? 'live'
    : 'test'
  const stripeWebhookConfigured = Boolean(
    process.env.STRIPE_WEBHOOK_SECRET && !process.env.STRIPE_WEBHOOK_SECRET.endsWith('...')
  )

  const ziinaConfigured = isZiinaConfigured()
  const paddleWebhookConfigured = Boolean(process.env.PADDLE_WEBHOOK_SECRET)
  const paddleCheckoutConfigured = Boolean(
    process.env.NEXT_PUBLIC_PADDLE_PACK_100_URL ||
      process.env.PADDLE_PACK_100_URL ||
      process.env.NEXT_PUBLIC_PADDLE_PLAN_STARTER_URL
  )
  const subscriptionBillingReady = paddleWebhookConfigured && Boolean(
    process.env.NEXT_PUBLIC_PADDLE_PLAN_STARTER_URL ||
      process.env.PADDLE_PRICE_PLAN_STARTER
  )

  const brokerUsdtConfigured = Boolean(
    runtimeCfg.usdt_trc20_wallet || process.env.NEXT_PUBLIC_USDT_WALLET
  )
  const platformUsdtConfigured = Boolean(process.env.PLATFORM_USDT_TRC20_WALLET)
  const whatsappCloudConfigured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  )

  const missing: string[] = []
  if (!stripeConfigured) missing.push('STRIPE_SECRET_KEY')
  if (!stripeWebhookConfigured) missing.push('STRIPE_WEBHOOK_SECRET')
  if (!paddleWebhookConfigured) missing.push('PADDLE_WEBHOOK_SECRET')
  if (!platformUsdtConfigured) missing.push('PLATFORM_USDT_TRC20_WALLET')
  if (!whatsappCloudConfigured) missing.push('WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID')

  return NextResponse.json({
    success: true,
    data: {
      flowA_brokerDeposits: {
        stripeConfigured,
        stripeMode,
        stripeWebhookConfigured,
        ziinaConfigured,
        brokerUsdtConfigured,
      },
      flowB_platformBilling: {
        paddleWebhookConfigured,
        paddleCheckoutConfigured,
        subscriptionBillingReady,
        platformUsdtConfigured,
      },
      channels: {
        whatsappCloudConfigured,
        whatsappStatus: whatsappCloudConfigured ? 'connected' : 'pending_configuration',
      },
      missingRequiredConfig: missing,
    },
  })
}
