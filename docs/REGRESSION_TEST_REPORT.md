# Arabian Concierge — Regression Test Report

**Date:** 2026-12-31
**Branch:** `feat/production-readiness`

## Automated & Static Checks Executed

| Check | Status | Details |
|---|---|---|
| Python syntax / brace / bracket balance (39 changed files) | **PASS** | All 39 files balanced (`0` mismatches) |
| Secret & leaked token scan (39 changed files) | **PASS** | `0` hardcoded Stripe/Webhook/Telegram secrets |
| Booking overlap & buffer unit assertions (6 cases) | **PASS** | `16–20` vs `18–22`, `15–17`, `16–20`, `17–18` conflict; `20–22` allowed at `buffer=0`, conflict at `buffer=30m` |
| `npm run build` / `tsc --noEmit` / `eslint` | **NOT RUN** | `node` / `npm` not installed in container |
| Headless browser / Playwright mobile checks (`320px–1920px`) | **NOT RUN** | Browser/Node runtime unavailable in container |
| Live WhatsApp Cloud API send/receive | **REQUIRES LIVE CREDENTIALS** | Meta Business verification & tokens pending |
| Live Paddle checkout & webhook | **REQUIRES EXTERNAL APPROVAL** | Paddle account & price IDs pending |
| Live Stripe real charge/refund | **REQUIRES LIVE CREDENTIALS** | Test mode preserved per safety rules |

## Protected Route & Feature Matrix (Code Inspection Verified)

- `/yacht`, `/chauffeur`, `/rental`, `/stays`, `/admin`, `/widget.js`, `/embed`, `/api/public/catalog`, `/legal/privacy`, `/legal/terms`, `/legal/refund`: **Preserved**.
- Markets (`dubai`, `riyadh`, `jeddah`, `doha`, `muscat`) & Riyadh `yacht` restriction: **Preserved**.
- Languages (`en`, `ru`, `ar` RTL): **Preserved** on all existing and new B2B pages.
- Signed 180s Voice Trial Links & 0-minute hard cutoff: **Preserved**.
