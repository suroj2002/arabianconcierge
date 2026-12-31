# Arabian Concierge — Production Readiness & Owner Action Checklist

## A. Completed Automatically (in `feat/production-readiness`)
- B2B SaaS Homepage (`/`), `/demo/[niche]`, `/pricing`, `/integrations`, `/partners`, `/book-demo` + `/api/public/consultation`.
- Demo vs. real storefront transparency & removal of unverified claims in demo mode.
- Versioned v2 Voice AI pricing (`$29 / $119 / $299`) + Admin Operating Cost & Margin Calculator.
- Centralized SaaS subscription plan definitions (`Starter`, `Business`, `Premium`, `Founding Partner`) + separated plan vs. prepaid minutes.
- Time-range overlap + buffer booking protection + `instant_booking` vs `request_to_book`.
- Flow A (Broker Deposits) vs Flow B (Platform Billing) separation + `/api/admin/payment-readiness`.
- Official Meta WhatsApp Cloud API webhook & admin controls (ready in `Pending Configuration` state).
- Optional Admin TOTP 2FA, login rate limiting, and secret-redacted audit log.
- Centralized `lib/ai-rules.ts` human handoff across Chat, Voice, and WhatsApp.
- Separated ROI dashboard filters (`production / test / demo`, `7d / 30d / all`).
- SEO `noindex` on `/admin`, `?sandbox=1`, `?trial=`.

## B. Ready in Code — Requires Credentials
- WhatsApp Cloud API (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`).
- Paddle Billing (`PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_*`, `NEXT_PUBLIC_PADDLE_*_URL`).
- Platform USDT Top-Up Wallet (`PLATFORM_USDT_TRC20_WALLET`).
- Outbound PSTN Telephony (`VAPI_PHONE_NUMBER_ID`, Twilio SID/Token).

## C. Requires Owner Action
1. **Rotate previously shared Telegram Bot Token** via `@BotFather` (`/revoke`) and update `TELEGRAM_BOT_TOKEN` in Vercel (never expose old token).
2. Configure `PLATFORM_USDT_TRC20_WALLET` and `PLATFORM_TELEGRAM_CHAT_ID` for Flow B alerts.
3. Configure corporate email & official platform support contact details for `/book-demo`.
4. Enroll optional Admin 2FA (`TOTP`) once merged and verified.
5. Run `npm run build` and smoke test on staging/preview before merging `feat/production-readiness` to `main`.
6. Configure scheduled Vercel Blob / Supabase backups.

## D. Requires External Approval
1. **Meta Business Verification** & WhatsApp Business phone number approval.
2. **Paddle Merchant Account** & product/price approval.
3. **Stripe Live Account** (`sk_live_...`) per GCC broker entity.
4. **Legal & Tax Counsel Review** of `/legal/privacy`, `/legal/terms`, `/legal/refund` for UAE/KSA/Qatar/Oman.

## E. Optional Future Improvement
- Multi-tenant database consolidation when scaling beyond 10–50 brokers (see `docs/FUTURE_MULTI_TENANT_PLAN.md`).
