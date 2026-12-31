# Payment Setup Guide (Flow A & Flow B Separation)

## Flow A — Customer Booking Deposits (Direct to Broker)
- **Stripe:** Set `STRIPE_SECRET_KEY` (`sk_test_...` for testing, `sk_live_...` for broker live entity) and `STRIPE_WEBHOOK_SECRET` pointing to `https://<domain>/api/stripe/webhook`. All sessions carry `payment_flow: "flow_a_broker"`.
- **Ziina UAE:** Set `ZIINA_API_KEY` and `ZIINA_WEBHOOK_SECRET` pointing to `https://<domain>/api/ziina/webhook`.
- **USDT (TRC20 / BEP20):** Configured in Master `/admin` Settings or `NEXT_PUBLIC_USDT_WALLET`.

## Flow B — Platform SaaS Subscriptions & Voice Packs (Direct to Platform Owner)
- **Paddle Billing v2:**
  1. Complete Paddle seller verification and create products/prices for:
     - Monthly Plans (`Starter $99`, `Business $199`, `Premium $399`, `Founding Partner $149`) + one-time setup fees.
     - Voice AI Minute Packs (`pack_100 = $29`, `pack_500 = $119`, `pack_1500 = $299`).
  2. Set `PADDLE_WEBHOOK_SECRET` and point Paddle webhook to `https://<domain>/api/billing/paddle-webhook`.
  3. Set `PADDLE_PRICE_*` and `NEXT_PUBLIC_PADDLE_*_URL` environment variables.
- **Platform USDT (TRC20):** Set `PLATFORM_USDT_TRC20_WALLET` (kept strictly separate from broker customer wallets).
