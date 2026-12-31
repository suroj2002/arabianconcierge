# WhatsApp Cloud API Setup Guide

## Current Status
Implemented in `platform/lib/whatsapp/server.ts`, `platform/app/api/whatsapp/webhook/route.ts`, and `platform/app/api/admin/whatsapp/route.ts`. Marked **Pending Configuration** until Meta Business approval and credentials are added.

## Setup Steps
1. Create a Meta App in Meta for Developers and add the **WhatsApp** product.
2. Complete **Meta Business Verification** and connect an approved business phone number.
3. Set these environment variables in Vercel:
   - `WHATSAPP_ACCESS_TOKEN` (System User permanent token)
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_VERIFY_TOKEN` (random secret string you choose)
   - `WHATSAPP_APP_SECRET` (from Meta App Basic Settings, for `x-hub-signature-256` verification)
4. In Meta App -> WhatsApp -> Configuration -> Webhook:
   - Callback URL: `https://arabianconcierge.com/api/whatsapp/webhook`
   - Verify Token: exact value of `WHATSAPP_VERIFY_TOKEN`
   - Subscribe to webhook field: `messages`
5. Note on 24-hour customer service window: free-form AI replies work within 24 hours of a user's inbound message. Outbound follow-ups after 24 hours require Meta-approved template messages.
6. Human handoff: when a guest requests a manager, refund, or custom discount (or sends `STOP`), `ai_paused` is enabled for that thread until resumed via `/api/admin/whatsapp`.
