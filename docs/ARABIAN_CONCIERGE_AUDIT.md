# Arabian Concierge — Baseline Audit & Implementation Plan

**Audit Date:** 2026-12-31
**Branch:** `feat/production-readiness` (branched from `main` at `8920a09`)
**Codebase Root:** `platform/`

---

## 1. Existing Architecture Summary

- **Framework:** Next.js `14.2.35` (App Router, React `18.3.1`, TypeScript `5.6.3` strict, Tailwind CSS `3.4.14`).
- **Package Manager:** `npm` (defined in `platform/package.json`). Note: `node`/`npm` binaries are not installed inside the agent execution container; build/typecheck/lint are recorded as `NOT RUN` locally and verified via Vercel build or external runner.
- **Database & Storage:**
  - Optional **Supabase** (`@supabase/ssr`, `@supabase/supabase-js`) when `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are configured.
  - Active production fallback: **Private Vercel Blob** (`@vercel/blob`, `lib/blob-kv.ts`) storing `state/admin_state_v1.json`, `state/voice_calls_v2.json`, `state/instance_billing_v2.json`, `state/trial_links_v1.json`, and runtime settings.
- **Authentication Architecture:**
  - Master `/admin` cookie-based HMAC session (`lib/admin-auth.ts`, `ADMIN_PASSWORD`, `ADMIN_AUTH_SECRET`) + optional Supabase user auth.
  - Public visitor sandbox (`/admin?sandbox=1`) isolated in browser `localStorage`.
- **Booking Engine (`lib/booking-engine.ts`):**
  - Dual path: Supabase RPC (`check_availability`, `confirm_booking_payment`, `cancel_booking`) and Vercel Blob (`findConflictingBlobBooking`, `confirmBlobStripePayment`, `releaseUnpaidBlobHold`).
  - 20% deposit calculation (`lib/utils/price.ts`), 15-minute checkout hold, and 1-click Telegram verification (`lib/telegram/server.ts`, `lib/utils/verify-token.ts`).
- **Voice & Chat AI:**
  - **Voice AI:** Vapi WebRTC (`@vapi-ai/web@3.1.1`) + ElevenLabs Flash v2.5 (`vip`) / Elliot v2 (`eco`) + Soniox `["en", "ru", "ar"]` transcription (`components/VoiceConciergeModal.tsx`, `app/api/public/vapi-config/route.ts`, `app/api/admin/calls/route.ts`).
  - **Text Chat AI:** Google Gemini (`app/api/ai/chat/route.ts`) with server-side catalog grounding, off-topic/injection guardrails, and rate limiting (`lib/ratelimit.ts`).
- **Payments:**
  - Stripe Checkout + Webhook + Refund (`lib/stripe/server.ts`, `app/api/stripe/webhook/route.ts`, `app/api/admin/bookings/[id]/refund/route.ts`).
  - Ziina UAE (`createZiinaPaymentIntent`, `app/api/ziina/webhook/route.ts`).
  - On-chain TRON USDT (`TRC20`) verification via Tronscan (`app/api/public/booking/receipt/route.ts`, `app/api/billing/usdt-topup/route.ts`).
  - Paddle Billing v2 webhook (`app/api/billing/paddle-webhook/route.ts`) for platform Voice AI minute packs and optional hosted subscriptions.
- **Markets, Niches & Localization:**
  - 5 GCC markets (`dubai/AED/5%`, `riyadh/SAR/15%`, `jeddah/SAR/15%`, `doha/QAR/0%`, `muscat/OMR/5%`).
  - 4 niches (`yacht`, `chauffeur`, `rental`, `stays`) with Riyadh `yacht` restriction.
  - 3 languages (`en`, `ru`, `ar` with RTL support in `lib/i18n-ui.ts`, `lib/i18n-admin.ts`).
- **Deployment & Provisioning:**
  - Vercel production (`next.config.js` rewrites `/yacht`, `/chauffeur`, `/rental`, `/stays` to `/?niche=...`), `Dockerfile`, `docker-compose.yml`, `scripts/provision-broker.sh`, `scripts/update-all-brokers.sh`, universal `/widget.js`, `/embed`, and `/api/public/catalog`.

---

## 2. Current Feature Inventory & Existing Problems Identified

1. **B2B SaaS Positioning Gap (Phase 2):** Root `/` on `arabianconcierge.com` currently renders the yacht demo storefront directly instead of a dedicated B2B SaaS homepage, and `/pricing`, `/integrations`, `/partners`, `/book-demo`, `/demo/*` do not exist yet.
2. **Demo vs. Live Broker Clarity (Phase 3):** Demo storefront needs clear localized `"Interactive Demo — Sample fleet, prices and availability."` indicator, removal of unverified claims ("Verified Direct", "0% Broker Markup") from demo mode, and strict separation of platform consultation contact from demo broker contacts.
3. **Voice AI Unit Economics (Phase 4):** Current top-up packages (`$12 / $49 / $129`) can yield negative contribution margins at VIP voice costs. Needs versioned centralized pricing (`$29 / $119 / $299` for new purchases while preserving existing balances/historical prices) and an Admin-only operating cost & margin calculator.
4. **SaaS Subscription Plans (Phase 5):** Missing centralized B2B SaaS plan definitions (`STARTER`, `BUSINESS`, `PREMIUM`, `FOUNDING PARTNER`) with setup vs. monthly fees, included voice minutes separated from prepaid minutes, and safe consultation fallback when recurring checkout is unconfigured.
5. **Booking Time-Range Overlap & Booking Modes (Phase 6):** Blob-mode `findConflictingBlobBooking` currently checks exact `start_date` + `variant_id` without time-range overlap (`16:00–20:00` vs `18:00–22:00`), cleaning/prep buffer, physical resource ID separation, or `INSTANT_BOOKING` vs `REQUEST_TO_BOOK` mode distinction.
6. **Payment Flow Separation & Readiness (Phase 7):** Flow A (customer booking deposits -> broker) and Flow B (SaaS setup/subscriptions/minutes -> platform owner) need explicit separation in metadata/reporting plus an Admin Payment Readiness diagnostic panel.
7. **WhatsApp Cloud API Integration (Phase 8):** No official Meta WhatsApp Cloud API webhook/handler exists yet. Needs `/api/whatsapp/webhook` reusing server catalog/pricing/booking/AI logic with human handoff pause, duplicate message protection, and "Pending Configuration" state when Meta credentials are absent.
8. **Demo & Trial Separation (Phase 9):** Trial link system (`lib/trial-links-store.ts`) currently couples voice limit (`180s`) cleanly, but needs explicit separation between voice duration, admin sandbox access (`24h`), personalized demo (`3–7d`), business pilot (`14d`), chat/demo-booking limits, and clear post-expiration CTA.
9. **Admin Security & Audit (Phase 10):** Master Admin needs login rate limiting, optional TOTP 2FA enrollment + recovery codes (without locking out existing admin), admin activity audit log, and retention/backup documentation.
10. **AI Accuracy & Human Handoff (Phase 11):** Centralize authoritative business rules shared by Chat, Voice, and WhatsApp with localized EN/RU/AR human handoff triggers.
11. **ROI & Business Analytics (Phase 12):** Extend `/admin` analytics with separated Demo / Test / Production filters, date range filtering, enquiries/leads/after-hours/handoffs/quotes/deposits/refunds metrics, and empty states without fabricated history.
12. **Legal & Trust (Phase 13):** Enhance `/legal/privacy`, `/legal/terms`, `/legal/refund` with explicit demo vs. live distinction, broker vs. platform responsibility, third-party disclosures, and recording retention without inventing legal entities/registrations.
13. **SEO & Mobile Quality (Phase 14):** Ensure `noindex` on `/admin`, `?sandbox=1`, and `?trial=` sessions, proper canonicals/metadata on new B2B pages, and responsive checks.
14. **Scaling Plan (Phase 15):** Document `docs/FUTURE_MULTI_TENANT_PLAN.md` for scaling to 10/50/100 brokers.

---

## 3. Protected Functionality (Must Never Break)

- All existing routes: `/yacht`, `/chauffeur`, `/rental`, `/stays`, `/admin`, `/widget.js`, `/embed`, `/api/public/catalog`, `/legal/privacy`, `/legal/terms`, `/legal/refund`.
- All query parameters: `market`, `lang`, `brand`, `wa`, `sandbox`, `niche`, `mode`, `paylink`, `usdt`, `operator`, `setup`, `trial`, `tsig`.
- Legacy client links (`https://arabianconcierge.com/chauffeur?...`, `https://arabianconcierge-v4.vercel.app/...`).
- Existing 180s trial links, 0-minute hard cutoff, Stripe test checkout/webhook/refund, Ziina, USDT TRC20 verification, Telegram 1-click verification, and Vapi/ElevenLabs/Gemini integrations.

---

## 4. Baseline Checks & Rollback Strategy

- **Available Checks:** Python syntax/brace/import/confidentiality validation (`PASS`), Git diff inspection.
- **Unavailable in Container:** `npm run build`, `tsc --noEmit`, `eslint` (`NOT RUN` — `node`/`npm` not installed in sandbox container).
- **Rollback Strategy:** All work is isolated on branch `feat/production-readiness` with incremental commits per phase. Rolling back any phase or the full changeset requires only `git checkout main` or `git revert <commit>`. Documented in detail in `docs/ROLLBACK_GUIDE.md`.

---

## 5. Known External Blockers

1. Meta Business Verification & WhatsApp Cloud API credentials (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET`).
2. Paddle Merchant approval & live/sandbox product price IDs (`PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_*`).
3. Stripe Live account (`sk_live_...`) per GCC broker entity.
4. Twilio / Vapi phone number for outbound PSTN calls.
5. Telegram Bot Token rotation (`@BotFather` `/revoke`) for previously shared chat token.
6. Legal & tax counsel review of finalized GCC terms/policies.
