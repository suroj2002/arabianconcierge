# Future Multi-Tenant Architecture Plan (10 -> 50 -> 100 Brokers)

*Note: Documentation only. Current per-broker isolated deployment architecture remains intact.*

## Stage 1: 1–10 Brokers (Current Per-Instance Model)
- Isolated Vercel project + private Vercel Blob per broker (`provision-broker.sh` + `update-all-brokers.sh`).
- Zero cross-tenant risk, simple custom domains, and easy Docker self-hosting (`--target docker`).

## Stage 2: 10–50 Brokers (Shared Postgres + Row-Level Security)
- Enable the existing Supabase schema (`operators`, `items`, `bookings`, `availability_blocks`) with strict `operator_id` RLS policies.
- Route custom domains via Next.js Edge Middleware (`Host` header -> `operator_id` lookup cached in Upstash Redis).
- Keep Flow A (Stripe Connect Express / Direct broker keys) and Flow B (Central Paddle billing) strictly separated by `operator_id`.

## Stage 3: 50–100+ Brokers (Automated Control Plane)
- Centralize tenant provisioning API (automatic Vercel domain API + DNS verification + Supabase tenant seeding).
- Move webhook processing (`Stripe`, `Paddle`, `WhatsApp`, `Vapi`) to durable background queues with dead-letter retries.
- Per-tenant usage metering, automated low-balance alerts, and scheduled database backups.
