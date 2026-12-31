# Arabian Concierge — Implementation Report

**Branch:** `feat/production-readiness` (from `main` at `8920a09`)
**Deployment Policy:** NOT deployed to production (per Rule 12).

## Summary of Changes by Phase

- **Phase 2 & 3 (B2B Homepage & Demo Separation + Trust):**
  - Added `platform/components/B2BHomepage.tsx` & `platform/lib/i18n-b2b.ts` (EN/RU/AR, 15 sections, zero fake reviews/logos/case studies).
  - Updated `platform/app/page.tsx` so platform marketing root renders `B2BHomepage`, while `/yacht`, `/chauffeur`, `/rental`, `/stays`, `?brand=`, `?operator=`, `?trial=`, and `INSTANCE_MODE=broker` render `CatalogClient`.
  - Added `/demo/[niche]`, `/pricing`, `/integrations`, `/partners`, `/book-demo`, `components/ConsultationForm.tsx`, and `/api/public/consultation` (Zod validation + honeypot + rate limit + Blob/Telegram persistence).
  - Updated `CatalogClient.tsx` & `lib/i18n-ui.ts` with `"Interactive Demo — Sample fleet, prices and availability."` indicator and removal of unverified claims / personal phone numbers in demo mode.
- **Phase 4 & 5 (Voice AI Cost & SaaS Subscription Pricing):**
  - Created `platform/lib/saas-pricing.ts` with `SAAS_PLANS` (`Starter $99+$299`, `Business $199+$499`, `Premium $399+$999`, `Founding Partner $149+$199`) and `VOICE_PACKAGES_V2` (`$29 / $119 / $299`).
  - Preserved existing customer balances and legacy v1 compatibility; separated `included_plan_minutes` from `credited_voice_minutes` in `lib/instance-config.ts` and `app/api/billing/paddle-webhook/route.ts`.
  - Updated `app/api/billing/usdt-topup/route.ts` to compute prices strictly server-side.
  - Added Admin-Only Operating Cost & Contribution Margin Calculator (`components/AdminAiBillingView.tsx`) with negative-margin warnings.
- **Phase 6 & 7 (Booking Reliability & Payment Separation):**
  - Created `platform/lib/booking-overlap.ts` for physical resource IDs, market timezones, time-range overlap checks, preparation buffers, and `instant_booking` vs `request_to_book`.
  - Integrated overlap/buffer checks into `lib/admin-state-store.ts` & `lib/booking-engine.ts`.
  - Tagged Flow A (`flow_a_broker`) on bookings & Stripe metadata (`lib/stripe/server.ts`) and added `/api/admin/payment-readiness`.
- **Phase 8–11 (WhatsApp Cloud API, Trials, Security, AI Handoff):**
  - Added `lib/whatsapp/server.ts`, `/api/whatsapp/webhook`, `/api/admin/whatsapp` (deduplication, opt-out, audio handling, human handoff pause, safe `Pending Configuration` mode).
  - Extended `lib/trial-links-store.ts` with separate `admin_expires_at`, `chat_limit`, `demo_booking_limit` and updated `VoiceConciergeModal.tsx` with remaining trial seconds & expiration CTA.
  - Added `lib/admin-audit.ts`, `lib/admin-totp.ts` (optional 2FA + recovery codes, disabled by default), and login rate limiting in `/api/admin/auth`.
  - Added `lib/ai-rules.ts` and wired `detectHumanHandoff` into `/api/ai/chat`.
- **Phase 12–15 (Analytics, Legal, SEO, Provisioning):**
  - Extended `AdminCallCenterView.tsx` with `All / Production / Test / Demo` and `7d / 30d / All` filters separating deposits from total booking value.
  - Enhanced `/legal/[slug]/page.tsx` disclosures, `app/sitemap.ts`, `app/robots.ts`, `app/admin/layout.tsx`, `platform/.env.example`, and `docs/FUTURE_MULTI_TENANT_PLAN.md`.
